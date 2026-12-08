import { HardwareDeviceSnapshot, PinCommandRecord, PinNumber } from '../types';
import { apiUrl } from './apiConfig';
import { auth } from './firebase/firebase';

export class ApiClientError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new ApiClientError(401, 'Sign in to access SmartGym hardware controllers.', 'UNAUTHENTICATED');
  }
  const idToken = await currentUser.getIdToken();
  return {
    Authorization: `Bearer ${idToken}`,
    'Content-Type': 'application/json',
  };
}

async function parseResponse<T>(res: Response): Promise<T> {
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    const rawText = await res.text().catch(() => '');
    throw new ApiClientError(
      res.status || 502,
      res.ok
        ? 'Hardware backend returned an unexpected non-JSON response.'
        : `Hardware API error (HTTP ${res.status}): ${rawText.slice(0, 120) || 'Unexpected response.'}`,
      'INVALID_CONTENT_TYPE'
    );
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string } & T;
  if (!res.ok) {
    throw new ApiClientError(
      res.status,
      data.error || `Hardware API error (HTTP ${res.status})`,
      data.code
    );
  }
  return data as T;
}

export async function fetchPairedDevices(): Promise<HardwareDeviceSnapshot[]> {
  const headers = await getAuthHeaders();
  const res = await fetch(apiUrl('/api/devices'), { headers });
  const data = await parseResponse<{ devices: HardwareDeviceSnapshot[] }>(res);
  return data.devices ?? [];
}

export async function initDevicePairing(params: {
  machineId: string;
  deviceName: string;
}): Promise<{
  pairingCode: string;
  machineId: string;
  deviceName: string;
  expiresAt: string;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch(apiUrl('/api/devices/pair/init'), {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  return parseResponse(res);
}

export async function completeDevicePairing(params: {
  pairingCode: string;
  deviceId: string;
  firmwareVersion?: string;
  deviceName?: string;
}): Promise<{
  device: HardwareDeviceSnapshot;
  deviceSecret: string;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch(apiUrl('/api/devices/pair/verify'), {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  return parseResponse(res);
}

export async function unpairDevice(deviceId: string): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetch(apiUrl(`/api/devices/${encodeURIComponent(deviceId)}`), {
    method: 'DELETE',
    headers,
  });
  await parseResponse(res);
}

export async function connectDevice(deviceId: string): Promise<HardwareDeviceSnapshot> {
  const headers = await getAuthHeaders();
  const res = await fetch(apiUrl(`/api/devices/${encodeURIComponent(deviceId)}/connect`), {
    method: 'POST',
    headers,
  });
  const data = await parseResponse<{ device: HardwareDeviceSnapshot }>(res);
  return data.device;
}

export async function disconnectDevice(deviceId: string): Promise<HardwareDeviceSnapshot> {
  const headers = await getAuthHeaders();
  const res = await fetch(apiUrl(`/api/devices/${encodeURIComponent(deviceId)}/disconnect`), {
    method: 'POST',
    headers,
  });
  const data = await parseResponse<{ device: HardwareDeviceSnapshot }>(res);
  return data.device;
}

export async function triggerDeviceEmergencyStop(
  deviceId: string,
  reason?: string
): Promise<HardwareDeviceSnapshot> {
  const headers = await getAuthHeaders();
  const res = await fetch(apiUrl(`/api/devices/${encodeURIComponent(deviceId)}/estop`), {
    method: 'POST',
    headers,
    body: JSON.stringify({ reason }),
  });
  const data = await parseResponse<{ device: HardwareDeviceSnapshot }>(res);
  return data.device;
}

export async function sendPinCommand(params: {
  deviceId: string;
  pinNumber: PinNumber;
  weightKg: number;
  targetReps: number;
  requestId?: string;
}): Promise<{ command: PinCommandRecord; duplicate: boolean }> {
  const headers = await getAuthHeaders();
  const requestId =
    params.requestId ?? `req-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const res = await fetch(
    apiUrl(`/api/devices/${encodeURIComponent(params.deviceId)}/commands`),
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        requestId,
        pinNumber: params.pinNumber,
        weightKg: params.weightKg,
        targetReps: params.targetReps,
      }),
    }
  );
  return parseResponse(res);
}

export function subscribeHardwareDevicesStream(params: {
  onDevices: (devices: HardwareDeviceSnapshot[]) => void;
  onError?: (err: Error) => void;
}): () => void {
  let closed = false;
  let source: EventSource | null = null;
  let reconnectTimer: number | null = null;
  let consecutiveFailures = 0;

  const scheduleReconnect = (overrideDelayMs?: number) => {
    if (closed || reconnectTimer !== null) return;
    const delayMs =
      overrideDelayMs ?? Math.min(60_000, 4000 * Math.pow(2, Math.min(consecutiveFailures, 4)));
    reconnectTimer = window.setTimeout(() => {
      reconnectTimer = null;
      void start();
    }, delayMs);
  };

  const start = async () => {
    if (closed) return;
    const currentUser = auth.currentUser;
    if (!currentUser) return;

    let receivedHealthyCycle = false;

    try {
      const token = await currentUser.getIdToken();
      if (closed) return;
      source = new EventSource(apiUrl(`/api/devices/stream?token=${encodeURIComponent(token)}`));
      source.onopen = () => {
        receivedHealthyCycle = true;
        consecutiveFailures = 0;
      };
      source.onmessage = (event) => {
        receivedHealthyCycle = true;
        consecutiveFailures = 0;
        try {
          const parsed = JSON.parse(event.data) as {
            type?: string;
            devices?: HardwareDeviceSnapshot[];
          };
          if (parsed.type === 'devices_snapshot' && Array.isArray(parsed.devices)) {
            params.onDevices(parsed.devices);
          }
        } catch {
          // Ignore malformed keepalive chunks
        }
      };
      source.onerror = () => {
        source?.close();
        source = null;
        if (receivedHealthyCycle) {
          consecutiveFailures = 0;
          scheduleReconnect(3000);
        } else {
          consecutiveFailures += 1;
          scheduleReconnect();
        }
      };
    } catch (err) {
      consecutiveFailures += 1;
      params.onError?.(err instanceof Error ? err : new Error(String(err)));
      scheduleReconnect();
    }
  };

  void start();

  return () => {
    closed = true;
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
    }
    source?.close();
  };
}
