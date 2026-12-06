/**
 * Resolves backend API URLs.
 * - Same-origin (`''`) when served by the local/hosted Express full-stack server.
 * - Cross-origin (`VITE_API_BASE_URL`) when the frontend is deployed separately (e.g. Netlify).
 */
export function getApiBaseUrl(): string {
  const env = import.meta.env as Record<string, string | undefined>;
  const raw = env.VITE_API_BASE_URL?.trim();
  if (!raw || raw.startsWith('YOUR_') || raw.startsWith('MY_')) {
    return '';
  }
  return raw.replace(/\/+$/, '');
}

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${getApiBaseUrl()}${normalizedPath}`;
}
