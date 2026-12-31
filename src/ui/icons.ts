// Line-art glyphs (24×24, drawn with currentColor strokes).

/** Called strikes, by STRIKES[id].kind, and the turrets of one, by TURRETS[id].gun. */
const CALLS: Record<string, string> = {
  barrage: 'M6 3v7M12 2v9M18 3v7M4 10l2 3 2-3M10 11l2 3 2-3M16 10l2 3 2-3M3 20h18M7 20l2-3 3 2 3-2 2 3',
  carpet: 'M2 7h20M5 7v4M10 7v4M15 7v4M20 7v4M3 18l2-3 2 3M8 18l2-3 2 3M13 18l2-3 2 3M18 18l2-3 2 3',
  strafe: 'M3 6h12l4-3h2l-2 4 2 4h-2l-4-3H3zM4 14l3 6M9 14l3 6M14 14l3 6',
  airstrike: 'M2 8h11l5-4h2l-2 5 2 5h-2l-5-4H2zM9 15v5M7 18l2 3 2-3',
  fire: 'M12 21c-4 0-7-3-7-7 0-4 4-6 4-10 2 2 3 4 3 6 1-1 2-3 2-4 3 3 5 5 5 8 0 4-3 7-7 7zM12 21c-2 0-3-1.5-3-3.5S12 14 12 14s3 1.5 3 3.5-1 3.5-3 3.5z',
  rail: 'M12 2v15M9 2v12M15 2v12M6 21h12M8 18l4 3 4-3',
  emp: 'M13 2L5 13h6l-1 9 8-12h-6z',
  sentry: 'M2 4h6v6H2zM8 5.5h6M8 8.5h6M5 10v3M2 20l3-6 3 6M14 12h7v5h-7zM16 14.5h3M17.5 17v2M14.5 22l3-3 3 3',
  light: 'M3 5h8v7H3zM11 7h10M19 5v4M7 12v4M3 21l4-5 4 5',
  gun: 'M3 5h7v8H3zM10 6.5h11M10 9h11M10 11.5h11M18 5v8M6.5 13v3M3 21l3.5-5 3.5 5',
  rocket: 'M5 4h14v9H5zM7 8.5a2 2 0 104 0 2 2 0 10-4 0M13 8.5a2 2 0 104 0 2 2 0 10-4 0M12 13v3M7 21l5-5 5 5',
  resupply: 'M3 21h18M6 21l2-5h8l2 5M12 16v-3M12 4v7M8.5 7.5h7M5 11a7 7 0 010-7M19 11a7 7 0 000-7',
  squad: 'M5 3h5v4H5zM3 9h9v6H3zM5 15v6M10 15v6M12 12h4M15 5h4v3h-4M16 9.5h5.5V15H16M17.5 15v5M20.5 15v5',
  wing: 'M4.5 7a7.5 3 0 1015 0 7.5 3 0 10-15 0M4.5 7h15M9 10v4h6v-4M12 14v7M9.5 18v3M14.5 18v3',
  lance: 'M12 2v20M7 8a5 5 0 1010 0 5 5 0 10-10 0M3 8h2M19 8h2M5 3l1.5 1.5M19 3l-1.5 1.5',
  armada: 'M2 5h6M9 3h6M16 5h6M5 5v5M12 3v7M19 5v5M3.5 9l1.5 2 1.5-2M10.5 9l1.5 2 1.5-2M17.5 9l1.5 2 1.5-2M2 20h20M4 20l2-4 2 4M10 20l2-5 2 5M16 20l2-4 2 4',
  mechdrop: 'M8 3h8v6H8zM6 9h12v5H6zM8 14l-2 7M16 14l2 7M10 6h4',
};

/** Main guns, by their id in WEAPONS. */
const GUNS: Record<string, string> = {
  gatling: 'M3 7h6v10H3zM9 9h12M9 12h12M9 15h12M17 7v10M5 17l-1 4M7 17l1 4',
  scatter: 'M2 9.5h5v5H2zM10 9.5l8-5.5M10.5 11.3l11-2.4M10.5 12.7l11 2.4M10 14.5l8 5.5',
  piercing: 'M2 12h19M17 8.5l4 3.5-4 3.5M7 4v5M7 15v5M12.5 4v5M12.5 15v5',
  autocannon: 'M2 8.5h7c3 0 4.6 1.6 5.2 3.5-.6 1.9-2.2 3.5-5.2 3.5H2zM5 8.5v7M17.5 12H22M16.5 7.5l3-3M16.5 16.5l3 3',
};

