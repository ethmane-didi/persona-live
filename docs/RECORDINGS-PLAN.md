# Plan: saved conversations (recording, transcript, title, download, delete)

*Status: planned, not built. Builds on Phase 4 (Supabase auth, `call_sessions`, RLS).*
*The conversation page UI already exists (`/conversations/[id]`, sample at `/conversations/sample`).*

## 1. Consent before the call (GDPR)

- A **"Save this conversation?"** screen between the device check and the call, asked
  **every call**. Two equal buttons, **Don't save** and **Save it**. Nothing pre-selected;
  the call works either way.
- The screen says, in plain words: what's kept (video and audio of both of you, plus the
  transcript), why (so you can rewatch and download it), how long (auto-deleted after
  **30 days**), and that you can delete it any time.
- Stored on the call: `recording_consent`, `consented_at`, `consent_version` (the exact
  wording shown).
- In a saved call: a visible "● Saving" chip and a **Stop saving** button (stops the
  recording and deletes what was saved so far).
- Before launch: privacy policy, data processing agreements with Supabase and LiveKit,
  EU regions, and a legal review.

## 2. Recording: LiveKit Egress

- Room-composite egress (one MP4 in the call's layout), added by `/api/token` as
  automatic egress in the room configuration, **only when the user said yes**.
- Upload to a private Supabase Storage bucket `recordings` via its S3-compatible endpoint,
  path `<user_id>/<session_id>.mp4`.
- The webhook's `egress_ended` event writes a `recordings` row (path, size, length).
- Check first: Supabase free tier is 1 GB of storage; check LiveKit Cloud's egress minutes
  on the current plan.

## 3. Transcript

- PersonaPlex gives the persona's text with timing, but doesn't transcribe the user.
- In saved calls, the agent writes both audio streams to the pod's disk. After the call:
  **faster-whisper** (MIT code, MIT Whisper weights) transcribes the user, merges with the
  persona's timed text, uploads the transcript JSON, and deletes the audio files.
- After the call, not live, so the GPU stays free for PersonaPlex and MuseTalk.

## 4. Auto-title and sections

- A small open LLM on the pod turns the transcript into `{title, sections: [{title, start}]}`.
- Candidate: **Qwen3-4B-Instruct**, if its Apache-2.0 license is confirmed when we add it.
  Not Qwen2.5-3B (research-only license).

## 5. Download and delete

- **Download:** short-lived signed URL for the MP4, plus the transcript as `.txt`
  (also covers GDPR data portability).
- **Delete:** `delete_conversation()` + a server route: removes the storage file,
  transcript and title, and sets `deleted_at`. Only the call length stays, because
  the minutes count needs it.
- **Retention:** a scheduled job (Supabase cron or a Next route) deletes recordings after
  30 days. Storage files must be deleted through the Storage API, not SQL.

## 6. Schema changes

- `call_sessions`: `recording_consent`, `consented_at`, `consent_version`, `title`, `deleted_at`.
- New `recordings` and `transcripts` tables. RLS: read own; only the server writes.

## Later: guest mode

Supabase anonymous sign-ins with a small cap (signing up later keeps the same user, so
conversations carry over). Needs a CAPTCHA (Cloudflare Turnstile) and a global
guest-minutes budget before going public, because clearing cookies creates a new guest.
