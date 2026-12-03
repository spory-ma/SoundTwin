# SoundTwin — Find Your Audio Twin & Audio Cousins

An unofficial, fan-made web app to help listeners connect with their Wrapped **Audio Twin** (exact 1-of-1 blind match) and discover instant **Audio Cousins** with overlapping artists and tracks.

## Features
- **Screenshot Auto-Fill:** Upload your Audio Twin Wrapped screenshot → client-side compressed → parsed in memory via **Gemini 3.5 Flash-Lite** (`@google/genai`) and immediately discarded (never stored). Manual entry fallback included.
- **Blind Mutual Exact Twin Matching:** Fuzzy-normalized two-way matching across country, zodiac sign, join year, age (±1), and shared artists, with mutual confirmation before stamping *Verified Audio Twin*.
- **Instant Audio Cousins:** Ranked Top 10 overlapping listeners already on the platform so every visitor gets Day-1 value.
- **Progressive 6-Digit Email OTP Auth:** Preview matches first, then sign in with a 6-digit email code (works inside TikTok/Instagram in-app browsers where Google OAuth is often blocked).
- **Lightweight Chat + Track Icebreakers:** Real-time chat with "Send a Track / Playlist" cards and opt-in mutual handle reveal.
- **9:16 Viral Story Card Generator:** Client-side Canvas PNG export ("Looking for my Audio Twin...") ready for TikTok, IG Stories, or X.

## Quick Deploy (Vercel + Supabase)
1. Copy `twinfreq/` to a local folder (outside Google Drive if on Windows) or push straight to GitHub.
2. Create a free [Supabase](https://supabase.com) project and run [`supabase/schema.sql`](./supabase/schema.sql) in the SQL Editor.
3. In Supabase → Authentication → Email, enable **Email OTP** (6-digit code).
4. Copy `.env.example` to `.env.local` and fill in:
   - `GEMINI_API_KEY` (from Google AI Studio)
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
5. Run locally (`npm install && npm run dev`) or deploy to Vercel.

> **Demo Mode:** If Supabase / Gemini keys are not set yet, SoundTwin automatically runs in interactive Demo Mode with sample Audio Cousins, simulated screenshot parsing, local chat, and real 9:16 PNG share card downloads.
