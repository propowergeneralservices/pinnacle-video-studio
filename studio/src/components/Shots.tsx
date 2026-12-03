import React from "react";
import { Video } from "@remotion/media";
import { AbsoluteFill, Easing, Img, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { outline } from "@remotion/effects/outline";
import { C, EASE_IN_OUT, EASE_OUT, FONT_BODY, FONT_DISPLAY } from "../brand";
import {
  clipPath,
  isPhoto,
  sourceTime,
  type ClipShot,
  type CompareShot,
  type Edit,
  type FreezeShot,
  type PhotoShot,
  type SplitShot,
  type Transition,
} from "../types";
import { Camera } from "./Camera";
import { TextLayer } from "./Texts";
import { useShotTreatment } from "./Transitions";

type VideoEffects = React.ComponentProps<typeof Video>["effects"];
const fill: React.CSSProperties = { width: "100%", height: "100%", objectFit: "cover" };
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

type Common = { edit: Edit; tout?: Transition };

/** The moving picture of a clip (ramp-aware), used for the base layer and the scan layer. */
const ClipVideo: React.FC<{ src: string; shot: ClipShot; effects?: VideoEffects }> = ({ src, shot, effects }) => {
  const { fps } = useVideoConfig();
  const steps = shot.ramp && shot.ramp.length ? shot.ramp : [{ dur: shot.dur, speed: shot.speed ?? 1 }];
  let film = 0;
  let source = shot.from ?? 0;
  return (
    <>
      {steps.map((st, i) => {
        const el = (
          <Sequence key={i} from={Math.round(film * fps)} durationInFrames={Math.max(1, Math.round(st.dur * fps))} name={`speed ${st.speed}x`}>
            <Video src={src} muted trimBefore={Math.round(source * fps)} playbackRate={st.speed} style={fill} objectFit="cover" effects={effects} />
          </Sequence>
        );
        film += st.dur;
        source += st.dur * st.speed;
        return el;
      })}
    </>
  );
};

/** Lock-on reticle around the tracked subject (clip pixel space, rides inside the camera). */
const Reticle: React.FC<{ box: { x: number; y: number; w: number; h: number }; label: string; sub?: string }> = ({ box, label, sub }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const lock = interpolate(frame, [0.15 * fps, 0.6 * fps], [0, 1], { ...clamp, easing: Easing.bezier(...EASE_OUT) });
  const pad = 30 + (1 - lock) * 160;
  const x = box.x - pad;
  const y = box.y - pad;
  const w = box.w + pad * 2;
  const h = box.h + pad * 2;
  const L = Math.min(70, w / 4);
  const col = lock > 0.98 ? C.sky : C.white;
  const corner = (s: React.CSSProperties) => <div style={{ position: "absolute", width: L, height: L, borderColor: col, ...s }} />;
  const labelIn = interpolate(frame, [0.55 * fps, 0.85 * fps], [0, 1], clamp);
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div style={{ position: "absolute", left: x, top: y, width: w, height: h, filter: `drop-shadow(0 0 8px ${C.electric})` }}>
        {corner({ left: 0, top: 0, borderTop: "4px solid", borderLeft: "4px solid" })}
        {corner({ right: 0, top: 0, borderTop: "4px solid", borderRight: "4px solid" })}
        {corner({ left: 0, bottom: 0, borderBottom: "4px solid", borderLeft: "4px solid" })}
        {corner({ right: 0, bottom: 0, borderBottom: "4px solid", borderRight: "4px solid" })}
        <div style={{ position: "absolute", left: w / 2 - 14, top: h / 2 - 1, width: 28, height: 2, background: col, opacity: 0.8 }} />
        <div style={{ position: "absolute", left: w / 2 - 1, top: h / 2 - 14, width: 2, height: 28, background: col, opacity: 0.8 }} />
      </div>
      <div
        style={{
          position: "absolute",
          left: Math.min(1080 - 520, Math.max(60, x)),
          top: Math.min(1400, y + h + 18),
          opacity: labelIn,
          clipPath: `inset(0 ${(1 - labelIn) * 100}% 0 0)`,
          background: "rgba(2,3,6,0.72)",
          borderLeft: `5px solid ${C.sky}`,
          padding: "12px 20px",
        }}
      >
        <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 36, letterSpacing: "0.14em", color: C.white }}>
          {label}
          <span style={{ color: C.sky }}>{lock > 0.98 ? "  ● LOCKED" : ""}</span>
        </div>
        {sub ? <div style={{ fontFamily: FONT_BODY, fontWeight: 500, fontSize: 28, color: C.chrome, marginTop: 4 }}>{sub}</div> : null}
      </div>
    </AbsoluteFill>
  );
};

