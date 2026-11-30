// Draws two forepaws in scene coordinates, in the colours of the current skin
// (skins.js). The same rounded three-toe silhouette curls over keys and
// spreads when the cat raises a paw.

import { pawKeys } from './paw-motion.js';

const svgNamespace = 'http://www.w3.org/2000/svg';
const sceneWidth = 340;
const palette = {
  ink: '#100d0b',
  shadow: '#4e2b22',
};
// Point colours (a Siamese mitt) fade in from just behind the wrist.
const pointFade = { start: -2, end: 5 };

// Measurements in paw units (one scene unit for the full-size cat).
const paw = {
  length: 17, // wrist to the tips of the toes
  width: 24,
  wrist: 13.5,
  shoulder: 16,
  toeReach: 3.4, // toe tips in front of the pads, which land on the target
  bulge: 2.1, // how far each side of the arm bows out
  ink: 3.8,
};
const inkOffsets = [0.13, -0.33, 0.17, 0.53, -0.08, -0.39, 0.28, 0.06, -0.21, 0.42, -0.16];
const armFurMarks = [[0.4, -1.9], [0.53, 2.1], [0.65, -2.3], [0.8, 0.9]];
const pawFurMarks = [[0.36, -1.9], [0.62, 2.3]];
// The arm fades into the chest within a few units of the shoulder.
const shoulderFade = 6;
const edgeClearance = 0.5;
// Soft follow-through. The mitt's squash and tilt chase their targets on
// slightly bouncy springs (natural frequency in rad/s and damping ratio):
// a paw stretches a little while it moves fast and wobbles back as it stops,
// and its toes trail behind a sideways hop.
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
function smoothPath(points) {
  const count = points.length;
  const at = i => points[Math.max(0, Math.min(count - 1, i))];
  let path = `M ${point(points[0])}`;
  for (let i = 0; i < count - 1; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    path += ` C ${point(c1)} ${point(c2)} ${point(p2)}`;
  }
  return path;
}

// Subdivide the long arm edges and follow a fixed sequence of small ink
// offsets. The marks travel with the outline when the paw bends or turns.
function inkContour(points, unit) {
  const samples = [points[0]];
  for (let i = 0; i < points.length - 1; i++) {
    const from = points[i];
    const to = points[i + 1];
    const steps = i < 2 || i >= points.length - 3 ? 7 : 1;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy) || 1;
    for (let step = 1; step <= steps; step++) {
      const offset = inkOffsets[samples.length % inkOffsets.length] * unit / length;
      samples.push({ x: from.x + dx * step / steps + dy * offset, y: from.y + dy * step / steps - dx * offset });
    }
  }
  samples[samples.length - 1] = points.at(-1);
  return samples;
}

function furPath(from, to, unit, marks) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  const along = { x: dx * unit / length, y: dy * unit / length };
  return marks.map(([at, across]) => {
    const start = { x: from.x + dx * at + along.y * across, y: from.y + dy * at - along.x * across };
    const side = Math.sign(across);
    const bend = { x: along.x * 0.8, y: along.y * 0.8 };
    const tip = { x: along.x * 2 + along.y * 0.55 * side, y: along.y * 2 - along.x * 0.55 * side };
    return `M ${point(start)} q ${point(bend)} ${point(tip)}`;
  }).join(' ');
}

