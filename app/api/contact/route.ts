import { z } from "zod";
import { clientIp, rateLimit } from "@/app/api/auth/rate-limit";
import { handle, jsonError } from "@/lib/api";
import { getDb, schema } from "@/lib/db";
import { env, features } from "@/lib/env";
import { site } from "@/lib/site";

const Body = z.object({
  name: z.string().trim().min(1, "Please enter your name").max(100, "Name must be 100 characters or fewer"),
  email: z.string().trim().pipe(z.email("Enter a valid email address")),
  message: z
    .string()
    .trim()
    .min(10, "Message must be at least 10 characters")
    .max(5000, "Message must be 5000 characters or fewer"),
  company: z.string().optional(),
});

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
    return jsonError(
      `The contact form isn't set up yet. Please email us directly at ${site.supportEmail}.`,
      503,
      { notConfigured: true },
    );
  }

  const limit = rateLimit(`contact:${clientIp(req)}`, 5, 10 * 60_000);
  if (!limit.ok) {
    return jsonError("You've sent a few messages already. Please try again in a few minutes.", 429, {
      retryAfter: limit.retryAfter,
    });
  }

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(parsed.error.issues[0]?.message ?? "Invalid request", 400);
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
    return jsonError(`We couldn't send your message. Please email us at ${site.supportEmail}.`, 502);
  }
  return Response.json({ ok: true });
});
