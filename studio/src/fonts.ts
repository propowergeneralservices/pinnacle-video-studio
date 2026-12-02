import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";
import { FONT_BODY, FONT_DISPLAY } from "./brand";

const display = [500, 600, 700, 800].map((w) =>
  loadFont({ family: FONT_DISPLAY, url: staticFile(`fonts/saira-latin-${w}-normal.woff2`), weight: String(w) }),
);
const body = [400, 500, 600].map((w) =>
  loadFont({ family: FONT_BODY, url: staticFile(`fonts/instrument-sans-latin-${w}-normal.woff2`), weight: String(w) }),
);
export const fontsReady = Promise.all([...display, ...body]);
