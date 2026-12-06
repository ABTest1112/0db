import { NextResponse } from "next/server";
import { SCENE_PACKS } from "@/lib/studio/packs";
import { resolvePackPreview, type PackPreview } from "@/lib/studio/packs/resolve";
import { route } from "@/lib/studio/server/common";

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

// Scene-pack catalog with one cheap preview clip per pack (cached for a day per pack).
export const GET = route(async () => {
  const previews = await mapLimit(SCENE_PACKS, 6, (p) => resolvePackPreview(p.id).catch((): PackPreview | null => null));
  return NextResponse.json({
    packs: SCENE_PACKS.map((pack, i) => ({ ...pack, preview: previews[i] })),
  });
});
