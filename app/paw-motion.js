export const typingDuration = 4980;
export const stretchDuration = 2540;

// Arrival time, lift before contact, and how far the paw reaches for the key.
const leftKeystrokes = [
  [1020, 0.3, 0.98],
  [1430, 0.4, 1],
  [1810, 0.33, 0.99],
  [2345, 0.41, 0.995],
  [2700, 0.3, 0.98],
  [3230, 0.35, 0.99],
  [3650, 0.37, 1],
  [3980, 0.28, 0.98],
];
const rightKeystrokes = [
  [1230, 0.33, 0.99],
  [1610, 0.38, 0.995],
  [2020, 0.32, 0.975],
  [2520, 0.36, 0.985],
  [2940, 0.41, 1],
  [3420, 0.34, 0.985],
  [3840, 0.32, 0.99],
];

function mix(from, to, ratio) {
  return from + (to - from) * ratio;
}

function ease(time, from, to) {
  const ratio = Math.min(1, Math.max(0, (time - from) / (to - from)));
  return ratio * ratio * (3 - 2 * ratio);
}

function envelope(time, start, ready, release, end) {
  return ease(time, start, ready) * (1 - ease(time, release, end));
}

function typingPaw(time, delay, keystrokes) {
  const extend = envelope(time - delay, 130, 825, 4120, 4700);
  const rise = envelope(time - delay, 100, 355, 505, 825);
  const drawBack = envelope(time - delay, 4110, 4360, 4420, 4680);
  const hovering = extend * 0.28;
  const baseReach = extend * 0.81;
  const stroke = keystrokes.find(([contact]) => time >= contact - 169 && time <= contact + 154);

  if (!stroke) {
    return { lift: hovering + rise * 0.26 + drawBack * 0.27, reach: baseReach, down: false };
  }

  const [contact, height, depth] = stroke;
  const offset = time - contact;
  const backswing = mix(hovering, height, ease(offset, -169, -69));
  const land = mix(backswing, 0.045, ease(offset, -69, 4));
  return {
    lift: mix(land, hovering, ease(offset, 38, 154)),
    reach: mix(baseReach, depth, envelope(offset, -129, -9, 38, 154)),
    down: offset >= 0 && offset <= 65,
  };
}

export function typingPose(time) {
  const left = typingPaw(time, 0, leftKeystrokes);
  const right = typingPaw(time, 90, rightKeystrokes);
  const attention = envelope(time, 25, 565, 4150, 4830);
  const glanceUp = envelope(time, 2055, 2220, 2260, 2430);
  return {
    left,
    right,
    focus: attention * (0.88 - glanceUp * 0.41),
    focusX: (right.reach - left.reach) * 0.14,
    headNod: attention * (0.33 + (Number(left.down) + Number(right.down)) * 0.014),
    bodyLean: attention * 0.32,
    squint: 0,
    pawOverlay: envelope(time, 0, 75, 4820, 4940),
  };
}

function stretchPaw(time, depth) {
  const bend = envelope(time, 165, 465, 590, 1085);
  const project = envelope(time, 415, 1040, 1510, 2110);
  const foldBack = envelope(time, 1430, 1760, 1870, 2240);
  return {
    lift: depth * (bend * 0.75 + project * 0.48 + foldBack * 0.49),
    reach: depth * project,
    down: false,
  };
}

export function stretchPose(time, side) {
  const pair = side === 'pair';
  const left = stretchPaw(time, side === 'right' ? 0 : 0.99);
  const right = stretchPaw(time - 125, side === 'left' ? 0 : 0.97);
  const effort = envelope(time, 140, 920, 1485, 2235);
  return {
    left,
    right,
    focus: effort * 0.15,
    focusX: (right.reach - left.reach) * 0.22,
    headNod: effort * (pair ? 0.19 : 0.14),
    bodyLean: effort * (pair ? 0.33 : 0.22),
    squint: envelope(time, 530, 1030, 1350, 1720) * (pair ? 0.41 : 0.29),
    pawOverlay: envelope(time, 0, 120, 2390, 2515),
  };
}
