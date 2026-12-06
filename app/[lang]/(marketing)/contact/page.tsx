import type { Metadata } from "next";
import { ContactForm } from "./contact-form";
import { Eyebrow, card } from "@/components/marketing/ui";
import { getMessages } from "@/lib/i18n/server";
import { site } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  const m = (await getMessages("marketing")).contact;
  return { title: m.metaTitle, description: m.metaDescription };
}

export default async function ContactPage() {
  const m = (await getMessages("marketing")).contact;
  return (
    <section className="pb-24 pt-12 sm:pt-20">
      <div className="mx-auto w-full max-w-3xl px-4 sm:px-6 lg:px-8">
        <Eyebrow className="mk-rise">{m.eyebrow}</Eyebrow>
        <h1 className="mk-rise mt-5 text-[44px] font-semibold leading-[0.95] tracking-[-0.045em] text-ink text-balance sm:text-7xl rtl:leading-[1.05] rtl:tracking-[-0.01em]">
          {m.title}
        </h1>
        <div className={`${card} mk-rise mt-10 p-6 sm:p-8`} style={{ animationDelay: "120ms" }}>
          <ContactForm />
        </div>
        <p className="mt-8 text-sm text-muted">
          {m.preferEmail}{" "}
          <a href={`mailto:${site.supportEmail}`} dir="ltr" className="font-medium text-ink underline underline-offset-4">
            {site.supportEmail}
          </a>
        </p>
      </div>
    </section>
  );
}
