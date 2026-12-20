export class ApiUnavailableError extends Error {
  status?: number;
  contentType?: string;

  constructor(message: string, opts?: {status?: number; contentType?: string}) {
    super(message);
    this.name = 'ApiUnavailableError';
    this.status = opts?.status;
    this.contentType = opts?.contentType;
  }
}

export function isApiUnavailableError(err: unknown): boolean {
  return err instanceof ApiUnavailableError;
}

/**
 * Fetches JSON from an API endpoint and verifies both HTTP success and
 * an `application/json` Content-Type header so SPA HTML fallbacks (e.g.
 * static hosts returning `index.html` for `/api/*`) never fail silently
 * or throw cryptic JSON syntax errors.
 */
export async function fetchJsonChecked<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init?.headers ?? {}),
      },
    });
  } catch (err) {
    throw new ApiUnavailableError(
      err instanceof Error ? `Network error reaching ${url}: ${err.message}` : `Unable to reach ${url}`,
    );
  }

  const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
  const isJson = contentType.includes('application/json') || contentType.includes('+json');

  if (!response.ok) {
    let detail = `HTTP ${response.status} ${response.statusText}`.trim();
    if (isJson) {
      try {
        const body = (await response.json()) as {error?: string; message?: string};
        if (body.error || body.message) detail = body.error || body.message || detail;
      } catch {
        // Keep HTTP status message
      }
    }
    if (response.status === 404 || response.status === 502 || response.status === 503 || response.status === 504 || !isJson) {
      throw new ApiUnavailableError(`API endpoint unavailable (${detail})`, {
        status: response.status,
        contentType,
      });
    }
    throw new Error(detail);
  }

  if (!isJson) {
    throw new ApiUnavailableError(
      `Expected JSON from ${url} but received ${contentType || 'unknown content type'}. Verify serverless /api routes are deployed.`,
      {status: response.status, contentType},
    );
  }

  return (await response.json()) as T;
}