export const ClipView: React.FC<Common & { shot: ClipShot }> = ({ edit, shot, tout }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const durF = Math.round(shot.dur * fps);
  const { effects, style } = useShotTreatment(durF, shot.tin, tout, shot.fx);
  const src = staticFile(clipPath(edit, shot.src, shot.variant));
  const m = edit.manifest?.[shot.src];
  const srcFps = m?.fps ?? 30;
  const idx = Math.max(0, Math.min((m?.fgFrames ?? 1) - 1, Math.round(sourceTime(shot, frame / fps) * srcFps)));
  const hasFg = !!m?.fgFrames && (!!shot.behind || !!shot.spot);
  const box = m?.track?.[idx] ?? null;

  // scan reveal: colourised depth pass on top, a bright scan line wipes it away top -> bottom
  const scanAt = (shot.scan?.at ?? 0.35) * fps;
  const scanDur = (shot.scan?.dur ?? 1.1) * fps;
  const reveal = shot.scan ? interpolate(frame, [scanAt, scanAt + scanDur], [0, 100], { ...clamp, easing: Easing.bezier(...EASE_IN_OUT) }) : 100;

  // spotlight: dim + desaturate the world, subject (AI matte) stays bright with a glowing outline
  const spAt = (shot.spot?.at ?? 0.25) * fps;
  const spDur = (shot.spot?.dur ?? shot.dur - 0.5) * fps;
  const sp = shot.spot
    ? Math.min(
        interpolate(frame, [spAt, spAt + 0.35 * fps], [0, 1], { ...clamp, easing: Easing.bezier(...EASE_OUT) }),
        interpolate(frame, [spAt + spDur - 0.3 * fps, spAt + spDur], [1, 0], clamp),
      )
    : 0;
  const fgFile = staticFile(`clips/${edit.id}/${shot.src}_fg/${String(idx).padStart(5, "0")}.png`);

  return (
    <AbsoluteFill style={style}>
      <Camera zoom={shot.zoom} pan={shot.pan} punch={shot.punch} dur={shot.dur}>
        <AbsoluteFill style={sp > 0 ? { filter: `brightness(${1 - 0.6 * sp}) saturate(${1 - 0.7 * sp}) blur(${sp * 3}px)` } : undefined}>
          <ClipVideo src={src} shot={shot} effects={effects as VideoEffects} />
        </AbsoluteFill>
        {shot.scan && reveal < 100 ? (
          <AbsoluteFill style={{ clipPath: `inset(${reveal}% 0 0 0)` }}>
            <ClipVideo src={staticFile(clipPath(edit, shot.src, "scan"))} shot={shot} />
          </AbsoluteFill>
        ) : null}
        {shot.scan && reveal > 0 && reveal < 100 ? (
          <div style={{ position: "absolute", left: 0, right: 0, top: `${reveal}%`, height: 6, background: C.white, boxShadow: `0 0 30px 10px ${C.sky}, 0 0 90px 30px ${C.electric}99` }} />
        ) : null}
      </Camera>
      {hasFg && shot.behind ? (
        <>
          <Sequence from={Math.round(shot.behind.start * fps)} durationInFrames={Math.max(1, Math.round(shot.behind.dur * fps))} layout="none">
            <TextLayer t={shot.behind} />
          </Sequence>
          <Camera zoom={shot.zoom} pan={shot.pan} punch={shot.punch} dur={shot.dur}>
            <Img src={fgFile} style={fill} />
          </Camera>
        </>
      ) : null}
      {hasFg && shot.spot && sp > 0.01 ? (
        <Camera zoom={shot.zoom} pan={shot.pan} punch={shot.punch} dur={shot.dur}>
          <AbsoluteFill style={{ filter: `drop-shadow(0 0 ${18 * sp}px ${C.sky})` }}>
            <Img src={fgFile} style={fill} effects={[outline({ width: 4 * sp, color: C.sky, opacity: sp })]} />
          </AbsoluteFill>
        </Camera>
      ) : null}
      {shot.reticle && box ? (
        <Camera zoom={shot.zoom} pan={shot.pan} punch={shot.punch} dur={shot.dur}>
          <Reticle box={box} label={shot.reticle.label} sub={shot.reticle.sub} />
        </Camera>
      ) : null}
    </AbsoluteFill>
  );
};

