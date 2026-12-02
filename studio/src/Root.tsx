import React from "react";
import { CalculateMetadataFunction, Composition } from "remotion";
import { Short } from "./Short";
import { totalDuration, type Edit } from "./types";
import sample from "../../edits/_site-test.json";

const FPS = 30;

const calculateMetadata: CalculateMetadataFunction<Edit> = ({ props }) => ({
  durationInFrames: Math.max(1, Math.round(totalDuration(props) * FPS)),
});

export const RemotionRoot: React.FC = () => (
  <>
    <Composition
      id="Short"
      component={Short}
      durationInFrames={30 * FPS}
      fps={FPS}
      width={1080}
      height={1920}
      defaultProps={sample as unknown as Edit}
      calculateMetadata={calculateMetadata}
    />
  </>
);
