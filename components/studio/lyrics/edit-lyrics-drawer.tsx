"use client";
// "Edit lyrics" side sheet. Shared by the batch page and the full editor. Times are song-absolute.
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import type { LyricLine } from "@/lib/db/schema";
import { useLocale, useMessages } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import { autoTimeLyrics, groupWords, lineFromWords, lyricsToText, normalizeLines, shiftLyrics, type TimedWord } from "@/lib/studio/lyrics";
import { analyzeBuffer, encodeWav, sliceTo16kMono } from "@/lib/studio/audio/analyze";
import { transcribeInBrowser } from "@/lib/studio/audio/local-transcribe";
import { browserLanguage, serverTranscriptionAvailable } from "@/lib/studio/audio/transcriber";
import { CloseButton, Label, PillButton } from "../batch/dialog";
import { cx, Spinner } from "../ui";

export type EditLyricsDrawerProps = {
  open: boolean;
  onClose: () => void;
  songLyrics: LyricLine[]; // song-absolute times
  segment: { start: number; end: number };
  onSave: (songLyrics: LyricLine[]) => void | Promise<void>;
  audioBuffer?: AudioBuffer | null;
  language?: string;
};

const LANGUAGES = ["auto", "en", "he", "es", "fr", "de", "pt", "it", "ar", "ru", "ja", "ko"] as const;
const NUDGE = 0.1;
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const isRtl = (s: string) => /[\u0590-\u05FF\u0600-\u06FF]/.test(s);

function clock(sec: number) {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  return `${m}:${(s % 60).toFixed(1).padStart(4, "0")}`;
}

type Analysis = { beats: number[]; energy: { values: ArrayLike<number>; rate: number } };

export function EditLyricsDrawer(props: EditLyricsDrawerProps) {
  if (!props.open || typeof document === "undefined") return null;
  return createPortal(<Drawer {...props} />, document.body);
}

