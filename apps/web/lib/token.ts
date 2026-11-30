import type { ConnectionDetails, TokenError, TokenErrorCode } from "./connection-details";

export class TokenRequestError extends Error {
  constructor(
    message: string,
    readonly code: TokenErrorCode,
  ) {
    super(message);
  }
}

/** POST /api/token. Starts a call session on the server; throws TokenRequestError on failure. */
export async function fetchConnectionDetails(personaId: string): Promise<ConnectionDetails> {
  let res: Response;
  try {
    res = await fetch("/api/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ personaId }),
    });
  } catch {
    throw new TokenRequestError("Couldn't reach /api/token. Is `npm run dev` still running?", "failed");
  }
  const body: unknown = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = body as Partial<TokenError>;
    throw new TokenRequestError(err.error ?? `Token request failed (HTTP ${res.status}).`, err.code ?? "failed");
  }
  return body as ConnectionDetails;
}

/**
 * Tells the server a call ended. It only matters if LiveKit never saw the call
 * start (e.g. the connection failed): then it isn't counted. keepalive lets it
 * finish even if the page is closing.
 */
export function notifyCallEnded(sessionId: string): void {
  void fetch("/api/call/end", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionId }),
    keepalive: true,
  }).catch(() => undefined);
}
