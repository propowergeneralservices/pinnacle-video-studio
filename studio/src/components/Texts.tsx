import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { C, EASE_IN, EASE_OUT, FONT_BODY, FONT_DISPLAY, SAFE } from "../brand";
import type { TextOverlay } from "../types";

/** "[word]" -> brand-blue gradient word. */
const Rich: React.FC<{ text: string }> = ({ text }) => (
  <>
    {text.split(/(\[[^\]]+\])/g).map((part, i) =>
      part.startsWith("[") ? (
        <span
          key={i}
          style={{
            color: C.sky,
            textShadow: `0 0 3px rgba(2,3,6,0.9), 0 3px 18px rgba(2,3,6,0.75), 0 0 34px ${C.electric}55`,
          }}
        >
          {part.slice(1, -1)}
        </span>
      ) : (
        <span key={i}>{part}</span>
      ),
    )}
  </>
);

const useEnvelope = (dur: number, inS = 0.45, outS = 0.32) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const end = dur * fps;
  const enter = interpolate(frame, [0, inS * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(...EASE_OUT) });
  const exit = interpolate(frame, [end - outS * fps, end], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(...EASE_IN) });
  return { frame, fps, enter, exit };
};

/** Big opener: each line rises out of a mask, 90 ms stagger. */
const Hook: React.FC<{ t: TextOverlay }> = ({ t }) => {
  const { frame, fps, exit } = useEnvelope(t.dur);
  const lines = t.text.split("\n");
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(2,3,6,0.72) 0%, rgba(2,3,6,0.38) 32%, rgba(2,3,6,0) 52%)", opacity: 1 - exit }} />
      <div style={{ position: "absolute", top: t.y ?? 330, left: SAFE.left, right: 60, textAlign: "left" }}>
        {lines.map((line, i) => {
          const d = i * 0.09 * fps;
          const rise = interpolate(frame, [d, d + 0.5 * fps], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(...EASE_OUT) });
          return (
            <div key={i} style={{ overflow: "hidden", paddingBottom: 6 }}>
              <div
                style={{
                  fontFamily: FONT_DISPLAY,
                  fontWeight: 800,
                  fontSize: 116,
                  lineHeight: 1.0,
                  letterSpacing: "-0.01em",
                  textTransform: "uppercase",
                  color: C.white,
                  textShadow: "0 4px 24px rgba(0,0,0,0.55)",
                  transform: `translateY(${rise * 110 - exit * 30}%)`,
                  opacity: 1 - exit,
                }}
              >
                <Rich text={line} />
              </div>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

const Title: React.FC<{ t: TextOverlay }> = ({ t }) => {
  const { enter, exit } = useEnvelope(t.dur);
  return (
    <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "center" }}>
      <div
        style={{
          position: "absolute",
          top: t.y ?? 760,
          left: SAFE.left,
          right: SAFE.right - 70,
          textAlign: "center",
          fontFamily: FONT_DISPLAY,
          fontWeight: 800,
          fontSize: 104,
          lineHeight: 1.02,
          textTransform: "uppercase",
          color: C.white,
          textShadow: "0 4px 30px rgba(0,0,0,0.6)",
          opacity: enter * (1 - exit),
          transform: `translateY(${(1 - enter) * 40 - exit * 20}px) scale(${0.96 + 0.04 * enter})`,
          whiteSpace: "pre-line",
        }}
      >
        <Rich text={t.text} />
      </div>
    </AbsoluteFill>
  );
};

/** HUD chip: dark glass, blue rail, wipes open left to right. */
const Tag: React.FC<{ t: TextOverlay }> = ({ t }) => {
  const { enter, exit } = useEnvelope(t.dur, 0.5, 0.3);
  return (
    <div
      style={{
        position: "absolute",
        top: t.y ?? 1230,
        left: SAFE.left,
        display: "flex",
        alignItems: "center",
        gap: 20,
        padding: "20px 34px 20px 26px",
        background: "rgba(7,12,24,0.74)",
        borderLeft: `6px solid ${C.electric}`,
        borderRadius: 4,
        boxShadow: `0 0 40px ${C.cobalt}40`,
        clipPath: `inset(0 ${(1 - enter) * 100}% 0 0)`,
        opacity: 1 - exit,
      }}
    >
      <div style={{ width: 16, height: 16, borderRadius: 8, background: C.sky, boxShadow: `0 0 14px ${C.sky}` }} />
      <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 46, letterSpacing: "0.12em", color: C.ink, textTransform: "uppercase", whiteSpace: "pre-line", lineHeight: 1.1 }}>
        <Rich text={t.text} />
      </div>
    </div>
  );
};

const Caption: React.FC<{ t: TextOverlay }> = ({ t }) => {
  const { enter, exit } = useEnvelope(t.dur, 0.3, 0.25);
  return (
    <div
      style={{
        position: "absolute",
        top: t.y ?? 1180,
        left: SAFE.left,
        right: SAFE.right - 70,
        textAlign: "center",
        fontFamily: FONT_BODY,
        fontWeight: 600,
        fontSize: 62,
        lineHeight: 1.2,
        color: C.white,
        textShadow: "0 2px 3px rgba(0,0,0,0.7), 0 4px 22px rgba(0,0,0,0.55)",
        opacity: enter * (1 - exit),
        transform: `translateY(${(1 - enter) * 18}px)`,
        whiteSpace: "pre-line",
      }}
    >
      <Rich text={t.text} />
    </div>
  );
};

export const TextLayer: React.FC<{ t: TextOverlay }> = ({ t }) => {
  switch (t.style) {
    case "hook":
      return <Hook t={t} />;
    case "title":
      return <Title t={t} />;
    case "tag":
      return <Tag t={t} />;
    default:
      return <Caption t={t} />;
  }
};
