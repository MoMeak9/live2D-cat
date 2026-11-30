import { pawKeys } from './paw-motion.js';

// Each contour starts at the outside of the wrist and ends at the inside.
// Matching quadratic control points let the ink and toes move together.
const drawings = [
  { // Mouse grip
    outline: [7,-29, 8,-23,7,-15, 9,-12,9,-8, 10,-3,5,0, 3,2,-1,2,
      -5,3,-8,0, -11,-4,-9,-9, -8,-14,-7,-18, -6,-24,-7,-29],
    marking: [-14,-12, -8,-15,-3,-11, 2,-10,13,-14],
    toes: [-4,-6,-5,-3,-3,0, 2,-7,2,-3,4,0],
  },
  { // Toes curled under the lifted wrist
    outline: [8,-19, 10,-17,9,-11, 13,-9,11,-4, 10,0,5,1, 2,4,-2,2,
      -7,3,-10,0, -14,-3,-12,-8, -11,-12,-8,-14, -9,-17,-9,-20],
    marking: [-17,-10, -9,-14,-3,-11, 5,-7,16,-14],
    toes: [-5,-5,-5,-1,-3,1, 2,-4,2,0,4,1],
  },
  { // Open pads above a key
    outline: [9,-20, 10,-18,9,-12, 13,-9,13,-5, 13,-1,7,1, 3,4,-1,2,
      -6,3,-11,0, -15,-4,-12,-9, -11,-12,-8,-13, -8,-17,-9,-20],
    marking: [-17,-11, -10,-14,-4,-11, 4,-8,16,-13],
    toes: [-5,-6,-6,-2,-4,1, 3,-6,3,-2,5,1],
  },
  { // Planted pads spread sideways and flatten against the keycap
    outline: [10,-18, 11,-15,10,-10, 15,-8,15,-4, 15,0,9,1, 4,3,0,2,
      -6,3,-11,1, -16,0,-15,-5, -14,-10,-9,-11, -9,-14,-10,-18],
    marking: [-18,-10, -11,-13,-4,-10, 4,-7,17,-12],
    toes: [-7,-5,-8,-1,-5,1, 3,-5,4,-1,7,1],
  },
];

const heldGrip = {
  outline: [7,-29, 8,-23,7,-15, 10,-12,10,-7, 12,-3,7,0, 4,2,-1,2,
    -6,2,-9,0, -12,-4,-10,-9, -8,-14,-7,-18, -6,-24,-7,-29],
  marking: [-14,-12, -8,-15,-3,-11, 2,-9,15,-13],
  toes: [-4,-6,-5,-3,-3,0, 3,-8,2,-3,4,0],
};

const svgNamespace = 'http://www.w3.org/2000/svg';
const sceneWidth = 340;
// Matched to the painted cat: cream fur, seal-point mitts and its brown ink.
const palette = {
  ink: '#4e2b22',
  fur: '#f9dcc6',
  mitt: '#8b5b4e',
  shadow: '#4e2b22',
};
const gripDrawings = [drawings[0], heldGrip];
// The shoulder ends 7 units above the back edge of the desk. Above the edge
// the arm fades into the chest; below it the arm stays opaque so the desk
// edge never shows through.
const shoulderRise = 7;
const edgeClearance = 0.5;
let nextId = 0;

const clamp = value => Math.max(0, Math.min(1, value));
function smooth(value) {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
}

function number(value) {
  return Math.round(value * 100) / 100;
}

function point(x, y) {
  return `${number(x)} ${number(y)}`;
}

function lerp(from, to, mix) {
  return from + (to - from) * mix;
}

function quadratics(points) {
  let path = '';
  for (let i = 2; i < points.length; i += 4) {
    path += ` Q ${point(points[i], points[i + 1])} ${point(points[i + 2], points[i + 3])}`;
  }
  return path;
}

function curvePath(points) {
  return `M ${point(points[0], points[1])}${quadratics(points)}`;
}

function sampleDrawing(frames, phase) {
  const shape = Math.max(0, Math.min(frames.length - 1, phase));
  const index = Math.min(frames.length - 2, Math.floor(shape));
  const mix = shape - index;
  if (mix === 0) return frames[index];
  if (mix === 1) return frames[index + 1];

  // Interpolate the control points directly. Only serialization to CSS
  // coordinates is rounded, so fast movement does not snap to a pose bin.
  const blend = name => frames[index][name].map((start, i) => lerp(start, frames[index + 1][name][i], mix));
  return { outline: blend('outline'), marking: blend('marking'), toes: blend('toes') };
}

