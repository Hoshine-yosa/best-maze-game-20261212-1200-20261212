// The descent: six named galleries, then an endless deepening. Each level
// adds exactly one new idea on top of a bigger maze, so difficulty always
// has a reason the player can name.

export const LEVELS = [
  {
    name: 'First Gallery',
    lesson: 'Follow your thread. Reach the teal door.',
    cols: 13, rows: 9, braid: 0.10,
    gate: false, darkness: 0, wardens: 0, oneways: 0, pads: false,
    embers: 5, oilDrain: 0.42, parTime: 45, compass: 3, flares: 2,
  },
  {
    name: 'The Brass Gate',
    lesson: 'The gate needs its brass key. Keys hide off the main road.',
    cols: 15, rows: 11, braid: 0.12,
    gate: true, darkness: 0, wardens: 0, oneways: 0, pads: false,
    embers: 6, oilDrain: 0.46, parTime: 75, compass: 3, flares: 2,
  },
  {
    name: 'Lantern Dark',
    lesson: 'Your lantern is the only light. A flare (F) shows more.',
    cols: 17, rows: 11, braid: 0.14,
    gate: true, darkness: 1, wardens: 0, oneways: 0, pads: false,
    embers: 7, oilDrain: 0.50, parTime: 90, compass: 3, flares: 3,
  },
  {
    name: 'The Warden',
    lesson: 'Something patrols. If it touches you, it drinks your oil.',
    cols: 19, rows: 13, braid: 0.16,
    gate: true, darkness: 1, wardens: 1, oneways: 0, pads: false,
    embers: 8, oilDrain: 0.54, parTime: 115, compass: 4, flares: 3,
  },
  {
    name: 'One-Way Water',
    lesson: 'Blue arrows only flow one way. Twin pads swap places.',
    cols: 21, rows: 13, braid: 0.20,
    gate: true, darkness: 1, wardens: 1, oneways: 5, pads: true,
    embers: 9, oilDrain: 0.58, parTime: 135, compass: 4, flares: 3,
  },
  {
    name: 'The Sunken Heart',
    lesson: 'Everything you have learned, in the dark, faster.',
    cols: 25, rows: 15, braid: 0.22,
    gate: true, darkness: 1, wardens: 2, oneways: 8, pads: true,
    embers: 11, oilDrain: 0.62, parTime: 165, compass: 5, flares: 4,
  },
];

/** Level definition for any depth; past the named six it keeps growing. */
export function levelDef(level) {
  if (level <= LEVELS.length) return { ...LEVELS[level - 1], level };
  const extra = level - LEVELS.length;
  const base = LEVELS[LEVELS.length - 1];
  return {
    ...base,
    level,
    name: `Below the Heart ${extra}`,
    lesson: 'The galleries do not end. Neither do you.',
    cols: Math.min(39, base.cols + extra * 2),
    rows: Math.min(25, base.rows + extra),
    wardens: Math.min(3, base.wardens + Math.floor(extra / 2)),
    oneways: base.oneways + extra,
    embers: base.embers + extra,
    oilDrain: Math.min(0.85, base.oilDrain + extra * 0.02),
    parTime: base.parTime + extra * 25,
  };
}
