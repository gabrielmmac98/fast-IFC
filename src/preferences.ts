export const renderProfiles = {
  eco: { label: "Econômico", scale: 0.75, movingScale: 0.5 },
  balanced: { label: "Equilibrado", scale: 1, movingScale: 0.75 },
  high: { label: "Alta qualidade" },
} as const;

export type RenderProfile = keyof typeof renderProfiles;
export type Theme = "light" | "dark";

export function initialRenderProfile(): RenderProfile {
  const saved = localStorage.getItem("ifc-flow.profile");
  return saved === "balanced" || saved === "high" ? saved : "eco";
}

export function initialTheme(): Theme {
  const saved = localStorage.getItem("ifc-flow.theme");
  if (saved === "dark" || saved === "light") return saved;
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