export const PhotoView: React.FC<Common & { shot: PhotoShot }> = ({ edit, shot, tout }) => {
  const { fps } = useVideoConfig();
  const { effects, style } = useShotTreatment(Math.round(shot.dur * fps), shot.tin, tout, shot.fx);
  return (
    <AbsoluteFill style={style}>
      <Camera zoom={shot.zoom ?? [1.04, 1.14]} pan={shot.pan} punch={shot.punch} dur={shot.dur}>
        <Img src={staticFile(clipPath(edit, shot.src))} style={fill} effects={effects as React.ComponentProps<typeof Img>["effects"]} />
      </Camera>
    </AbsoluteFill>
  );
};

/** Freeze frame: the world dims and blurs, the AI-cut-out subject pops forward with an outline and callouts. */
export const FreezeView: React.FC<Common & { shot: FreezeShot }> = ({ edit, shot, tout }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { style } = useShotTreatment(Math.round(shot.dur * fps), shot.tin, tout);
  const k = interpolate(frame, [0.1 * fps, 0.55 * fps], [0, 1], { ...clamp, easing: Easing.bezier(...EASE_OUT) });
  const box = edit.manifest?.[shot.src]?.freezeBox ?? [340, 700, 400, 400];
  const ox = ((box[0] + box[2] / 2) / 1080) * 100;
  const oy = ((box[1] + box[3] / 2) / 1920) * 100;
  const base = `clips/${edit.id}/${shot.src}_freeze`;
  return (
    <AbsoluteFill style={style}>
      <Img src={staticFile(`${base}_bg.jpg`)} style={{ ...fill, filter: `blur(${k * 14}px) brightness(${1 - k * 0.55}) saturate(${1 - k * 0.6})`, transform: `scale(${1 + k * 0.04})` }} />
      <AbsoluteFill style={{ background: `radial-gradient(circle at ${ox}% ${oy}%, ${C.electric}${Math.round(k * 60).toString(16).padStart(2, "0")} 0%, transparent 45%)` }} />
      <AbsoluteFill style={{ transform: `scale(${1 + k * 0.1})`, transformOrigin: `${ox}% ${oy}%` }}>
        <Img src={staticFile(`${base}_fg.png`)} style={fill} effects={k > 0.05 ? [outline({ width: 5 * k, color: C.sky, opacity: k })] : []} />
      </AbsoluteFill>
      {(shot.callouts ?? []).map((c, i) => {
        const d = (0.6 + i * 0.28) * fps;
        const p = interpolate(frame, [d, d + 0.35 * fps], [0, 1], { ...clamp, easing: Easing.bezier(...EASE_OUT) });
        const t = interpolate(frame, [d + 0.25 * fps, d + 0.55 * fps], [0, 1], clamp);
        const len = Math.hypot(c.tx - c.ax, c.ty - c.ay);
        const ang = (Math.atan2(c.ty - c.ay, c.tx - c.ax) * 180) / Math.PI;
        const right = c.tx >= c.ax;
        return (
          <React.Fragment key={i}>
            <div style={{ position: "absolute", left: c.ax - 9, top: c.ay - 9, width: 18, height: 18, borderRadius: 9, border: `3px solid ${C.sky}`, opacity: p, boxShadow: `0 0 14px ${C.sky}` }} />
            <div style={{ position: "absolute", left: c.ax, top: c.ay - 1.5, width: len * p, height: 3, background: C.sky, transform: `rotate(${ang}deg)`, transformOrigin: "0 50%" }} />
            <div
              style={{
                position: "absolute",
                top: c.ty - 30,
                ...(right ? { left: c.tx + 10 } : { right: 1080 - c.tx + 10 }),
                fontFamily: FONT_DISPLAY,
                fontWeight: 700,
                fontSize: 40,
                letterSpacing: "0.1em",
                textTransform: "uppercase",
                color: C.white,
                background: "rgba(2,3,6,0.6)",
                padding: "8px 16px",
                opacity: t,
                clipPath: right ? `inset(0 ${(1 - t) * 100}% 0 0)` : `inset(0 0 0 ${(1 - t) * 100}%)`,
              }}
            >
              {c.text}
            </div>
          </React.Fragment>
        );
      })}
    </AbsoluteFill>
  );
};

