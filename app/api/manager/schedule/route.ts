import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handle, jsonError } from "@/lib/api";
import { managerUser, ownedAccount } from "@/lib/manager/delivery";
import { getWeekView } from "@/lib/manager/queries";
import { ScheduleError, commitSchedule, planSchedule } from "@/lib/manager/schedule";
import { DATE_KEY_RE } from "@/lib/manager/time";

// GET /api/manager/schedule?accountId=…&week=YYYY-MM-DD → the account's week calendar.
export const GET = handle(async (request: NextRequest) => {
  const user = await managerUser();
  if (user instanceof Response) return user;
  const sp = request.nextUrl.searchParams;
  const query = z
    .object({ accountId: z.uuid(), week: z.string().regex(DATE_KEY_RE).optional() })
    .parse({ accountId: sp.get("accountId"), week: sp.get("week") ?? undefined });
  const account = await ownedAccount(user.id, query.accountId);
  if (!account) return jsonError("Account not found", 404);
  const week = await getWeekView(user.id, account, query.week, new Date());
  return NextResponse.json({ week });
});

const postSchema = z
  .object({
    accountId: z.uuid(),
    batchId: z.uuid().optional(),
    videoIds: z.array(z.uuid()).min(1).max(31).optional(),
    days: z.number().int().min(1).max(31).default(7),
    startDate: z.string().regex(DATE_KEY_RE).optional(),
    shuffle: z.boolean().optional(),
    excludeVideoIds: z.array(z.uuid()).max(500).optional(),
    dryRun: z.boolean().optional(),
  })
  .refine((v) => v.batchId || v.videoIds?.length, "Pick a batch or videos to schedule");

// POST → fill the account's next free daily slots with distinct exported videos (dryRun = preview only).
export const POST = handle(async (request: Request) => {
  const user = await managerUser();
  if (user instanceof Response) return user;
  const body = postSchema.parse(await request.json());
  const account = await ownedAccount(user.id, body.accountId);
  if (!account) return jsonError("Account not found", 404);

  try {
    const plan = await planSchedule({
      userId: user.id,
      account,
      batchId: body.videoIds?.length ? undefined : body.batchId,
      videoIds: body.videoIds,
      days: body.days,
      startDate: body.startDate,
      shuffle: body.shuffle,
      excludeVideoIds: body.excludeVideoIds,
      now: new Date(),
    });
    const { slots, ...preview } = plan;
    if (body.dryRun) return NextResponse.json({ preview, created: 0 });
    if (!slots.length) return jsonError("No exported videos left to schedule for this account.", 400);
    const created = await commitSchedule(user.id, account.id, slots);
    return NextResponse.json({ preview, created: created.length }, { status: 201 });
  } catch (err) {
    if (err instanceof ScheduleError) return jsonError(err.message, err.status);
    throw err;
  }
});
