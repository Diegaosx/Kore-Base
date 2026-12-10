/**
 * Resolves an API path for the Admin Console.
 * - Default (`VITE_API_BASE_URL` unset): uses same-origin `/api/...` (recommended via reverse proxy or unified deploy).
 * - Cross-origin (`VITE_API_BASE_URL=https://api.domain.com`): prefixes requests and includes credentials when allowed by CORS.
 */
const API_BASE = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '').replace(
  /\/+$/,
  ''
);

export function apiFetch(inputPath: string, init?: RequestInit): Promise<Response> {
  const url = inputPath.startsWith('http') ? inputPath : `${API_BASE}${inputPath}`;
  return fetch(url, {
    credentials: API_BASE ? 'include' : 'same-origin',
    ...init,
  });
}
