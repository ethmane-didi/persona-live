# apps/web: Next.js frontend

The page the user opens. Click **Talk to Lumi**, allow the mic, and you join a LiveKit
room where the agent (`server/agent`) brings Lumi in. It's laid out like a video call:
Lumi large, your camera (optional, off by default) small in the corner. Phase 3 adds her
photoreal face (MuseTalk video from the GPU pod).

- **Stack:** Next.js 16 (App Router), TypeScript (strict), Tailwind 4, `@livekit/components-react`, Supabase (auth + Postgres)
- **Runs locally.** This is the only part of the project that runs on the Mac.

## Run

```bash
cd apps/web
cp .env.local.example .env.local   # then fill in LiveKit + Supabase (see "Accounts and minutes" below)
npm install                        # first time only
npm run dev                        # http://localhost:3000
```

Type check: `npm run typecheck`.

Without the GPU pod you can still join: the page shows **Waiting for Lumi**, and after
15 s a hint that her agent is offline. With the pod running (`server/agent/README.md`)
she joins the room, the status turns **Live**, and her words appear as captions.

Also testable without the pod:

- **Turn camera on:** your self-view appears in the corner. To confirm the agent would
  receive it, open the room in the LiveKit Cloud dashboard (Rooms) and check that your
  participant has a camera track.
- **Demo video:** fills Lumi's tile with a local test pattern so you can check the layout.
  It's drawn in your browser and never sent anywhere. The button disappears once the
  agent publishes real video.

The page tells users truthfully what happens to their data (`lib/disclosure.ts`): camera
and voice go to Lumi's server, and test sessions may be logged (LiveKit agent
observability stores traces and transcripts). Update that text if observability is turned off.

## How it fits together

The page has these screens: **Welcome → Sign in (if signed out) → Device check → In-call → End**. The look
("Lumi, warm light") lives in `app/globals.css`: colour tokens for light and dark mode
(dark follows the system), the sunrise portrait and the glow ring. Fonts are Fraunces and
DM Sans via `next/font` (self-hosted, OFL). With "reduce motion" on, all animation stops.

