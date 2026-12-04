import type { Metadata } from "next";
import { ContactForm } from "./contact-form";
import { Eyebrow, card } from "@/components/marketing/ui";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: `Contact · ${site.name}`,
  description: "Have an issue or a suggestion? Send the 0dB.studio team a message.",
};

export default function ContactPage() {
  return (
    <section className="pb-24 pt-12 sm:pt-20">
      <div className="mx-auto w-full max-w-3xl px-4 sm:px-6 lg:px-8">
        <Eyebrow className="mk-rise">Contact</Eyebrow>
        <h1 className="mk-rise mt-5 text-[44px] font-semibold leading-[0.95] tracking-[-0.045em] text-ink text-balance sm:text-7xl">
          Have an issue or a suggestion?
        </h1>
        <div className={`${card} mk-rise mt-10 p-6 sm:p-8`} style={{ animationDelay: "120ms" }}>
          <ContactForm />
        </div>
        <p className="mt-8 text-sm text-muted">
          Prefer email?{" "}
          <a href={`mailto:${site.supportEmail}`} className="font-medium text-ink underline underline-offset-4">
            {site.supportEmail}
          </a>
        </p>
      </div>
    </section>
  );
}
