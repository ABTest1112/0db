import Link from "next/link";
import { BrowserWindow } from "@/components/marketing/browser-window";
import { CheckIcon, InboxIcon, VerifiedIcon } from "@/components/marketing/icons";
import { Reveal } from "@/components/marketing/reveal";
import { Container, Eyebrow, SectionTitle, pillLight } from "@/components/marketing/ui";
import type { Dictionary } from "@/lib/i18n/messages";
import { getMessages } from "@/lib/i18n/server";

type Mock = Dictionary["marketing"]["manager"]["mock"];

const accounts = [
  {
    initials: "YM",
    handle: "@yourmain",
    avatar: "from-[#ff4d3d] to-[#ff2bd6]",
    status: { key: "live", dot: "bg-green-500 mk-pulse", tone: "text-green-800 bg-green-50 border-green-200" },
    next: "nextMain",
  },
  {
    initials: "YC",
    handle: "@yourclips",
    avatar: "from-[#4dd6ff] to-[#9d8cff]",
    status: { key: "drafts", dot: "bg-amber-500", tone: "text-amber-900 bg-amber-50 border-amber-200" },
    next: "nextClips",
  },
] as const;

const TODAY = 3;
const days: { state: "posted" | "inbox" | "empty"; thumb?: string }[] = [
  { state: "posted", thumb: "from-[#1c2a4a] to-[#e0533d]" },
  { state: "posted", thumb: "from-[#4b0f5a] to-[#ff2bd6]" },
  { state: "posted", thumb: "from-[#0d3b55] to-[#57c7e3]" },
  { state: "inbox" },
  { state: "empty" },
  { state: "empty" },
  { state: "empty" },
];

function ManagerFigure({ m, label }: { m: Mock; label: string }) {
  return (
    <figure aria-label={label} className="relative pb-10">
      <BrowserWindow url="0db.studio/manager">
        <div className="space-y-6 p-4 sm:p-6" aria-hidden>
          <div className="flex items-center justify-between">
            <p className="text-xl font-semibold tracking-[-0.03em] text-ink rtl:tracking-normal">{m.title}</p>
            <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted rtl:tracking-normal">
              {m.accounts}
            </span>
          </div>

          <div className="space-y-2">
            {accounts.map((a) => (
              <div key={a.handle} className="flex items-center gap-3 rounded-2xl border border-line/30 bg-card-3 p-3">
                <span
                  className={`grid size-10 shrink-0 place-items-center rounded-full bg-linear-to-br ${a.avatar} text-xs font-bold text-white`}
                >
                  {a.initials}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1 text-sm font-semibold text-ink">
                    <span dir="ltr">{a.handle}</span>
                    <VerifiedIcon className="size-3.5 text-[#20bfe0]" />
                  </p>
                  <span
                    className={`mt-1 inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${a.status.tone}`}
                  >
                    <span className={`size-1.5 rounded-full ${a.status.dot}`} />
                    {m[a.status.key]}
                  </span>
                </div>
                <div className="text-end">
                  <p className="text-[11px] text-muted">{m.nextPost}</p>
                  <p className="text-sm font-medium text-ink">{m[a.next]}</p>
                </div>
              </div>
            ))}
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-ink">{m.thisWeek}</p>
              <div className="flex items-center gap-3 text-[11px] text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-[3px] bg-ink" /> {m.posted}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-[3px] border border-ink" /> {m.inInbox}
                </span>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-7 gap-1.5 sm:gap-2">
              {days.map((d, i) => {
                const today = i === TODAY;
                return (
                  <div key={i} className="text-center">
                    <p
                      className={`mb-1.5 truncate text-[10px] font-medium sm:text-[11px] ${today ? "text-ink" : "text-muted"}`}
                    >
                      {m.days[i]}
                    </p>
                    {d.state === "posted" && (
                      <div
                        className={`relative grid aspect-[9/16] place-items-center overflow-hidden rounded-lg bg-linear-to-b ${d.thumb}`}
                      >
                        <span className="grid size-5 place-items-center rounded-full bg-white/95 text-ink shadow sm:size-6">
                          <CheckIcon className="size-3 sm:size-3.5" />
                        </span>
                      </div>
                    )}
                    {d.state === "inbox" && (
                      <div className="grid aspect-[9/16] place-items-center rounded-lg border-[1.5px] border-ink bg-card">
                        <InboxIcon className="size-4 text-ink sm:size-5" />
                      </div>
                    )}
                    {d.state === "empty" && (
                      <div className="aspect-[9/16] rounded-lg border border-dashed border-line/70" />
                    )}
                    <p className="mt-1.5 text-[10px] tabular-nums text-muted sm:text-[11px]">18:00</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </BrowserWindow>

      <div className="absolute inset-x-4 bottom-0 flex justify-center sm:inset-x-10" aria-hidden>
        <div className="mk-toast flex w-full max-w-sm items-center gap-3 rounded-2xl bg-ink p-3 pe-4 text-white shadow-[0_20px_40px_-16px_rgba(0,0,0,0.5)]">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/10">
            <InboxIcon className="size-4.5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{m.toastTitle}</p>
            <p className="truncate text-xs text-white/60">{m.toastBody}</p>
          </div>
        </div>
      </div>
    </figure>
  );
}

export async function ManagerSection() {
  const m = (await getMessages("marketing")).manager;
  return (
    <section className="py-20 sm:py-28" aria-labelledby="manager-title">
      <Container>
        <div className="grid items-center gap-14 lg:grid-cols-2 lg:gap-16">
          <Reveal>
            <Eyebrow>{m.eyebrow}</Eyebrow>
            <SectionTitle id="manager-title" className="max-w-[13ch]">
              {m.title}
            </SectionTitle>
            <p className="mt-6 max-w-md text-lg leading-snug text-muted">{m.body}</p>
            <ul className="mt-7 space-y-3">
              {m.bullets.map((item) => (
                <li key={item} className="flex items-center gap-3 text-[15px] font-medium text-ink">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-ink text-white">
                    <CheckIcon className="size-3.5" />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link href="/manager" className={pillLight}>
                {m.cta}
              </Link>
              <span className="text-sm text-muted">{m.soon}</span>
            </div>
          </Reveal>
          <Reveal delay={120}>
            <ManagerFigure m={m.mock} label={m.figureLabel} />
          </Reveal>
        </div>
      </Container>
    </section>
  );
}
