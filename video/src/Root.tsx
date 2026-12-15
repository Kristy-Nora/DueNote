import React from "react";
import { Composition } from "remotion";
import { Story } from "./Story";
import { DURATION, FPS } from "./timeline";

export const Root: React.FC = () => (
  <Composition id="Story" component={Story} durationInFrames={DURATION * FPS} fps={FPS} width={1920} height={1080} defaultProps={{ grain: true }} />
);
