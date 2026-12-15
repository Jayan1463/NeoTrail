// Light palette sampled from reference PNGs; dark theme is independently designed.
export const light = {
  background: "#FFF5E2",
  surface: "#F6E9CF",
  raised: "#EADAB9",
  text: "#231B07",
  muted: "#695A3B",
  border: "#E0CCA7",
  accent: "#FC4C20",
  olive: "#58642D",
  gold: "#D29A55",
  glass: "#FFF5E3EE",
};
export const dark = {
  background: "#1B1913",
  surface: "#28251C",
  raised: "#3A3425",
  text: "#FFF3DB",
  muted: "#C5B592",
  border: "#534936",
  accent: "#FF7046",
  olive: "#ACB974",
  gold: "#D7A45E",
  glass: "#252219ED",
};
export type Palette = typeof light;
export const metrics = {
  inset: 16,
  gap: 12,
  radius: 28,
  sheet: 32,
  target: 48,
  tabBar: 62,
  title: 36,
  heading: 28,
  body: 17,
  caption: 13,
};
// Chosen reconstruction values, not measured original spring parameters.
export const motion = {
  spring: { damping: 24, stiffness: 250, mass: 1 },
  duration: 240,
};

export const floatingBar = {
  inset: 20,
  height: 62,
  radius: 36,
  gap: 8,
  bottom: (safeInset: number) => Math.max(safeInset, 12) - 10,
};
