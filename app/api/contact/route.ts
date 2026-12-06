import { z } from "zod";
import { clientIp, rateLimit } from "@/app/api/auth/rate-limit";
import { handle, jsonError } from "@/lib/api";
import { getDb, schema } from "@/lib/db";
import { env, features } from "@/lib/env";
import { fmt } from "@/lib/i18n/config";
import { dictionaryFor } from "@/lib/i18n/messages";
import { site } from "@/lib/site";

// Issue messages are error codes; the form translates them (English text is sent along for API clients).
const Body = z.object({
  name: z.string().trim().min(1, "name_required").max(100, "name_too_long"),
  email: z.string().trim().pipe(z.email("email_invalid")),
  message: z.string().trim().min(10, "message_too_short").max(5000, "message_too_long"),
  company: z.string().optional(),
});

type ErrorCode = keyof ReturnType<typeof dictionaryFor>["marketing"]["contact"]["errors"];
const EN_ERRORS: Record<string, string> = dictionaryFor("en").marketing.contact.errors;

function contactError(code: ErrorCode, status: number, extra?: Record<string, unknown>) {
  return jsonError(fmt(EN_ERRORS[code], { email: site.supportEmail }), status, { code, ...extra });
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

async function sendEmail(name: string, email: string, message: string) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env.CONTACT_FROM_EMAIL,
      to: [env.CONTACT_TO_EMAIL],
      reply_to: email,
      subject: `New message from ${name.replace(/[\r\n]+/g, " ")} via ${site.name}`,
      text: `Name: ${name}\nEmail: ${email}\n\n${message}`,
      html: `<p><strong>Name:</strong> ${escapeHtml(name)}<br/><strong>Email:</strong> ${escapeHtml(email)}</p><p style="white-space:pre-wrap">${escapeHtml(message)}</p>`,
    }),
  });
  if (!res.ok) throw new Error(`Resend responded ${res.status}: ${await res.text().catch(() => "")}`);
}

export const POST = handle(async (req: Request) => {
  if (!features.db && !features.email) {
    return contactError("not_configured", 503, { notConfigured: true });
  }

  const limit = rateLimit(`contact:${clientIp(req)}`, 5, 10 * 60_000);
  if (!limit.ok) {
    return contactError("rate_limited", 429, { retryAfter: limit.retryAfter });
  }

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const issue = parsed.error.issues[0]?.message;
    return contactError(issue && issue in EN_ERRORS ? (issue as ErrorCode) : "invalid", 400);
  }
  const { name, email, message, company } = parsed.data;

  // Honeypot filled: pretend success so bots don't retry.
  if (company) return Response.json({ ok: true });

  let stored = false;
  if (features.db) {
    try {
      await getDb().insert(schema.contactMessages).values({ name, email, message });
      stored = true;
    } catch (err) {
      console.error("contact: failed to store message", err);
    }
  }

  let emailed = false;
  if (features.email) {
    try {
      await sendEmail(name, email, message);
      emailed = true;
    } catch (err) {
      console.error("contact: failed to send email", err);
    }
  }

  if (!stored && !emailed) {
    return contactError("send_failed", 502);
  }
  return Response.json({ ok: true });
});
