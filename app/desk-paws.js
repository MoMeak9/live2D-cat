// Draws the cat's two forepaws as short, chubby cartoon arms.
//
// Each arm is a straight tube from a shoulder fixed on the cat to the wrist,
// so it can stretch toward a key or the mouse without bending or twisting.
// The mitt is built from one template: a plump oval with three gentle toes
// at the front. Curling, squashing and spreading only change a few of the
// template's measurements, so every pose in between is a clean shape.
// Everything is computed in scene coordinates; nothing is rotated in SVG.

import { pawKeys } from './paw-motion.js';

const svgNamespace = 'http://www.w3.org/2000/svg';
const sceneWidth = 340;
// Matched to the painted cat: cream fur, seal-point mitts and its brown ink.
const palette = {
  ink: '#5c3428',
  fur: '#f9dcc6',
  furShade: '#efcbb4',
  mitt: '#9d6b5a',
  crease: '#5e3a2e',
  grain: '#79594b',
  shadow: '#4e2b22',
};

// Measurements in paw units (one scene unit for the full-size cat).
const paw = {
  length: 17, // wrist to the tips of the toes
  width: 26,
  wrist: 15.5,
  shoulder: 19,
  toeReach: 3.4, // toe tips in front of the pads, which land on the target
  bulge: 2.1, // how far each side of the arm bows out
  ink: 1.3,
};
// The arm fades into the chest over this many units below the shoulder,
// and never lower than just above the desk edge, so the edge it covers
// never shows through.
const shoulderFade = 6;
const edgeClearance = 0.5;
// Soft follow-through. The mitt's squash and tilt chase their targets on
// slightly bouncy springs (natural frequency in rad/s and damping ratio):
// a paw stretches a little while it moves fast, squashes as it lands and
// wobbles back, and its toes trail behind a sideways hop.
const squashSpring = { frequency: 34, damping: 0.42 };
const tiltSpring = { frequency: 22, damping: 0.5 };
const stretchPerSpeed = 0.0012; // per paw unit per second
const maxStretch = 0.22;
const tiltPerSpeed = 0.0009; // radians per paw unit per second
const maxTilt = 0.16;
let nextId = 0;

const clamp = value => Math.max(0, Math.min(1, value));
function smooth(value) {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
}

function lerp(from, to, mix) {
  return from + (to - from) * mix;
}

function number(value) {
  return Math.round(value * 100) / 100;
}

function point({ x, y }) {
  return `${number(x)} ${number(y)}`;
}

// A smooth curve through the points (Catmull–Rom as cubic Béziers).
function smoothPath(points, closed = false) {
  const count = points.length;
  const at = i => points[closed ? (i + count) % count : Math.max(0, Math.min(count - 1, i))];
  let path = `M ${point(points[0])}`;
  const segments = closed ? count : count - 1;
  for (let i = 0; i < segments; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    path += ` C ${point(c1)} ${point(c2)} ${point(p2)}`;
  }
  return closed ? `${path} Z` : path;
}