/** What a mech learns, by its id in ABILITIES. */
const SKILLS: Record<string, string> = {
  dash: 'M14 5l7 7-7 7M8 5l7 7-7 7M2 9h4M2 15h4',
  airJump: 'M6 9l6-6 6 6M6 15l6-6 6 6M8 18.5v2.5M12 17.5v3.5M16 18.5v2.5',
  slam: 'M12 2v11M7.5 9l4.5 4.5L16.5 9M5 17.5h14M2 13.5l2.5 2M22 13.5l-2.5 2M8 21h8',
  seeker: 'M2 21c0-8 3-12 8-13M7 5.5l3.5 2.4L8.2 11.5M14 8a3.5 3.5 0 107 0 3.5 3.5 0 10-7 0M17.5 2.5v2M17.5 11.5v2',
};

/** The swarm, by their id in FOES (config/presentation/ui.ts). */
const SWARM: Record<string, string> = {
  mite: 'M8 13a4 3 0 108 0 4 3 0 10-8 0M8.5 11.5L4 9M8.5 14.5L4 17M15.5 11.5L20 9M15.5 14.5l4.5 2.5M10.5 10L9 7M13.5 10L15 7',
  flyer: 'M12 8v8M12 10L3 5l2 7h7M12 10l9-5-2 7h-7M10.5 17l1.5 3 1.5-3',
  bomber: 'M6.5 13a5.5 5.5 0 1011 0 5.5 5.5 0 10-11 0M12 7.5V4M9 3l3 1 3-1M10 13h4M12 11v4M8 17.5L6 21M16 17.5l2 3.5',
  leaper: 'M9 11h6l1 3-4 2-4-2zM9 12L5.5 5 3 15M15 12l3.5-7L21 15M10.5 15.5L8 21M13.5 15.5L16 21',
  spitter: 'M4 15a5.5 5.5 0 0111 0zM13.5 11L19 6M17.5 4.5l3 3M6 15l-2 5M9.5 15v5M13 15l2 5',
  reaver: 'M9 3h6l1 4-4 2-4-2zM9 8l-4 6 1 7M15 8l4 6-1 7M12 9v5',
  brood: 'M3 17C3 9.5 7 6 12 6s9 3.5 9 11zM6.5 13a1.7 1.7 0 103.4 0 1.7 1.7 0 10-3.4 0M14 13a1.7 1.7 0 103.4 0 1.7 1.7 0 10-3.4 0M10.3 10a1.7 1.7 0 103.4 0 1.7 1.7 0 10-3.4 0M6 17v3M12 17v3M18 17v3',
  beetle: 'M5 16v-2a7 8 0 0114 0v2zM12 6v10M9 6.5L7 3M15 6.5L17 3M5.5 16L3 20M9.5 16v4M14.5 16v4M18.5 16l2.5 4',
  charger: 'M3 16c0-5 4-8 9-8 4 0 6 2 7 4l3 1-3 3zM17 9.5L21.5 6M7 9.5v6M11.5 8v8M6 16v4M10 16v4M15 16v4',
  mortar: 'M5 20c0-6 3-9 7-9s7 3 7 9M9.5 11.3L7.5 4h5l1.5 7.2M2 20h20M9 16h6',
  nest: 'M3 20l5-10h8l5 10zM8 10l1-4 2 2.5L12 4l1 4.5L15 6l1 4M9.5 14.5L12 17l2.5-2.5',
  colossus: 'M8 2.5h8l1 5-2 4.5H9L7 7.5zM10 6.5h4M9 12l-4 3-1 6M15 12l4 3 1 6M11 12l-1 9M13 12l1 9',
  massif: 'M2 14l3-7 5-4 5 2 3 4 4 5zM8 9l3 2 4-2M4 14l-1 7M9 14v7M15 14v7M20 14l1 7',
};

const PLAIN = 'M12 3l8 9-8 9-8-9z'; // for what has no glyph of its own

const svg = (path = PLAIN) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;

/** Inline SVG markup for a strike's definition. */
export const strikeIcon = ({ kind, gun }: { kind?: string; gun?: string }) => svg(CALLS[gun ?? kind!]);
export const weaponIcon = (id: string) => svg(GUNS[id]);
export const foeIcon = (id: string) => svg(SWARM[id]);
export const abilityIcon = (id: string) => svg(SKILLS[id]);
export const lockIcon = svg('M5 11h14v10H5zM8 11V7a4 4 0 018 0v4');
