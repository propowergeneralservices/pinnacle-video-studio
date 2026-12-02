// Pinnacle Drone Services brand tokens, quoted from pinnacledroneservicesllc.com CSS (Dec 2026).
export const C = {
  black: "#020306", // --color-black / hangar
  night: "#021230", // --color-night
  panel: "#070c18", // --color-panel
  rule: "#1e2738", // --color-rule
  cobalt: "#0070e0", // --color-cobalt
  cobaltDeep: "#015bb8",
  electric: "#0084ff", // --color-electric
  sky: "#4ec3ff", // --color-sky / focus
  chrome: "#c9d1db", // --color-chrome
  steel: "#a3aebf", // --color-steel / fog
  ink: "#f4f7fb", // --color-ink
  white: "#fafcfe", // --color-white
} as const;

export const FONT_DISPLAY = "Saira"; // site --font-display
export const FONT_BODY = "Instrument Sans"; // site --font-sans

// Business facts used on screen. Every line here is published on the website.
export const FACTS = {
  phone: "651-381-1281",
  site: "pinnacledroneservicesllc.com",
  cta: "Request a quote",
  creds: "FAA Part 107 certified · Fully insured",
  town: "Hastings, MN",
};

// Instagram / Facebook Reels safe area on 1080x1920 (working assumption):
// keep critical content out of the top ~11%, bottom ~24% and right ~13%.
export const SAFE = { top: 210, bottom: 460, left: 70, right: 140 };

export const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const EASE_IN: [number, number, number, number] = [0.7, 0, 0.84, 0];
export const EASE_IN_OUT: [number, number, number, number] = [0.65, 0, 0.35, 1];
