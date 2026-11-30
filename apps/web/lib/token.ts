import type { ConnectionDetails, TokenError } from "./connection-details";

/** LiveKit tokens live 15 min (app/api/token); refetch after 10 so joining never uses a stale one. */
export const TOKEN_FRESH_MS = 10 * 60 * 1000;

/** POST /api/token. Throws an Error with a readable message on failure. */
export async function fetchConnectionDetails(signal?: AbortSignal): Promise<ConnectionDetails> {
  let res: Response;
  try {
    res = await fetch("/api/token", { method: "POST", signal });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new Error("Couldn't reach /api/token. Is `npm run dev` still running?");
  }
  const body: unknown = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((body as Partial<TokenError>).error ?? `Token request failed (HTTP ${res.status}).`);
  }
  return body as ConnectionDetails;
}