function Drawer({ onClose, songLyrics, segment, onSave, audioBuffer, language }: EditLyricsDrawerProps) {
  const m = useMessages("batch").lyrics;
  const locale = useLocale();
  const titleId = useId();
  const [draft, setDraft] = useState<LyricLine[]>(() => normalizeLines(songLyrics));
  const [scope, setScope] = useState<"part" | "song">("part");
  const [paste, setPaste] = useState<string | null>(null);
  const [lang, setLang] = useState<string>(language ?? "auto");
  const [editing, setEditing] = useState<{ li: number; wi: number; text: string } | null>(null);
  const [busy, setBusy] = useState<"fix" | "paste" | "save" | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const analysis = useRef<Promise<Analysis | null> | null>(null);
  const panel = useRef<HTMLDivElement>(null);

  const region = useMemo(
    () => (scope === "part" ? segment : { start: 0, end: audioBuffer?.duration ?? Math.max(segment.end, draft.at(-1)?.end ?? 0) }),
    [scope, segment, audioBuffer, draft],
  );
  const visible = useMemo(
    () => draft.map((line, li) => ({ line, li })).filter(({ line }) => scope === "song" || (line.end > segment.start && line.start < segment.end)),
    [draft, scope, segment],
  );

  const langName = useMemo(() => {
    const names = typeof Intl.DisplayNames === "function" ? new Intl.DisplayNames([locale], { type: "language" }) : null;
    return (code: string) => (code === "auto" ? m.autoDetect : (names?.of(code) ?? code));
  }, [locale, m.autoDetect]);

  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
  }, []);

  const update = (next: LyricLine[]) => {
    setDraft(normalizeLines(next));
    setDirty(true);
  };

  const close = () => {
    if (dirty && !window.confirm(m.discard)) return;
    onClose();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape" && !editing && paste === null) {
      e.stopPropagation();
      close();
    }
  };

  // ---- word editing ----
  const commitWord = (next?: { li: number; wi: number } | null) => {
    if (!editing) return;
    const line = draft[editing.li];
    if (line) {
      const text = editing.text.trim();
      const words = line.words.slice();
      if (!text) words.splice(editing.wi, 1);
      else {
        // Typing a space splits the word in two, sharing its time.
        const parts = text.split(/\s+/);
        const w = words[editing.wi];
        const step = (w.end - w.start) / parts.length;
        words.splice(editing.wi, 1, ...parts.map((p, k) => ({ text: p, start: r3(w.start + k * step), end: r3(w.start + (k + 1) * step) })));
      }
      const lines = draft.slice();
      lines[editing.li] = lineFromWords(words);
      if (text !== line.words[editing.wi]?.text) update(lines.filter((l) => l.words.length));
    }
    setEditing(next && draft[next.li]?.words[next.wi] ? { ...next, text: draft[next.li].words[next.wi].text } : null);
  };

  const nudge = (li: number, edge: "start" | "end", delta: number) => {
    const line = draft[li];
    if (!line?.words.length) return;
    const words = line.words.map((w) => ({ ...w }));
    if (edge === "start") {
      const prevEnd = draft[li - 1]?.end ?? 0;
      const first = words[0];
      first.start = r3(Math.max(prevEnd, Math.min(first.end - 0.05, first.start + delta)));
    } else {
      const nextStart = draft[li + 1]?.start ?? Infinity;
      const last = words[words.length - 1];
      last.end = r3(Math.min(nextStart, Math.max(last.start + 0.05, last.end + delta)));
    }
    const lines = draft.slice();
    lines[li] = lineFromWords(words);
    update(lines);
  };

  const removeLine = (li: number) => update(draft.filter((_, k) => k !== li));

  // ---- paste ----
  const getAnalysis = () => {
    if (!audioBuffer) return Promise.resolve(null);
    analysis.current ??= analyzeBuffer(audioBuffer)
      .then((a) => ({ beats: a.beats, energy: { values: a.energy, rate: a.energyRate } }))
      .catch(() => null);
    return analysis.current;
  };

  const applyPaste = async () => {
    if (paste === null) return;
    setBusy("paste");
    setError(null);
    try {
      const a = await getAnalysis();
      const timed = autoTimeLyrics(paste, region, a?.beats ?? [], a?.energy);
      update([...draft.filter((l) => l.end <= region.start || l.start >= region.end), ...timed]);
      setPaste(null);
    } finally {
      setBusy(null);
    }
  };

  // ---- re-transcribe ----
  const fix = async () => {
    if (!audioBuffer) {
      setError(m.needAudio);
      return;
    }
    setBusy("fix");
    setError(null);
    setStatus(m.listening);
    const pad = 0.4;
    const s = Math.max(0, region.start - pad);
    const e = Math.min(audioBuffer.duration, region.end + pad);
    try {
      const pcm = await sliceTo16kMono(audioBuffer, s, e);
      let lines: LyricLine[] | null = null;
      if (await serverTranscriptionAvailable()) {
        const fd = new FormData();
        fd.append("file", encodeWav(pcm, 16000), "part.wav");
        if (lang !== "auto") fd.append("language", lang);
        const res = await fetch("/api/transcribe", { method: "POST", body: fd, credentials: "same-origin" });
        const data = (await res.json().catch(() => ({}))) as { lines?: LyricLine[]; words?: TimedWord[]; error?: string };
        if (res.ok) lines = data.lines ?? groupWords(data.words ?? []);
        else if (res.status !== 503) throw new Error(data.error ?? m.fixError);
      }
      if (!lines) {
        const out = await transcribeInBrowser(
          pcm,
          (p) => setStatus(p.phase === "downloading" ? fmt(m.downloading, { pct: p.pct != null ? ` · ${Math.round(p.pct)}%` : "" }) : m.listening),
          { language: browserLanguage(lang, locale) },
        );
        lines = out.lines;
      }
      const shifted = shiftLyrics(lines, s).filter((l) => l.end > region.start && l.start < region.end);
      update([...draft.filter((l) => l.end <= region.start || l.start >= region.end), ...shifted]);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : m.fixError);
    } finally {
      setBusy(null);
      setStatus(null);
    }
  };

  const save = async () => {
    setBusy("save");
    setError(null);
    try {
      await onSave(normalizeLines(draft));
      setDirty(false);
      onClose();
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : m.saveError);
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex justify-end bg-black/25" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div
        ref={panel}
        role="dialog"
        aria-modal
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        className="flex h-full w-full max-w-[480px] flex-col bg-card shadow-2xl outline-none sm:m-2 sm:h-[calc(100%-1rem)] sm:rounded-[28px]"
      >
        <div className="flex items-center justify-between px-6 pb-2 pt-5">
          <h2 id={titleId} className="text-[13px] font-semibold uppercase tracking-[0.14em] text-ink">
            {m.title}
          </h2>
          <CloseButton onClick={close} label={m.close} className="-me-2" />
        </div>
        <p className="px-6 text-[13px] leading-relaxed text-muted">{m.intro}</p>

        <div className="mt-4 flex flex-wrap gap-2 px-6">
          <PillButton onClick={() => setScope(scope === "part" ? "song" : "part")} aria-pressed={scope === "song"}>
            {scope === "part" ? m.fullSong : m.thisPart}
          </PillButton>
          <PillButton onClick={() => setPaste(lyricsToText(visible.map((v) => v.line)))} disabled={busy !== null}>
            {m.paste}
          </PillButton>
        </div>
        <p className="mt-2 px-6 text-xs text-muted">{m.pasteHint}</p>

        <div className="mt-3 flex flex-wrap items-center gap-2 px-6">
          <PillButton variant="black" onClick={() => void fix()} disabled={busy !== null}>
            {busy === "fix" && <Spinner className="h-3 w-3" />}
            {m.fix}
          </PillButton>
          <label className="flex items-center gap-2 text-xs text-muted">
            {m.language}
            <select
              value={lang}
              onChange={(e) => setLang(e.target.value)}
              className="h-9 rounded-full border border-line/60 bg-card px-3 text-xs font-medium text-ink outline-none focus:border-ink"
            >
              {LANGUAGES.map((code) => (
                <option key={code} value={code}>
                  {langName(code)}
                </option>
              ))}
            </select>
          </label>
        </div>
        {status && (
          <p className="mt-2 px-6 text-xs text-muted" role="status">
            {status}
          </p>
        )}
        {error && (
          <p className="mx-6 mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700" role="alert">
            {error}
          </p>
        )}

        <div className="mt-4 min-h-0 flex-1 overflow-y-auto border-t border-line/40 px-3 py-3">
          {paste !== null ? (
            <div className="flex h-full flex-col gap-3 px-3">
              <Label>{m.pasteTitle}</Label>
              <textarea
                autoFocus
                dir="auto"
                value={paste}
                onChange={(e) => setPaste(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.stopPropagation();
                    setPaste(null);
                  }
                }}
                placeholder={m.pastePlaceholder}
                className="min-h-[240px] flex-1 resize-none rounded-2xl border border-line/60 bg-card p-3 text-sm leading-relaxed text-ink outline-none focus:border-ink"
              />
              <div className="flex justify-end gap-2">
                <PillButton onClick={() => setPaste(null)}>{m.cancel}</PillButton>
                <PillButton variant="black" onClick={() => void applyPaste()} disabled={busy !== null || !paste.trim()}>
                  {busy === "paste" && <Spinner className="h-3 w-3" />}
                  {m.pasteApply}
                </PillButton>
              </div>
            </div>
          ) : !visible.length ? (
            <p className="px-3 py-10 text-center text-sm leading-relaxed text-muted">{scope === "part" ? m.empty : m.emptySong}</p>
          ) : (
            <>
              <p className="px-3 pb-2 text-[11px] text-muted">{m.wordHint}</p>
              <ol className="flex flex-col gap-1">
                {visible.map(({ line, li }) => (
                  <li key={`${li}:${line.start}`} className="group rounded-2xl px-3 py-2 hover:bg-card-2">
                    <div className="flex items-center gap-1.5 text-[11px] tabular-nums text-muted" dir="ltr">
                      <NudgeButton label={m.startEarlier} onClick={() => nudge(li, "start", -NUDGE)} dir="left" />
                      <span title={m.lineStart}>{clock(line.start)}</span>
                      <NudgeButton label={m.startLater} onClick={() => nudge(li, "start", NUDGE)} dir="right" />
                      <span className="mx-1 text-line">—</span>
                      <NudgeButton label={m.endEarlier} onClick={() => nudge(li, "end", -NUDGE)} dir="left" />
                      <span title={m.lineEnd}>{clock(line.end)}</span>
                      <NudgeButton label={m.endLater} onClick={() => nudge(li, "end", NUDGE)} dir="right" />
                      <button
                        type="button"
                        onClick={() => removeLine(li)}
                        aria-label={fmt(m.deleteLine, { n: li + 1 })}
                        title={fmt(m.deleteLine, { n: li + 1 })}
                        className="ms-auto flex h-6 w-6 items-center justify-center rounded-full opacity-0 transition hover:bg-black/5 hover:text-ink focus:opacity-100 group-hover:opacity-100"
                      >
                        ×
                      </button>
                    </div>
                    <p dir={isRtl(line.text) ? "rtl" : "ltr"} className="mt-1 flex flex-wrap gap-x-1 gap-y-1 text-[15px] leading-snug text-ink">
                      {line.words.map((w, wi) =>
                        editing && editing.li === li && editing.wi === wi ? (
                          <input
                            key={wi}
                            autoFocus
                            dir="auto"
                            value={editing.text}
                            aria-label={fmt(m.editWord, { word: w.text })}
                            size={Math.max(2, editing.text.length + 1)}
                            onChange={(e) => setEditing({ ...editing, text: e.target.value })}
                            onBlur={() => commitWord()}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") commitWord();
                              else if (e.key === "Escape") {
                                e.stopPropagation();
                                setEditing(null);
                              } else if (e.key === "Tab") {
                                e.preventDefault();
                                const n = e.shiftKey ? wi - 1 : wi + 1;
                                commitWord(n >= 0 && n < line.words.length ? { li, wi: n } : null);
                              }
                            }}
                            className="rounded-md border border-ink bg-card px-1 text-[15px] text-ink outline-none"
                          />
                        ) : (
                          <button
                            key={wi}
                            type="button"
                            onClick={() => setEditing({ li, wi, text: w.text })}
                            aria-label={fmt(m.editWord, { word: w.text })}
                            className="rounded-md px-0.5 transition hover:bg-yellow-100 focus-visible:bg-yellow-100 focus-visible:outline-none"
                          >
                            {w.text}
                          </button>
                        ),
                      )}
                    </p>
                  </li>
                ))}
              </ol>
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-line/40 px-6 py-4">
          <PillButton onClick={close}>{m.cancel}</PillButton>
          <PillButton variant="black" onClick={() => void save()} disabled={busy !== null || !dirty}>
            {busy === "save" && <Spinner className="h-3 w-3" />}
            {m.save}
          </PillButton>
        </div>
      </div>
    </div>
  );
}

function NudgeButton({ label, onClick, dir }: { label: string; onClick: () => void; dir: "left" | "right" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cx("flex h-5 w-5 items-center justify-center rounded-full text-muted transition hover:bg-black/5 hover:text-ink")}
    >
      <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" aria-hidden>
        <path d={dir === "left" ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} />
      </svg>
    </button>
  );
}
