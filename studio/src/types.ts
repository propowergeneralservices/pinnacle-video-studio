// An edit file (edits/<id>.json) drives tools/polish.py + tools/ai_fx.py ("sources") and this timeline.

export type Source = {
  file: string;
  in?: number;
  out?: number;
  fit?: "cover" | "frame";
  cropX?: number;
  cropY?: number;
  stabilize?: boolean;
  slowmo?: boolean;
  grade?: string;
  ai?: Record<string, unknown>;
};

export type Look = "cinema" | "hud" | "clean";
export type Transition = "cut" | "leak" | "glitch" | "zoom" | "whip" | "flash" | "dip" | "sweep" | "iris" | "push";

export type Camera = {
  zoom?: [number, number];
  pan?: [[number, number], [number, number]];
  punch?: boolean;
};

export type RampStep = { dur: number; speed: number };

export type TextOverlay = {
  style: "hook" | "title" | "tag" | "caption" | "cine" | "mega" | "type" | "stack" | "words" | "outline";
  text: string;
  start: number;
  dur: number;
  y?: number;
  size?: number;
};

export type Fx = {
  chroma?: number; // chromatic aberration amount (0.004 subtle .. 0.02 strong)
  glow?: number; // highlight bloom intensity (0..1)
  trail?: number; // light trail distance in px
};

type ShotBase = { dur: number; tin?: Transition };

export type ClipShot = ShotBase &
  Camera & {
    type: "clip";
    src: string;
    variant?: "dof" | "parallax";
    from?: number;
    speed?: number;
    ramp?: RampStep[];
    fx?: Fx;
    /** AI depth-scan reveal: colourised depth pass wipes away to the real picture */
    scan?: { at?: number; dur?: number };
    /** text composited BEHIND the subject (needs ai.matte). Times are shot-relative. */
    behind?: TextOverlay;
    /** lock-on reticle that follows the subject (needs ai.matte) */
    reticle?: { label: string; sub?: string };
    /** AI spotlight: world dims, the cut-out subject glows (needs ai.matte). Shot-relative seconds. */
    spot?: { at?: number; dur?: number };
  };

export type PhotoShot = ShotBase & Camera & { type: "photo"; src: string; fx?: Fx };

export type Callout = { text: string; ax: number; ay: number; tx: number; ty: number };
export type FreezeShot = ShotBase & { type: "freeze"; src: string; callouts?: Callout[]; title?: string };

export type SplitShot = ShotBase & { type: "split"; panels: { src: string; from?: number; speed?: number; variant?: string }[] };

export type CompareShot = ShotBase & {
  type: "compare";
  before: { src: string; from?: number };
  after: { src: string; from?: number };
  axis?: "x" | "y";
  labels?: [string, string];
};

export type EndShot = ShotBase & { type: "end"; headline?: string };

export type Shot = ClipShot | PhotoShot | FreezeShot | SplitShot | CompareShot | EndShot;

export type Track = { x: number; y: number; w: number; h: number; cx: number; cy: number } | null;
export type ManifestEntry = { kind?: string; fps?: number; dur?: number; track?: Track[]; fgFrames?: number; freezeBox?: [number, number, number, number] };

export type Edit = {
  id: string;
  title?: string;
  look?: Look;
  sources: Record<string, Source>;
  shots: Shot[];
  texts?: TextOverlay[];
  hud?: boolean;
  logoBug?: boolean;
  sweep?: boolean;
  cover?: number;
  /** injected by tools/render.sh from studio/public/clips/<id>/manifest.json */
  manifest?: Record<string, ManifestEntry>;
};

const PHOTO_RE = /\.(jpe?g|png|webp)$/i;
export const isPhoto = (e: Edit, key: string) => PHOTO_RE.test(e.sources[key]?.file ?? "");
export const clipPath = (e: Edit, key: string, variant?: string) =>
  variant ? `clips/${e.id}/${key}_${variant}.mp4` : `clips/${e.id}/${key}.${isPhoto(e, key) ? "jpg" : "mp4"}`;
export const totalDuration = (e: Edit) => e.shots.reduce((a, s) => a + s.dur, 0);
export const shotStarts = (e: Edit) => {
  let t = 0;
  return e.shots.map((s) => {
    const start = t;
    t += s.dur;
    return start;
  });
};

/** Seconds into the polished clip shown at shot-local time `t` (handles speed ramps). */
export const sourceTime = (shot: ClipShot, t: number) => {
  const steps = shot.ramp && shot.ramp.length ? shot.ramp : [{ dur: shot.dur, speed: shot.speed ?? 1 }];
  let src = shot.from ?? 0;
  let film = 0;
  for (const st of steps) {
    if (t <= film + st.dur) return src + (t - film) * st.speed;
    src += st.dur * st.speed;
    film += st.dur;
  }
  return src;
};
