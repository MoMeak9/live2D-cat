export const typingDuration = 3380;
export const stretchDuration = 1430;

const cels = {
  rest: { cel: 'rest', down: false },
};

// Contact times in milliseconds. The two short phrases have different accents
// and a pause. The keyboard paw (screen right) starts while the mouse paw lifts.
const phrases = [
  [450, 675, 846, 1080, 1555, 1750, 2050, 2280, 2530],
  [510, 695, 941, 1195, 1660, 1880, 2048, 2325, 2570],
];
const hands = ['right', 'left', 'right', 'left', 'left', 'right', 'left', 'right', 'left'];
const holds = [72, 59, 65, 97, 75, 52, 84, 60, 95];
const accents = [0.85, 0.64, 0.7, 1, 0.84, 0.66, 0.75, 0.72, 0.95];

function ease(time, from, to) {
  const ratio = Math.min(1, Math.max(0, (time - from) / (to - from)));
  return ratio * ratio * (3 - 2 * ratio);
}

function envelope(time, start, ready, release, end) {
  return ease(time, start, ready) * (1 - ease(time, release, end));
}

function keyPaw(left, travel, height, down) {
  if (travel <= 0) return cels.rest;
  const arc = Math.sin(Math.PI * travel);
  return { cel: down ? 'press' : 'hover', down, travel,
    height: height * travel + (left ? 8 : 1.5) * arc, arc };
}

function strikeHeight(t, hold, accent) {
  const anticipation = accent * 3.8 * envelope(t, -150, -74, -74, 0);
  const descent = ease(t, -70, 0);
  const release = ease(t, hold, hold + 106);
  const rebound = 1.4 * envelope(t, hold + 24, hold + 89, hold + 89, hold + 140);
  return (4.2 + anticipation) * (1 - descent) + 4.2 * release
    - 1.1 * descent * (1 - release) + rebound;
}

function sampleInputStrike(contacts, time) {
  let down = false;
  let lift = 0;
  let depth = 0;
  let pressure = 0;
  for (const at of contacts) {
    const t = time - at;
    down ||= t >= 0 && t < 48;
    pressure = Math.max(pressure, envelope(t, -65, 12, 48, 155));
    const stroke = strikeHeight(t, 48, 0.72);
    lift = Math.max(lift, stroke - 4.2);
    depth = Math.max(depth, 4.2 - stroke);
  }
  return { height: 4.2 - depth + lift * (1 - depth / 5.3), pressure, down };
}

function typingPaw(time, side, contacts) {
  const left = side === 'left';
  const travel = left ? envelope(time, 185, 575, 2780, 3260)
    : envelope(time, 110, 335, 2890, 3190);
  if (travel === 0) return cels.rest;

  let height = 4.2;
  let down = false;
  for (let i = 0; i < contacts.length; i++) {
    if (hands[i] !== side) continue;
    const t = time - contacts[i];
    const hold = holds[i];
    if (t < -150 || t > hold + 140) continue;
    height = strikeHeight(t, hold, accents[i]);
    down = t >= 0 && t < hold;
    break;
  }
  return keyPaw(left, travel, height, down);
}

