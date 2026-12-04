import Link from "next/link";

const eyebrow = "text-[11px] font-semibold uppercase tracking-[0.14em] text-muted";

export function SetupCard({ redirectUri, dbReady }: { redirectUri: string; dbReady: boolean }) {
  return (
    <section className="rounded-3xl border border-amber-200 bg-card p-6 shadow-sm">
      <p className={eyebrow}>Setup needed</p>
      <h2 className="mt-1 text-lg font-semibold tracking-tight text-ink">Connect the TikTok app to turn Manager on</h2>
      <p className="mt-2 max-w-2xl text-sm text-muted">
        Manager uses TikTok Login Kit and the Content Posting API (Upload). Until these are configured the page below is a
        preview.
      </p>
      <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
        <div className="rounded-2xl bg-card-3 p-4">
          <dt className={eyebrow}>Environment variables</dt>
          <dd className="mt-2 space-y-1 font-mono text-xs text-ink">
            {!dbReady && <p>DATABASE_URL</p>}
            <p>TIKTOK_CLIENT_KEY</p>
            <p>TIKTOK_CLIENT_SECRET</p>
            <p className="text-muted">CRON_SECRET (protects /api/cron/manager)</p>
          </dd>
        </div>
        <div className="rounded-2xl bg-card-3 p-4">
          <dt className={eyebrow}>Redirect URI to register</dt>
          <dd className="mt-2 break-all font-mono text-xs text-ink">{redirectUri}</dd>
        </div>
        <div className="rounded-2xl bg-card-3 p-4">
          <dt className={eyebrow}>Products</dt>
          <dd className="mt-2 text-xs text-ink">Login Kit (Web) · Content Posting API (Upload / inbox drafts)</dd>
        </div>
        <div className="rounded-2xl bg-card-3 p-4">
          <dt className={eyebrow}>Scopes</dt>
          <dd className="mt-2 font-mono text-xs text-ink">user.info.basic, user.info.profile, video.upload</dd>
        </div>
      </dl>
      <p className="mt-4 text-xs text-muted">
        Create the app at{" "}
        <a
          href="https://developers.tiktok.com/apps/"
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-link hover:underline"
        >
          developers.tiktok.com
        </a>
        . Until TikTok approves the app, only sandbox target users can connect.
      </p>
    </section>
  );
}

export function UpsellCard() {
  return (
    <section className="flex flex-col gap-4 rounded-3xl border border-line/40 bg-ink p-6 text-white shadow-sm sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/60">Artist &amp; Pro</p>
        <h2 className="mt-1 text-lg font-semibold tracking-tight">Manager is part of the paid plans</h2>
        <p className="mt-1 max-w-xl text-sm text-white/70">
          Artist links 2 TikTok accounts, Pro links 6. Schedule a week of videos and get one in each inbox every day.
        </p>
      </div>
      <Link
        href="/pricing"
        className="inline-flex shrink-0 items-center justify-center rounded-full bg-white px-5 py-2.5 text-sm font-medium text-ink transition hover:bg-card-2"
      >
        See plans
      </Link>
    </section>
  );
}
