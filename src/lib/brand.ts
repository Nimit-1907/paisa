/**
 * The brand colours written out, for images drawn where no stylesheet
 * exists: the app icons, the share card and the iOS launch screens. The
 * same values as the light theme in globals.css; brand.test.ts holds them
 * to it.
 */
export const BRAND = { fill: "#6548f0", on: "#ffffff" } as const;

/**
 * The phone's status bar, which takes the colour of what is under it: the
 * soft page, the white of signing in, or the violet head of Add record.
 * The same values as globals.css; brand.test.ts holds them to it.
 */
export const BAR = {
  ground: { light: "#f4f3f8", dark: "#0e0c15" },
  page: { light: "#ffffff", dark: "#0e0c15" },
  hero: { light: "#6548f0", dark: "#3d3187" },
} as const;

/** The screens on the plain page rather than the soft one. */
export const PLAIN_PAGES = /^\/(login|signup|forgot-password|reset-password)/;
