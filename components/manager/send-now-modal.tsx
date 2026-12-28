"use client";

import { useState } from "react";
import { useMessages } from "@/lib/i18n/client";
import type { AccountSummary, LibraryBatch, LibraryVideo } from "@/lib/manager/types";
import { SendIcon, SpinnerIcon } from "./icons";
import { Modal, btn, eyebrow } from "./ui";
import { VideoPicker } from "./video-picker";

export function SendNowModal({
  open,
  onClose,
  accounts,
  library,
  defaultAccountId,
  onSend,
}: {
  open: boolean;
  onClose: () => void;
  accounts: AccountSummary[];
  library: { batches: LibraryBatch[]; videos: LibraryVideo[] };
  defaultAccountId: string | null;
  onSend: (accountId: string, videoId: string) => Promise<boolean>;
}) {
  const t = useMessages("manager").sendNow;
  const usable = accounts.filter((a) => !a.needsReconnect);
  const [accountId, setAccountId] = useState<string>(
    usable.find((a) => a.id === defaultAccountId)?.id ?? usable[0]?.id ?? "",
  );
  const [videoId, setVideoId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send() {
    if (!accountId || !videoId) return;
    setBusy(true);
    const ok = await onSend(accountId, videoId);
    setBusy(false);
    if (ok) {
      setVideoId(null);
      onClose();
    }
  }

  return (
    <Modal
      open={open}
      onClose={busy ? () => {} : onClose}
      eyebrowText={t.eyebrow}
      title={t.title}
      wide
      footer={
        <>
          {busy && <span className="me-auto text-xs text-muted">{t.uploading}</span>}
          <button type="button" className={btn.ghost} onClick={onClose} disabled={busy}>
            {t.cancel}
          </button>
          <button type="button" className={btn.primary} onClick={send} disabled={busy || !accountId || !videoId}>
            {busy ? <SpinnerIcon /> : <SendIcon className="rtl:-scale-x-100" />} {t.send}
          </button>
        </>
      }
    >
      <p className={eyebrow}>{t.account}</p>
      <select
        value={accountId}
        onChange={(e) => setAccountId(e.target.value)}
        className="mt-2 w-full rounded-full border border-line/60 bg-card px-3 py-2 text-sm text-ink"
      >
        {usable.map((a) => (
          <option key={a.id} value={a.id}>
            @{a.username}
          </option>
        ))}
      </select>
      <p className={`${eyebrow} mt-5`}>{t.video}</p>
      <div className="mt-2">
        <VideoPicker videos={library.videos} batches={library.batches} selectedId={videoId} onSelect={setVideoId} />
      </div>
      <p className="mt-4 text-xs text-muted">{t.note}</p>
    </Modal>
  );
}
