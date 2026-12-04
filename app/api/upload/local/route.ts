import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { NotConfiguredError } from "@/lib/api";
import { features } from "@/lib/env";
import { requireUser } from "@/lib/auth/session";
import { getPlan } from "@/lib/plans";
import { saveLocalFile } from "@/lib/storage/local";
import { HttpError, route, storageUsed, UPLOAD_PATH } from "@/lib/studio/server/common";

const MAX_FILE = 1024 * 1024 * 1024;
const ALLOWED = /^(audio|video|font|image)\//;

// Local-disk uploads: PUT raw bytes with ?pathname=<folder>/<userId>/<name>.
export const PUT = route(async (request: Request) => {
  if (features.storage !== "local") throw new NotConfiguredError("Local file storage", ["(unset BLOB_READ_WRITE_TOKEN)"]);
  const user = await requireUser();
  const pathname = new URL(request.url).searchParams.get("pathname") ?? "";
  const m = pathname.match(UPLOAD_PATH);
  if (!m || m[2] !== user.id) throw new HttpError(400, "Invalid upload path");
  const type = request.headers.get("content-type") ?? "";
  if (!ALLOWED.test(type)) throw new HttpError(415, "Unsupported file type");
  if (!request.body) throw new HttpError(400, "Empty upload");

  const plan = getPlan(user.plan);
  const remaining = plan.storageGb * 1024 ** 3 - (await storageUsed(user.id));
  if (remaining <= 0) {
    throw new HttpError(402, `Your ${plan.name} plan storage (${plan.storageGb} GB) is full. Delete a song or upgrade.`, {
      upgrade: true,
    });
  }
  const slash = pathname.lastIndexOf("/");
  const unique = `${pathname.slice(0, slash + 1)}${randomBytes(6).toString("hex")}-${pathname.slice(slash + 1)}`;
  try {
    const saved = await saveLocalFile(unique, request.body, Math.min(MAX_FILE, Math.floor(remaining)));
    return NextResponse.json({ url: saved.url, pathname: unique, contentType: type, size: saved.size });
  } catch (err) {
    if (err instanceof Error && err.message === "File too large") throw new HttpError(413, "File is too large for your plan storage.");
    throw err;
  }
});
