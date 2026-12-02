import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { EASE_IN_OUT, EASE_OUT } from "../brand";
import type { Camera as Cam } from "../types";

/** One transform wrapper per shot: slow push/drift plus an optional impact punch. */
export const Camera: React.FC<Cam & { dur: number; children: React.ReactNode }> = ({
  zoom = [1.0, 1.06],
  pan = [[0, 0], [0, 0]],
  punch,
  dur,
  children,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const end = Math.max(1, dur * fps);
  const p = interpolate(frame, [0, end], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(...EASE_IN_OUT),
  });
  // perceptual zoom: interpolate in log space
  const z = Math.exp(Math.log(zoom[0]) + (Math.log(zoom[1]) - Math.log(zoom[0])) * p);
  const bump = punch
    ? interpolate(frame, [0, 0.35 * fps], [0.06, 0], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
        easing: Easing.bezier(...EASE_OUT),
      })
    : 0;
  const x = pan[0][0] + (pan[1][0] - pan[0][0]) * p;
  const y = pan[0][1] + (pan[1][1] - pan[0][1]) * p;
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <AbsoluteFill style={{ transform: `translate(${x}%, ${y}%) scale(${z + bump})`, transformOrigin: "50% 50%" }}>
        {children}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
