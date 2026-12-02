// An edit file (edits/<id>.json) drives both tools/polish.py ("sources") and this timeline.

export type Source = {
  file: string;
  in?: number;
  out?: number;
  fit?: "cover" | "frame";
  cropX?: number;
  cropY?: number;
  stabilize?: boolean;
  slowmo?: boolean;
  grade?: "clean" | "punchy" | "natural" | "none";
};

export type Camera = {
  /** scale at shot start and end, e.g. [1, 1.08] = slow push in */
  zoom?: [number, number];
  /** offset in % of frame at start and end, e.g. [[0,0],[-3,0]] drifts left */
  pan?: [[number, number], [number, number]];
  /** quick scale bump on the first frames of the shot ("impact" on a beat) */
  punch?: boolean;
};

export type RampStep = { dur: number; speed: number };

export type ClipShot = Camera & {
  type: "clip";
  src: string;
  /** seconds into the polished clip where this shot starts */
  from?: number;
  dur: number;
  speed?: number;
  /** speed ramp: consecutive steps, durations in film seconds (sum should equal dur) */
  ramp?: RampStep[];
};

export type PhotoShot = Camera & { type: "photo"; src: string; dur: number };

export type CompareShot = {
  type: "compare";
  before: { src: string; from?: number };
  after: { src: string; from?: number };
  dur: number;
  axis?: "x" | "y";
  labels?: [string, string];
};

export type EndShot = { type: "end"; dur: number; headline?: string };

export type Shot = ClipShot | PhotoShot | CompareShot | EndShot;

export type TextOverlay = {
  /** "hook" big opener · "title" big centre line · "tag" HUD chip · "caption" sentence */
  style: "hook" | "title" | "tag" | "caption";
  /** use [brackets] to colour a word in brand blue; "\n" for a line break */
  text: string;
  start: number;
  dur: number;
  y?: number;
};

export type Edit = {
  id: string;
  title?: string;
  sources: Record<string, Source>;
  shots: Shot[];
  texts?: TextOverlay[];
  hud?: boolean;
  logoBug?: boolean;
  sweep?: boolean;
  /** cover frame (seconds) used for the poster still */
  cover?: number;
};

const PHOTO_RE = /\.(jpe?g|png|webp)$/i;
export const isPhoto = (e: Edit, key: string) => PHOTO_RE.test(e.sources[key]?.file ?? "");
export const clipPath = (e: Edit, key: string) => `clips/${e.id}/${key}.${isPhoto(e, key) ? "jpg" : "mp4"}`;
export const totalDuration = (e: Edit) => e.shots.reduce((a, s) => a + s.dur, 0);
export const shotStarts = (e: Edit) => {
  let t = 0;
  return e.shots.map((s) => {
    const start = t;
    t += s.dur;
    return start;
  });
};