// The mitt in its own coordinates: +y points from the wrist toward the toes
// and the origin is the middle of the toe pads. Returns the outline from the
// right side of the wrist round the toes to the left side, plus the toe
// creases and the edge of the dark mitt marking.
function mittShape({ curl, squash, spread }) {
  // A negative squash stretches the mitt: longer and a little narrower.
  const length = paw.length * (1 - 0.2 * curl) * (1 - 0.14 * squash);
  const width = paw.width * (1 + 0.12 * squash + 0.07 * spread);
  const half = width / 2;
  // Curled toes tuck under: the front draws back.
  const tip = paw.toeReach * (1 - 0.45 * curl) * (1 - 0.25 * squash);
  const wristY = tip - length;
  // The mitt is a plump oval bun that flares smoothly out of the wrist.
  // Walking round it from the right side of the wrist, past the toes, to the
  // left: `turn` is 0 at the front and ±`sweep` where the oval meets the
  // wrist. The three toes are gentle swellings of the front edge.
  const radiusY = length * 0.52;
  const centreY = tip - radiusY;
  const sweep = Math.PI * 0.7;
  const toes = [-0.68, 0, 0.68];
  const swell = 0.1 * (1 - 0.4 * curl) * (1 + 0.3 * spread);
  const edge = turn => {
    const bump = toes.reduce((sum, toe) => sum + Math.exp(-(((turn - toe) / 0.24) ** 2)), 0);
    const grow = 1 + swell * bump;
    return { x: half * Math.sin(turn) * grow, y: centreY + radiusY * Math.cos(turn) * grow };
  };
  const outline = [{ x: paw.wrist / 2, y: wristY }];
  const steps = 18;
  for (let i = 0; i <= steps; i++) outline.push(edge(sweep - (2 * sweep * i) / steps));
  outline.push({ x: -paw.wrist / 2, y: wristY });

  // Short creases run back from the dips between the toes.
  const crease = 3 * (1 - 0.35 * curl);
  const creases = [0.34, -0.34].map(turn => {
    const start = edge(turn);
    const toCentre = Math.hypot(start.x, start.y - centreY) || 1;
    const inset = 0.6;
    return [
      { x: start.x - (start.x / toCentre) * inset, y: start.y - ((start.y - centreY) / toCentre) * inset },
      { x: start.x - (start.x / toCentre) * (inset + crease), y: start.y - ((start.y - centreY) / toCentre) * (inset + crease) },
    ];
  });
  // The seal-point mitt covers the front of the paw like a sock: a rounded
  // edge across the paw, then the outline round the toes.
  const markY = wristY + length * 0.4;
  const front = outline.filter(p => p.y > markY);
  const crossing = (a, b) => ({ x: a.x + (b.x - a.x) * (markY - a.y) / (b.y - a.y), y: markY });
  const firstFront = outline.indexOf(front[0]);
  const lastFront = outline.indexOf(front.at(-1));
  const marking = [
    crossing(outline[firstFront - 1], outline[firstFront]),
    ...front,
    crossing(outline[lastFront + 1], outline[lastFront]),
    // A rounded sock edge, highest in the middle of the paw.
    { x: -half * 0.45, y: markY - 1.5 },
    { x: half * 0.45, y: markY - 1.5 },
  ];
  return { outline, creases, marking };
}

// Turns an abstract paw pose into a target: where the toe pads go, how high
// above the surface they are and how the mitt is shaped.
function getPaw(scene, side) {
  const { pose, action, mouse, unit, keyPoint } = scene;
  const left = side === 'left';
  const hand = pose[side];
  // Side names use screen coordinates. The facing cat holds the mouse in its own right paw.
  const home = left ? mouse.contact : keyPoint(pawKeys.right.home);

  if (hand.travel > 0) {
    const from = keyPoint(hand.from) ?? home;
    const to = keyPoint(hand.to) ?? home;
    const key = { x: lerp(from.x, to.x, hand.hop), y: lerp(from.y, to.y, hand.hop) };
    const { travel, height, arc } = hand;
    const lift = height > 0 && scene.reducedMotion ? height * 0.45 : height;
    return {
      x: lerp(home.x, key.x, travel),
      y: lerp(home.y, key.y, travel) - lift * unit,
      lift: Math.max(0, lift),
      curl: smooth((lift - 0.3) / 4) * smooth(travel / 0.3 + 0.4),
      squash: hand.press ?? 0,
      spread: 0,
      tilt: (left ? 0.1 : -0.06) * arc,
      surface: travel > 0.6 ? 'keys' : 'desk',
    };
  }

  if (action === 'stretch' && hand.lift > 0) {
    const { lift, extend } = hand;
    const { desk } = scene;
    const shoulder = left ? desk.leftShoulder : desk.rightShoulder;
    const x = shoulder.x + (left ? -5 : 8) * unit;
    const edge = desk.backLeft.y + (desk.backRight.y - desk.backLeft.y) * (x - desk.backLeft.x)
      / (desk.backRight.x - desk.backLeft.x);
    const target = { x, y: edge + (8 + 12 * extend) * unit };
    const rise = Math.sin(Math.PI * lift) * 6;
    return {
      x: lerp(home.x, target.x, lift),
      y: lerp(home.y, target.y, lift) - rise * unit,
      lift: rise + 3 * lift,
      curl: 0.45 * (1 - extend) * lift,
      squash: 0,
      spread: extend,
      tilt: 0,
      surface: 'desk',
    };
  }

  const pressure = clamp(mouse.pressure);
  return left
    // Cupped over the mouse; a click presses the toes down a little.
    ? { x: home.x, y: home.y, lift: 0, curl: 0.3 * (1 - pressure), squash: 0.7 * pressure, spread: 0,
      tilt: mouse.lean, surface: 'mouse' }
    : { x: home.x, y: home.y - 0.5 * unit, lift: 0, curl: 0.12, squash: 0, spread: 0, tilt: 0, surface: 'keys' };
}

