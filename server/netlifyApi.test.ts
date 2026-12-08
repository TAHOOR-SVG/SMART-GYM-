import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import { createSmartGymApiApp } from './app.ts';
import { dispatchWebRequestToExpress, normalizeNetlifyApiUrl } from '../netlify/functions/api.ts';

test('normalizeNetlifyApiUrl maps rewritten Netlify function paths back to /api/*', () => {
  assert.equal(
    normalizeNetlifyApiUrl('https://smartgymofficial.netlify.app/.netlify/functions/api/coach/health'),
    '/api/coach/health'
  );
  assert.equal(
    normalizeNetlifyApiUrl(
      'https://smartgymofficial.netlify.app/.netlify/functions/api/devices/stream?token=abc123'
    ),
    '/api/devices/stream?token=abc123'
  );
  assert.equal(
    normalizeNetlifyApiUrl('https://smartgymofficial.netlify.app/api/coach/chat'),
    '/api/coach/chat'
  );
});

test('Netlify adapter serves GET /api/coach/health via rewritten and direct paths as JSON', async () => {
  const app = createSmartGymApiApp({ serverless: true });

  for (const url of [
    'https://smartgymofficial.netlify.app/api/coach/health',
    'https://smartgymofficial.netlify.app/.netlify/functions/api/coach/health',
  ]) {
    const res = await dispatchWebRequestToExpress(app, new Request(url, { method: 'GET' }));
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /application\/json/);
    const body = (await res.json()) as { status?: string; model?: string };
    assert.ok(body.status === 'ready' || body.status === 'unconfigured');
    assert.ok(typeof body.model === 'string' && body.model.length > 0);
  }
});

test('Netlify adapter enforces 401 JSON on unauthenticated coach, device, and SSE endpoints', async () => {
  const app = createSmartGymApiApp({ serverless: true });

  const protectedCalls: Array<{ method: string; path: string; body?: string }> = [
    { method: 'POST', path: '/.netlify/functions/api/coach/chat', body: JSON.stringify({ message: 'hi' }) },
    { method: 'POST', path: '/.netlify/functions/api/coach/analyze', body: '{}' },
    { method: 'POST', path: '/.netlify/functions/api/coach/recommendations', body: '{}' },
    { method: 'GET', path: '/.netlify/functions/api/devices' },
    { method: 'GET', path: '/.netlify/functions/api/devices/stream' },
    { method: 'GET', path: '/.netlify/functions/api/devices/stream?token=invalid.jwt.token' },
    { method: 'POST', path: '/.netlify/functions/api/devices/pair/init', body: JSON.stringify({ machineId: 'lat-pulldown' }) },
    { method: 'POST', path: '/.netlify/functions/api/devices/esp32/heartbeat', body: '{}' },
  ];

  for (const call of protectedCalls) {
    const res = await dispatchWebRequestToExpress(
      app,
      new Request(`https://smartgymofficial.netlify.app${call.path}`, {
        method: call.method,
        headers: call.body ? { 'Content-Type': 'application/json' } : undefined,
        body: call.body,
      })
    );
    assert.equal(res.status, 401, `Expected 401 for ${call.method} ${call.path}`);
    assert.match(
      res.headers.get('content-type') || '',
      /application\/json/,
      `Expected JSON error (never HTML) for ${call.path}`
    );
  }
});

test('Netlify adapter returns JSON 404 for unknown /api routes and JSON 400 for invalid JSON bodies', async () => {
  const app = createSmartGymApiApp({ serverless: true });

  const notFound = await dispatchWebRequestToExpress(
    app,
    new Request('https://smartgymofficial.netlify.app/.netlify/functions/api/nonexistent')
  );
  assert.equal(notFound.status, 404);
  assert.match(notFound.headers.get('content-type') || '', /application\/json/);

  const badJson = await dispatchWebRequestToExpress(
    app,
    new Request('https://smartgymofficial.netlify.app/.netlify/functions/api/coach/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer fake-token',
      },
      body: '{invalid-json',
    })
  );
  assert.equal(badJson.status, 400);
  assert.match(badJson.headers.get('content-type') || '', /application\/json/);
});

test('Netlify adapter handles CORS preflight 204 without null-body Response errors', async () => {
  const app = createSmartGymApiApp({ serverless: true });
  const res = await dispatchWebRequestToExpress(
    app,
    new Request('https://smartgymofficial.netlify.app/.netlify/functions/api/coach/chat', {
      method: 'OPTIONS',
      headers: { Origin: 'https://smartgymofficial.netlify.app' },
    })
  );
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('access-control-allow-origin'), 'https://smartgymofficial.netlify.app');
});

test('Netlify adapter streams text/event-stream chunks in real time and cleans up on abort', async () => {
  const miniApp = express();
  let abortedObserved = false;

  miniApp.get('/api/test-sse', (req, res) => {
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write('data: {"hello":"stream"}\n\n');

    const timer = setInterval(() => {
      res.write(': ping\n\n');
    }, 50);

    req.on('close', () => {
      abortedObserved = true;
      clearInterval(timer);
    });
  });

  const controller = new AbortController();
  const res = await dispatchWebRequestToExpress(
    miniApp,
    new Request('https://smartgymofficial.netlify.app/.netlify/functions/api/test-sse', {
      signal: controller.signal,
    })
  );

  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') || '', /^text\/event-stream/);
  assert.match(res.headers.get('cache-control') || '', /no-cache/);

  const reader = res.body?.getReader();
  assert.ok(reader);
  const first = await reader.read();
  assert.equal(first.done, false);
  const text = new TextDecoder().decode(first.value);
  assert.match(text, /data: \{"hello":"stream"\}/);

  controller.abort();
  await reader.cancel().catch(() => undefined);
  assert.equal(abortedObserved, true);
});