// Where a working paw aims: between the key it left and the key it is
// hopping to.
function keyTarget(scene, hand, fallback) {
  const from = scene.keyPoint(hand.from) ?? fallback;
  const to = scene.keyPoint(hand.to) ?? fallback;
  return { x: lerp(from.x, to.x, hand.hop), y: lerp(from.y, to.y, hand.hop) };
}

// Turns an abstract paw pose into a drawing: position, angle, contour phase
// and height above the surface underneath.
function getPaw(scene, side) {
  const { pose, action, mouse, desk, unit } = scene;
  const left = side === 'left';
  const hand = pose[side];
  // Side names use screen coordinates. The facing cat holds the mouse in its own right paw.
  const restKey = scene.keyPoint(pawKeys.right.home);
  const contact = left ? mouse.contact : restKey;
  const root = left ? desk.leftPawRoot : desk.rightPawRoot;
  const pressure = clamp(mouse.pressure);
  const forearmAngle = Math.atan2(root.x - contact.x, Math.max(unit, contact.y - root.y));
  const restAngle = left ? 0.24 + 0.46 * forearmAngle + mouse.lean - pressure * 0.08 : 0.42 * forearmAngle;
  const restShape = left ? 0 : 1.76;
  // The inner toe of the grip is at local (4, 0). Keep that toe planted
  // as the grip rotates. The other paw rests lightly on its actual keycap.
  const homeX = contact.x - (left ? 4 * unit * Math.cos(restAngle) : 0);
  const restY = contact.y - (left ? 4 * unit * Math.sin(restAngle) : 0.5 * unit);

  if (hand.travel > 0) {
    const key = keyTarget(scene, hand, contact);
    const { travel, height, arc } = hand;
    const lift = height > 0 && scene.reducedMotion ? height * 0.45 : height;
    const approach = -Math.atan2(key.x - root.x, key.y - root.y);
    const load = smooth((4.2 - height) / 5.3);
    const keyAngle = approach * ((left ? 0.48 : 0.61) - 0.16 * load);
    const curl = restShape + (1 - restShape) * smooth(travel / 0.42);
    return {
      shape: left ? curl + (1 + load) * smooth((travel - 0.40) / 0.60)
        : restShape + (2 + load - restShape) * travel,
      x: lerp(homeX, key.x, travel),
      y: lerp(restY, key.y, travel) - lift * unit,
      angle: lerp(restAngle, keyAngle + pose.bodyShift * 0.05, travel) + (left ? 0.16 : -0.10) * arc,
      lift: Math.max(0, lift),
      surface: travel > 0.6 ? 'keys' : 'desk',
    };
  }

  if (action === 'stretch' && hand.lift > 0) {
    const { lift, extend } = hand;
    const targetX = root.x + (left ? -5 : 8) * unit;
    const targetY = root.y + (3 + 12 * extend) * unit;
    const rise = Math.sin(Math.PI * lift) * 6;
    return {
      shape: restShape + (1 + extend - restShape) * lift,
      x: lerp(homeX, targetX, lift),
      y: lerp(restY, targetY, lift) - rise * unit,
      angle: lerp(restAngle, left ? 0.13 : -0.08, lift),
      lift: rise + 4 * lift,
      surface: 'desk',
    };
  }

  return { grip: left, shape: left ? pressure : restShape, x: homeX, y: restY, angle: restAngle, lift: 0,
    surface: left ? 'mouse' : 'keys' };
}

