import Link from "next/link";
import { getMessages } from "@/lib/i18n/server";

const eyebrow = "text-[11px] font-semibold uppercase tracking-[0.14em] text-muted rtl:text-xs rtl:tracking-normal";

export async function SetupCard({ redirectUri, dbReady }: { redirectUri: string; dbReady: boolean }) {
  const t = (await getMessages("manager")).setup;
  return (
    <section className="rounded-3xl border border-amber-200 bg-card p-6 shadow-sm">
      <p className={eyebrow}>{t.eyebrow}</p>
      <h2 className="mt-1 text-lg font-semibold tracking-tight text-ink rtl:tracking-normal">{t.title}</h2>
      <p className="mt-2 max-w-2xl text-sm text-muted">{t.body}</p>
      <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
        <div className="rounded-2xl bg-card-3 p-4">
          <dt className={eyebrow}>{t.env}</dt>
          <dd dir="ltr" className="mt-2 space-y-1 text-start font-mono text-xs text-ink rtl:text-end">
            {!dbReady && <p>DATABASE_URL</p>}
            <p>TIKTOK_CLIENT_KEY</p>
            <p>TIKTOK_CLIENT_SECRET</p>
            <p className="text-muted">
              CRON_SECRET <span dir="auto">{t.cronNote}</span>
            </p>
          </dd>
        </div>
        <div className="rounded-2xl bg-card-3 p-4">
          <dt className={eyebrow}>{t.redirect}</dt>
          <dd dir="ltr" className="mt-2 break-all text-start font-mono text-xs text-ink rtl:text-end">
            {redirectUri}
          </dd>
        </div>
        <div className="rounded-2xl bg-card-3 p-4">
          <dt className={eyebrow}>{t.products}</dt>
          <dd className="mt-2 text-xs text-ink">{t.productsValue}</dd>
        </div>
        <div className="rounded-2xl bg-card-3 p-4">
          <dt className={eyebrow}>{t.scopes}</dt>
          <dd dir="ltr" className="mt-2 text-start font-mono text-xs text-ink rtl:text-end">
            user.info.basic, user.info.profile, video.upload
          </dd>
        </div>
      </dl>
      <p className="mt-4 text-xs text-muted">
        {t.createBefore}{" "}
        <a
          href="https://developers.tiktok.com/apps/"
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-link hover:underline"
        >
          developers.tiktok.com
        </a>
        {t.createAfter}
      </p>
    </section>
  );
}

export async function UpsellCard() {
  const t = (await getMessages("manager")).upsell;
  return (
    <section className="flex flex-col gap-4 rounded-3xl border border-line/40 bg-ink p-6 text-white shadow-sm sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/60 rtl:text-xs rtl:tracking-normal">
          {t.eyebrow}
        </p>
        <h2 className="mt-1 text-lg font-semibold tracking-tight rtl:tracking-normal">{t.title}</h2>
        <p className="mt-1 max-w-xl text-sm text-white/70">{t.body}</p>
      </div>
      <Link
        href="/pricing"
        className="inline-flex shrink-0 items-center justify-center rounded-full bg-white px-5 py-2.5 text-sm font-medium text-ink transition hover:bg-card-2"
      >
        {t.cta}
      </Link>
    </section>
  );
}
