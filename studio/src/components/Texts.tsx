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

/** Cinematic lower-third: light, wide-tracked, revealed through a widening clip. */
const Cine: React.FC<{ t: TextOverlay }> = ({ t }) => {
  const { frame, fps, exit } = useEnvelope(t.dur, 0.9, 0.5);
  const k = interpolate(frame, [0, 1.0 * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(...EASE_OUT) });
  const track = 0.42 - 0.12 * k;
  const lines = t.text.split("\n");
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ background: "linear-gradient(0deg, rgba(2,3,6,0.6) 0%, rgba(2,3,6,0) 40%)", opacity: k * (1 - exit) }} />
      <div style={{ position: "absolute", top: t.y ?? 1200, left: 0, right: 0, textAlign: "center", opacity: 1 - exit, filter: `blur(${exit * 8}px)` }}>
        <div style={{ margin: "0 auto 26px", width: 220 * k, height: 2, background: `linear-gradient(90deg, transparent, ${C.sky}, transparent)` }} />
        {lines.map((line, i) => (
          <div
            key={i}
            style={{
              fontFamily: FONT_DISPLAY,
              fontWeight: i === 0 ? 600 : 500,
              fontSize: (t.size ?? 58) * (i === 0 ? 1 : 0.62),
              letterSpacing: `${track}em`,
              textTransform: "uppercase",
              color: i === 0 ? C.white : C.chrome,
              textShadow: "0 2px 20px rgba(0,0,0,0.7)",
              marginTop: i ? 14 : 0,
              clipPath: `inset(0 ${(1 - k) * 50}% 0 ${(1 - k) * 50}%)`,
              paddingLeft: `${track}em`,
            }}
          >
            <Rich text={line} />
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

/** One giant word. Used as behind-the-subject text, so no backdrop. */
const Mega: React.FC<{ t: TextOverlay }> = ({ t }) => {
  const { frame, fps, exit } = useEnvelope(t.dur, 0.6, 0.35);
  const k = interpolate(frame, [0, 0.7 * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(...EASE_OUT) });
  const drift = interpolate(frame, [0, t.dur * fps], [0, 1]);
  return (
    <AbsoluteFill style={{ alignItems: "center" }}>
      <div
        style={{
          position: "absolute",
          top: t.y ?? 620,
          width: 1400,
          left: -160,
          textAlign: "center",
          fontFamily: FONT_DISPLAY,
          fontWeight: 800,
          fontSize: t.size ?? 300,
          lineHeight: 0.9,
          letterSpacing: "-0.02em",
          textTransform: "uppercase",
          whiteSpace: "pre-line",
          color: C.white,
          opacity: k * (1 - exit),
          transform: `translateY(${(1 - k) * 120}px) scale(${1.0 + drift * 0.06})`,
          textShadow: `0 10px 60px rgba(2,3,6,0.45)`,
        }}
      >
        <Rich text={t.text} />
      </div>
    </AbsoluteFill>
  );
};

/** Terminal typewriter with a blinking sky cursor. */
const Type: React.FC<{ t: TextOverlay }> = ({ t }) => {
  const { frame, fps, exit } = useEnvelope(t.dur, 0.2, 0.25);
  const plain = t.text;
  const n = Math.floor(interpolate(frame, [0, Math.min(t.dur * 0.55, plain.length * 0.045) * fps], [0, plain.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  const blink = Math.floor(frame / (0.4 * fps)) % 2 === 0;
  return (
    <div
      style={{
        position: "absolute",
        top: t.y ?? 1240,
        left: SAFE.left,
        right: SAFE.right,
        fontFamily: FONT_DISPLAY,
        fontWeight: 600,
        fontSize: t.size ?? 52,
        letterSpacing: "0.08em",
        textTransform: "uppercase",
        color: C.white,
        whiteSpace: "pre-line",
        lineHeight: 1.25,
        opacity: 1 - exit,
        textShadow: "0 0 3px rgba(2,3,6,0.95), 0 3px 18px rgba(2,3,6,0.8)",
      }}
    >
      <span style={{ color: C.sky }}>{"> "}</span>
      {plain.slice(0, n)}
      <span style={{ display: "inline-block", width: "0.55em", height: "0.9em", marginLeft: 6, background: C.sky, verticalAlign: "-0.1em", opacity: blink ? 1 : 0, boxShadow: `0 0 12px ${C.sky}` }} />
    </div>
  );
};

/** Stacked lines that slam in one after another, last line in brand blue. */
const Stack: React.FC<{ t: TextOverlay }> = ({ t }) => {
  const { frame, fps, exit } = useEnvelope(t.dur, 0.3, 0.3);
  const lines = t.text.split("\n");
  const gap = Math.min(0.45, (t.dur * 0.5) / Math.max(1, lines.length));
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ background: "rgba(2,3,6,0.35)", opacity: 1 - exit }} />
      <div style={{ position: "absolute", top: t.y ?? 640, left: SAFE.left, right: SAFE.right }}>
        {lines.map((line, i) => {
          const d = i * gap * fps;
          const k = interpolate(frame, [d, d + 0.28 * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(...EASE_OUT) });
          const last = i === lines.length - 1;
          return (
            <div
              key={i}
              style={{
                fontFamily: FONT_DISPLAY,
                fontWeight: 800,
                fontSize: t.size ?? 112,
                lineHeight: 1.02,
                textTransform: "uppercase",
                color: last ? C.sky : C.white,
                textShadow: last ? `0 0 3px rgba(2,3,6,0.9), 0 0 40px ${C.electric}66` : "0 4px 24px rgba(0,0,0,0.6)",
                opacity: k * (1 - exit),
                transform: `translateX(${(1 - k) * -80}px) scale(${1.25 - 0.25 * k})`,
                transformOrigin: "0 50%",
              }}
            >
              <Rich text={line} />
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

/** Word-by-word pop with a small overshoot; [word] = brand blue. */
const Words: React.FC<{ t: TextOverlay }> = ({ t }) => {
  const { frame, fps, exit } = useEnvelope(t.dur, 0.2, 0.25);
  // keep [bracketed phrases] blue across spaces
  const lines = t.text.split("\n").map((l) => {
    let inB = false;
    return l.split(" ").map((w) => {
      const start = w.includes("[");
      if (start) inB = true;
      const blue = inB;
      if (w.includes("]")) inB = false;
      return { w: w.replace(/[\[\]]/g, ""), blue: blue || start };
    });
  });
  const fs = t.size ?? 104;
  let n = 0;
  const y = t.y ?? 360;
  const h = lines.length * fs * 1.04;
  return (
    <AbsoluteFill>
      {/* soft dark band so white + blue words read on bright sky or white walls */}
      <AbsoluteFill
        style={{
          background: `linear-gradient(180deg, transparent ${y - 140}px, rgba(2,3,6,0.5) ${y - 20}px, rgba(2,3,6,0.5) ${y + h + 10}px, transparent ${y + h + 130}px)`,
          opacity: interpolate(frame, [0, 0.2 * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) * (1 - exit),
        }}
      />
    <div style={{ position: "absolute", top: y, left: SAFE.left, right: SAFE.right, opacity: 1 - exit, transform: `translateY(${-exit * 20}px)` }}>
      {lines.map((ws, li) => (
        <div key={li} style={{ display: "flex", flexWrap: "wrap", columnGap: fs * 0.26 }}>
          {ws.map(({ w, blue }, wi) => {
            const d = n++ * 0.11 * fps;
            const k = interpolate(frame, [d, d + 0.22 * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
            const sc = interpolate(frame, [d, d + 0.14 * fps, d + 0.26 * fps], [0.4, 1.12, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
            return (
              <span
                key={wi}
                style={{
                  display: "inline-block",
                  fontFamily: FONT_DISPLAY,
                  fontWeight: 800,
                  fontSize: fs,
                  lineHeight: 1.04,
                  textTransform: "uppercase",
                  color: blue ? C.sky : C.white,
                  textShadow: blue ? `0 0 3px rgba(2,3,6,0.9), 0 0 36px ${C.electric}77` : "0 0 3px rgba(2,3,6,0.8), 0 4px 24px rgba(0,0,0,0.6)",
                  opacity: k,
                  transform: `scale(${sc})`,
                  transformOrigin: "50% 80%",
                }}
              >
                {w}
              </span>
            );
          })}
        </div>
      ))}
    </div>
    </AbsoluteFill>
  );
};

/** Hollow outline type that draws in, then fills solid. */
const Outline: React.FC<{ t: TextOverlay }> = ({ t }) => {
  const { frame, fps, exit } = useEnvelope(t.dur, 0.3, 0.3);
  const draw = interpolate(frame, [0, 0.45 * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(...EASE_OUT) });
  const fillK = interpolate(frame, [0.5 * fps, 0.8 * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div
      style={{
        position: "absolute",
        top: t.y ?? 700,
        left: SAFE.left - 20,
        right: SAFE.right - 60,
        textAlign: "center",
        fontFamily: FONT_DISPLAY,
        fontWeight: 800,
        fontSize: t.size ?? 170,
        lineHeight: 0.95,
        textTransform: "uppercase",
        whiteSpace: "pre-line",
        color: `rgba(250,252,254,${fillK})`,
        WebkitTextStroke: `4px ${C.white}`,
        letterSpacing: `${0.06 * (1 - draw)}em`,
        clipPath: `inset(0 ${(1 - draw) * 100}% 0 0)`,
        opacity: 1 - exit,
        transform: `scale(${1 + exit * 0.08})`,
        filter: `drop-shadow(0 4px 24px rgba(2,3,6,0.6))`,
      }}
    >
      {t.text}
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
    case "cine":
      return <Cine t={t} />;
    case "mega":
      return <Mega t={t} />;
    case "type":
      return <Type t={t} />;
    case "stack":
      return <Stack t={t} />;
    case "words":
      return <Words t={t} />;
    case "outline":
      return <Outline t={t} />;
    default:
      return <Caption t={t} />;
  }
};