// The midpoint of `from`→`to`, pushed `amount` to the left of that direction
// as seen on screen (y points down).
function bowed(from, to, amount) {
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  return {
    x: (from.x + to.x) / 2 + (to.y - from.y) / length * amount,
    y: (from.y + to.y) / 2 - (to.x - from.x) / length * amount,
  };
}

// Lays out one arm and mitt in scene coordinates.
function buildArm(target, shoulder, desk, unit) {
  const slope = (desk.backRight.y - desk.backLeft.y) / (desk.backRight.x - desk.backLeft.x);
  const edgeY = x => desk.backLeft.y + (x - desk.backLeft.x) * slope;

  // The mitt follows the forearm, leaning a quarter of the way back upright
  // so the cartoon paws stay friendly rather than splayed.
  const dx = target.x - shoulder.x;
  const dy = Math.max(unit, target.y - shoulder.y);
  const reach = Math.hypot(dx, dy);
  const angle = Math.atan2(dx / reach * 0.75, dy / reach * 0.75 + 0.25) - target.tilt;
  const forward = { x: Math.sin(angle), y: Math.cos(angle) };
  // Paw coordinates → scene: +y runs along `forward`, +x to the paw's right
  // as seen on screen. A raised paw is a little nearer and so a little larger.
  const size = unit * (1 + 0.012 * target.lift);
  const toScene = ({ x, y }) => ({
    x: target.x + (x * forward.y + y * forward.x) * size,
    y: target.y + (-x * forward.x + y * forward.y) * size,
  });

  const mitt = mittShape(target);
  const outline = mitt.outline.map(toScene);
  const wristRight = outline[0];
  const wristLeft = outline.at(-1);
  // Shoulder corners lie across the arm, matching the wrist's sides.
  const wristX = (wristRight.x - wristLeft.x) / paw.wrist;
  const wristY = (wristRight.y - wristLeft.y) / paw.wrist;
  const half = paw.shoulder / 2;
  const shoulderRight = { x: shoulder.x + wristX * half, y: shoulder.y + wristY * half };
  const shoulderLeft = { x: shoulder.x - wristX * half, y: shoulder.y - wristY * half };

  // Each side bows out a little, like a soft furry tube, never inward.
  const bulge = paw.bulge * unit;
  const rightSide = bowed(shoulderRight, wristRight, bulge);
  const leftSide = bowed(wristLeft, shoulderLeft, bulge);
  // One open curve from the right shoulder, round the mitt, to the left
  // shoulder. The fill closes it across the shoulder, where the ink stops.
  const contour = [shoulderRight, rightSide, ...outline, leftSide, shoulderLeft];

  // Fade into the chest just below the shoulder, in bands parallel to the
  // desk edge so a slanted arm never turns see-through over the edge.
  const norm = Math.hypot(1, slope);
  const startY = Math.min(edgeY(shoulder.x) - edgeClearance * unit, shoulder.y + shoulderFade * unit);
  const span = (startY - shoulder.y) / norm;
  const fade = span > unit
    ? { x1: shoulder.x, y1: startY, x2: shoulder.x + span * slope / norm, y2: startY - span / norm }
    : null;

  // A cel shadow down the far side of the arm, clear of the shoulder fade.
  const along = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
  const inward = 3.6 * unit;
  const ix = (shoulderLeft.x - shoulderRight.x) / (paw.shoulder * unit);
  const iy = (shoulderLeft.y - shoulderRight.y) / (paw.shoulder * unit);
  const shadeTop = along(shoulderRight, wristRight, 0.42);
  const shadeMid = bowed(shadeTop, wristRight, bulge * 0.6);
  const shade = [
    shadeTop, shadeMid, wristRight, outline[1],
    { x: outline[1].x + ix * inward, y: outline[1].y + iy * inward },
    { x: wristRight.x + ix * inward, y: wristRight.y + iy * inward },
    { x: shadeMid.x + ix * inward * 0.8, y: shadeMid.y + iy * inward * 0.8 },
  ];

  return {
    contour,
    shade,
    creases: mitt.creases.map(line => line.map(toScene)),
    marking: mitt.marking.map(toScene),
    pads: toScene({ x: 0, y: 0 }),
    forward,
    fade,
  };
}

