import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface FirebaseServerConfig {
  projectId: string;
  firestoreDatabaseId: string;
}

let cachedConfig: FirebaseServerConfig | null = null;

function resolveFirebaseConfigPath(): string | null {
  const candidates = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../firebase-applet-config.json'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function getFirebaseServerConfig(): FirebaseServerConfig {
  if (cachedConfig && cachedConfig.projectId) return cachedConfig;

  const configPath = resolveFirebaseConfigPath();
  let projectId =
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
    '';
  let firestoreDatabaseId =
    process.env.FIREBASE_FIRESTORE_DATABASE_ID?.trim() ||
    process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID?.trim() ||
    '(default)';

  if (configPath) {
    try {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
        projectId?: string;
        firestoreDatabaseId?: string;
      };
      if (parsed.projectId) projectId = parsed.projectId;
      if (parsed.firestoreDatabaseId) firestoreDatabaseId = parsed.firestoreDatabaseId;
    } catch {
      // Fallback to env vars if JSON is malformed
    }
  }

  const resolved: FirebaseServerConfig = {
    projectId,
    firestoreDatabaseId: firestoreDatabaseId || '(default)',
  };

  if (resolved.projectId) {
    cachedConfig = resolved;
  }

  return resolved;
}
