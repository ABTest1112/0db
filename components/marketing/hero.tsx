import Link from "next/link";
import type { CSSProperties } from "react";
import { DropZone } from "@/components/marketing/drop-zone";
import { HeroBatchStrip, HeroBatchWindow } from "@/components/marketing/hero-batch";
import { Equalizer } from "@/components/marketing/icons";
import { Container } from "@/components/marketing/ui";
import { site } from "@/lib/site";

const d = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

export function Hero() {
  return (
    <section className="pb-20 pt-8 sm:pt-12 lg:pb-28 lg:pt-16">
      <Container>
        <div className="lg:grid lg:grid-cols-[auto_minmax(0,1fr)] lg:items-center lg:gap-12 xl:gap-16">
          <div className="min-w-0">
            <h1 className="text-[15.2vw] font-semibold leading-[0.86] tracking-[-0.045em] text-ink lg:whitespace-nowrap lg:text-[clamp(64px,8.6vw,124px)]">
              <span className="mk-rise block" style={d(0)}>
                Make Music.
              </span>
              <span className="mk-rise block" style={d(130)}>
                Not Content.
              </span>
            </h1>
            <p
              className="mk-rise mt-7 max-w-[30rem] text-lg leading-snug text-muted sm:text-xl"
              style={d(260)}
            >
              Drop a track and 0dB.studio builds a batch of captioned videos from it, playing side by side, so you can
              pick the ones worth posting.
            </p>
            <div className="mk-rise mt-8 max-w-[30rem]" style={d(380)}>
              <DropZone id="start" />
            </div>
            <div className="mk-rise mt-5 max-w-[30rem] space-y-2.5 text-center text-sm text-muted lg:text-left" style={d(480)}>
              <p>
                Already have an account?{" "}
                <Link href="/auth/login?redirect=%2F" className="font-medium text-ink underline-offset-4 hover:underline">
                  Sign in
                </Link>
              </p>
              <p className="inline-flex items-center gap-2">
                <Equalizer />
                <span>
                  Join <strong className="font-semibold text-ink">{site.artistCount.toLocaleString("en-US")}</strong>{" "}
                  artists on 0dB.studio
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
      </Container>
    </section>
  );
}
