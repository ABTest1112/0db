import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { clientIp, rateLimit } from "@/app/api/auth/rate-limit";
import { handle, jsonError } from "@/lib/api";
import { createSession } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { features } from "@/lib/env";

const Body = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(1).max(128),
});

const INVALID = "Invalid email or password";

// Compared against when the account doesn't exist, so response timing doesn't reveal which emails are registered.
let dummyHash: Promise<string> | null = null;
const getDummyHash = () => (dummyHash ??= bcrypt.hash("0db-dummy-password-for-timing", 12));

export const POST = handle(async (req: Request) => {
  if (!features.db) return jsonError("Database not configured. Set DATABASE_URL.", 503);

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(INVALID, 400);
  const { email, password } = parsed.data;

  const limit = rateLimit(`login:${clientIp(req)}:${email}`, 10, 10 * 60_000);
  if (!limit.ok) {
    return jsonError("Too many sign-in attempts. Try again in a few minutes.", 429, {
      retryAfter: limit.retryAfter,
    });
  }

  const [user] = await getDb()
    .select({ id: schema.users.id, passwordHash: schema.users.passwordHash })
    .from(schema.users)
    .where(eq(schema.users.email, email))
    .limit(1);

  const valid = await bcrypt.compare(password, user?.passwordHash ?? (await getDummyHash()));
  if (!user?.passwordHash || !valid) return jsonError(INVALID, 401);

  await createSession(user.id);
  return Response.json({ ok: true });
});