function wristInk(paw, contour, desk, unit, left) {
  const { arc, cuff: cuffPoints } = contour;
  const [lx, ly, rx, ry] = cuffPoints;
  const sin = Math.sin(paw.angle);
  const cos = Math.cos(paw.angle);
  const slope = (desk.backRight.y - desk.backLeft.y) / (desk.backRight.x - desk.backLeft.x);
  const edgeY = x => desk.backLeft.y + (x - desk.backLeft.x) * slope;
  const reach = ((paw.y - edgeY(paw.x)) / unit + 4) / (cos + slope * sin);
  const length = reach + Math.min(ly, ry);
  if (length <= 0) return { path: `M ${point(rx, ry)}${arc}` };

  const blend = smooth(length / 9);
  const projectedX = paw.x + unit * reach * sin;
  // The shoulder stays over the chest as the palm reaches a distant key.
  const innerX = desk.leftPawRoot.x - 6 * unit;
  const outerX = desk.rightPawRoot.x + (left ? -6 : 1) * unit;
  const shoulderX = Math.max(innerX, Math.min(outerX, projectedX));
  const halfWidth = (rx - lx) / 2 + 2.5;
  function shoulderPoint(sign, cuffX, cuffY) {
    const x = shoulderX + sign * halfWidth * unit;
    const y = edgeY(x) - shoulderRise * unit;
    const dx = (x - paw.x) / unit;
    const dy = (y - paw.y) / unit;
    return {
      x: cuffX + (dx * cos + dy * sin - cuffX) * blend,
      y: cuffY + (dy * cos - dx * sin - cuffY) * blend,
    };
  }

  // The fill closes across the shoulder while the ink path leaves it open.
  // Connecting the two sides in the same path keeps arm and palm opaque.
  const outer = shoulderPoint(1, rx, ry);
  const inner = shoulderPoint(-1, lx, ly);
  const path = `M ${point(outer.x, outer.y)} Q ${point(rx, ry - length * 0.4)} ${point(rx, ry)}`
    + `${arc} Q ${point(lx, ly - length * 0.4)} ${point(inner.x, inner.y)}`;

  // Fade the arm into the chest above the desk edge. The gradient bands run
  // parallel to the edge, so a slanted arm never turns see-through over it.
  const local = (x, y) => {
    const dx = (x - paw.x) / unit;
    const dy = (y - paw.y) / unit;
    return { x: dx * cos + dy * sin, y: dy * cos - dx * sin };
  };
  const midX = (outer.x + inner.x) / 2;
  const midY = (outer.y + inner.y) / 2;
  const topX = paw.x + unit * (midX * cos - midY * sin);
  const topY = paw.y + unit * (midX * sin + midY * cos);
  const rise = (edgeY(topX) - topY) / unit;
  // Too short a stretch above the edge to fade without a visible cut.
  if (rise < edgeClearance + 2) return { path };
  // Step along the edge's upward normal from just above the edge to the
  // height of the shoulder.
  const norm = Math.hypot(1, slope);
  const startY = edgeY(topX) - edgeClearance * unit;
  const span = (rise - edgeClearance) * unit / norm;
  const from = local(topX, startY);
  const to = local(topX + span * slope / norm, startY - span / norm);
  return { path, fade: { x1: from.x, y1: from.y, x2: to.x, y2: to.y } };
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

// A paint that is opaque from the cuff and fades out at the shoulder. Both
// gradients share one axis in the paw's coordinates.
function appendFade(defs, id, color, axis) {
  const gradient = appendSvg(defs, 'linearGradient', axis ? { id, href: `#${axis}` }
    : { id, gradientUnits: 'userSpaceOnUse' });
  appendSvg(gradient, 'stop', { offset: '0', 'stop-color': color });
  appendSvg(gradient, 'stop', { offset: '1', 'stop-color': color, 'stop-opacity': '0' });
  return { gradient, paint: `url(#${id})` };
}

function createPawView(svg, defs, shadows, shadowPaint, side) {
  const id = `desk-paw-${side}-${++nextId}`;
  const clip = appendSvg(defs, 'clipPath', { id: `${id}-clip`, clipPathUnits: 'userSpaceOnUse' });
  const clipShape = appendSvg(clip, 'path');
  const furFade = appendFade(defs, `${id}-fur`, palette.fur);
  const inkFade = appendFade(defs, `${id}-ink`, palette.ink, `${id}-fur`);

  const shadow = appendSvg(shadows, 'ellipse', { fill: shadowPaint, opacity: '0' });
  const group = appendSvg(svg, 'g', { 'data-paw-side': side });
  const stroke = { fill: 'none', stroke: palette.ink, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
  const fill = appendSvg(group, 'path', { 'data-paw-part': 'fill', fill: palette.fur });
  const marking = appendSvg(group, 'path', { 'data-paw-part': 'marking', fill: palette.mitt, 'clip-path': `url(#${id}-clip)` });
  const ink = appendSvg(group, 'path', { ...stroke, 'data-paw-part': 'ink', 'stroke-width': '1.4' });
  const toes = appendSvg(group, 'path', { ...stroke, 'data-paw-part': 'toes', 'stroke-width': '1' });
  return { side, group, clipShape, furFade, inkFade, shadow, fill, marking, ink, toes, contour: null };
}

// A soft shadow on the surface under the paw. It widens and fades as the paw
// rises, and stays off the mouse, which is painted with its own shading.
function updateShadow(view, paw, unit, sceneUnit) {
  const strength = paw.surface === 'mouse' ? 0 : clamp(1 - paw.lift / 15) * (paw.surface === 'keys' ? 0.85 : 1);
  writeAttribute(view.shadow, 'opacity', number(strength));
  if (!strength) return;
  const sin = Math.sin(paw.angle);
  const cos = Math.cos(paw.angle);
  // Centre of the palm in paw coordinates, dropped onto the surface below.
  const cx = paw.x + 6 * unit * sin;
  const cy = paw.y - 6 * unit * cos + paw.lift * unit + 1.5 * unit;
  const scale = unit / sceneUnit;
  writeAttribute(view.shadow, 'cx', number(cx / sceneUnit));
  writeAttribute(view.shadow, 'cy', number(cy / sceneUnit));
  writeAttribute(view.shadow, 'rx', number((12 + paw.lift * 0.35) * scale));
  writeAttribute(view.shadow, 'ry', number((4 + paw.lift * 0.12) * scale));
}

// `unit` is the size of one paw unit in scene pixels and `sceneUnit` one
// unit of the SVG's viewBox; they differ when the cat is drawn smaller.
function updatePaw(view, paw, desk, unit, sceneUnit) {
  const frames = paw.grip ? gripDrawings : drawings;
  if (view.contour?.frames !== frames || view.contour?.shape !== paw.shape) {
    const samples = sampleDrawing(frames, paw.shape);
    const { outline, marking, toes } = samples;
    view.contour = {
      frames,
      shape: paw.shape,
      arc: quadratics(outline),
      cuff: [...outline.slice(-2), ...outline.slice(0, 2)],
    };
    writeAttribute(view.clipShape, 'd', `${curvePath(outline)} Z`);
    writeAttribute(view.marking, 'd', `${curvePath(marking)} L 20 7 L -20 7 Z`);
    writeAttribute(view.toes, 'd', `${curvePath(toes.slice(0, 6))} ${curvePath(toes.slice(6))}`);
  }

  const { path, fade } = wristInk(paw, view.contour, desk, unit, view.side === 'left');
  writeAttribute(view.group, 'transform', `translate(${point(paw.x / sceneUnit, paw.y / sceneUnit)})`
    + ` rotate(${number(paw.angle * 180 / Math.PI)}) scale(${number(unit / sceneUnit)})`);
  writeAttribute(view.fill, 'd', `${path} Z`);
  writeAttribute(view.ink, 'd', path);

  // Fade the arm into the chest. Painting with gradients rather than masking
  // the group keeps the paws out of an offscreen compositing pass.
  const { furFade, inkFade } = view;
  if (fade) for (const name of ['x1', 'y1', 'x2', 'y2']) writeAttribute(furFade.gradient, name, number(fade[name]));
  writeAttribute(view.fill, 'fill', fade ? furFade.paint : palette.fur);
  writeAttribute(view.ink, 'stroke', fade ? inkFade.paint : palette.ink);
  updateShadow(view, paw, unit, sceneUnit);
}

export function createDeskPaws(svg) {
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
  const paws = ['left', 'right'].map(side => createPawView(svg, defs, shadows, `url(#${shadowId})`, side));
  return (scene) => {
    const { width, height, desk, unit, pawScale = 1 } = scene;
    if (width <= 0 || height <= 0) return;
    writeAttribute(svg, 'viewBox', `0 0 ${sceneWidth} ${number(height / unit)}`);
    // Paw sizes, lifts and reaches follow the size of the cat.
    const pawUnit = unit * pawScale;
    const pawScene = { ...scene, unit: pawUnit };
    for (const paw of paws) updatePaw(paw, getPaw(pawScene, paw.side), desk, pawUnit, unit);
  };
}
