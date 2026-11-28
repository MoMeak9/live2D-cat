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

const inbetweens = 16;
const clamp = value => Math.max(0, Math.min(1, value));
function smooth(value) {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
}

function curves(points) {
  const path = new Path2D();
  path.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 4) {
    path.quadraticCurveTo(points[i], points[i + 1], points[i + 2], points[i + 3]);
  }
  return path;
}

function compileDrawings(frames) {
  const transitions = frames.length - 1;
  return Array.from({ length: transitions * inbetweens + 1 }, (_, index) => {
    const shape = index / inbetweens;
    const base = Math.min(transitions - 1, Math.floor(shape));
    const mix = key => frames[base][key].map((v, i) =>
      v + (frames[base + 1][key][i] - v) * (shape - base));
    const contour = mix('outline');
    const marking = curves(mix('marking'));
    marking.lineTo(20, 7);
    marking.lineTo(-20, 7);
    marking.closePath();
    const digits = mix('toes');
    const toes = curves(digits.slice(0, 6));
    toes.addPath(curves(digits.slice(6)));
    return { outline: curves(contour), marking, toes,
      cuff: [...contour.slice(-2), ...contour.slice(0, 2)] };
  });
}

function getPaw(scene, side) {
  const { pose, action, mouse, keyboard, desk, width } = scene;
  const left = side === 'left';
  const hand = pose[side];
  const unit = width / 340;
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

function drawPaw(context, cels, paw, scale, desk, left) {
  const { outline, marking, toes, cuff } = cels[Math.round(paw.shape * inbetweens)];
  context.save();
  context.translate(paw.x, paw.y);
  context.rotate(paw.angle);
  context.scale(scale, scale);
  context.lineJoin = 'round';
  context.lineCap = 'round';
  context.fillStyle = '#f1d6bc';
  context.strokeStyle = '#57382e';
  context.lineWidth = 1.25;
  // Extend the open wrist into the chest whenever the pad reaches past the
  // desk edge. Only the sides are inked, so there is no seam across the fur.
  const slope = (desk.backRight.y - desk.backLeft.y) / (desk.backRight.x - desk.backLeft.x);
  const edgeY = desk.backLeft.y + (paw.x - desk.backLeft.x) * slope;
  const reach = ((paw.y - edgeY) / scale + 4) / (Math.cos(paw.angle) + slope * Math.sin(paw.angle));
  const [lx, ly, rx, ry] = cuff;
  if (reach > -Math.min(ly, ry)) {
    const length = reach + Math.min(ly, ry);
    const blend = smooth(length / 9);
    const sin = Math.sin(paw.angle);
    const cos = Math.cos(paw.angle);
    const projectedX = paw.x + scale * reach * sin;
    // Keep the shoulder inside the chest as the wrist sweeps across the desk.
    const innerX = desk.leftPawRoot.x - 6 * scale;
    const outerX = desk.rightPawRoot.x + (left ? -6 : 1) * scale;
    const shoulderX = Math.max(innerX, Math.min(outerX, projectedX));
    const halfWidth = (rx - lx) / 2 + 2.5;
    function shoulderPoint(sign, cuffX, cuffY) {
      const x = shoulderX + sign * halfWidth * scale;
      const y = desk.backLeft.y + (x - desk.backLeft.x) * slope - 7 * scale;
      const dx = (x - paw.x) / scale;
      const dy = (y - paw.y) / scale;
      return [cuffX + (dx * cos + dy * sin - cuffX) * blend,
        cuffY + (dy * cos - dx * sin - cuffY) * blend];
    }
    const [ax, ay] = shoulderPoint(-1, lx, ly);
    const [bx, by] = shoulderPoint(1, rx, ry);
    const arm = new Path2D(outline);
    const edges = new Path2D();
    const leftCurve = [lx, ly - length * 0.40, ax, ay];
    const rightCurve = [rx, ry - length * 0.40, bx, by];
    arm.quadraticCurveTo(...leftCurve);
    arm.lineTo(bx, by);
    arm.quadraticCurveTo(rx, ry - length * 0.40, rx, ry);
    edges.moveTo(lx, ly);
    edges.quadraticCurveTo(...leftCurve);
    edges.moveTo(rx, ry);
    edges.quadraticCurveTo(...rightCurve);
    // Fade the last few pixels into the fur in the direction normal to the desk.
    const baseX = (ax + bx) / 2;
    const baseY = (ay + by) / 2;
    const feather = color => {
      const gradient = context.createLinearGradient(baseX, baseY,
        baseX + (sin - slope * cos) * 5, baseY + (cos + slope * sin) * 5);
      gradient.addColorStop(0, color + '00');
      gradient.addColorStop(1, color);
      return gradient;
    };
    context.save();
    context.fillStyle = feather('#f1d6bc');
    context.strokeStyle = feather('#57382e');
    context.fill(arm);
    context.stroke(edges);
    context.restore();
  } else {
    context.fill(outline);
  }

  context.save();
  context.clip(outline);
  context.fillStyle = '#a67a6c';
  context.fill(marking);
  context.restore();

  context.stroke(outline);
  context.lineWidth = 0.95;
  context.stroke(toes);
  context.restore();
}

export function createDeskPaws(canvas) {
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not initialize the desk paw canvas');
  const cels = compileDrawings(drawings);
  const grips = compileDrawings([drawings[0], heldGrip]);
  return (scene) => {
    const { width, height, pixelRatio } = scene;
    const pixelsWide = Math.round(width * pixelRatio);
    const pixelsHigh = Math.round(height * pixelRatio);
    if (canvas.width !== pixelsWide) canvas.width = pixelsWide;
    if (canvas.height !== pixelsHigh) canvas.height = pixelsHigh;
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.clearRect(0, 0, width, height);
    const scale = width / 340;
    const left = getPaw(scene, 'left');
    drawPaw(context, left.grip ? grips : cels, left, scale, scene.desk, true);
    drawPaw(context, cels, getPaw(scene, 'right'), scale, scene.desk, false);
  };
}
