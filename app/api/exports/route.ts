import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { getExportUsage } from "@/lib/usage";
import { getPlan } from "@/lib/plans";
import { HttpError, notFound, ownedVideo, requireDb, route } from "@/lib/studio/server/common";

export const GET = route(async () => {
  requireDb();
  const user = await requireUser();
  return NextResponse.json({ usage: await getExportUsage(user), plan: getPlan(user.plan).id });
});

const bodySchema = z.object({ videoId: z.string().uuid().optional() });

// Reserve one export against the monthly quota before the browser encodes the MP4.
export const POST = route(async (req: Request) => {
  requireDb();
  const user = await requireUser();
  const { videoId } = bodySchema.parse(await req.json().catch(() => ({})));
  if (videoId && !(await ownedVideo(user.id, videoId))) throw notFound();
  const usage = await getExportUsage(user);
  if (usage.remaining <= 0) {
    const plan = getPlan(user.plan);
    throw new HttpError(
      402,
      `You've used all ${usage.limit} exports on the ${plan.name} plan this month. Upgrade for more.`,
      { upgrade: true, ...usage },
    );
  }
  await getDb()
    .insert(schema.exportsLog)
    .values({ userId: user.id, videoId: videoId ?? null });
  return NextResponse.json({ used: usage.used + 1, limit: usage.limit, remaining: usage.remaining - 1 });
});