// Each hand moves out from its current position, even if a new tap arrives
// halfway home. A single key only lifts the nearer paw from the desk.
export function createInputTyping() {
  const paws = {};
  let next = 'right';

  function lastContact() {
    return Math.max(paws.left?.contacts.at(-1) ?? -Infinity, paws.right?.contacts.at(-1) ?? -Infinity);
  }

  function travelAt(paw, time) {
    if (!paw) return 0;
    const outward = paw.interruptedStrike ? paw.from : paw.from + (1 - paw.from) * ease(time, paw.start, paw.ready);
    return outward * (1 - ease(time, paw.release, paw.release + paw.returnDuration));
  }

  function tap(time, mouseHeld = false) {
    if (mouseHeld) returnToMouse(time);
    const last = lastContact();
    if (time > last && !travelAt(paws.left, time) && !travelAt(paws.right, time)) next = 'right';
    const side = mouseHeld ? 'right' : next;
    const left = side === 'left';
    let paw = paws[side];
    if (!paw || time >= paw.release) {
      const from = travelAt(paw, time);
      const duration = Math.max(1, (left ? 205 : 115) * (1 - from));
      paw = { from, start: time, ready: time + duration, contacts: [], returnDuration: 260 };
    }
    const previous = paw.contacts.at(-1) ?? -Infinity;
    const at = Math.max(time + 34, paw.ready, last + 48, previous + 96);
    // Merge dense bursts before they turn into delayed typing after the user stops.
    if (at - time > 220) return;
    paw.contacts = paw.contacts.filter(previous => previous > time - 195);
    paw.contacts.push(at);
    paw.release = at + 340;
    paws[side] = paw;
    next = left ? 'right' : 'left';
  }

  function poseAt(time) {
    let weight = 0;
    let impact = 0;
    function sample(side) {
      const paw = paws[side];
      const travel = travelAt(paw, time);
      if (!travel) return cels.rest;
      let { height, pressure, down } = paw.interruptedStrike ?? sampleInputStrike(paw.contacts, time);
      if (paw.interruptedStrike) {
        const settling = 1 - ease(time, paw.release, paw.release + 85);
        height = 4.2 + (height - 4.2) * settling;
        pressure *= settling;
        down = false;
      }
      weight += pressure * (side === 'left' ? -1 : 1);
      impact = Math.max(impact, pressure);
      return keyPaw(side === 'left', travel, height, down && travel > 0.99);
    }
    const left = sample('left');
    const right = sample('right');
    const playing = Math.max(left.travel ?? 0, right.travel ?? 0);
    if (!playing && time > lastContact()) return null;
    const shoulderWork = Math.max(left.travel ?? 0, (right.travel ?? 0) * 0.50);
    return { left, right, focus: playing * 0.80, focusX: playing * 0.21 + weight * 0.09,
      headNod: shoulderWork * 0.20 + impact * 0.11, bodyLean: shoulderWork * 0.33 + impact * 0.20,
      bodyShift: shoulderWork * 0.23 + weight * 0.24, squint: 0 };
  }
  function returnToMouse(time) {
    const paw = paws.left;
    if (!paw || paw.interruptedStrike) return;
    // Let the paw lift from the current strike while dropping queued key contacts.
    paws.left = { from: travelAt(paw, time), release: time, interruptedStrike: sampleInputStrike(paw.contacts, time),
      contacts: [], returnDuration: 145 };
    next = 'right';
  }
  return { tap, poseAt, returnToMouse };
}

export function typingPose(time, variant = 0) {
  const contacts = phrases[variant % phrases.length];
  const attention = envelope(time, 0, 310, 2850, 3340);
  const playing = envelope(time, 135, 560, 2690, 3300);
  let weight = 0;
  let impact = 0;
  let nod = 0;
  for (let i = 0; i < contacts.length; i++) {
    const t = time - contacts[i];
    const side = hands[i] === 'left' ? -1 : 1;
    const strength = accents[i];
    weight += side * strength * envelope(t, -120, 18, 39, 220);
    impact += strength * envelope(t, -28, 45, 59, 195);
    nod += strength * envelope(t, 12, 73, 88, 215);
  }
  const pause = envelope(time, contacts[3] + 110, contacts[3] + 200,
    contacts[4] - 140, contacts[4] - 35);
  return {
    left: typingPaw(time, 'left', contacts),
    right: typingPaw(time, 'right', contacts),
    focus: attention * (0.85 - 0.24 * pause),
    focusX: playing * 0.21 + weight * 0.09,
    headNod: playing * 0.27 + nod * 0.22 - pause * 0.13,
    bodyLean: playing * 0.42 + impact * 0.34 - pause * 0.16,
    bodyShift: playing * 0.32 + weight * 0.30,
    squint: 0,
  };
}

function stretchPaw(time) {
  const lift = envelope(time, 45, 305, 945, 1250);
  const extend = envelope(time, 280, 515, 745, 1030);
  return lift ? { down: false, lift, extend } : cels.rest;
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
    focusX: ((right.extend ?? 0) - (left.extend ?? 0)) * 0.11,
    headNod: effort * 0.11,
    bodyLean: effort * (pair ? 0.43 : 0.29),
    bodyShift: effort * (pair ? 0 : side === 'left' ? -0.45 : 0.45),
    squint: effort * (pair ? 0.29 : 0.23),
  };
}
