import React from "react";
import { AbsoluteFill, Easing, interpolate, random, Solid, useCurrentFrame, useVideoConfig } from "remotion";
import { chromaticAberration } from "@remotion/effects/chromatic-aberration";
import { zoomBlur } from "@remotion/effects/zoom-blur";
import { glow } from "@remotion/effects/glow";
import { lightTrail } from "@remotion/effects/light-trail";
import { lightLeak } from "@remotion/effects/light-leak";
import type { Fx, Transition } from "../types";
import { C } from "../brand";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/**
 * Per-shot treatment for its own entry (tin) and for the hand-off to the next shot (tout).
 * Returns effects for <Video>/<Img> plus a CSS wrapper style.
 */
export const useShotTreatment = (durFrames: number, tin?: Transition, tout?: Transition, fx?: Fx) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const fromStart = frame;
  const toEnd = durFrames - 1 - frame;
  const effects: unknown[] = [];
  const style: React.CSSProperties = {};
  let tx = 0;
  let scale = 1;
  let blurPx = 0;
  let opacity = 1;
  let chroma = fx?.chroma ?? 0;
  let zb = 0;

  const win = Math.round(0.22 * fps);
  // entry
  if (tin === "glitch" && fromStart < win) {
    const k = 1 - fromStart / win;
    chroma = Math.max(chroma, 0.03 * k);
    tx += (random(`g-in-${frame}`) - 0.5) * 60 * k;
  }
  if (tin === "zoom" && fromStart < win) {
    const k = 1 - fromStart / win;
    zb = Math.max(zb, 0.45 * k);
    scale *= 1 + 0.18 * k;
  }
  if (tin === "whip" && fromStart < win) {
    const k = interpolate(fromStart, [0, win], [1, 0], clamp);
    tx += 55 * k * k * 10.8; // px (percent of 1080 * k^2)
    blurPx = Math.max(blurPx, 26 * k);
  }
  if (tin === "dip") opacity *= interpolate(fromStart, [0, 0.25 * fps], [0, 1], clamp);
  if (tin === "iris") {
    const r = interpolate(fromStart, [0, 0.32 * fps], [0, 120], { ...clamp, easing: Easing.bezier(0.33, 0, 0.2, 1) });
    if (r < 120) style.clipPath = `circle(${r}% at 50% 48%)`;
  }
  let ty = 0;
  if (tin === "push") {
    const k = interpolate(fromStart, [0, 0.3 * fps], [1, 0], { ...clamp, easing: Easing.bezier(0.16, 1, 0.3, 1) });
    ty = k * 1920;
    blurPx = Math.max(blurPx, 10 * k);
  }
  // exit
  if (tout === "glitch" && toEnd < win) {
    const k = 1 - toEnd / win;
    chroma = Math.max(chroma, 0.03 * k);
    tx += (random(`g-out-${frame}`) - 0.5) * 60 * k;
  }
  if (tout === "zoom" && toEnd < win) {
    const k = 1 - toEnd / win;
    zb = Math.max(zb, 0.45 * k);
    scale *= 1 + 0.22 * k * k;
  }
  if (tout === "whip" && toEnd < win) {
    const k = interpolate(toEnd, [0, win], [1, 0], clamp);
    tx -= 55 * k * k * 10.8;
    blurPx = Math.max(blurPx, 26 * k);
  }
  if (tout === "dip") opacity *= interpolate(toEnd, [0, 0.25 * fps], [0, 1], clamp);
  if (tout === "push") {
    const k = interpolate(toEnd, [0, 0.3 * fps], [1, 0], { ...clamp, easing: Easing.bezier(0.7, 0, 0.84, 0) });
    ty -= k * 520;
    opacity *= 1 - 0.5 * k;
  }

  if (chroma > 0.0005) effects.push(chromaticAberration({ amount: chroma }));
  if (zb > 0.01) effects.push(zoomBlur({ amount: zb }));
  if (fx?.glow) effects.push(glow({ radius: 34, intensity: fx.glow, threshold: 0.78, color: "#ffffff" }));
  if (fx?.trail) effects.push(lightTrail({ distance: fx.trail, intensity: 0.6, threshold: 0.75 }));

  style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
  if (blurPx > 0.5) style.filter = `blur(${blurPx}px)`;
  style.opacity = opacity;
  return { effects, style };
};

/** Brand-blue light leak across a cut (sequence of ~0.9 s centred on the cut). */
export const LeakOverlay: React.FC<{ seed?: number }> = ({ seed = 0 }) => {
  const frame = useCurrentFrame();
  const { durationInFrames, width, height } = useVideoConfig();
  return (
    <AbsoluteFill style={{ mixBlendMode: "screen", pointerEvents: "none", opacity: 0.5 * Math.sin(Math.PI * Math.min(1, frame / Math.max(1, durationInFrames - 1))) }}>
      <Solid
        width={width}
        height={height}
        effects={[lightLeak({ seed, hueShift: 205, progress: interpolate(frame, [0, durationInFrames - 1], [0, 1], clamp) })]}
      />
    </AbsoluteFill>
  );
};

export const FlashOverlay: React.FC = () => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const mid = durationInFrames / 2;
  const o = interpolate(frame, [mid - 2, mid, mid + 6], [0, 0.9, 0], clamp);
  return <AbsoluteFill style={{ background: "#ffffff", opacity: o, pointerEvents: "none" }} />;
};

/** Digital tear lines on a glitch cut. */
export const GlitchOverlay: React.FC = () => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const mid = durationInFrames / 2;
  const k = interpolate(Math.abs(frame - mid), [0, mid], [1, 0], clamp);
  const bars = Array.from({ length: 7 }, (_, i) => ({
    y: random(`gy-${frame}-${i}`) * 1920,
    h: 4 + random(`gh-${frame}-${i}`) * 38,
    x: (random(`gx-${frame}-${i}`) - 0.5) * 140,
    c: i % 2 ? C.sky : "#ffffff",
  }));
  return (
    <AbsoluteFill style={{ pointerEvents: "none", mixBlendMode: "screen", opacity: k }}>
      {bars.map((b, i) => (
        <div key={i} style={{ position: "absolute", left: b.x, top: b.y, width: 1080, height: b.h, background: b.c, opacity: 0.18 + 0.25 * random(`go-${frame}-${i}`) }} />
      ))}
    </AbsoluteFill>
  );
};
