/** What POST /api/token returns: everything the browser needs to join one LiveKit room. */
export type ConnectionDetails = {
  serverUrl: string;
  roomName: string;
  participantToken: string;
  /** The call_sessions row for this call (ratings link to it). */
  sessionId: string;
  /** Longest this call may last: the user's remaining minutes, capped at 30 min. */
  maxSeconds: number;
};

export type TokenErrorCode = "not_configured" | "not_signed_in" | "limit_reached" | "call_active" | "failed";

export type TokenError = {
  error: string;
  code: TokenErrorCode;
};