// Advances a damped spring `state` ({ x, v }) toward `goal` by `dt` seconds.
// Returns true while it is still moving.
function stepSpring(state, goal, { frequency, damping }, dt) {
  for (let remaining = dt; remaining > 0; remaining -= 1 / 240) {
    const h = Math.min(remaining, 1 / 240);
    state.v += (frequency * frequency * (goal - state.x) - 2 * damping * frequency * state.v) * h;
    state.x += state.v * h;
  }
  const moving = Math.abs(goal - state.x) > 0.004 || Math.abs(state.v) > 0.02;
  if (!moving) Object.assign(state, { x: goal, v: 0 });
  return moving;
}

// Applies the follow-through springs to a paw target. `dt` is in seconds;
// zero (a resize) only records where the paw is.
function soften(view, target, unit, dt, reducedMotion) {
  const { motion } = view;
  let vx = 0;
  let vy = 0;
  if (motion.last && dt > 0) {
    vx = (target.x - motion.last.x) / unit / dt;
    vy = (target.y - motion.last.y) / unit / dt;
  }
  motion.last = { x: target.x, y: target.y };
  if (reducedMotion) {
    Object.assign(motion.squash, { x: target.squash, v: 0 });
    Object.assign(motion.tilt, { x: 0, v: 0 });
    return false;
  }
  const stretch = Math.min(maxStretch, Math.hypot(vx, vy) * stretchPerSpeed);
  const tilt = Math.max(-maxTilt, Math.min(maxTilt, vx * tiltPerSpeed));
  let moving = false;
  if (dt > 0) {
    moving = stepSpring(motion.squash, target.squash - stretch, squashSpring, dt);
    moving = stepSpring(motion.tilt, tilt, tiltSpring, dt) || moving;
  }
  target.squash = Math.max(-0.35, Math.min(1.3, motion.squash.x));
  target.tilt += motion.tilt.x;
  return moving;
}

function appendSvg(parent, tag, attributes = {}) {
  const element = parent.ownerDocument.createElementNS(svgNamespace, tag);
  for (const [attribute, value] of Object.entries(attributes)) element.setAttribute(attribute, value);
  parent.append(element);
  return element;
}

