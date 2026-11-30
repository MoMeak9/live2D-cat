// Paw poses for the desk scene.
//
// Side names use screen coordinates. The facing cat holds the mouse in its own
// right paw, which is the paw on the screen's left. Every pose has the shape
//   { left, right, focus, focusX, headNod, bodyLean, bodyShift, squint }
// and each paw is one of
//   { travel: 0 }                                    resting at home
//   { travel, height, press, arc, from, to, hop }    working on the keyboard
//   { travel: 0, lift, extend }                      stretching
// `travel` runs from home (0) to the keyboard (1). `height` is in scene units
// above the keycap and goes slightly negative while the cap is held down.
// `press` is how far the cap under the paw is pushed (0–1). The paw moves from
// key `from` to key `to` as `hop` goes from 0 to 1.

export const typingDuration = 3380;
export const stretchDuration = 1430;

// Key ids are `${row}-${column}` from keyboard-view.js. Row 2 (with the
// spacebar) is nearest the cat. Each paw types around a home key; every key it
// reaches for is a neighbour of home, so a hop never crosses the keyboard.
export const pawKeys = {
  left: { home: '1-8', reach: ['1-7', '1-9', '0-8', '0-7', '2-3'] },
  right: { home: '1-4', reach: ['1-3', '1-5', '0-4', '0-3', '2-2'] },
};

export const restPaw = Object.freeze({ travel: 0 });
export const restPose = Object.freeze({
  left: restPaw, right: restPaw, focus: 0, focusX: 0, headNod: 0, bodyLean: 0, bodyShift: 0, squint: 0,
});

// Contact times in milliseconds. The two short phrases have different accents
// and a pause. The keyboard paw (screen right) starts while the mouse paw lifts.
const phrases = [
  {
    contacts: [450, 675, 846, 1080, 1555, 1750, 2050, 2280, 2530],
    keys: ['1-4', '1-8', '0-3', '1-7', '0-7', '1-4', '1-8', '2-2', '1-9'],
  },
  {
    contacts: [510, 695, 941, 1195, 1660, 1880, 2048, 2325, 2570],
    keys: ['1-4', '1-8', '1-3', '0-7', '1-8', '1-4', '1-9', '1-5', '1-8'],
  },
];
const hands = ['right', 'left', 'right', 'left', 'left', 'right', 'left', 'right', 'left'];
const holds = [72, 59, 65, 97, 75, 52, 84, 60, 95];
const accents = [0.85, 0.64, 0.7, 1, 0.84, 0.66, 0.75, 0.72, 0.95];

// Hover height over a key between strikes, and how far a held cap goes down.
const hover = 4.2;
const bottomOut = 1.1;

function ease(time, from, to) {
  if (to <= from) return time >= to ? 1 : 0;
  const ratio = Math.min(1, Math.max(0, (time - from) / (to - from)));
  return ratio * ratio * (3 - 2 * ratio);
}

function envelope(time, start, ready, release, end) {
  return ease(time, start, ready) * (1 - ease(time, release, end));
}

// Height of one strike, `t` milliseconds after contact: a small wind-up, a
// quick drop, a hold on the cap and a little rebound as the paw springs off.
function strikeHeight(t, hold, accent) {
  const anticipation = accent * 3.8 * envelope(t, -150, -74, -74, 0);
  const descent = ease(t, -70, 0);
  const release = ease(t, hold, hold + 106);
  const rebound = 1.4 * envelope(t, hold + 24, hold + 89, hold + 89, hold + 140);
  return (hover + anticipation) * (1 - descent) + hover * release
    - bottomOut * descent * (1 - release) + rebound;
}

// The cap starts to move just before the pads land and bottoms out with them.
function capDepth(height) {
  return ease(height, 0.35, -bottomOut);
}

function keyPaw(left, travel, height, target) {
  if (travel <= 0) return restPaw;
  const arc = Math.sin(Math.PI * travel);
  // Hopping sideways to another key lifts the paw a little higher.
  const hopArc = target.from === target.to ? 0 : Math.sin(Math.PI * target.hop) * 2.4;
  return {
    travel,
    height: (height + hopArc) * travel + (left ? 8 : 1.5) * arc,
    press: capDepth(height) * ease(travel, 0.9, 1),
    arc,
    from: target.from,
    to: target.to,
    hop: target.hop,
  };
}

function typingPaw(time, side, phrase) {
  const left = side === 'left';
  const travel = left ? envelope(time, 185, 575, 2780, 3260)
    : envelope(time, 110, 335, 2890, 3190);
  if (travel === 0) return restPaw;

  let height = hover;
  let key = pawKeys[side].home;
  let target = { from: key, to: key, hop: 1 };
  for (let i = 0; i < phrase.contacts.length; i++) {
    if (hands[i] !== side) continue;
    const t = time - phrase.contacts[i];
    const hold = holds[i];
    if (t < -150) break;
    if (t <= hold + 140) {
      height = strikeHeight(t, hold, accents[i]);
      target = { from: key, to: phrase.keys[i], hop: ease(t, -150, -60) };
      break;
    }
    key = phrase.keys[i];
    target = { from: key, to: key, hop: 1 };
  }
  return keyPaw(left, travel, height, target);
}

