import "server-only";
import { features } from "@/lib/env";
import { getCurrentUser } from "@/lib/auth/session";
import type { StudioEnv } from "@/lib/studio/env";

export async function getStudioEnv(): Promise<StudioEnv> {
  const user = await getCurrentUser().catch(() => null);
  const f = {
    db: features.db,
    blob: features.blob,
    transcription: features.transcription,
    stockClips: features.stockClips,
  };
  return {
    user: user ? { id: user.id, email: user.email, name: user.name, plan: user.plan } : null,
    features: f,
    canSave: Boolean(user && f.db && f.blob),
  };
}
