import React from "react";
import { AbsoluteFill, Easing, Img, interpolate, random, Solid, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { lightLeak } from "@remotion/effects/light-leak";
import { C, EASE_OUT, FACTS, FONT_BODY, FONT_DISPLAY } from "../brand";
import type { Look } from "../types";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const rise = (frame: number, fps: number, at: number, len = 0.5) =>
  interpolate(frame, [at * fps, (at + len) * fps], [0, 1], { ...clamp, easing: Easing.bezier(...EASE_OUT) });

const Logo: React.FC<{ sweepAt: number; w?: number }> = ({ sweepAt, w = 860 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const logo = staticFile("brand/pinnacle-logo.png");
  const sweep = interpolate(frame, [sweepAt * fps, (sweepAt + 0.9) * fps], [-40, 140], { ...clamp, easing: Easing.bezier(0.45, 0, 0.25, 1) });
  return (
    <div style={{ position: "relative", width: w, height: (w * 479) / 1200 }}>
      <Img src={logo} style={{ width: "100%", height: "100%" }} />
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
  );
};

const Lines: React.FC<{ headline?: string; start: number; step: number; big?: boolean }> = ({ headline, start, step, big }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const items = [
    <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 84, color: C.white, textTransform: "uppercase" }}>{headline ?? FACTS.cta}</div>,
    <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: big ? 128 : 104, color: C.sky, textShadow: `0 0 30px ${C.electric}88` }}>{FACTS.phone}</div>,
    <div style={{ fontFamily: FONT_BODY, fontWeight: 500, fontSize: 44, color: C.chrome }}>{FACTS.site}</div>,
    <div style={{ fontFamily: FONT_BODY, fontWeight: 500, fontSize: 34, color: C.steel, marginTop: 18 }}>{FACTS.creds}</div>,
  ];
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, textAlign: "center" }}>
      {items.map((el, i) => {
        const k = rise(frame, fps, start + i * step);
        return (
          <div key={i} style={{ opacity: k, transform: `translateY(${(1 - k) * 26}px)` }}>
            {el}
          </div>
        );
      })}
    </div>
  );
};

/** Cinema: slow, warm-blue light leak breathing behind the logo. */
const CinemaEnd: React.FC<{ headline?: string }> = ({ headline }) => {
  const frame = useCurrentFrame();
  const { fps, width, height, durationInFrames } = useVideoConfig();
  const logoIn = rise(frame, fps, 0.15, 1.1);
  return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse 90% 60% at 50% 40%, ${C.night} 0%, ${C.black} 78%)` }}>
      <AbsoluteFill style={{ mixBlendMode: "screen", opacity: 0.2, filter: "saturate(0.6)" }}>
        <Solid width={width} height={height} effects={[lightLeak({ seed: 7, hueShift: 210, progress: interpolate(frame, [0, durationInFrames], [0.15, 0.85]) })]} />
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 480 }}>
        <div style={{ opacity: logoIn, filter: `blur(${(1 - logoIn) * 14}px)`, transform: `scale(${1.08 - 0.08 * logoIn})` }}>
          <Logo sweepAt={0.9} />
        </div>
        <div style={{ marginTop: 70 }}>
          <Lines headline={headline} start={0.9} step={0.22} />
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** HUD: grid + boot-up glitch on the logo. */
const HudEnd: React.FC<{ headline?: string }> = ({ headline }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const scan = interpolate(frame, [0, 1.6 * fps], [0, 100], clamp);
  const boot = frame < 0.45 * fps;
  const jitter = boot ? (random(`e-${frame}`) - 0.5) * 40 : 0;
  const vis = boot ? (random(`v-${frame}`) > 0.35 ? 1 : 0.15) : 1;
  return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse 90% 60% at 50% 42%, ${C.night} 0%, ${C.black} 75%)` }}>
      <AbsoluteFill
        style={{
          backgroundImage: `linear-gradient(${C.rule}66 1px, transparent 1px), linear-gradient(90deg, ${C.rule}66 1px, transparent 1px)`,
          backgroundSize: "90px 90px",
          maskImage: "radial-gradient(ellipse 70% 55% at 50% 45%, black 20%, transparent 80%)",
          clipPath: `inset(0 0 ${100 - scan}% 0)`,
        }}
      />
      <div style={{ position: "absolute", left: 0, right: 0, top: `${scan}%`, height: 3, background: C.sky, boxShadow: `0 0 24px ${C.sky}`, opacity: scan < 100 ? 0.8 : 0 }} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 470 }}>
        <div style={{ opacity: vis, transform: `translateX(${jitter}px)` }}>
          <Logo sweepAt={0.6} />
        </div>
        <div style={{ marginTop: 70 }}>
          <Lines headline={headline} start={0.55} step={0.14} />
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** Clean: white-on-black minimal, phone number is the hero. */
const CleanEnd: React.FC<{ headline?: string }> = ({ headline }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = rise(frame, fps, 0, 0.6);
  const line = rise(frame, fps, 0.35, 0.7);
  return (
    <AbsoluteFill style={{ background: C.black }}>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 520 }}>
        <div style={{ opacity: k, transform: `translateY(${(1 - k) * 20}px)` }}>
          <Logo sweepAt={0.5} w={720} />
        </div>
        <div style={{ width: 600 * line, height: 2, background: `linear-gradient(90deg, transparent, ${C.cobalt}, transparent)`, margin: "60px 0 40px" }} />
        <Lines headline={headline} start={0.5} step={0.16} big />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export const EndCard: React.FC<{ headline?: string; look?: Look }> = ({ headline, look }) =>
  look === "cinema" ? <CinemaEnd headline={headline} /> : look === "clean" ? <CleanEnd headline={headline} /> : <HudEnd headline={headline} />;
