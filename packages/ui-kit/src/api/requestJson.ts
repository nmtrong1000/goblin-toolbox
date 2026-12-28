/*
 * Every failure leaves as an ApiError carrying a code from the tool API contract, so the UI only
 * translates codes. Vercel can send 429 and 413 itself, without the JSON body (API_CONVENTIONS.md,
 * Errors), so 429 is mapped by status, and 413 when the body has no code.
 */
export class ApiError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

type PostOptions = { signal?: AbortSignal; fallbackCode?: string };

export async function readJson<T>(response: Response): Promise<T> {
  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError('NETWORK_ERROR');
  }
}

export function postJson(url: string, body: unknown, options?: PostOptions): Promise<Response> {
  return post(url, 'application/json', JSON.stringify(body), options);
}

export function postFile(
  url: string,
  file: Blob,
  contentType: string,
  options?: PostOptions,
): Promise<Response> {
  return post(url, contentType, file, options);
}

async function post(
  url: string,
  contentType: string,
  body: BodyInit,
  { signal, fallbackCode = 'INTERNAL_ERROR' }: PostOptions = {},
): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': contentType },
      body,
      signal,
    });
  } catch {
    throw new ApiError('NETWORK_ERROR');
  }
  if (response.ok) return response;
  if (response.status === 429) throw new ApiError('RATE_LIMITED');
  if (response.status === 413) {
    const error = await readJson<{ code?: string } | null>(response).catch(() => null);
    throw new ApiError(error?.code ?? 'PAYLOAD_TOO_LARGE');
  }
  const error = await readJson<{ code?: string }>(response);
  throw new ApiError(error.code ?? fallbackCode);
}
