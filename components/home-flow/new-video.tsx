"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { DropZone } from "@/components/marketing/drop-zone";
import { useMessages } from "@/lib/i18n/client";
import type { StudioEnv } from "@/lib/studio/env";
import { takePendingSong } from "@/lib/studio/pending-upload";
import { SetupFlow, type FlowSource } from "./setup-flow";

type Source = FlowSource & { id: number };

// Shared across StrictMode's double effect run so the stashed song isn't consumed twice.
let pendingTake: Promise<File | null> | null = null;
function takePendingOnce() {
  pendingTake ??= takePendingSong().catch(() => null);
  return pendingTake;
}

// /studio/new: same inline setup as the home hero. `?song=<id>` reuses a song saved to the account.
export function NewVideo({ env }: { env: StudioEnv }) {
  const m = useMessages("setup").newVideo;
  const songParam = useSearchParams().get("song");
  const fromAccount = !!songParam && env.canSave;
  const [source, setSource] = useState<Source | null>(() => (fromAccount && songParam ? { kind: "server", songId: songParam, id: 0 } : null));
  const [checking, setChecking] = useState(!fromAccount);

  useEffect(() => {
    if (fromAccount) return;
    let alive = true;
    takePendingOnce().then((file) => {
      pendingTake = null;
      if (!alive) return;
      if (file) setSource({ kind: "file", file, id: Date.now() });
      setChecking(false);
    });
    return () => {
      alive = false;
    };
  }, [fromAccount]);

  if (source) {
    return (
      <div className="px-4 pb-24 pt-8 sm:px-6 sm:pt-12">
        <SetupFlow key={source.id} source={source} env={env} onExit={() => setSource(null)} />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-12 sm:py-20">
      <h1 className="text-3xl font-semibold tracking-[-0.03em] text-ink sm:text-4xl">{m.title}</h1>
      <p className="mt-2 text-sm text-muted">{m.sub}</p>
      <div className={checking ? "mt-8 pointer-events-none opacity-60" : "mt-8"}>
        <DropZone id="start" onFile={(file) => setSource({ kind: "file", file, id: Date.now() })} />
      </div>
    </div>
  );
}
