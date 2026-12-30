// Theme coordinates use lightness 0–1, chroma and hue in degrees.
export function oklch(lightness: number, chroma: number, hue: number, alpha = 1): string {
  return `oklch(${lightness} ${chroma} ${hue}${alpha === 1 ? '' : ' / ' + alpha})`;
}

function srgbByte(linear: number) {
  const srgb = linear <= 0.0031308 ? 12.92 * linear : 1.055 * linear ** (1 / 2.4) - 0.055;
  return Math.round(255 * Math.min(1, Math.max(0, srgb)));
}

// OKLCH → Oklab → linear sRGB. Three.js expects sRGB for numeric and hex input
// and performs its own conversion to the working space.
export function channels(lightness: number, chroma: number, hue: number): [number, number, number] {
  const radians = hue * Math.PI / 180;
  const axisA = chroma * Math.cos(radians), axisB = chroma * Math.sin(radians);
  const long = (lightness + 0.3963377774 * axisA + 0.2158037573 * axisB) ** 3;
  const medium = (lightness - 0.1055613458 * axisA - 0.0638541728 * axisB) ** 3;
  const short = (lightness - 0.0894841775 * axisA - 1.2914855480 * axisB) ** 3;
  return [
    srgbByte(4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short),
    srgbByte(-1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short),
    srgbByte(-0.0041960863 * long - 0.7034186147 * medium + 1.7076147010 * short),
  ];
}

export function rgb24(lightness: number, chroma: number, hue: number): number {
  const [red, green, blue] = channels(lightness, chroma, hue);
  return (red << 16) | (green << 8) | blue;
}

export function hexFromRgb(color: number): string {
  return '#' + color.toString(16).padStart(6, '0');
}

export function hex(lightness: number, chroma: number, hue: number): string {
  return hexFromRgb(rgb24(lightness, chroma, hue));
}

export function rgba(lightness: number, chroma: number, hue: number, alpha: number): string {
  return `rgba(${channels(lightness, chroma, hue).join(',')},${alpha})`;
}

// Shared OKLCH pigments for the interface, map symbols and world cues.
export const hudPigments = {
  mapBackground: [0.138644, 0.007726, 255.503],
  ink: [0.912906, 0.010526, 219.595],
  enemy: [0.66299, 0.142, 46.768],
  big: [0.61723, 0.188519, 28.675],
  ally: [0.794399, 0.067311, 223.565],
  supply: [0.864635, 0.099379, 153.276],
  objective: [0.825968, 0.112632, 92.156],
  side: [0.822207, 0.08953, 137.594],
  extract: [0.928157, 0.036538, 216.013],
  danger: [0.646673, 0.182239, 28.285],
  low: [0.743475, 0.143187, 54.991],
  warn: [0.786274, 0.117291, 78.643],
  base: [0.779973, 0.102925, 40.938],
  garrison: [0.729022, 0.180502, 1.756],
  screen: [0.751197, 0.161806, 47.321],
  sealed: [0.598444, 0.078691, 42.237],
  furnace: [0.815638, 0.146961, 69.668],
  player: [0.825318, 0.103152, 234.516],
  speaker: [0.82083, 0.14859, 72.105],
  structure: [0.909681, 0.144008, 95.112],
  you: [0.957996, 0.021283, 245.851],
} as const;
