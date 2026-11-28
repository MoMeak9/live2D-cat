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
const inkColor = '#57382e';
const furColor = '#f1d6bc';
const markingColor = '#a67a6c';
const gripDrawings = [drawings[0], heldGrip];
let nextClipId = 0;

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
  const blend = name => frames[index][name].map((start, i) =>
    start + (frames[index + 1][name][i] - start) * mix);
  return { outline: blend('outline'), marking: blend('marking'), toes: blend('toes') };
}

function getPaw(scene, side) {
  const { pose, action, mouse, keyboard, desk, width } = scene;
  const left = side === 'left';
  const hand = pose[side];
  const unit = width / sceneWidth;
  // Side names use screen coordinates. The facing cat holds the mouse in its own right paw.
  const contact = left ? mouse.contact : keyboard.right;
  const root = left ? desk.leftPawRoot : desk.rightPawRoot;
  const pressure = clamp(mouse.pressure ?? 0);
  const forearmAngle = Math.atan2(root.x - contact.x, Math.max(unit, contact.y - root.y));
  const restAngle = left ? 0.24 + 0.46 * forearmAngle - pressure * 0.08 : 0.42 * forearmAngle;
  const restShape = left ? 0 : 1.76;
  // The inner toe of the grip is at local (4, 0). Keep that toe planted
  // as the grip rotates. The other paw rests lightly on its actual keycap.
  const homeX = contact.x - (left ? 4 * unit * Math.cos(restAngle) : 0);
  const restY = contact.y - (left ? 4 * unit * Math.sin(restAngle) : 0.5 * unit);

  if (hand.travel > 0) {
    const key = keyboard[side];
    const { travel, height, arc } = hand;
    const lift = height > 0 && scene.reducedMotion ? height * 0.45 : height;
    const approach = -Math.atan2(key.x - root.x, key.y - root.y);
    const load = smooth((4.2 - height) / 5.3);
    const keyAngle = approach * ((left ? 0.48 : 0.61) - 0.16 * load);
    const curl = restShape + (1 - restShape) * smooth(travel / 0.42);
    return {
      shape: left ? curl + (1 + load) * smooth((travel - 0.40) / 0.60)
        : restShape + (2 + load - restShape) * travel,
      x: homeX + (key.x - homeX) * travel,
      y: restY + (key.y - restY) * travel - lift * unit,
      angle: restAngle + (keyAngle - restAngle + pose.bodyShift * 0.05) * travel
        + (left ? 0.16 : -0.10) * arc,
    };
  }

  if (action === 'stretch' && hand.lift > 0) {
    const { lift, extend } = hand;
    const targetX = root.x + (left ? -5 : 8) * unit;
    const targetY = root.y + (3 + 12 * extend) * unit;
    return {
      shape: restShape + (1 + extend - restShape) * lift,
      x: homeX + (targetX - homeX) * lift,
      y: restY + (targetY - restY) * lift - Math.sin(Math.PI * lift) * 6 * unit,
      angle: restAngle + ((left ? 0.13 : -0.08) - restAngle) * lift,
    };
  }

  return { grip: left, shape: left ? pressure : restShape, x: homeX, y: restY, angle: restAngle };
}

