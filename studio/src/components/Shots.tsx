import React from "react";
import { Video } from "@remotion/media";
import { AbsoluteFill, Easing, Img, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { C, EASE_IN_OUT, EASE_OUT, FONT_DISPLAY } from "../brand";
import { clipPath, isPhoto, type ClipShot, type CompareShot, type Edit, type PhotoShot } from "../types";
import { Camera } from "./Camera";

const fill: React.CSSProperties = { width: "100%", height: "100%", objectFit: "cover" };

/** A clip, optionally speed-ramped: steps play back to back from one continuous source position. */
export const ClipView: React.FC<{ edit: Edit; shot: ClipShot }> = ({ edit, shot }) => {
  const { fps } = useVideoConfig();
  const src = staticFile(clipPath(edit, shot.src));
  const steps = shot.ramp && shot.ramp.length ? shot.ramp : [{ dur: shot.dur, speed: shot.speed ?? 1 }];
  let film = 0;
  let source = shot.from ?? 0;
  return (
    <Camera zoom={shot.zoom} pan={shot.pan} punch={shot.punch} dur={shot.dur}>
      {steps.map((st, i) => {
        const el = (
          <Sequence key={i} from={Math.round(film * fps)} durationInFrames={Math.max(1, Math.round(st.dur * fps))} name={`speed ${st.speed}x`}>
            <Video src={src} muted trimBefore={Math.round(source * fps)} playbackRate={st.speed} style={fill} objectFit="cover" />
          </Sequence>
        );
        film += st.dur;
        source += st.dur * st.speed;
        return el;
      })}
    </Camera>
  );
};

export const PhotoView: React.FC<{ edit: Edit; shot: PhotoShot }> = ({ edit, shot }) => (
  <Camera zoom={shot.zoom ?? [1.04, 1.14]} pan={shot.pan} punch={shot.punch} dur={shot.dur}>
    <Img src={staticFile(clipPath(edit, shot.src))} style={fill} />
  </Camera>
);

const Media: React.FC<{ edit: Edit; src: string; from?: number }> = ({ edit, src, from = 0 }) => {
  const { fps } = useVideoConfig();
  return isPhoto(edit, src) ? (
    <Img src={staticFile(clipPath(edit, src))} style={fill} />
  ) : (
    <Video src={staticFile(clipPath(edit, src))} muted trimBefore={Math.round(from * fps)} style={fill} objectFit="cover" />
  );
};

const Chip: React.FC<{ text: string; side: "l" | "r"; show: number }> = ({ text, side, show }) => (
  <div
    style={{
      position: "absolute",
      top: 330,
      [side === "l" ? "left" : "right"]: side === "l" ? 70 : 150,
      padding: "14px 26px",
      background: "rgba(7,12,24,0.78)",
      border: `2px solid ${side === "r" ? C.sky : C.steel}`,
      borderRadius: 6,
      fontFamily: FONT_DISPLAY,
      fontWeight: 700,
      fontSize: 40,
      letterSpacing: "0.16em",
      color: side === "r" ? C.sky : C.chrome,
      opacity: show,
      transform: `translateY(${(1 - show) * 16}px)`,
    }}
  >
    {text}
  </div>
);

/** Before/after reveal: a glowing scan line wipes the after state over the before state. */
export const CompareView: React.FC<{ edit: Edit; shot: CompareShot }> = ({ edit, shot }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const axis = shot.axis ?? "x";
  const a = 0.55 * fps;
  const b = Math.max(a + 1, (shot.dur - 0.7) * fps);
  const p = interpolate(frame, [a, b], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(...EASE_IN_OUT),
  });
  const pct = p * 100;
  const clip = axis === "x" ? `inset(0 ${100 - pct}% 0 0)` : `inset(0 0 ${100 - pct}% 0)`;
  const [lb, la] = shot.labels ?? ["BEFORE", "AFTER"];
  const showB = interpolate(frame, [0.1 * fps, 0.4 * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(...EASE_OUT) });
  const showA = interpolate(p, [0.55, 0.8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const lineOpacity = p > 0 && p < 1 ? 1 : interpolate(p, [0.98, 1], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const line: React.CSSProperties =
    axis === "x"
      ? { left: `${pct}%`, top: 0, bottom: 0, width: 4, transform: "translateX(-2px)" }
      : { top: `${pct}%`, left: 0, right: 0, height: 4, transform: "translateY(-2px)" };
  return (
    <Camera zoom={[1.02, 1.07]} dur={shot.dur}>
      <AbsoluteFill>
        <Media edit={edit} src={shot.before.src} from={shot.before.from} />
      </AbsoluteFill>
      <AbsoluteFill style={{ clipPath: clip }}>
        <Media edit={edit} src={shot.after.src} from={shot.after.from} />
      </AbsoluteFill>
      <div
        style={{
          position: "absolute",
          ...line,
          background: C.white,
          opacity: lineOpacity,
          boxShadow: `0 0 18px 6px ${C.electric}, 0 0 60px 18px ${C.cobalt}88`,
        }}
      />
      <Chip text={lb} side="l" show={showB * (1 - showA * 0.6)} />
      <Chip text={la} side="r" show={showA} />
    </Camera>
  );
};