| File | What it does |
|---|---|
| `app/api/token/route.ts` | `POST /api/token`: signed-in users only. Calls `start_call()` in Postgres (minutes left? no other call running?), then signs a 10-min LiveKit token for a fresh room whose metadata carries `max_seconds` |
| `app/api/livekit/webhook/route.ts` | LiveKit's signed webhook: records when the user joined and left each room. This is what counts minutes. Uses the Supabase secret key |
| `app/api/usage/route.ts` | `GET`: today's minutes for the minutes chip |
| `app/api/call/end/route.ts` | The page reports a call ended; only cancels calls LiveKit never saw start (failed connections) |
| `app/api/feedback/route.ts` | `POST`: saves the rating to the `feedback` table as the signed-in user (RLS checks it) |
| `app/auth/callback/route.ts` | Where the magic link and Google sign-in land: swaps `?code=` for a session, turns `?error=` into a readable message |
| `app/auth/confirm/route.ts` | Not used yet: token-hash sign-in for when custom SMTP allows editing the email templates |
| `proxy.ts` | Refreshes the Supabase session cookie on each request (Next 16's name for middleware) |
| `lib/supabase/` | Supabase clients: server (as the user), browser (sign-in), admin (secret key, webhook only) |
| `components/ui/PersonaPicker.tsx` | Welcome's persona choice: selected one large, the others small beside it (a native radio group) |
| `components/ui/DeviceMenu.tsx` | Mic / camera dropdowns that switch devices live during the call |
| `app/conversations/[id]/page.tsx` | The conversation page. `/conversations/sample` shows made-up data for the design; a real call id shows that call's details (owner only, via RLS) |
| `components/conversation/` | Recording player (laid out like the call), timestamped transcript in sections, and the actions |
| `lib/sample-conversation.ts` | The made-up sample conversation |
| `components/screens/SignIn.tsx` | Email magic link, "Check your email", optional Google button |
| `components/TalkToLumi.tsx` | Moves between the four screens; joins the LiveKit room with the chosen devices and plays Lumi's audio |
| `components/screens/Welcome.tsx` | Portrait, persona switcher, voice preview (disabled until a clip is recorded), required 18+ / AI checkbox, Start |
| `components/screens/DeviceCheck.tsx` | Camera preview, mic level meter, device pickers, speaker chime, headphones tip; fetches the token early so Join is quick |
| `components/screens/InCall.tsx` | Lumi's video (or portrait / demo video) with the glow ring, self-view, captions, controls that fade when idle |
| `components/screens/End.tsx` | Call length, 1–5 rating with optional comment, Talk again / Back to start |
| `components/ui/` | Button, IconButton, Portrait, GlowRing (speaking glow follows Lumi's volume), LevelMeter, icons |
| `components/DemoVideo.tsx` | Local canvas test pattern for Lumi's tile (layout check only) |
| `hooks/` | `useIdle`, `useMicLevel` (Web Audio), `useReducedMotion`, `useFocusOnMount` |
| `lib/personas.ts` | Personas for the switcher (only Lumi). Add `voicePreviewUrl` / `portraitUrl` once we have licensed assets |
| `lib/media.ts` | Mic/camera settings (echo cancellation on) and plain-language device errors |
| `lib/disclosure.ts` | The AI and data disclosures shown on the page |
| `lib/lumi-status.ts` | Turns room connection + agent state into one status: Connecting → Waiting for Lumi → Lumi is getting ready → Live |

The agent joins every new room automatically (LiveKit "automatic dispatch"), so the
token doesn't need to name it.

## Accounts and minutes (Phase 4, Supabase)

Only signed-in users get a LiveKit token, and each user gets **10 minutes a day** (resets
at midnight UTC; change `daily_minutes` per user in the `profiles` table). Minutes are
counted on the server from LiveKit's webhook, never from the browser. A call stops at the
limit three ways: the page leaves (with a countdown in the last 2 minutes), the agent
deletes the room (`server/agent/main.py`, reads `max_seconds` from the room metadata),
and anything over is still billed from LiveKit's times. If a webhook never arrives, the
call counts as its whole allowance, so nobody gets free minutes. One call at a time.

### 1. Supabase project (free tier, no CLI or Docker)

1. [supabase.com](https://supabase.com) → **New project**. Pick an EU region (Frankfurt or
   Stockholm) and save the database password somewhere safe.
2. **SQL Editor → New query**: paste all of [`supabase/schema.sql`](../../supabase/schema.sql)
   and click **Run**. It creates `profiles`, `call_sessions`, `feedback`, the functions,
   and Row Level Security on every table. Safe to run again after changes.
3. **Authentication → URL Configuration**:
   - Site URL: `http://localhost:3000`
   - Redirect URLs: add `http://localhost:3000/**`
4. **Email templates: leave them as they are.** Supabase only lets you edit them once
   custom SMTP is set up, so the default `{{ .ConfirmationURL }}` link is used. It verifies
   the link on Supabase's side, then sends you to `/auth/callback?code=…`, where the app
   swaps the code for a session (the PKCE flow).
   - **Open the link in the same browser you asked for it from.** The swap needs a cookie
     that browser saved when it asked for the link. Opening it elsewhere (another browser,
     your phone's mail app) shows "That link was opened in a different browser…".
   - Expired or already-used links show "That sign-in link has expired…". Links work
     once and expire after an hour.
   - **Later, with custom SMTP:** edit the **Magic Link** and **Confirm signup** templates
     to link to `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`, then
     change `emailRedirectTo` in `components/screens/SignIn.tsx` to `/auth/confirm`. That
     route (already written) verifies the token hash, so links then work in any browser.
5. **Project Settings → API Keys**: copy the project URL, the **publishable** key
   (`sb_publishable_…`) and a **secret** key (`sb_secret_…`) into `.env.local`.
6. Email limits: Supabase's built-in sender only sends a few emails per hour, which is
   fine for testing. Before real users, add your own SMTP (Authentication → Emails → SMTP
   Settings, e.g. Resend's free tier). That also unlocks the template edit in step 4.

### 2. LiveKit webhook (needs a public URL)

LiveKit Cloud can't reach `localhost`, so in dev run a tunnel next to `npm run dev`:

```bash
brew install cloudflared                          # once; a single small binary
cloudflared tunnel --url http://localhost:3000    # prints https://<random>.trycloudflare.com
```

Then **LiveKit Cloud → Settings → Webhooks → Create**: URL
`https://<random>.trycloudflare.com/api/livekit/webhook`, signing key = the same API key
as in `.env.local`. The quick-tunnel URL changes every time you start cloudflared, so update
the webhook then. You'll see `[livekit webhook] participant_joined …` lines in the
`npm run dev` terminal when it works.

### 3. Google sign-in (optional)

1. Google Cloud Console → APIs & Services → **Credentials → Create OAuth client ID**
   (Web application). Authorized redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`.
2. Supabase → **Authentication → Sign In / Providers → Google**: enable, paste the client
   ID and secret.
3. Set `NEXT_PUBLIC_AUTH_GOOGLE=true` in `.env.local` and restart `npm run dev`.

### Testing without the GPU

- **Sign-in:** Start conversation → sign-in screen → email link → back on the page signed in.
- **Token protection:** signed out, `curl -X POST localhost:3000/api/token` returns 401.
- **Cap:** Table Editor → `profiles` → set your `daily_minutes` to 1. Join a call (Lumi
  doesn't need to come); the countdown shows right away (under 2 minutes left), and at 0
  the call ends with "You reached the time limit". Start is then blocked until the reset.
- **Webhooks:** `call_sessions` rows get `joined_at`, `ended_at` and `duration_seconds`.
- **Ratings:** rows appear in `feedback`.
- **RLS:** the end of `supabase/schema.sql` has queries to run as a test user.

What's stored: the user's email (Supabase Auth), their call times and ratings. The page
says so (`lib/disclosure.ts`).

## Personas, in-call layout and conversation pages

- **Personas:** `lib/personas.ts` has Lumi and **Kai**, a placeholder (`available: false`).
  Kai can be selected and previewed, but Start says "coming soon", and `/api/token` only
  accepts personas that are available.
- **In-call:** on desktop the controls sit in a side panel (Mute + mic dropdown, Camera +
  camera dropdown, captions, End conversation, time left). On mobile there's a bottom bar,
  and **⋯** opens a sheet with the device dropdowns. An "AI persona · not a real person"
  chip stays on the video for the whole call.
- **Conversation page:** the End screen links to `/conversations/<call id>`. Until
  recordings exist it shows the call's persona, date and length, and says nothing was
  recorded. To see the full design (player, transcript, sections), open
  `/conversations/sample`. Download and Delete stay disabled until recordings exist.
- **Links:** `/?persona=kai` preselects a persona; adding `&start=1` jumps to the device
  check (if you're signed in and already ticked 18+). `/?signin=1` opens sign-in.
- **Sign-up banner:** shown to signed-out visitors on Welcome and the sample conversation.

The next step (recording with consent, transcripts, auto-titles, download, delete) is
planned in [`docs/RECORDINGS-PLAN.md`](../../docs/RECORDINGS-PLAN.md).
