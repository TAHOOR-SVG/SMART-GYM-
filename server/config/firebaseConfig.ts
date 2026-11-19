import fs from 'node:fs';
import path from 'node:path';

export interface FirebaseServerConfig {
  projectId: string;
  firestoreDatabaseId: string;
}

let cachedConfig: FirebaseServerConfig | null = null;

export function getFirebaseServerConfig(): FirebaseServerConfig {
  if (cachedConfig) return cachedConfig;

  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  let projectId = process.env.VITE_FIREBASE_PROJECT_ID || '';
  let firestoreDatabaseId = process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID || '(default)';

  if (fs.existsSync(configPath)) {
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

  cachedConfig = {
    projectId,
    firestoreDatabaseId: firestoreDatabaseId || '(default)',
  };

  return cachedConfig;
}