// The mitt in its own coordinates: +y points from the wrist toward the toes
// and the origin is the middle of the toe pads. The outline goes from the
// right side of the wrist around the toes to the left side.
function mittShape({ curl, squash, spread, press = 0 }) {
  // A negative squash stretches the mitt: longer and a little narrower.
  const length = paw.length * (1 - 0.2 * curl) * (1 - 0.14 * squash) * (1 + 0.05 * press);
  const width = paw.width * (1 + 0.12 * squash + 0.07 * spread + 0.05 * press);
  const half = width / 2;
  // Curled toes tuck under: the front draws back. Pressing a key pushes the
  // toes forward onto the cap, the way they press into the mouse.
  const tip = paw.toeReach * (1 - 0.45 * curl) * (1 - 0.25 * squash) + 1.4 * press;
  const wristY = tip - length;
  // The mitt is a plump oval bun that flares smoothly out of the wrist.
  // Walking round it from the right side of the wrist, past the toes, to the
  // left: `turn` is 0 at the front and ±`sweep` where the oval meets the
  // wrist. The three toes are rounded lobes along the front edge.
  const radiusY = length * 0.52;
  const centreY = tip - radiusY;
  const sweep = Math.PI * 0.7;
  const separation = 0.72 + 0.13 * spread + 0.05 * press;
  const toes = [-separation, 0, separation];
  const swell = 0.17 + 0.13 * spread - 0.07 * curl + 0.05 * press;
  const edge = turn => {
    const bump = toes.reduce((sum, toe) => sum + Math.exp(-(((turn - toe) / 0.24) ** 2)), 0);
    const grow = 1 + swell * bump;
    return { x: half * Math.sin(turn) * grow, y: centreY + radiusY * Math.cos(turn) * grow };
  };
  const outline = [{ x: paw.wrist / 2, y: wristY }];
  const steps = 24;
  for (let i = 0; i <= steps; i++) outline.push(edge(sweep - (2 * sweep * i) / steps));
  outline.push({ x: -paw.wrist / 2, y: wristY });

  return outline;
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
      // A pressed key pushes the toes forward instead of flattening the
      // front of the mitt.
      squash: 0,
      press: hand.press ?? 0,
      spread: 0,
      tilt: (left ? 0.1 : -0.06) * arc,
      surface: travel > 0.6 ? 'keys' : 'desk',
    };
  }

  const pressure = clamp(mouse.pressure);
  const rest = left
    // Cupped over the mouse; a click presses the toes down a little.
    ? { x: home.x, y: home.y, lift: 0, curl: 0.3 * (1 - pressure), squash: 0.7 * pressure, spread: 0,
      tilt: mouse.lean, surface: 'mouse' }
    : { x: home.x, y: home.y - 0.5 * unit, lift: 0, curl: 0.12, squash: 0, spread: 0, tilt: 0, surface: 'keys' };

  if (action === 'stretch' && hand.lift > 0) {
    const { lift, extend } = hand;
    const { desk } = scene;
    const shoulder = left ? desk.leftShoulder : desk.rightShoulder;
    const sideSign = left ? -1 : 1;
    const motion = scene.reducedMotion ? 0.45 : 1;
    const reach = ((left ? 58 : 68) + 7 * extend) * unit;
    const rise = (53 + 14 * extend) * unit;
    const arc = Math.sin(Math.PI * lift) * 16 * unit * motion;
    const progress = lift * motion;
    return {
      x: lerp(rest.x, shoulder.x + sideSign * reach, progress) + sideSign * arc,
      y: lerp(rest.y, shoulder.y - rise, progress),
      lift: 17 * progress,
      curl: lerp(rest.curl, 0.4 * (1 - extend), lift),
      squash: rest.squash * (1 - lift),
      spread: extend,
      tilt: lerp(rest.tilt, sideSign * extend * 0.12 * motion, lift),
      surface: rest.surface,
    };
  }

  return rest;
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

  // The mitt follows the forearm and turns up as the cat raises its paw.
  const dx = target.x - shoulder.x;
  const dy = target.y - shoulder.y;
  const reach = Math.max(unit, Math.hypot(dx, dy));
  const downBias = 0.25 * smooth(dy / (20 * unit));
  const angle = Math.atan2(dx / reach * (1 - downBias), dy / reach * (1 - downBias) + downBias) - target.tilt;
  const forward = { x: Math.sin(angle), y: Math.cos(angle) };
  // Paw coordinates → scene: +y runs along `forward`, +x to the paw's right
  // as seen on screen. A raised paw is a little nearer and so a little larger.
  const size = unit * (1 + 0.012 * target.lift);
  const toScene = ({ x, y }) => ({
    x: target.x + (x * forward.y + y * forward.x) * size,
    y: target.y + (-x * forward.x + y * forward.y) * size,
  });

  const outline = mittShape(target).map(toScene);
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

  // Follow the arm's angle so the shoulder still blends when the paw goes up.
  const span = Math.min(shoulderFade * unit, edgeY(shoulder.x) - shoulder.y - edgeClearance * unit);
  const fade = span > unit
    ? { x1: shoulder.x + forward.x * span, y1: shoulder.y + forward.y * span, x2: shoulder.x, y2: shoulder.y }
    : null;
  const wrist = { x: (wristLeft.x + wristRight.x) / 2, y: (wristLeft.y + wristRight.y) / 2 };
  return { contour, wrist, pads: toScene({ x: 0, y: 0 }), forward, fade };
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