/** Three vertical panels of different moments, sliding in on a stagger. */
export const SplitView: React.FC<Common & { shot: SplitShot }> = ({ edit, shot, tout }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { style } = useShotTreatment(Math.round(shot.dur * fps), shot.tin, tout);
  const n = shot.panels.length;
  const pw = 1080 / n;
  return (
    <AbsoluteFill style={{ ...style, background: C.black }}>
      {shot.panels.map((p, i) => {
        const d = i * 0.12 * fps;
        const k = interpolate(frame, [d, d + 0.45 * fps], [0, 1], { ...clamp, easing: Easing.bezier(...EASE_OUT) });
        return (
          <div key={i} style={{ position: "absolute", left: i * pw + 4, top: 0, width: pw - 8, height: 1920, overflow: "hidden", transform: `translateY(${(1 - k) * (i % 2 ? -1 : 1) * 1920}px)` }}>
            <div style={{ position: "absolute", left: -(1080 - pw) / 2, width: 1080, height: 1920 }}>
              <Video src={staticFile(clipPath(edit, p.src, p.variant))} muted trimBefore={Math.round((p.from ?? 0) * fps)} playbackRate={p.speed ?? 1} style={fill} objectFit="cover" />
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

const Media: React.FC<{ edit: Edit; src: string; from?: number }> = ({ edit, src, from = 0 }) => {
  const { fps } = useVideoConfig();
  return isPhoto(edit, src) ? (
    <Img src={staticFile(clipPath(edit, src))} style={fill} />
  ) : (
    <Video src={staticFile(clipPath(edit, src))} muted trimBefore={Math.round(from * fps)} style={fill} objectFit="cover" />
  );
};

/** Before/after reveal (only for real same-surface pairs). */
export const CompareView: React.FC<Common & { shot: CompareShot }> = ({ edit, shot }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const a = 0.55 * fps;
  const b = Math.max(a + 1, (shot.dur - 0.7) * fps);
  const p = interpolate(frame, [a, b], [0, 100], { ...clamp, easing: Easing.bezier(...EASE_IN_OUT) });
  const clip = (shot.axis ?? "x") === "x" ? `inset(0 ${100 - p}% 0 0)` : `inset(0 0 ${100 - p}% 0)`;
  return (
    <Camera zoom={[1.02, 1.07]} dur={shot.dur}>
      <AbsoluteFill>
        <Media edit={edit} src={shot.before.src} from={shot.before.from} />
      </AbsoluteFill>
      <AbsoluteFill style={{ clipPath: clip }}>
        <Media edit={edit} src={shot.after.src} from={shot.after.from} />
      </AbsoluteFill>
    </Camera>
  );
};
