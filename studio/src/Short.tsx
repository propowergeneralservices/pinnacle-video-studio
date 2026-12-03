import React, { useEffect, useState } from "react";
import { AbsoluteFill, continueRender, delayRender, Sequence, Solid, useVideoConfig } from "remotion";
import { chromaticAberration } from "@remotion/effects/chromatic-aberration";
import { zoomBlur } from "@remotion/effects/zoom-blur";
import { C } from "./brand";
import { fontsReady } from "./fonts";
import { CinemaFrame, Grain, Hud, LogoBug, Sweep, Telemetry, Vignette } from "./components/Chrome";
import { EndCard } from "./components/EndCard";
import { ClipView, CompareView, FreezeView, PhotoView, SplitView } from "./components/Shots";
import { TextLayer } from "./components/Texts";
import { FlashOverlay, GlitchOverlay, LeakOverlay } from "./components/Transitions";
import { shotStarts, type Edit, type Shot, type Transition } from "./types";

const ShotView: React.FC<{ edit: Edit; shot: Shot; tout?: Transition }> = ({ edit, shot, tout }) => {
  switch (shot.type) {
    case "clip":
      return <ClipView edit={edit} shot={shot} tout={tout} />;
    case "photo":
      return <PhotoView edit={edit} shot={shot} tout={tout} />;
    case "freeze":
      return <FreezeView edit={edit} shot={shot} tout={tout} />;
    case "split":
      return <SplitView edit={edit} shot={shot} tout={tout} />;
    case "compare":
      return <CompareView edit={edit} shot={shot} />;
    case "end":
      return <EndCard headline={shot.headline} look={edit.look} />;
  }
};

export const Short: React.FC<Edit> = (edit) => {
  const { fps } = useVideoConfig();
  const [handle] = useState(() => delayRender("fonts"));
  useEffect(() => {
    fontsReady.then(() => continueRender(handle));
  }, [handle]);

  const look = edit.look ?? "hud";
  const starts = shotStarts(edit);
  const endIdx = edit.shots.findIndex((s) => s.type === "end");
  const footageEnd = endIdx >= 0 ? starts[endIdx] : starts[starts.length - 1] + edit.shots[edit.shots.length - 1].dur;
  const f = (s: number) => Math.round(s * fps);
  const foot = Math.max(1, f(footageEnd));

  return (
    <AbsoluteFill style={{ background: C.black }}>
      {edit.shots.map((shot, i) => {
        // iris / push reveal over the outgoing shot, so the incoming shot starts 0.3 s early
        const o = i > 0 && (shot.tin === "iris" || shot.tin === "push") ? 0.3 : 0;
        const s2 = o ? ({ ...shot, dur: shot.dur + o } as Shot) : shot;
        return (
          <Sequence key={`shot-${i}`} name={`${i + 1}. ${shot.type}`} from={f(starts[i] - o)} durationInFrames={Math.max(1, f(shot.dur + o))} premountFor={fps}>
            <ShotView edit={edit} shot={s2} tout={edit.shots[i + 1]?.tin} />
          </Sequence>
        );
      })}

      <Sequence name="look" durationInFrames={foot}>
        {look === "cinema" ? <CinemaFrame /> : <Vignette />}
      </Sequence>
      {look === "hud" ? (
        <Sequence name="telemetry" durationInFrames={foot}>
          <Telemetry label="PINNACLE // DRONE WASH" />
        </Sequence>
      ) : null}
      {edit.hud ?? look === "hud" ? (
        <Sequence name="HUD" durationInFrames={foot}>
          <Hud />
        </Sequence>
      ) : null}
      {edit.logoBug ?? look !== "cinema" ? (
        <Sequence name="logo bug" durationInFrames={foot}>
          <LogoBug />
        </Sequence>
      ) : null}

      {(edit.texts ?? []).map((t, i) => (
        <Sequence key={`text-${i}`} name={`${t.style}: ${t.text.slice(0, 24)}`} from={f(t.start)} durationInFrames={Math.max(1, f(t.dur))}>
          <TextLayer t={t} />
        </Sequence>
      ))}

      {/* cut overlays, chosen per incoming shot */}
      {edit.shots.map((shot, i) => {
        if (i === 0) return null;
        const at = starts[i];
        const tin = shot.tin ?? (edit.sweep ? "sweep" : "cut");
        if (tin === "leak")
          return (
            <Sequence key={`tr-${i}`} name="leak" from={Math.max(0, f(at - 0.45))} durationInFrames={f(0.9)}>
              <LeakOverlay seed={i * 3} />
            </Sequence>
          );
        if (tin === "flash")
          return (
            <Sequence key={`tr-${i}`} name="flash" from={Math.max(0, f(at - 0.15))} durationInFrames={f(0.3)}>
              <FlashOverlay />
            </Sequence>
          );
        if (tin === "glitch")
          return (
            <Sequence key={`tr-${i}`} name="glitch" from={Math.max(0, f(at - 0.2))} durationInFrames={f(0.4)}>
              <GlitchOverlay />
            </Sequence>
          );
        if (tin === "sweep")
          return (
            <Sequence key={`tr-${i}`} name="sweep" from={Math.max(0, f(at - 0.2))} durationInFrames={f(0.4)}>
              <Sweep />
            </Sequence>
          );
        return null;
      })}

      {/* keeps the GPU effects pipeline warm from frame 0; otherwise the first effect use in a
          render tab can come out black (seen at the end of shot 1) */}
      <Solid width={4} height={4} color="#000000" style={{ position: "absolute", left: 0, top: 0, opacity: 0.01 }}
        effects={[chromaticAberration({ amount: 0.001 }), zoomBlur({ amount: 0.01 })]} />

      {look === "cinema" ? (
        <Sequence name="grain">
          <Grain />
        </Sequence>
      ) : null}
    </AbsoluteFill>
  );
};
