/**
 * What the game is built with, as its credits name it. The sounds are not here: they are read from
 * public/audio/credits.json, which scripts/sounds/build.py writes. A test holds this list to package.json.
 */
export interface Work {
  name: string;
  by: string;
  licence: string;
  /** The packages of the game that are this work. */
  packages: string[];
}

const OFL = "SIL Open Font License 1.1";

export const FONTS: Work[] = [
  { name: "Big Shoulders Display", by: "Patric King", licence: OFL, packages: ["@fontsource/big-shoulders-display"] },
  { name: "Archivo", by: "Omnibus-Type", licence: OFL, packages: ["@fontsource-variable/archivo"] },
];

export const LIBRARIES: Work[] = [
  { name: "React", by: "Meta", licence: "MIT", packages: ["react", "react-dom"] },
  { name: "Motion", by: "Matt Perry", licence: "MIT", packages: ["motion"] },
  { name: "GSAP", by: "GreenSock", licence: "Licence GSAP sans frais", packages: ["gsap"] },
  { name: "Howler", by: "James Simpson", licence: "MIT", packages: ["howler"] },
  { name: "Zustand", by: "Paul Henschel", licence: "MIT", packages: ["zustand"] },
  { name: "TanStack Virtual", by: "Tanner Linsley", licence: "MIT", packages: ["@tanstack/react-virtual"] },
  {
    name: "Capacitor", by: "Ionic", licence: "MIT",
    packages: ["@capacitor/core", "@capacitor/android", "@capacitor/app", "@capacitor/haptics", "@capacitor/preferences"],
  },
  { name: "flag-icons", by: "Panayiotis Lipiridis", licence: "MIT", packages: ["flag-icons"] },
];
