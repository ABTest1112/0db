"use client";

import { useEffect, useState } from "react";
import type { CaptionChoice, CaptionStyleDef, CaseMode } from "@/lib/studio/types";
import { CAPTION_PRESET_IDS } from "@/lib/studio/types";
import { resolveCaption } from "@/lib/studio/captions/presets";
import { listMyFonts } from "@/lib/studio/fonts/client";
import { CustomTile, PresetTile } from "../captions/preset-tile";
import { LyricColorSwatches } from "../captions/style-builder";
import { Label, Pills, SliderRow } from "./controls";
import { isRtlText } from "./ops";
import { useEd } from "./state";

type SavedFont = { id: string; name: string; style: CaptionStyleDef };

// Saved caption styles (account or this browser). Uploaded font files without a style are builder faces only.
function useMyFonts() {
  const [fonts, setFonts] = useState<SavedFont[]>([]);
  useEffect(() => {
    let alive = true;
    listMyFonts()
      .then((list) => alive && setFonts(list.flatMap((f) => (f.style ? [{ id: f.id, name: f.name, style: f.style }] : []))))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return fonts;
}

function StyleGrid({ onCustom }: { onCustom: () => void }) {
  const { spec, commit } = useEd();
  const fonts = useMyFonts();
  const cap = spec.caption;
  const pick = (caption: CaptionChoice) => commit({ ...spec, caption });
  const customActive = "custom" in cap && !cap.savedFontId;

  return (
    <div className="grid max-h-[300px] grid-cols-3 gap-1.5 overflow-y-auto pe-1">
      {CAPTION_PRESET_IDS.map((id) => (
        <PresetTile key={id} size="sm" choice={{ preset: id }} selected={"preset" in cap && cap.preset === id} onClick={() => pick({ preset: id })} />
      ))}
      {fonts.map((f) => (
        <PresetTile
          key={f.id}
          size="sm"
          choice={{ custom: f.style, savedFontId: f.id }}
          selected={"custom" in cap && cap.savedFontId === f.id}
          onClick={() => pick({ custom: f.style, savedFontId: f.id })}
        />
      ))}
      <CustomTile size="sm" onClick={onCustom} selected={customActive} />
    </div>
  );
}

function LyricsToggle() {
  const { m, spec, commit } = useEd();
  return (
    <Pills<"on" | "off">
      size="sm"
      label={m.text.lyrics}
      value={spec.lyricsOn ? "on" : "off"}
      onChange={(v) => commit({ ...spec, lyricsOn: v === "on" })}
      options={[
        { id: "on", label: m.text.on },
        { id: "off", label: m.text.off },
      ]}
    />
  );
}

const SIZES = [
  { id: "s", v: 0.8 },
  { id: "m", v: 1 },
  { id: "l", v: 1.25 },
] as const;

export function TextCard({ onCustom }: { onCustom: () => void }) {
  const { m, spec, commit, live, end, mode } = useEd();
  const simple = mode === "simple";
  const style = resolveCaption(spec.caption);
  const caseMode: CaseMode = spec.caseOverride ?? style.caseMode;
  const hebrew = spec.rtl || spec.lyrics.some((l) => isRtlText(l.text));
  const sizeId = SIZES.reduce((best, s) => (Math.abs(s.v - spec.textSize) < Math.abs(best.v - spec.textSize) ? s : best), SIZES[1]).id;

  return (
    <div className="space-y-4">
      {simple ? (
        <div>
          <Label right={<LyricsToggle />}>{m.text.lyricStyle}</Label>
          <StyleGrid onCustom={onCustom} />
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">{m.text.lyrics}</span>
              <LyricsToggle />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">{m.text.reveal}</span>
              <Pills
                size="sm"
                label={m.text.reveal}
                value={spec.reveal}
                onChange={(reveal) => commit({ ...spec, reveal })}
                options={[
                  { id: "line", label: m.text.reveals.line },
                  { id: "word", label: m.text.reveals.word },
                  { id: "single", label: m.text.reveals.single },
                ]}
              />
            </div>
          </div>
          <div>
            <Label>{m.text.lyricStyle}</Label>
            <StyleGrid onCustom={onCustom} />
          </div>
        </>
      )}

      <div>
        <Label>{m.text.color}</Label>
        <LyricColorSwatches value={spec.lyricColor} onChange={(lyricColor) => commit({ ...spec, lyricColor })} />
        <p className="mt-1.5 text-[11.5px] text-muted">{m.text.colorHint}</p>
      </div>

      {simple ? (
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">{m.text.size}</span>
          <Pills
            label={m.text.size}
            value={sizeId}
            onChange={(id) => commit({ ...spec, textSize: SIZES.find((s) => s.id === id)!.v })}
            options={SIZES.map((s) => ({ id: s.id, label: m.text.sizes[s.id] }))}
          />
        </div>
      ) : (
        <>
          <div>
            <Label>{m.text.caps}</Label>
            <Pills<CaseMode>
              label={m.text.caps}
              value={caseMode}
              onChange={(c) => commit({ ...spec, caseOverride: c })}
              options={[
                { id: "as-is", label: <span className="normal-case">Aa</span>, title: m.text.capsTitles.asIs },
                { id: "upper", label: <span className="normal-case">AA</span>, title: m.text.capsTitles.upper },
                { id: "lower", label: <span className="normal-case">aa</span>, title: m.text.capsTitles.lower },
              ]}
            />
            {hebrew && <p className="mt-1.5 text-[11.5px] text-muted">{m.text.capsNote}</p>}
          </div>
          <div>
            <SliderRow
              label={m.text.position}
              value={spec.textPosition}
              min={0}
              max={1}
              step={0.01}
              reset={0.5}
              display={`${Math.round(spec.textPosition * 100)}%`}
              onChange={(textPosition) => live({ ...spec, textPosition })}
              onCommit={end}
            />
            <div className="mt-0.5 flex justify-between text-[9.5px] font-semibold uppercase tracking-[0.12em] text-muted" dir="ltr">
              <span>{m.text.top}</span>
              <span>{m.text.bot}</span>
            </div>
          </div>
          <SliderRow
            label={m.text.size}
            value={spec.textSize}
            min={0.5}
            max={1.8}
            step={0.01}
            reset={1}
            display={`${spec.textSize.toFixed(2)}×`}
            onChange={(textSize) => live({ ...spec, textSize })}
            onCommit={end}
          />
        </>
      )}
    </div>
  );
}
