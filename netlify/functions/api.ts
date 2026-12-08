import { EventEmitter } from 'node:events';
import { IncomingMessage } from 'node:http';
import { Duplex } from 'node:stream';
import type { Express, Request as ExpressRequest, Response as ExpressResponse } from 'express';
import { createSmartGymApiApp } from '../../server/app.ts';

let cachedApp: Express | null = null;

function getApiApp(): Express {
  if (!cachedApp) {
    cachedApp = createSmartGymApiApp({ serverless: true });
  }
  return cachedApp;
}

export function normalizeNetlifyApiUrl(rawUrl: string): string {
  const parsed = new URL(rawUrl, 'https://smartgymofficial.netlify.app');
  const normalizedPath = parsed.pathname.replace(/^\/\.netlify\/functions\/api(?=\/|$)/, '/api');
  return `${normalizedPath || '/api'}${parsed.search}`;
}

export async function dispatchWebRequestToExpress(
  app: Express,
  webReq: Request
): Promise<Response> {
  const method = (webReq.method || 'GET').toUpperCase();
  const bodyBuffer =
    method === 'GET' || method === 'HEAD'
      ? Buffer.alloc(0)
      : Buffer.from(await webReq.arrayBuffer());

  const headers: Record<string, string> = {};
  webReq.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });
  delete headers['content-encoding'];
  if (bodyBuffer.length > 0) {
    headers['content-length'] = String(bodyBuffer.length);
  } else {
    delete headers['content-length'];
  }

  const clientIp =
    headers['x-nf-client-connection-ip'] ||
    headers['x-forwarded-for']?.split(',')[0]?.trim() ||
    '127.0.0.1';

  const mockSocket = new Duplex({
    read() {
      // No-op socket stream for IncomingMessage
    },
    write(_chunk, _encoding, callback) {
      callback();
    },
  }) as Duplex & { remoteAddress?: string };
  mockSocket.remoteAddress = clientIp;

  const nodeReq = new IncomingMessage(mockSocket as never) as IncomingMessage & {
    originalUrl?: string;
    aborted?: boolean;
  };
  const targetUrl = normalizeNetlifyApiUrl(webReq.url);
  nodeReq.method = method;
  nodeReq.url = targetUrl;
  nodeReq.originalUrl = targetUrl;
  nodeReq.headers = headers;
  nodeReq.httpVersion = '1.1';
  nodeReq.httpVersionMajor = 1;
  nodeReq.httpVersionMinor = 1;
  nodeReq.aborted = false;
  if (bodyBuffer.length > 0) {
    nodeReq.push(bodyBuffer);
  }
  nodeReq.push(null);

  return new Promise<Response>((resolve) => {
    const responseHeaders = new Headers();
    const bufferedChunks: Uint8Array[] = [];
    let resolved = false;
    let streamController: ReadableStreamDefaultController<Uint8Array> | null = null;

    const toUint8Array = (chunk: unknown, encoding?: BufferEncoding): Uint8Array => {
      if (chunk instanceof Uint8Array) return chunk;
      if (typeof chunk === 'string') return Buffer.from(chunk, encoding || 'utf8');
      return Buffer.from(String(chunk));
    };

    class BridgeServerResponse extends EventEmitter {
      statusCode = 200;
      statusMessage = 'OK';
      headersSent = false;
      writableEnded = false;
      writable = true;
      locals: Record<string, unknown> = {};
      req = nodeReq;

      setHeader = (name: string, value: string | number | readonly string[]) => {
        const lower = name.toLowerCase();
        if (Array.isArray(value)) {
          responseHeaders.delete(lower);
          for (const item of value) {
            responseHeaders.append(lower, String(item));
          }
        } else {
          responseHeaders.set(lower, String(value));
        }
        return this;
      };

      getHeader = (name: string) => {
        return responseHeaders.get(name.toLowerCase()) ?? undefined;
      };

      getHeaders = () => {
        const out: Record<string, string> = {};
        responseHeaders.forEach((val, key) => {
          out[key] = val;
        });
        return out;
      };

      getHeaderNames = () => {
        return Array.from(responseHeaders.keys());
      };

      hasHeader = (name: string) => {
        return responseHeaders.has(name.toLowerCase());
      };

      removeHeader = (name: string) => {
        responseHeaders.delete(name.toLowerCase());
      };

      writeHead = (
        code: number,
        messageOrHeaders?: string | Record<string, string | number | readonly string[]>,
        maybeHeaders?: Record<string, string | number | readonly string[]>
      ) => {
        this.statusCode = code;
        if (typeof messageOrHeaders === 'string') {
          this.statusMessage = messageOrHeaders;
        }
        const hdrs =
          typeof messageOrHeaders === 'object' && messageOrHeaders !== null
            ? messageOrHeaders
            : maybeHeaders;
        if (hdrs) {
          for (const [k, v] of Object.entries(hdrs)) {
            this.setHeader(k, v);
          }
        }
        return this;
      };

      flushHeaders = () => {
        resolveStreamingResponse();
      };

      write = (
        chunk: unknown,
        encodingOrCb?: BufferEncoding | (() => void),
        cb?: () => void
      ) => {
        const encoding = typeof encodingOrCb === 'string' ? encodingOrCb : undefined;
        const callback = typeof encodingOrCb === 'function' ? encodingOrCb : cb;
        const bytes = toUint8Array(chunk, encoding);

        if (!resolved) {
          bufferedChunks.push(bytes);
          const contentType = responseHeaders.get('content-type') || '';
          if (contentType.includes('text/event-stream')) {
            resolveStreamingResponse();
          }
        } else if (streamController) {
          try {
            streamController.enqueue(bytes);
          } catch {
            // Stream closed by consumer
          }
        }

        callback?.();
        return true;
      };

      end = (
        chunk?: unknown,
        encodingOrCb?: BufferEncoding | (() => void),
        cb?: () => void
      ) => {
        if (this.writableEnded) return this;
        const encoding = typeof encodingOrCb === 'string' ? encodingOrCb : undefined;
        const callback = typeof encodingOrCb === 'function' ? encodingOrCb : cb;

        if (chunk !== undefined && chunk !== null && chunk !== '') {
          const bytes = toUint8Array(chunk, encoding);
          if (!resolved) {
            bufferedChunks.push(bytes);
          } else if (streamController) {
            try {
              streamController.enqueue(bytes);
            } catch {
              // Ignore closed stream
            }
          }
        }

        this.writableEnded = true;
        cleanupAbort();

        if (!resolved) {
          resolveBufferedResponse();
        } else if (streamController) {
          try {
            streamController.close();
          } catch {
            // Ignore already closed stream
          }
        }

        this.emit('finish');
        callback?.();
        return this;
      };
    }

    const nodeRes = new BridgeServerResponse();

    const resolveStreamingResponse = () => {
      if (resolved) return;
      resolved = true;
      nodeRes.headersSent = true;

      if (nodeRes.statusCode === 204 || nodeRes.statusCode === 304) {
        resolve(new Response(null, { status: nodeRes.statusCode, headers: responseHeaders }));
        return;
      }

      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          streamController = controller;
          for (const pending of bufferedChunks.splice(0)) {
            controller.enqueue(pending);
          }
          if (nodeRes.writableEnded) {
            try {
              controller.close();
            } catch {
              // Ignore already closed stream
            }
          }
        },
        cancel() {
          cleanupAbort();
          nodeReq.aborted = true;
          nodeReq.emit('aborted');
          nodeReq.emit('close');
          nodeRes.emit('close');
        },
      });

      resolve(
        new Response(stream, {
          status: nodeRes.statusCode,
          headers: responseHeaders,
        })
      );
    };

    const resolveBufferedResponse = () => {
      if (resolved) return;
      resolved = true;
      nodeRes.headersSent = true;
      if (nodeRes.statusCode === 204 || nodeRes.statusCode === 304) {
        resolve(new Response(null, { status: nodeRes.statusCode, headers: responseHeaders }));
        return;
      }
      const totalBody =
        bufferedChunks.length === 0
          ? new Uint8Array(0)
          : Buffer.concat(bufferedChunks.map((c) => Buffer.from(c)));
      resolve(
        new Response(totalBody, {
          status: nodeRes.statusCode,
          headers: responseHeaders,
        })
      );
    };

    const onAbort = () => {
      nodeReq.aborted = true;
      nodeReq.emit('aborted');
      nodeReq.emit('close');
      nodeRes.emit('close');
      if (streamController) {
        try {
          streamController.close();
        } catch {
          // Ignore already closed stream
        }
      }
    };

    const cleanupAbort = () => {
      webReq.signal?.removeEventListener('abort', onAbort);
    };

    if (webReq.signal) {
      if (webReq.signal.aborted) {
        onAbort();
      } else {
        webReq.signal.addEventListener('abort', onAbort, { once: true });
      }
    }

    try {
      app(
        nodeReq as unknown as ExpressRequest,
        nodeRes as unknown as ExpressResponse,
        (err?: unknown) => {
          if (resolved || nodeRes.writableEnded) return;
          const message =
            err instanceof Error ? err.message : 'Unexpected SmartGym API error.';
          responseHeaders.set('content-type', 'application/json');
          nodeRes.statusCode = 500;
          nodeRes.end(JSON.stringify({ error: message, code: 'API_INTERNAL_ERROR' }));
        }
      );
    } catch (err) {
      if (!resolved) {
        const message =
          err instanceof Error ? err.message : 'Unexpected SmartGym API error.';
        resolve(
          new Response(JSON.stringify({ error: message, code: 'API_INTERNAL_ERROR' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          })
        );
      }
    }
  });
}

export default async function handler(req: Request): Promise<Response> {
  return dispatchWebRequestToExpress(getApiApp(), req);
}
