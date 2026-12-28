import Link from "next/link";
import type { CSSProperties } from "react";
import { HeroStage } from "@/components/home-flow/hero-stage";
import { DropZone } from "@/components/marketing/drop-zone";
import { HeroBatchStrip, HeroBatchWindow } from "@/components/marketing/hero-batch";
import { Equalizer } from "@/components/marketing/icons";
import { Container } from "@/components/marketing/ui";
import { getLocale, getMessages } from "@/lib/i18n/server";
import { site } from "@/lib/site";

const d = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

export async function Hero() {
  const [m, locale] = await Promise.all([getMessages("setup"), getLocale()]);
  const h = m.hero;
  return (
    <section className="pb-20 pt-8 sm:pt-12 lg:pb-28 lg:pt-16">
      <Container>
        <HeroStage>
          <div className="lg:grid lg:grid-cols-[auto_minmax(0,1fr)] lg:items-center lg:gap-12 xl:gap-16">
            <div className="min-w-0">
              <h1 className="text-[15.2vw] font-semibold leading-[0.86] tracking-[-0.045em] text-ink lg:whitespace-nowrap lg:text-[clamp(64px,8.6vw,124px)] rtl:leading-[0.95] rtl:tracking-[-0.02em]">
                <span className="mk-rise block" style={d(0)}>
                  {h.line1}
                </span>
                <span className="mk-rise block" style={d(130)}>
                  {h.line2}
                </span>
              </h1>
              <p className="mk-rise mt-7 max-w-[30rem] text-lg leading-snug text-muted sm:text-xl" style={d(260)}>
                {h.lead}
              </p>
              <div className="mk-rise mt-8 max-w-[30rem]" style={d(380)}>
                <DropZone id="start" />
              </div>
              <div className="mk-rise mt-5 max-w-[30rem] space-y-2.5 text-center text-sm text-muted lg:text-start" style={d(480)}>
                <p>
                  {h.haveAccount}{" "}
                  <Link href="/auth/login?redirect=%2F" className="font-medium text-ink underline-offset-4 hover:underline">
                    {h.signIn}
                  </Link>
                </p>
                <p className="inline-flex items-center gap-2">
                  <Equalizer />
                  <span>
                    {h.joinBefore} <strong className="font-semibold text-ink">{site.artistCount.toLocaleString(locale === "he" ? "he-IL" : "en-US")}</strong>{" "}
                    {h.joinAfter}
                  </span>
                </p>
              </div>
            </div>

            <div className="mk-rise mt-12 hidden min-w-0 lg:mt-0 lg:block" style={d(300)}>
              <HeroBatchWindow />
            </div>
          </div>

          <div className="mk-rise mt-12 lg:hidden" style={d(560)}>
            <HeroBatchStrip />
          </div>
        </HeroStage>
      </Container>
    </section>
  );
}
