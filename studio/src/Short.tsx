import React, { useEffect, useState } from "react";
import { AbsoluteFill, continueRender, delayRender, Sequence, useVideoConfig } from "remotion";
import { C } from "./brand";
import { fontsReady } from "./fonts";
import { Hud, LogoBug, Sweep, Vignette } from "./components/Chrome";
import { EndCard } from "./components/EndCard";
import { ClipView, CompareView, PhotoView } from "./components/Shots";
import { TextLayer } from "./components/Texts";
import { shotStarts, type Edit, type Shot } from "./types";

const ShotView: React.FC<{ edit: Edit; shot: Shot }> = ({ edit, shot }) => {
  switch (shot.type) {
    case "clip":
      return <ClipView edit={edit} shot={shot} />;
    case "photo":
      return <PhotoView edit={edit} shot={shot} />;
    case "compare":
      return <CompareView edit={edit} shot={shot} />;
    case "end":
      return <EndCard headline={shot.headline} />;
  }
};

export const Short: React.FC<Edit> = (edit) => {
  const { fps } = useVideoConfig();
  const [handle] = useState(() => delayRender("fonts"));
  useEffect(() => {
    fontsReady.then(() => continueRender(handle));
  }, [handle]);

  const starts = shotStarts(edit);
  const endIdx = edit.shots.findIndex((s) => s.type === "end");
  const footageEnd = endIdx >= 0 ? starts[endIdx] : starts[starts.length - 1] + edit.shots[edit.shots.length - 1].dur;
  const f = (s: number) => Math.round(s * fps);

  return (
    <AbsoluteFill style={{ background: C.black }}>
      {edit.shots.map((shot, i) => (
        <Sequence key={`shot-${i}`} name={`${i + 1}. ${shot.type}`} from={f(starts[i])} durationInFrames={Math.max(1, f(shot.dur))} premountFor={fps}>
          <ShotView edit={edit} shot={shot} />
        </Sequence>
      ))}

      <Sequence name="vignette" durationInFrames={Math.max(1, f(footageEnd))}>
        <Vignette />
      </Sequence>

      {edit.hud !== false ? (
        <Sequence name="HUD" durationInFrames={Math.max(1, f(footageEnd))}>
          <Hud />
        </Sequence>
      ) : null}

      {edit.logoBug !== false ? (
        <Sequence name="logo bug" durationInFrames={Math.max(1, f(footageEnd))}>
          <LogoBug />
        </Sequence>
      ) : null}

      {(edit.texts ?? []).map((t, i) => (
        <Sequence key={`text-${i}`} name={`${t.style}: ${t.text.slice(0, 24)}`} from={f(t.start)} durationInFrames={Math.max(1, f(t.dur))}>
          <TextLayer t={t} />
        </Sequence>
      ))}

      {edit.sweep !== false
        ? starts.slice(1).map((s, i) => (
            <Sequence key={`sweep-${i}`} name="cut sweep" from={Math.max(0, f(s - 0.2))} durationInFrames={f(0.4)}>
              <Sweep />
            </Sequence>
          ))
        : null}
    </AbsoluteFill>
  );
};
