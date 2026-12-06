import { getFirebaseServerConfig } from '../config/firebaseConfig.ts';

type FirestoreValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { timestampValue: string }
  | { stringValue: string }
  | { mapValue: { fields?: Record<string, FirestoreValue> } }
  | { arrayValue: { values?: FirestoreValue[] } };

interface FirestoreDocumentResponse {
  name: string;
  fields?: Record<string, FirestoreValue>;
}

interface FirestoreListResponse {
  documents?: FirestoreDocumentResponse[];
}

function getFirestoreBaseUrl(): string {
  const { projectId, firestoreDatabaseId } = getFirebaseServerConfig();
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents`;
}

export function fromFirestoreValue(val: FirestoreValue | undefined): unknown {
  if (!val) return null;
  if ('nullValue' in val) return null;
  if ('booleanValue' in val) return val.booleanValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('stringValue' in val) return val.stringValue;
  if ('arrayValue' in val) {
    return (val.arrayValue.values ?? []).map((item) => fromFirestoreValue(item));
  }
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    const fields = val.mapValue.fields ?? {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = fromFirestoreValue(v);
    }
    return out;
  }
  return null;
}

export function toFirestoreValue(val: unknown): FirestoreValue {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    if (Number.isInteger(val)) return { integerValue: String(val) };
    return { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((item) => toFirestoreValue(item)) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = toFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function decodeDocFields(doc: FirestoreDocumentResponse): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(doc.fields ?? {})) {
    out[k] = fromFirestoreValue(v);
  }
  return out;
}

export async function getFirestoreDocAsUser<T = Record<string, unknown>>(
  docPath: string,
  idToken: string
): Promise<T | null> {
  const url = `${getFirestoreBaseUrl()}/${docPath}`;
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${idToken}`,
      Accept: 'application/json',
    },
  });

  if (response.status === 404) return null;
  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Firestore read failed (${response.status}): ${errText || docPath}`);
  }

  const parsed = (await response.json()) as FirestoreDocumentResponse;
  return decodeDocFields(parsed) as T;
}

interface FirestoreRunQueryRow {
  document?: FirestoreDocumentResponse;
  readTime?: string;
}

export async function listFirestoreCollectionAsUser<T = Record<string, unknown>>(
  collectionPath: string,
  idToken: string,
  pageSize = 50
): Promise<T[]> {
  const segments = collectionPath.split('/').filter(Boolean);
  const collectionId = segments.pop();
  if (!collectionId) return [];

  const parentPath = segments.join('/');
  const baseUrl = getFirestoreBaseUrl();
  const url = parentPath ? `${baseUrl}/${parentPath}:runQuery` : `${baseUrl}:runQuery`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId }],
        limit: pageSize,
      },
    }),
  });

  if (response.status === 404) return [];
  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Firestore list failed (${response.status}): ${errText || collectionPath}`);
  }

  const parsed = (await response.json()) as FirestoreRunQueryRow[];
  return (Array.isArray(parsed) ? parsed : [])
    .filter((row): row is { document: FirestoreDocumentResponse } => Boolean(row.document))
    .map((row) => decodeDocFields(row.document) as T);
}

export async function upsertFirestoreDocAsUser(
  docPath: string,
  fields: Record<string, unknown>,
  idToken: string,
  serverTimestampFields: string[] = []
): Promise<void> {
  const commitUrl = `${getFirestoreBaseUrl().replace(/\/documents$/, '')}/documents:commit`;
  const { projectId, firestoreDatabaseId } = getFirebaseServerConfig();
  const fullName = `projects/${projectId}/databases/${firestoreDatabaseId}/documents/${docPath}`;

  const encodedFields: Record<string, FirestoreValue> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (v !== undefined) {
      encodedFields[k] = toFirestoreValue(v);
    }
  }

  const writes: unknown[] = [
    {
      update: {
        name: fullName,
        fields: encodedFields,
      },
      ...(serverTimestampFields.length > 0
        ? {
            updateTransforms: serverTimestampFields.map((fieldPath) => ({
              fieldPath,
              setToServerValue: 'REQUEST_TIME',
            })),
          }
        : {}),
    },
  ];

  const response = await fetch(commitUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ writes }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Firestore commit failed (${response.status}): ${errText || docPath}`);
  }
}

export async function deleteFirestoreDocAsUser(
  docPath: string,
  idToken: string
): Promise<void> {
  const url = `${getFirestoreBaseUrl()}/${docPath}`;
  const response = await fetch(url, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });

  if (response.status === 404) return;
  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Firestore delete failed (${response.status}): ${errText || docPath}`);
  }
}
