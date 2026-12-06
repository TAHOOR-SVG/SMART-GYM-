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

  const start = async () => {
    if (closed) return;
    const currentUser = auth.currentUser;
    if (!currentUser) return;

    try {
      const token = await currentUser.getIdToken();
      if (closed) return;
      source = new EventSource(apiUrl(`/api/devices/stream?token=${encodeURIComponent(token)}`));
      source.onmessage = (event) => {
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
        if (!closed && reconnectTimer === null) {
          reconnectTimer = window.setTimeout(() => {
            reconnectTimer = null;
            void start();
          }, 5000);
        }
      };
    } catch (err) {
      params.onError?.(err instanceof Error ? err : new Error(String(err)));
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
