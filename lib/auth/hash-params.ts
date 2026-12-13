export interface ParsedAuthHashParams {
  accessToken: string | null;
  refreshToken: string | null;
  type: string | null;
  error: string | null;
  errorDescription: string | null;
}

/**
 * Safely decodes URL fragment parameters (`#access_token=...&refresh_token=...`)
 * using URLSearchParams so percent-encoded tokens and error descriptions decode
 * reliably without throwing URIError on malformed sequences.
 */
export function parseAuthHashParams(hash: string): ParsedAuthHashParams {
  const cleaned = (hash || '').replace(/^#/, '');
  if (!cleaned) {
    return {
      accessToken: null,
      refreshToken: null,
      type: null,
      error: null,
      errorDescription: null,
    };
  }

  const params = new URLSearchParams(cleaned);
  return {
    accessToken: params.get('access_token'),
    refreshToken: params.get('refresh_token'),
    type: params.get('type'),
    error: params.get('error'),
    errorDescription: params.get('error_description'),
  };
}
