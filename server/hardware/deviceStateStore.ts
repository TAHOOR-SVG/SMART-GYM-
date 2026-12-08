import crypto from 'node:crypto';
import { getStore, type Store } from '@netlify/blobs';
import type {
  DeviceErrorEntry,
  DeviceSensorSnapshot,
  HardwareDeviceStatus,
  PinCommandRecord,
  PinPositionState,
} from './deviceProtocol.ts';

export interface HardwarePersistenceAdapter {
  getJson<T>(key: string): Promise<T | null>;
  setJson(key: string, value: unknown): Promise<void>;
  deleteKey(key: string): Promise<void>;
}

export interface PersistedPairingChallenge {
  pairingCode: string;
  ownerUid: string;
  machineId: string;
  deviceName: string;
  createdAtMs: number;
  expiresAtMs: number;
  claimed: boolean;
}

export interface PersistedDeviceRecord {
  deviceId: string;
  deviceName: string;
  ownerUid: string;
  machineId: string;
  deviceSecretHash: string;
  encryptedSecretRuntime: string | null;
  status: HardwareDeviceStatus;
  firmwareVersion: string;
  actuatorVerified: boolean;
  wifiRssiDbm: number | null;
  lastHeartbeatAt: string | null;
  pairedAt: string;
  eStopEngaged: boolean;
  softwareEstopLatched: boolean;
  safetyLockReason: string | null;
  currentPin: 1 | 2 | 3 | 4 | null;
  requestedPin: 1 | 2 | 3 | 4 | null;
  pins: [PinPositionState, PinPositionState, PinPositionState, PinPositionState];
  sensors: DeviceSensorSnapshot;
  commands: PinCommandRecord[];
  seenRequestIds: string[];
  seenAuthNonces: Array<[string, number]>;
  errorLogs: DeviceErrorEntry[];
  lastConfirmedOperation: string | null;
}

function getServerPepper(): string {
  return process.env.SMARTGYM_SERVER_PEPPER || 'smartgym-dev-pepper';
}

function deriveBlobEncryptionKey(): Buffer {
  return crypto
    .createHash('sha256')
    .update(`smartgym-device-blob-v1:${getServerPepper()}`)
    .digest();
}

export function encryptDeviceSecretForStore(plaintextSecret: string): string | null {
  if (!plaintextSecret) return null;
  const key = deriveBlobEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintextSecret, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}.${tag.toString('hex')}.${encrypted.toString('hex')}`;
}

export function decryptDeviceSecretFromStore(payload: string | null | undefined): string {
  if (!payload || typeof payload !== 'string') return '';
  const parts = payload.split('.');
  if (parts.length !== 3) return '';
  try {
    const [ivHex, tagHex, dataHex] = parts;
    if (
      !/^[0-9a-f]+$/i.test(ivHex) ||
      !/^[0-9a-f]+$/i.test(tagHex) ||
      !/^[0-9a-f]+$/i.test(dataHex)
    ) {
      return '';
    }
    const key = deriveBlobEncryptionKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
}

export function isNetlifyBlobsRuntimeAvailable(): boolean {
  const g = globalThis as { netlifyBlobsContext?: unknown };
  return Boolean(g.netlifyBlobsContext || process.env.NETLIFY_BLOBS_CONTEXT);
}

const STORE_NAME = 'smartgym-hardware-state';

export function createNetlifyHardwarePersistenceAdapter(): HardwarePersistenceAdapter | null {
  let cachedStore: Store | null = null;

  const getActiveStore = (): Store | null => {
    if (!isNetlifyBlobsRuntimeAvailable()) {
      return null;
    }
    if (!cachedStore) {
      try {
        cachedStore = getStore({ name: STORE_NAME, consistency: 'strong' });
      } catch {
        return null;
      }
    }
    return cachedStore;
  };

  return {
    async getJson<T>(key: string): Promise<T | null> {
      const store = getActiveStore();
      if (!store) return null;
      try {
        const value = await store.get(key, { type: 'json' });
        return (value as T | null) ?? null;
      } catch {
        return null;
      }
    },
    async setJson(key: string, value: unknown): Promise<void> {
      const store = getActiveStore();
      if (!store) return;
      try {
        await store.setJSON(key, value);
      } catch {
        // Ignore transient blob storage write failures; runtime registry remains intact
      }
    },
    async deleteKey(key: string): Promise<void> {
      const store = getActiveStore();
      if (!store) return;
      try {
        await store.delete(key);
      } catch {
        // Ignore transient blob delete errors
      }
    },
  };
}