// Most attributes change every frame; remembering what was written avoids
// reading the DOM back.
const written = new WeakMap();
function writeAttribute(element, attribute, value) {
  let attributes = written.get(element);
  if (!attributes) written.set(element, attributes = new Map());
  if (attributes.get(attribute) === value) return;
  attributes.set(attribute, value);
  element.setAttribute(attribute, value);
}

// A paint that is opaque from the desk edge and fades out at the shoulder.
// The ink gradient borrows the fur gradient's axis.
function appendFade(defs, id, color, axis) {
  const gradient = appendSvg(defs, 'linearGradient', axis ? { id, href: `#${axis}` }
    : { id, gradientUnits: 'userSpaceOnUse' });
  appendSvg(gradient, 'stop', { offset: '0', 'stop-color': color });
  appendSvg(gradient, 'stop', { offset: '1', 'stop-color': color, 'stop-opacity': '0' });
  return { gradient, paint: `url(#${id})` };
}

function createPawView(svg, defs, shadows, paints, side) {
  const id = `desk-paw-${side}-${++nextId}`;
  const furFade = appendFade(defs, `${id}-fur`, palette.fur);
  const inkFade = appendFade(defs, `${id}-ink`, palette.ink, `${id}-fur`);
  const shadow = appendSvg(shadows, 'ellipse', { fill: paints.shadow, opacity: '0' });
  const group = appendSvg(svg, 'g', { 'data-paw-side': side });
  const stroke = { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
  const fill = appendSvg(group, 'path', { 'data-paw-part': 'fill', fill: palette.fur });
  const shade = appendSvg(group, 'path', { 'data-paw-part': 'shade', fill: palette.furShade });
  const marking = appendSvg(group, 'path', { 'data-paw-part': 'marking', fill: palette.mitt });
  const grain = appendSvg(group, 'path', { 'data-paw-part': 'grain', fill: paints.grain });
  const ink = appendSvg(group, 'path', { ...stroke, 'data-paw-part': 'ink', stroke: palette.ink });
  const creases = appendSvg(group, 'path', { ...stroke, 'data-paw-part': 'toes', stroke: palette.crease });
  const motion = { squash: { x: 0, v: 0 }, tilt: { x: 0, v: 0 }, last: null };
  return { side, group, motion, shade, grain, furFade, inkFade, shadow, fill, marking, ink, creases };
}

// A soft shadow on the surface under the toe pads. It widens and fades as
// the paw rises, and stays off the mouse, which has its own shading.
function updateShadow(view, target, arm, unit, sceneUnit) {
  const strength = target.surface === 'mouse' ? 0
    : clamp(1 - target.lift / 15) * (target.surface === 'keys' ? 0.8 : 1);
  writeAttribute(view.shadow, 'opacity', number(strength));
  if (!strength) return;
  const { pads, forward } = arm;
  const x = pads.x - forward.x * 4 * unit;
  const y = pads.y - forward.y * 4 * unit + (target.lift + 1.2) * unit;
  writeAttribute(view.shadow, 'cx', number(x / sceneUnit));
  writeAttribute(view.shadow, 'cy', number(y / sceneUnit));
  writeAttribute(view.shadow, 'rx', number((12.5 + target.lift * 0.35) * unit / sceneUnit));
  writeAttribute(view.shadow, 'ry', number((4.2 + target.lift * 0.12) * unit / sceneUnit));
}

// `unit` is one paw unit in scene pixels and `sceneUnit` one unit of the
// SVG's viewBox; they differ when the cat is drawn smaller.
function updatePaw(view, target, shoulder, desk, unit, sceneUnit) {
  const arm = buildArm(target, shoulder, desk, unit);
  const toView = ({ x, y }) => ({ x: x / sceneUnit, y: y / sceneUnit });
  const contour = arm.contour.map(toView);
  const open = smoothPath(contour);
  // Close straight across the shoulder for the fill.
  const closed = `${open} L ${point(contour[0])} Z`;
  writeAttribute(view.fill, 'd', closed);
  writeAttribute(view.grain, 'd', closed);
  writeAttribute(view.shade, 'd', smoothPath(arm.shade.map(toView), true));
  writeAttribute(view.ink, 'd', open);
  writeAttribute(view.ink, 'stroke-width', number(paw.ink * unit / sceneUnit));

  // The dark mitt is its own closed shape, so it needs no clip path (which
  // would be re-rasterized every frame). The ink outline covers its rim.
  writeAttribute(view.marking, 'd', smoothPath(arm.marking.map(toView), true));
  writeAttribute(view.creases, 'd', arm.creases.map(line => smoothPath(line.map(toView))).join(' '));
  writeAttribute(view.creases, 'stroke-width', number(0.95 * unit / sceneUnit));

  const { furFade, inkFade } = view;
  if (arm.fade) {
    for (const name of ['x1', 'y1', 'x2', 'y2']) {
      writeAttribute(furFade.gradient, name, number(arm.fade[name] / sceneUnit));
    }
  }
  writeAttribute(view.fill, 'fill', arm.fade ? furFade.paint : palette.fur);
  writeAttribute(view.ink, 'stroke', arm.fade ? inkFade.paint : palette.ink);
  updateShadow(view, target, arm, unit, sceneUnit);
}

export function createDeskPaws(svg) {
  if (svg.namespaceURI !== svgNamespace || svg.localName !== 'svg') {
    throw new Error('Could not initialize the desk paw SVG');
  }
  const defs = appendSvg(svg, 'defs');
  // The same faint paper grain as the painted cat.
  const grainId = `desk-paw-grain-${++nextId}`;
  const grain = appendSvg(defs, 'pattern', { id: grainId, patternUnits: 'userSpaceOnUse', width: '5', height: '6' });
  appendSvg(grain, 'circle', { cx: '1', cy: '1.5', r: '0.32', fill: palette.grain, 'fill-opacity': '0.16' });
  appendSvg(grain, 'circle', { cx: '3.6', cy: '4.4', r: '0.28', fill: palette.grain, 'fill-opacity': '0.1' });
  const shadowId = `desk-paw-shadow-${++nextId}`;
  const shade = appendSvg(defs, 'radialGradient', { id: shadowId });
  appendSvg(shade, 'stop', { offset: '0', 'stop-color': palette.shadow, 'stop-opacity': '0.26' });
  appendSvg(shade, 'stop', { offset: '0.6', 'stop-color': palette.shadow, 'stop-opacity': '0.12' });
  appendSvg(shade, 'stop', { offset: '1', 'stop-color': palette.shadow, 'stop-opacity': '0' });
  // Shadows lie on the desk, underneath both arms.
  const shadows = appendSvg(svg, 'g', { 'data-paw-part': 'shadows' });
  const paints = { shadow: `url(#${shadowId})`, grain: `url(#${grainId})` };
  const views = ['left', 'right'].map(side => createPawView(svg, defs, shadows, paints, side));
  // Draws both paws. Returns true while their follow-through still moves.
  return (scene) => {
    const { width, height, desk, unit, pawScale = 1, elapsed = 0 } = scene;
    if (width <= 0 || height <= 0) return false;
    writeAttribute(svg, 'viewBox', `0 0 ${sceneWidth} ${number(height / unit)}`);
    // Paw sizes, lifts and reaches follow the size of the cat.
    const pawUnit = unit * pawScale;
    const pawScene = { ...scene, unit: pawUnit };
    const dt = Math.min(50, elapsed) / 1000;
    let moving = false;
    for (const view of views) {
      const shoulder = view.side === 'left' ? desk.leftShoulder : desk.rightShoulder;
      const target = getPaw(pawScene, view.side);
      moving = soften(view, target, pawUnit, dt, scene.reducedMotion) || moving;
      updatePaw(view, target, shoulder, desk, pawUnit, unit);
    }
    return moving;
  };
}