function wristInk(paw, contour, desk, unit, left) {
  const { arc, cuff } = contour;
  const [lx, ly, rx, ry] = cuff;
  const sin = Math.sin(paw.angle);
  const cos = Math.cos(paw.angle);
  const slope = (desk.backRight.y - desk.backLeft.y) / (desk.backRight.x - desk.backLeft.x);
  const edgeY = x => desk.backLeft.y + (x - desk.backLeft.x) * slope;
  const reach = ((paw.y - edgeY(paw.x)) / unit + 4) / (cos + slope * sin);
  const length = reach + Math.min(ly, ry);
  if (length <= 0) return `M ${point(rx, ry)}${arc}`;

  const blend = smooth(length / 9);
  const projectedX = paw.x + unit * reach * sin;
  // The shoulder stays over the chest as the palm reaches a distant key.
  const innerX = desk.leftPawRoot.x - 6 * unit;
  const outerX = desk.rightPawRoot.x + (left ? -6 : 1) * unit;
  const shoulderX = Math.max(innerX, Math.min(outerX, projectedX));
  const halfWidth = (rx - lx) / 2 + 2.5;
  function shoulderPoint(sign, cuffX, cuffY) {
    const x = shoulderX + sign * halfWidth * unit;
    const y = edgeY(x) - 7 * unit;
    const dx = (x - paw.x) / unit;
    const dy = (y - paw.y) / unit;
    return point(cuffX + (dx * cos + dy * sin - cuffX) * blend,
      cuffY + (dy * cos - dx * sin - cuffY) * blend);
  }

  // The fill closes across the shoulder while the ink path leaves it open.
  // Connecting the two sides in the same path keeps arm and palm opaque.
  return `M ${shoulderPoint(1, rx, ry)} Q ${point(rx, ry - length * 0.4)} ${point(rx, ry)}`
    + `${arc} Q ${point(lx, ly - length * 0.4)} ${shoulderPoint(-1, lx, ly)}`;
}

function appendSvg(parent, tag, attributes = {}) {
  const element = parent.ownerDocument.createElementNS(svgNamespace, tag);
  for (const [attribute, value] of Object.entries(attributes)) element.setAttribute(attribute, value);
  parent.append(element);
  return element;
}

function writeAttribute(element, attribute, value) {
  if (element.getAttribute(attribute) !== value) element.setAttribute(attribute, value);
}

function createPawView(svg, defs, side) {
  const clipId = `desk-paw-clip-${++nextClipId}`;
  const clip = appendSvg(defs, 'clipPath', { id: clipId, 'data-paw-side': side, clipPathUnits: 'userSpaceOnUse' });
  const clipShape = appendSvg(clip, 'path');
  const group = appendSvg(svg, 'g', { 'data-paw-side': side });
  const stroke = { fill: 'none', stroke: inkColor, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
  const fill = appendSvg(group, 'path', { 'data-paw-part': 'fill', fill: furColor });
  const marking = appendSvg(group, 'path', { 'data-paw-part': 'marking', fill: markingColor, 'clip-path': `url(#${clipId})` });
  const ink = appendSvg(group, 'path', { ...stroke, 'data-paw-part': 'ink', 'stroke-width': '1.25' });
  const toes = appendSvg(group, 'path', { ...stroke, 'data-paw-part': 'toes', 'stroke-width': '0.95' });
  return { side, group, clipShape, fill, marking, ink, toes, contour: null };
}

function updatePaw(view, paw, desk, unit) {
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

  const ink = wristInk(paw, view.contour, desk, unit, view.side === 'left');
  writeAttribute(view.group, 'transform', `translate(${point(paw.x / unit, paw.y / unit)}) rotate(${number(paw.angle * 180 / Math.PI)})`);
  writeAttribute(view.fill, 'd', `${ink} Z`);
  writeAttribute(view.ink, 'd', ink);
}

export function createDeskPaws(svg) {
  if (svg.namespaceURI !== svgNamespace || svg.localName !== 'svg') {
    throw new Error('Could not initialize the desk paw SVG');
  }
  const defs = appendSvg(svg, 'defs');
  const paws = [createPawView(svg, defs, 'left'), createPawView(svg, defs, 'right')];
  return (scene) => {
    const { width, height, desk } = scene;
    if (width <= 0 || height <= 0) return;
    const unit = width / sceneWidth;
    writeAttribute(svg, 'viewBox', `0 0 ${sceneWidth} ${number(height / unit)}`);
    for (const paw of paws) updatePaw(paw, getPaw(scene, paw.side), desk, unit);
  };
}
