import { NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NotConfiguredError } from "@/lib/api";
import { env, features } from "@/lib/env";
import { requireUser } from "@/lib/auth/session";
import { getPlan } from "@/lib/plans";
import { HttpError, route, storageUsed, UPLOAD_PATH } from "@/lib/studio/server/common";

const MAX_FILE = 1024 * 1024 * 1024; // 1 GB per file

export function GET() {
  return NextResponse.json({ mode: features.storage });
}

// Vercel Blob client uploads: the browser uploads directly to Blob with a short-lived token from here.
export const POST = route(async (request: Request) => {
  if (features.storage !== "blob") throw new NotConfiguredError("File storage", ["BLOB_READ_WRITE_TOKEN"]);
  const body = (await request.json()) as HandleUploadBody;
  const result = await handleUpload({
    body,
    request,
    token: env.BLOB_READ_WRITE_TOKEN,
    onBeforeGenerateToken: async (pathname) => {
      const user = await requireUser();
      const m = pathname.match(UPLOAD_PATH);
      if (!m || m[2] !== user.id) {
        throw new HttpError(400, "Invalid upload path");
      }
      const plan = getPlan(user.plan);
      const remaining = plan.storageGb * 1024 ** 3 - (await storageUsed(user.id));
      if (remaining <= 0) {
        throw new HttpError(402, `Your ${plan.name} plan storage (${plan.storageGb} GB) is full. Delete a song or upgrade.`, {
          upgrade: true,
        });
      }
      return {
        allowedContentTypes: ["audio/*", "video/*", "font/*", "image/*"],
        maximumSizeInBytes: Math.min(MAX_FILE, Math.floor(remaining)),
        addRandomSuffix: true,
        tokenPayload: JSON.stringify({ userId: user.id }),
      };
    },
  });
  return NextResponse.json(result);
});
