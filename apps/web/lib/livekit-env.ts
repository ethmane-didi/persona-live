const REQUIRED = ["LIVEKIT_URL", "LIVEKIT_API_KEY", "LIVEKIT_API_SECRET"] as const;

export type LivekitEnv = { url: string; apiKey: string; apiSecret: string };

/** Server-only LiveKit settings from apps/web/.env.local. */
export function livekitEnv(): LivekitEnv | { missing: string[] } {
  const missing = REQUIRED.filter((name) => {
    const value = process.env[name];
    return !value || value.includes("your-");
  });
  if (missing.length > 0) return { missing };
  return {
    url: process.env.LIVEKIT_URL as string,
    apiKey: process.env.LIVEKIT_API_KEY as string,
    apiSecret: process.env.LIVEKIT_API_SECRET as string,
  };
}

export function livekitNotConfigured(missing: string[]): string {
  return `LiveKit isn't configured. Set ${missing.join(", ")} in apps/web/.env.local (see .env.local.example), then restart npm run dev.`;
}