export function typingPose(time, variant = 0) {
  const phrase = phrases[variant % phrases.length];
  const { contacts } = phrase;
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
    left: typingPaw(time, 'left', phrase),
    right: typingPaw(time, 'right', phrase),
    focus: attention * (0.85 - 0.24 * pause),
    focusX: playing * 0.21 + weight * 0.09,
    headNod: playing * 0.27 + nod * 0.22 - pause * 0.13,
    bodyLean: playing * 0.42 + impact * 0.34 - pause * 0.16,
    bodyShift: playing * 0.32 + weight * 0.30,
    squint: 0,
  };
}

// Picks the next key for a live keystroke. After reaching for a neighbour the
// paw comes back home; from home it sometimes reaches out again.
function chooseKey(side, previous, random) {
  const { home, reach } = pawKeys[side];
  if (previous !== home || random() < 0.55) return home;
  return reach[Math.floor(random() * reach.length)];
}

const inputHold = 48;
// A hop to another key needs at least this long, or the paw would visibly
// teleport. Keystrokes that arrive with less lead stay on the same key.
const shortestHop = 80;

function sampleInputStrike(paw, time) {
  let lift = 0;
  let depth = 0;
  let pressure = 0;
  let target = { from: paw.key, to: paw.key, hop: 1 };
  for (const contact of paw.contacts) {
    const t = time - contact.at;
    pressure = Math.max(pressure, envelope(t, -65, 12, inputHold, 155));
    const stroke = strikeHeight(t, inputHold, 0.72);
    lift = Math.max(lift, stroke - hover);
    depth = Math.max(depth, hover - stroke);
    if (time >= contact.hopStart) {
      target = { from: contact.from, to: contact.key, hop: ease(time, contact.hopStart, contact.hopEnd) };
    }
  }
  return { height: hover - depth + lift * (1 - depth / (hover + bottomOut)), pressure, target };
}

// Follows live keystrokes. Each paw moves out from wherever it is, even if a
// new tap arrives halfway home. A single key only lifts the nearer paw.
export function createInputTyping(random = Math.random) {
  const paws = {};
  let next = 'right';

  function lastContact() {
    return Math.max(paws.left?.contacts.at(-1)?.at ?? -Infinity, paws.right?.contacts.at(-1)?.at ?? -Infinity);
  }

  function travelAt(paw, time) {
    if (!paw) return 0;
    const outward = paw.interrupted ? paw.from : paw.from + (1 - paw.from) * ease(time, paw.start, paw.ready);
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
      // A paw caught on its way home heads back out from the key it left.
      const key = from > 0 ? paw.contacts.at(-1)?.key ?? paw.key : pawKeys[side].home;
      paw = { from, start: time, ready: time + duration, contacts: [], key, returnDuration: 260 };
    }
    const previous = paw.contacts.at(-1);
    const at = Math.max(time + 34, paw.ready, last + 48, (previous?.at ?? -Infinity) + 96);
    // Merge dense bursts before they turn into delayed typing after the user stops.
    if (at - time > 220) return;
    for (const contact of paw.contacts) if (contact.at <= time - 195) paw.key = contact.key;
    paw.contacts = paw.contacts.filter(contact => contact.at > time - 195);
    const from = previous?.key ?? paw.key;
    // Leave the previous key once the paw has sprung off it, and never before
    // the keystroke happened.
    const hopStart = Math.max(time, at - 150, (previous?.at ?? -Infinity) + inputHold);
    const hopEnd = at - 30;
    const key = hopEnd - hopStart >= shortestHop ? chooseKey(side, from, random) : from;
    paw.contacts.push({ at, key, from, hopStart, hopEnd });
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
      if (!travel) return restPaw;
      let { height, pressure, target } = paw.interrupted ?? sampleInputStrike(paw, time);
      if (paw.interrupted) {
        const settling = 1 - ease(time, paw.release, paw.release + 85);
        height = hover + (height - hover) * settling;
        pressure *= settling;
      }
      weight += pressure * (side === 'left' ? -1 : 1);
      impact = Math.max(impact, pressure);
      return keyPaw(side === 'left', travel, height, target);
    }
    const left = sample('left');
    const right = sample('right');
    const playing = Math.max(left.travel, right.travel);
    if (!playing && time > lastContact()) return null;
    const shoulderWork = Math.max(left.travel, right.travel * 0.50);
    return { left, right, focus: playing * 0.80, focusX: playing * 0.21 + weight * 0.09,
      headNod: shoulderWork * 0.20 + impact * 0.11, bodyLean: shoulderWork * 0.33 + impact * 0.20,
      bodyShift: shoulderWork * 0.23 + weight * 0.24, squint: 0 };
  }

  // Sends the mouse paw home: it lifts off the current strike and drops any
  // queued key contacts.
  function returnToMouse(time) {
    const paw = paws.left;
    if (!paw || paw.interrupted) return;
    const strike = sampleInputStrike(paw, time);
    paws.left = { from: travelAt(paw, time), release: time, interrupted: strike, contacts: [],
      key: strike.target.to, returnDuration: 145 };
    next = 'right';
  }

  return { tap, poseAt, returnToMouse };
}

function stretchPaw(time) {
  const lift = envelope(time, 45, 305, 945, 1250);
  const extend = envelope(time, 280, 515, 745, 1030);
  return lift ? { travel: 0, lift, extend } : restPaw;
}

export function stretchPose(time, side) {
  const pair = side === 'pair';
  const left = side === 'right' ? restPaw : stretchPaw(time);
  const right = side === 'left' ? restPaw : stretchPaw(time - (pair ? 115 : 0));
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
