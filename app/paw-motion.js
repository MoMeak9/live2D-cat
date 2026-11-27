export const typingDuration = 3360;
export const stretchDuration = 1430;

const cels = {
  rest: { cel: 'rest', down: false },
  tuck: { cel: 'tuck', down: false },
  hover: { cel: 'hover', down: false },
  press: { cel: 'press', down: true },
  reach: { cel: 'reach', down: false },
};

const leftHand = {
  tuckAt: 175,
  hoverAt: 300,
  withdrawAt: 2890,
  restAt: 3020,
  taps: [[510, 90], [1070, 85], [1870, 95], [2420, 85]],
};

const rightHand = {
  tuckAt: 265,
  hoverAt: 400,
  withdrawAt: 3020,
  restAt: 3160,
  taps: [[760, 85], [1320, 105], [2120, 85], [2690, 95]],
};

function ease(time, from, to) {
  const ratio = Math.min(1, Math.max(0, (time - from) / (to - from)));
  return ratio * ratio * (3 - 2 * ratio);
}

function envelope(time, start, ready, release, end) {
  return ease(time, start, ready) * (1 - ease(time, release, end));
}

function typingPaw(time, hand) {
  if (time < hand.tuckAt || time >= hand.restAt) return cels.rest;
  if (time < hand.hoverAt || time >= hand.withdrawAt) return cels.tuck;
  return hand.taps.some(([at, hold]) => time >= at && time < at + hold) ? cels.press : cels.hover;
}

export function typingPose(time) {
  const left = typingPaw(time, leftHand);
  const right = typingPaw(time, rightHand);
  const attention = envelope(time, 95, 405, 2930, 3330);
  const pause = envelope(time, 1470, 1600, 1720, 1850);
  return {
    left,
    right,
    focus: attention * (0.72 - pause * 0.22),
    focusX: (Number(right.down) - Number(left.down)) * 0.055,
    headNod: attention * 0.16,
    bodyLean: attention * 0.15,
    squint: 0,
  };
}

function stretchPaw(time) {
  if (time < 85 || time >= 1180) return cels.rest;
  if (time < 355 || time >= 795) return cels.tuck;
  return cels.reach;
}

export function stretchPose(time, side) {
  const pair = side === 'pair';
  const left = side === 'right' ? cels.rest : stretchPaw(time);
  const right = side === 'left' ? cels.rest : stretchPaw(time - (pair ? 115 : 0));
  const effort = envelope(time, 85, 370, pair ? 890 : 790, pair ? 1370 : 1230);
  return {
    left,
    right,
    focus: effort * 0.13,
    focusX: (Number(right.cel === 'reach') - Number(left.cel === 'reach')) * 0.11,
    headNod: effort * 0.11,
    bodyLean: effort * (pair ? 0.19 : 0.13),
    squint: effort * (pair ? 0.29 : 0.23),
  };
}
