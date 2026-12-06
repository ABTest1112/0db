"use client";

import { cx } from "../ui";
import { Label, Panel, Pills } from "./controls";
import { FootagePanel } from "./footage";
import { ColorPanel, FormatTiles, FramePanel, FxPanel, GradeGrid } from "./look-panels";
import { useEd, type VideoTab } from "./state";
import { TextCard } from "./text-panel";

// Left work area: VIDEO + TEXT cards (Simple: one-tap presets; Advanced: tabbed modules).
export function WorkCards({ stacked, onCustom }: { stacked: boolean; onCustom: () => void }) {
  const { m, mode, videoTab, setVideoTab } = useEd();

  return (
    <div data-tour="cards" className={cx("grid items-start gap-4", !stacked && "xl:grid-cols-2")}>
      <Panel
        tour="video-card"
        title={m.video.card}
        right={
          mode === "advanced" ? (
            <Pills<VideoTab>
              tabs
              size="sm"
              label={m.video.card}
              value={videoTab}
              onChange={setVideoTab}
              options={(["footage", "frame", "color", "fx"] as const).map((id) => ({ id, label: m.video.tabs[id] }))}
            />
          ) : undefined
        }
      >
        {mode === "simple" ? (
          <div className="space-y-4">
            <div>
              <Label>{m.video.format}</Label>
              <FormatTiles />
            </div>
            <div>
              <Label>{m.video.look}</Label>
              <GradeGrid />
            </div>
          </div>
        ) : (
          <div role="tabpanel">
            {videoTab === "footage" && <FootagePanel />}
            {videoTab === "frame" && <FramePanel />}
            {videoTab === "color" && <ColorPanel />}
            {videoTab === "fx" && <FxPanel />}
          </div>
        )}
      </Panel>
      <Panel tour="text-card" title={m.text.card}>
        <TextCard onCustom={onCustom} />
      </Panel>
    </div>
  );
}
