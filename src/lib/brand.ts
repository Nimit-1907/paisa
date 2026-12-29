/**
 * The brand colours written out, for images drawn where no stylesheet
 * exists: the app icons, the share card and the iOS launch screens. The
 * same values as the light theme in globals.css; brand.test.ts holds them
 * to it.
 */
export const BRAND = { fill: "#6548f0", on: "#ffffff" } as const;

/**
 * The browser's own bar over a screen on the soft page, so there is no
 * white strip above a grey one. Dark is the same as everywhere.
 */
export const GROUND_BAR = [
  { media: "(prefers-color-scheme: light)", color: "#f4f3f8" },
  { media: "(prefers-color-scheme: dark)", color: "#0e0c15" },
];
