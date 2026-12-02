import React from "react";
import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { C, EASE_OUT, FACTS, FONT_BODY, FONT_DISPLAY } from "../brand";

const rise = (frame: number, fps: number, at: number) =>
  interpolate(frame, [at * fps, (at + 0.5) * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(...EASE_OUT) });

export const EndCard: React.FC<{ headline?: string }> = ({ headline }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const logoIn = rise(frame, fps, 0);
  const sweep = interpolate(frame, [0.35 * fps, 1.25 * fps], [-40, 140], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.45, 0, 0.25, 1) });
  const scan = interpolate(frame, [0, 2.2 * fps], [0, 100], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const logo = staticFile("brand/pinnacle-logo.png");
  const items = [
    { at: 0.55, el: <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 86, letterSpacing: "0.02em", color: C.white, textTransform: "uppercase" }}>{headline ?? FACTS.cta}</div> },
    { at: 0.7, el: <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 104, color: C.sky, textShadow: `0 0 30px ${C.electric}88` }}>{FACTS.phone}</div> },
    { at: 0.85, el: <div style={{ fontFamily: FONT_BODY, fontWeight: 500, fontSize: 44, color: C.chrome }}>{FACTS.site}</div> },
    { at: 1.0, el: <div style={{ fontFamily: FONT_BODY, fontWeight: 500, fontSize: 34, color: C.steel, marginTop: 18 }}>{FACTS.creds}</div> },
  ];
  return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse 90% 60% at 50% 42%, ${C.night} 0%, ${C.black} 75%)` }}>
      {/* faint blueprint grid + one scan line */}
      <AbsoluteFill
        style={{
          backgroundImage: `linear-gradient(${C.rule}55 1px, transparent 1px), linear-gradient(90deg, ${C.rule}55 1px, transparent 1px)`,
          backgroundSize: "90px 90px",
          maskImage: "radial-gradient(ellipse 70% 55% at 50% 45%, black 20%, transparent 80%)",
          opacity: 0.8,
        }}
      />
      <div style={{ position: "absolute", left: 0, right: 0, top: `${scan}%`, height: 2, background: `linear-gradient(90deg, transparent, ${C.sky}aa, transparent)`, opacity: scan < 100 ? 0.7 : 0 }} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 470 }}>
        <div style={{ position: "relative", width: 860, height: 343, opacity: logoIn, transform: `scale(${0.94 + 0.06 * logoIn})` }}>
          <Img src={logo} style={{ width: "100%", height: "100%" }} />
          {/* light sweep masked by the logo's own alpha */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: `linear-gradient(110deg, transparent ${sweep - 15}%, rgba(255,255,255,0.95) ${sweep}%, transparent ${sweep + 15}%)`,
              maskImage: `url(${logo})`,
              maskSize: "100% 100%",
              WebkitMaskImage: `url(${logo})`,
              WebkitMaskSize: "100% 100%",
              mixBlendMode: "screen",
            }}
          />
        </div>
        <div style={{ marginTop: 70, display: "flex", flexDirection: "column", alignItems: "center", gap: 10, textAlign: "center" }}>
          {items.map((it, i) => {
            const k = rise(frame, fps, it.at);
            return (
              <div key={i} style={{ opacity: k, transform: `translateY(${(1 - k) * 26}px)` }}>
                {it.el}
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
