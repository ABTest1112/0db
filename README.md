# 0dB.studio clone

Drop a song and get a batch of captioned, beat-cut vertical videos. You can edit any of them and export MP4s. Manager can then send one a day to each connected TikTok account's inbox.

Built with Next.js 16 (App Router, Cache Components), Tailwind v4, Drizzle + Postgres, Vercel Blob, Polar, Whisper, Pexels and the TikTok Content Posting API.

## Run locally (no accounts or keys needed)

```bash
npm install
npm run dev
```

Everything works out of the box with free, open-source fallbacks:
- **Database**: an embedded Postgres (PGlite) stored in `./.data/pglite`. Tables are created automatically.
- **File storage**: songs, clips, fonts and exports are saved to `./.data/uploads`.
- **Lyric transcription**: Whisper runs in the browser (transformers.js, about an 80 MB one-time model download).
- **Billing**: free demo mode, where picking a plan applies it instantly.

## Deploy to Vercel (free tiers)

1. Push this repo to GitHub and import it in Vercel (Hobby plan is free).
2. **Database**, pick one:
   - **Neon**: Vercel → **Storage** → **Neon** (free tier). This sets `DATABASE_URL` automatically.
   - **Supabase**: create a free project, then go to **Connect** → **Transaction pooler** and copy the URI (port 6543) into `DATABASE_URL`.

   Tables are created automatically from `./drizzle` when the server starts.
3. **File storage**: Vercel → **Storage** → **Blob** (free on Hobby). This sets `BLOB_READ_WRITE_TOKEN`.
4. **Environment variables** (Settings → Environment Variables):
   - `AUTH_SECRET`: generate it with `openssl rand -base64 32`.
   - `NEXT_PUBLIC_APP_URL`: your production URL, e.g. `https://yourapp.vercel.app`.
   - `CRON_SECRET`: any random string. The Manager cron refuses to run without it.
5. Redeploy.

## Optional keys

Each key upgrades one feature. Without it, the free fallback below is used.

| Feature | Free fallback (no key) | Env vars to upgrade | Cost |
|---|---|---|---|
| Lyric transcription | Whisper in the browser | `GROQ_API_KEY` (server-side, faster), or `OPENAI_API_KEY` | Groq: free tier. OpenAI: paid |
| Stock footage | 6 built-in procedural collections + your own clips | `PEXELS_API_KEY` | Free |
| Subscriptions (Artist $10, Pro $25, 7-day trial) | Demo billing, no charge | `POLAR_ACCESS_TOKEN`, `POLAR_WEBHOOK_SECRET`, `POLAR_SERVER`, `POLAR_PRODUCT_*` (4) | No monthly fee, Polar takes a % per sale |
| TikTok Manager | UI in demo state | `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET` | Free developer account |
| Contact form email | Messages saved to the database | `RESEND_API_KEY`, `CONTACT_TO_EMAIL`, `CONTACT_FROM_EMAIL` | Free up to 3,000/month |
| Branding | — | `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_OPERATOR_LINE`, `NEXT_PUBLIC_APP_STORE_URL` | — |

Demo billing turns off automatically once `POLAR_ACCESS_TOKEN` is set. Set `DEMO_BILLING=false` to disable it without Polar.

### Polar
- **Token**: Settings → Developers → New token, with scopes `checkouts:write`, `customer_sessions:write`, `subscriptions:read` and `subscriptions:write`.
- **Products**: create 4 recurring products: Artist $10/mo, Artist $96/yr, Pro $25/mo and Pro $240/yr. Copy their IDs into `POLAR_PRODUCT_ARTIST_MONTHLY`, `POLAR_PRODUCT_ARTIST_ANNUAL`, `POLAR_PRODUCT_PRO_MONTHLY` and `POLAR_PRODUCT_PRO_ANNUAL`.
- **Webhook**: point it at `${NEXT_PUBLIC_APP_URL}/api/webhooks/polar`. Subscribe to all `subscription.*` events, plus `checkout.updated` and `order.paid`. Copy the secret into `POLAR_WEBHOOK_SECRET`.

### TikTok
- Create a **Web** app and add the **Login Kit** and **Content Posting API** products.
- Scopes: `user.info.basic`, `user.info.profile` and `video.upload`.
- Redirect URI: `${NEXT_PUBLIC_APP_URL}/api/tiktok/callback`. It must be https.
- Until the app passes review, only the sandbox target users you add can connect.
- Optional flags: `TIKTOK_USE_PULL_FROM_URL=true` (requires verifying your Blob domain in TikTok), `TIKTOK_USE_PKCE=true` and `MANAGER_CRON_HOURLY=true`.

### Cron
[vercel.json](vercel.json) runs `/api/cron/manager` once a day at 12:00 UTC, which is the Hobby plan limit. On Vercel Pro, change the schedule to `0 * * * *` and set `MANAGER_CRON_HOURLY=true`.

## Browser support
Fast MP4 export uses WebCodecs (H.264 + AAC) and works best in Chrome or Edge on desktop. Other browsers fall back to real-time MediaRecorder.

## Structure
- `app/(marketing)`: landing page, pricing, about, contact and legal pages.
- `app/auth`, `app/api/auth`: email and password auth with JWT cookie sessions.
- `app/studio`, `app/batch`, `app/editor`, `app/fonts`, `lib/studio`: the studio. It covers beat detection, the batch generator, the canvas renderer, MP4 export and the glyph font designer.
- `app/manager`, `lib/tiktok`, `lib/manager`, `app/api/cron`: TikTok scheduling and inbox delivery.
- `lib/billing`, `app/api/billing`, `app/api/webhooks/polar`, `app/account`: Polar billing.
- `lib/db/schema.ts`: the database schema.
