import React from "react";
import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { C, EASE_OUT, FONT_DISPLAY } from "../brand";

/** Thin corner brackets: a quiet "drone camera" frame. */
export const Hud: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = interpolate(frame, [0, 0.6 * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(...EASE_OUT) });
  const L = 70 * k;
  const s: React.CSSProperties = { position: "absolute", width: L, height: L, borderColor: `${C.chrome}`, opacity: 0.5 };
  const w = 3;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div style={{ ...s, top: 150, left: 46, borderTop: `${w}px solid`, borderLeft: `${w}px solid` }} />
      <div style={{ ...s, top: 150, right: 46, borderTop: `${w}px solid`, borderRight: `${w}px solid` }} />
      <div style={{ ...s, bottom: 300, left: 46, borderBottom: `${w}px solid`, borderLeft: `${w}px solid` }} />
      <div style={{ ...s, bottom: 300, right: 46, borderBottom: `${w}px solid`, borderRight: `${w}px solid` }} />
    </AbsoluteFill>
  );
};

/** Small chrome peak + wordmark, top centre (Reels' top-left is platform UI). */
export const LogoBug: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = interpolate(frame, [0.2 * fps, 0.8 * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(...EASE_OUT) });
  return (
    <div style={{ position: "absolute", top: 196, left: 0, right: 0, display: "flex", justifyContent: "center", alignItems: "center", gap: 12, opacity: 0.92 * k }}>
      <Img src={staticFile("brand/pinnacle-icon-cut.png")} style={{ height: 62, filter: "drop-shadow(0 2px 8px rgba(0,0,0,0.6))" }} />
      <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 38, letterSpacing: "0.22em", color: C.white, textShadow: "0 0 3px rgba(2,3,6,0.9), 0 2px 14px rgba(2,3,6,0.8)" }}>
        PINNACLE
      </div>
    </div>
  );
};

/** Blue light streak across each cut. Place at film time of the cut. */
export const Sweep: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const mid = 0.2 * fps; // the cut sits at frame `mid` of this sequence
  const x = interpolate(frame, [0, mid * 2], [-60, 160], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.45, 0, 0.25, 1) });
  const flash = interpolate(frame, [mid - 3, mid, mid + 5], [0, 0.32, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ pointerEvents: "none", mixBlendMode: "screen" }}>
      <AbsoluteFill
        style={{
          background: `linear-gradient(105deg, transparent ${x - 22}%, ${C.cobalt}55 ${x - 8}%, ${C.sky}cc ${x}%, ${C.cobalt}55 ${x + 8}%, transparent ${x + 22}%)`,
        }}
      />
      <AbsoluteFill style={{ background: C.sky, opacity: flash }} />
    </AbsoluteFill>
  );
};

export const Vignette: React.FC = () => (
  <AbsoluteFill style={{ pointerEvents: "none", background: "radial-gradient(ellipse 85% 70% at 50% 45%, transparent 55%, rgba(2,3,6,0.5) 100%)" }} />
);