function createPawView(svg, defs, shadows, shadowPaint, side) {
  const id = `desk-paw-${side}-${++nextId}`;
  const furFade = appendFade(defs, `${id}-fur`, palette.ink);
  const inkFade = appendFade(defs, `${id}-ink`, palette.ink, `${id}-fur`);
  // Runs the other way: transparent behind the wrist, solid toward the toes.
  const pointsFade = appendFade(defs, `${id}-points`, palette.ink);
  pointsFade.gradient.firstChild.setAttribute('stop-opacity', '0');
  pointsFade.gradient.lastChild.setAttribute('stop-opacity', '1');
  const shadow = appendSvg(shadows, 'ellipse', { fill: shadowPaint, opacity: '0' });
  const group = appendSvg(svg, 'g', { 'data-paw-side': side });
  const stroke = { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
  const fill = appendSvg(group, 'path', { 'data-paw-part': 'fill' });
  const points = appendSvg(group, 'path', { 'data-paw-part': 'points', fill: pointsFade.paint });
  const texture = appendSvg(group, 'path', { ...stroke, 'stroke-opacity': '0.24' });
  const ink = appendSvg(group, 'path', { ...stroke, 'data-paw-part': 'ink', stroke: palette.ink });
  const motion = { squash: { x: 0, v: 0 }, tilt: { x: 0, v: 0 }, last: null };
  return { side, motion, furFade, inkFade, pointsFade, shadow, fill, points, texture, ink };
}

function paintPawView(view, colors) {
  for (const stop of view.furFade.gradient.children) stop.setAttribute('stop-color', colors.fur);
  for (const stop of view.pointsFade.gradient.children) stop.setAttribute('stop-color', colors.points ?? colors.fur);
  view.texture.setAttribute('stroke', colors.furMarks);
  view.points.style.display = colors.points ? '' : 'none';
}

// A soft shadow on the surface under the toe pads. It widens and fades as
// the paw rises, and stays off the mouse, which has its own shading.
function updateShadow(view, target, arm, desk, unit, sceneUnit) {
  const { pads, forward } = arm;
  const x = pads.x - forward.x * 4 * unit;
  const y = pads.y - forward.y * 4 * unit + (target.lift + 1.2) * unit;
  const backEdge = lerp(desk.backLeft.y, desk.backRight.y, (x - desk.backLeft.x) / (desk.backRight.x - desk.backLeft.x));
  const visible = smooth((y - backEdge - 4.2 * unit) / (6 * unit));
  const strength = target.surface === 'mouse' ? 0
    : clamp(1 - target.lift / 15) * (target.surface === 'keys' ? 0.8 : 1) * visible;
  writeAttribute(view.shadow, 'opacity', number(strength));
  if (!strength) return;
  writeAttribute(view.shadow, 'cx', number(x / sceneUnit));
  writeAttribute(view.shadow, 'cy', number(y / sceneUnit));
  writeAttribute(view.shadow, 'rx', number((12.5 + target.lift * 0.35) * unit / sceneUnit));
  writeAttribute(view.shadow, 'ry', number((4.2 + target.lift * 0.12) * unit / sceneUnit));
}

// `unit` is one paw unit in scene pixels and `sceneUnit` one unit of the
// SVG's viewBox; they differ when the cat is drawn smaller.
function updatePaw(view, target, shoulder, desk, unit, sceneUnit, colors) {
  const arm = buildArm(target, shoulder, desk, unit);
  const toView = ({ x, y }) => ({ x: x / sceneUnit, y: y / sceneUnit });
  const renderUnit = unit / sceneUnit;
  const contour = inkContour(arm.contour.map(toView), renderUnit);
  const open = smoothPath(contour);
  // Close straight across the shoulder for the fill.
  const closed = `${open} L ${point(contour[0])} Z`;
  const wrist = toView(arm.wrist);
  const armTexture = furPath(toView(shoulder), wrist, renderUnit, armFurMarks);
  const pawTexture = furPath(wrist, toView(arm.pads), renderUnit, pawFurMarks);
  writeAttribute(view.fill, 'd', closed);
  writeAttribute(view.texture, 'd', `${armTexture} ${pawTexture}`);
  writeAttribute(view.texture, 'stroke-width', number(0.94 * renderUnit));
  writeAttribute(view.ink, 'd', open);
  if (colors.points) {
    writeAttribute(view.points, 'd', closed);
    const { wrist: from, forward } = arm;
    const along = distance => ({ x: (from.x + forward.x * distance * unit) / sceneUnit,
      y: (from.y + forward.y * distance * unit) / sceneUnit });
    const start = along(pointFade.start);
    const end = along(pointFade.end);
    const { gradient } = view.pointsFade;
    writeAttribute(gradient, 'x1', number(start.x));
    writeAttribute(gradient, 'y1', number(start.y));
    writeAttribute(gradient, 'x2', number(end.x));
    writeAttribute(gradient, 'y2', number(end.y));
  }
  writeAttribute(view.ink, 'stroke-width', number(paw.ink * renderUnit));

  const { furFade, inkFade } = view;
  if (arm.fade) {
    for (const name of ['x1', 'y1', 'x2', 'y2']) {
      writeAttribute(furFade.gradient, name, number(arm.fade[name] / sceneUnit));
    }
  }
  writeAttribute(view.fill, 'fill', arm.fade ? furFade.paint : colors.fur);
  writeAttribute(view.ink, 'stroke', arm.fade ? inkFade.paint : palette.ink);
  updateShadow(view, target, arm, desk, unit, sceneUnit);
}

// `colors` are a skin's paw colours: { fur, furMarks, points }. Returns
// { draw, setColors }.
export function createDeskPaws(svg, colors) {
  if (svg.namespaceURI !== svgNamespace || svg.localName !== 'svg') {
    throw new Error('Could not initialize the desk paw SVG');
  }
  const defs = appendSvg(svg, 'defs');
  const shadowId = `desk-paw-shadow-${++nextId}`;
  const shade = appendSvg(defs, 'radialGradient', { id: shadowId });
  appendSvg(shade, 'stop', { offset: '0', 'stop-color': palette.shadow, 'stop-opacity': '0.26' });
  appendSvg(shade, 'stop', { offset: '0.6', 'stop-color': palette.shadow, 'stop-opacity': '0.12' });
  appendSvg(shade, 'stop', { offset: '1', 'stop-color': palette.shadow, 'stop-opacity': '0' });
  // Shadows lie on the desk, underneath both arms.
  const shadows = appendSvg(svg, 'g', { 'data-paw-part': 'shadows' });
  const views = ['left', 'right'].map(side => createPawView(svg, defs, shadows, `url(#${shadowId})`, side));
  function setColors(next) {
    colors = next;
    for (const view of views) paintPawView(view, colors);
  }
  setColors(colors);
  // Draws both paws. Returns true while their follow-through still moves.
  function draw(scene) {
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
      updatePaw(view, target, shoulder, desk, pawUnit, unit, colors);
    }
    return moving;
  }
  return { draw, setColors };
}
