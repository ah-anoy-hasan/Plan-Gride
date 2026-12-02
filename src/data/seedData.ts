export const MEMBER_COLOR_PALETTE = [
  '#1D4ED8', // Cobalt
  '#0F766E', // Deep Teal
  '#B45309', // Ochre
  '#4338CA', // Indigo
  '#334155', // Slate
  '#9D174D', // Crimson Rose
];

// Curated distinct colors for projects and tasks (reserving #16A34A green, #DC2626 red, #64748B grey for task states)
export const PROJECT_COLOR_PALETTE = [
  '#1D4ED8', // Cobalt
  '#0F766E', // Deep Teal
  '#4338CA', // Indigo
  '#D97706', // Amber
  '#6D28D9', // Violet
  '#0284C7', // Sky
  '#A21CAF', // Fuchsia
  '#0E7490', // Cyan
  '#C2410C', // Burnt Orange
  '#BE185D', // Berry
  '#1E40AF', // Royal Navy
  '#7E22CE', // Plum
];

export const TASK_COLOR_PALETTE = [
  '#2563EB', // Blue
  '#0D9488', // Teal
  '#4F46E5', // Indigo
  '#D97706', // Amber
  '#7C3AED', // Violet
  '#0284C7', // Ocean
  '#C026D3', // Magenta
  '#0891B2', // Cyan
  '#EA580C', // Tangerine
  '#DB2777', // Pink
  '#1E40AF', // Navy
  '#9333EA', // Purple
];

export function pickUniqueColor(
  usedColors: (string | undefined)[],
  palette: string[],
  fallbackSeed?: string
): string {
  const usedSet = new Set(
    usedColors
      .filter((c): c is string => Boolean(c))
      .map((c) => c.toUpperCase())
  );
  const unused = palette.find((c) => !usedSet.has(c.toUpperCase()));
  if (unused) return unused;

  if (fallbackSeed) {
    let hash = 0;
    for (let i = 0; i < fallbackSeed.length; i++) {
      hash = (hash * 31 + fallbackSeed.charCodeAt(i)) >>> 0;
    }
    return palette[hash % palette.length];
  }

  return palette[usedColors.length % palette.length];
}

export function getFallbackColor(
  explicitColor: string | undefined,
  id: string,
  palette: string[]
): string {
  if (explicitColor) return explicitColor;
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return palette[hash % palette.length];
}
