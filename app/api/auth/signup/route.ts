import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { clientIp, rateLimit } from "@/app/api/auth/rate-limit";
import { handle, jsonError } from "@/lib/api";
import { createSession } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { features } from "@/lib/env";

const Body = z.object({
  name: z
    .string()
    .trim()
    .max(100, "Name must be 100 characters or fewer")
    .optional()
    .transform((v) => v || null),
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address")),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password must be 128 characters or fewer"),
});

function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  return e?.code === "23505" || e?.cause?.code === "23505";
}

export const POST = handle(async (req: Request) => {
  if (!features.db) return jsonError("Database not configured. Set DATABASE_URL.", 503);

  const limit = rateLimit(`signup:${clientIp(req)}`, 10, 60 * 60_000);
  if (!limit.ok) return jsonError("Too many sign-up attempts. Try again later.", 429, { retryAfter: limit.retryAfter });

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(parsed.error.issues[0]?.message ?? "Invalid request", 400);
  const { name, email, password } = parsed.data;

  const db = getDb();
  const [existing] = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(eq(schema.users.email, email))
    .limit(1);
  if (existing) return jsonError("An account with this email already exists. Sign in instead.", 409);

  const passwordHash = await bcrypt.hash(password, 12);
  let userId: string;
  try {
    const [created] = await db
      .insert(schema.users)
      .values({ email, name, passwordHash })
      .returning({ id: schema.users.id });
    userId = created.id;
  } catch (err) {
    if (isUniqueViolation(err)) return jsonError("An account with this email already exists. Sign in instead.", 409);
    throw err;
  }

  await createSession(userId);
  return Response.json({ ok: true });
});
