// Draws the keyboard, mouse pad and mouse as small 3D models standing on the
// desk, so every prop follows the same perspective as the tabletop.
//
// World coordinates are centimetres on the desk: X runs to the screen's right,
// Y from the cat's side (0) toward the viewer, and Z up from the tabletop.
// The tabletop maps to the screen through the homography of its four painted
// corners. Heights rise straight up the screen, scaled by how large a
// centimetre of tabletop appears at that spot.

const palette = {
  ink: '#55302a',
  softInk: '#6e4a40',
  caseTop: '#f8e2ce',
  caseWall: '#e3c3aa',
  caseShade: '#cfa891',
  well: '#a87d68',
  keyTop: '#e5bfa8',
  keyWall: '#cfa38c',
  spaceTop: '#f9e6d4',
  spaceWall: '#dcbba3',
  accentTop: '#abbccb',
  accentWall: '#8799ad',
  padTop: '#b6b0b4',
  padWall: '#8e878b',
  padInk: '#655751',
  mouseTop: '#f9e4d4',
  mouseShade: '#e9c9b3',
  mouseWall: '#d4ad97',
  wheel: '#9db1c3',
  wheelShade: '#73879b',
  shadow: 'rgba(85, 48, 42, 0.16)',
};

// Heights look a little shorter than widths at this viewing angle.
const heightScale = 0.86;

function solveHomography(corners) {
  // Unit square (u, v) → screen, from the back-left, back-right, front-right
  // and front-left corners.
  const unit = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const rows = [];
  const values = [];
  corners.forEach(({ x, y }, i) => {
    const [u, v] = unit[i];
    rows.push([u, v, 1, 0, 0, 0, -u * x, -v * x]);
    values.push(x);
    rows.push([0, 0, 0, u, v, 1, -u * y, -v * y]);
    values.push(y);
  });
  // Gaussian elimination with partial pivoting on the 8×8 system.
  const n = 8;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) if (Math.abs(rows[row][col]) > Math.abs(rows[pivot][col])) pivot = row;
    [rows[col], rows[pivot]] = [rows[pivot], rows[col]];
    [values[col], values[pivot]] = [values[pivot], values[col]];
    for (let row = col + 1; row < n; row++) {
      const factor = rows[row][col] / rows[col][col];
      for (let k = col; k < n; k++) rows[row][k] -= factor * rows[col][k];
      values[row] -= factor * values[col];
    }
  }
  const h = new Array(n);
  for (let row = n - 1; row >= 0; row--) {
    let sum = values[row];
    for (let k = row + 1; k < n; k++) sum -= rows[row][k] * h[k];
    h[row] = sum / rows[row][row];
  }
  return [...h, 1];
}

export function createDeskProjection(corners, size) {
  const [a, b, c, d, e, f, g, h] = solveHomography(corners);
  function plane(X, Y) {
    const u = X / size.width;
    const v = Y / size.depth;
    const w = g * u + h * v + 1;
    return { x: (a * u + b * v + c) / w, y: (d * u + e * v + f) / w };
  }
  // Screen pixels per centimetre of tabletop at (X, Y), measured sideways.
  function scaleAt(X, Y) {
    const left = plane(X - 0.5, Y);
    const right = plane(X + 0.5, Y);
    return Math.hypot(right.x - left.x, right.y - left.y);
  }
  return {
    size,
    plane,
    scaleAt,
    project(X, Y, Z = 0) {
      const point = plane(X, Y);
      if (Z) point.y -= Z * scaleAt(X, Y) * heightScale;
      return point;
    },
  };
}

// --- Geometry helpers --------------------------------------------------------

function roundedRect(width, depth, radius, segments = 5) {
  const points = [];
  const hw = width / 2 - radius;
  const hd = depth / 2 - radius;
  const corners = [[hw, -hd, -Math.PI / 2], [hw, hd, 0], [-hw, hd, Math.PI / 2], [-hw, -hd, Math.PI]];
  for (const [cx, cy, start] of corners) {
    for (let i = 0; i <= segments; i++) {
      const angle = start + (Math.PI / 2) * (i / segments);
      points.push([cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)]);
    }
  }
  return points;
}

function convexHull(points) {
  const sorted = points.slice().sort((p, q) => p.x - q.x || p.y - q.y);
  if (sorted.length < 3) return sorted;
  const cross = (o, p, q) => (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x);
  const lower = [];
  for (const point of sorted) {
    while (lower.length >= 2 && cross(lower.at(-2), lower.at(-1), point) <= 0) lower.pop();
    lower.push(point);
  }
  const upper = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const point = sorted[i];
    while (upper.length >= 2 && cross(upper.at(-2), upper.at(-1), point) <= 0) upper.pop();
    upper.push(point);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

// Places local (x, y, z) points of a prop at (X, Y) turned by `yaw`.
function placer(projection, X, Y, yaw) {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return ([x, y, z = 0]) => projection.project(X + x * cos - y * sin, Y + x * sin + y * cos, z);
}

// A small, repeatable wobble so outlines look inked by hand. It depends only
// on position, so lines stay still while a prop is redrawn.
function wobble(x, y) {
  const n = Math.sin(x * 1.37 + y * 0.71) * 0.6 + Math.sin(x * 0.53 - y * 1.91 + 1.3) * 0.4;
  return n * 0.22;
}

function tracePath(context, points, close = true) {
  context.beginPath();
  points.forEach((point, i) => {
    const x = point.x + wobble(point.x, point.y);
    const y = point.y + wobble(point.y + 3.1, point.x);
    if (i) context.lineTo(x, y);
    else context.moveTo(x, y);
  });
  if (close) context.closePath();
}

function shape(context, points, fill, ink, width) {
  tracePath(context, points);
  if (fill) {
    context.fillStyle = fill;
    context.fill();
  }
  if (ink) {
    context.strokeStyle = ink;
    context.lineWidth = width;
    context.stroke();
  }
}

// Sparse paper grain inside painted areas, like the cel artwork.
function createGrain(context) {
  const tile = document.createElement('canvas');
  tile.width = 23;
  tile.height = 19;
  const grain = tile.getContext('2d');
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) {
    grain.fillStyle = random() < 0.6 ? 'rgba(90, 60, 50, 0.11)' : 'rgba(255, 250, 240, 0.16)';
    grain.fillRect(Math.floor(random() * 23), Math.floor(random() * 19), 1, 1);
  }
  return context.createPattern(tile, 'repeat');
}

function grainOver(context, points, grain) {
  if (!grain) return;
  tracePath(context, points);
  context.fillStyle = grain;
  context.fill();
}

// --- Keyboard ----------------------------------------------------------------

// Rows from the viewer's side (row 0) to the cat's side (row 2, with the
// spacebar). Column 0 is the cat's leftmost key, which is on the screen's
// right because the keyboard faces the cat. Widths are in key units.
const keyRows = [
  { indent: 0.5, keys: Array(9).fill(1) },
  { indent: 0, keys: Array(10).fill(1) },
  { indent: 0, keys: [1.5, 1, 5, 1, 1.5] },
];
const keyboardSpec = {
  pitch: 2.9,
  marginX: 1.3,
  marginY: 1.35,
  radius: 1.15,
  catSideHeight: 0.95,
  viewerSideHeight: 1.65,
  capHeight: 0.8,
  capTaper: 0.2,
  gap: 0.13,
  travel: 0.5,
};

export function createKeyboardModel({ x, y, yaw = 0 }) {
  const { pitch, marginX, marginY } = keyboardSpec;
  const width = 10 * pitch + 2 * marginX;
  const depth = keyRows.length * pitch + 2 * marginY;
  const keys = [];
  keyRows.forEach((row, rowIndex) => {
    // Row 0 is nearest the viewer (+Y).
    const ly = (1 - rowIndex) * pitch;
    let offset = row.indent;
    row.keys.forEach((size, column) => {
      const lx = 5 * pitch - (offset + size / 2) * pitch;
      const id = `${rowIndex}-${column}`;
      const accent = rowIndex === 2 && column === 4;
      const space = rowIndex === 2 && column === 2;
      keys.push({ id, x: lx, y: ly, width: size * pitch, accent, space });
      offset += size;
    });
  });
  // Draw keys from the cat's side forward so nearer caps overlap farther ones.
  keys.sort((p, q) => p.y - q.y || Math.abs(q.x) - Math.abs(p.x));
  return { x, y, yaw, width, depth, keys };
}

function plateHeight(model, ly) {
  const t = Math.max(0, Math.min(1, (ly + model.depth / 2) / model.depth));
  return keyboardSpec.catSideHeight + (keyboardSpec.viewerSideHeight - keyboardSpec.catSideHeight) * t;
}

function keyCap(model, key, depth) {
  const { pitch, gap, capHeight, capTaper, travel } = keyboardSpec;
  const base = plateHeight(model, key.y) - 0.15;
  const z0 = base - travel * depth;
  const bottom = roundedRect(key.width - gap * 2, pitch - gap * 2, 0.55, 3)
    .map(([x, y]) => [key.x + x, key.y + y, z0]);
  const top = roundedRect(key.width - gap * 2 - capTaper * 2, pitch - gap * 2 - capTaper * 2.2, 0.45, 3)
    .map(([x, y]) => [key.x + x, key.y + y - capTaper * 0.25, z0 + capHeight]);
  return { bottom, top, center: [key.x, key.y - capTaper * 0.25, z0 + capHeight] };
}

// The case, its top plate and the recessed well the keys sit in.
function drawKeyboardCase(context, projection, model, grain, line) {
  const place = placer(projection, model.x, model.y, model.yaw);
  const outline = roundedRect(model.width, model.depth, keyboardSpec.radius, 6);
  const floor = outline.map(([x, y]) => place([x, y, 0]));
  const rim = outline.map(([x, y]) => place([x, y, plateHeight(model, y)]));

  // Contact shadow, case walls, then the top plate.
  shape(context, outline.map(([x, y]) => place([x * 1.02 + 0.25, y * 1.04 + 0.35, 0])), palette.shadow);
  shape(context, convexHull([...floor, ...rim]), palette.caseWall, palette.ink, line);
  shape(context, rim, palette.caseTop, palette.ink, line);
  grainOver(context, rim, grain);

  const well = roundedRect(model.width - 1.3, model.depth - 1.2, 0.7, 4)
    .map(([x, y]) => place([x, y, plateHeight(model, y) - 0.02]));
  shape(context, well, palette.well, palette.ink, line * 0.75);
}

function drawKey(context, place, model, key, depth, grain, line) {
  const cap = keyCap(model, key, depth);
  const bottom = cap.bottom.map(place);
  const top = cap.top.map(place);
  const [topFill, wallFill] = key.accent ? [palette.accentTop, palette.accentWall]
    : key.space ? [palette.spaceTop, palette.spaceWall] : [palette.keyTop, palette.keyWall];
  shape(context, convexHull([...bottom, ...top]), wallFill, palette.ink, line * 0.8);
  shape(context, top, topFill, palette.ink, line * 0.7);
  grainOver(context, top, grain);
}

// Screen box a key can occupy, raised or fully pressed.
function keyBox(place, model, key, pad) {
  const points = [0, 1].flatMap(depth => {
    const cap = keyCap(model, key, depth);
    return [...cap.bottom, ...cap.top].map(place);
  });
  const xs = points.map(p => p.x);
  const ys = points.map(p => p.y);
  // Whole pixels, so the patch edges fall between device pixels and leave
  // no seam against the baked keyboard.
  return {
    left: Math.floor(Math.min(...xs) - pad),
    top: Math.floor(Math.min(...ys) - pad),
    right: Math.ceil(Math.max(...xs) + pad),
    bottom: Math.ceil(Math.max(...ys) + pad),
  };
}

// Centre of every keycap's top in scene coordinates.
export function keyboardKeyPoints(projection, model, depths = new Map()) {
  const place = placer(projection, model.x, model.y, model.yaw);
  const points = new Map();
  for (const key of model.keys) points.set(key.id, place(keyCap(model, key, depths.get(key.id) ?? 0).center));
  return points;
}

// --- Mouse pad ---------------------------------------------------------------

export function createPadModel({ x, y, width, depth, yaw = 0 }) {
  return { x, y, width, depth, yaw, thickness: 0.3 };
}

function drawPad(context, projection, pad, grain, line) {
  const place = placer(projection, pad.x, pad.y, pad.yaw);
  const outline = roundedRect(pad.width, pad.depth, 1.5, 6);
  const floor = outline.map(([x, y]) => place([x, y, 0]));
  const top = outline.map(([x, y]) => place([x, y, pad.thickness]));
  shape(context, convexHull([...floor, ...top]), palette.padWall, palette.padInk, line);
  shape(context, top, palette.padTop, palette.padInk, line);
  grainOver(context, top, grain);
}

// --- Mouse -------------------------------------------------------------------

// Local mouse coordinates: x across (+x is the screen's right when not
// turned), y along the body with the buttons at +y facing the viewer, z up.
const mouseSpec = {
  length: 9.0,
  width: 5.7,
  wall: 0.55,
  dome: 2.5,
  // The top of the dome sits behind the middle, under the palm.
  peak: -0.9,
  // Where the buttons end, measured from the nose toward the palm rest.
  buttonLength: 3.9,
  press: 0.16,
};

function mouseHalfWidth(y) {
  // Egg-shaped: a broad palm rest and a narrower nose.
  const t = y / (mouseSpec.length / 2);
  return mouseSpec.width / 2 * (1 - 0.13 * t);
}

// 0 at the top of the dome, 1 on the rim.
function mouseLevel(x, y) {
  const { length, peak } = mouseSpec;
  const half = length / 2;
  const v = y >= peak ? (y - peak) / (half - peak) : (y - peak) / (half + peak);
  const u = x / mouseHalfWidth(y);
  return (Math.abs(u) ** 2.3 + Math.abs(v) ** 2.3) ** (1 / 2.3);
}

function mouseHeight(x, y) {
  const level = mouseLevel(x, y);
  if (level >= 1) return 0;
  return mouseSpec.wall + mouseSpec.dome * (1 - level ** 2.2) ** 0.62;
}

// Points where the surface reaches `level`, walking out from the peak.
function mouseContour(level, count = 40) {
  const points = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    let low = 0;
    let high = mouseSpec.length;
    for (let step = 0; step < 18; step++) {
      const mid = (low + high) / 2;
      if (mouseLevel(dx * mid, mouseSpec.peak + dy * mid) < level) low = mid;
      else high = mid;
    }
    points.push([dx * low, mouseSpec.peak + dy * low]);
  }
  return points;
}

const mouseRim = mouseContour(0.999);
const mouseLit = mouseContour(0.72);
const mouseLevels = [0.999, 0.92, 0.8, 0.6, 0.35, 0].map(level => ({
  level,
  points: level ? mouseContour(level, 28) : [[0, mouseSpec.peak]],
}));

function surfacePoint(x, y, lift = 0) {
  return [x, y, mouseHeight(x, y) + lift];
}

// Where the paw's inner toe rests: on the primary button, which is on the
// screen's right because the mouse points away from the cat.
const mouseGrip = [mouseSpec.width * 0.2, mouseSpec.length / 2 - mouseSpec.buttonLength * 0.55];

export function createMouseModel({ x, y, yaw = 0 }) {
  return { x, y, yaw };
}

export function mouseContactPoint(projection, mouse, pressure = 0) {
  const place = placer(projection, mouse.x, mouse.y, mouse.yaw);
  const [gx, gy] = mouseGrip;
  return place(surfacePoint(gx, gy, -mouseSpec.press * pressure));
}

function drawMouse(context, projection, mouse, pressure, grain, line) {
  const place = placer(projection, mouse.x, mouse.y, mouse.yaw);
  const { length, buttonLength, press } = mouseSpec;
  const nose = length / 2;
  const split = nose - buttonLength;

  shape(context, mouseRim.map(([x, y]) => place([x * 1.04 + 0.2, y * 1.03 + 0.4, 0])), palette.shadow);
  // Silhouette of the whole body, then the lit crown of the dome.
  const body = [];
  for (const [x, y] of mouseRim) body.push(place([x, y, 0]), place([x, y, mouseSpec.wall]));
  for (const { level, points } of mouseLevels) {
    for (const [x, y] of points) body.push(place([x, y, level >= 0.999 ? mouseSpec.wall : mouseHeight(x, y)]));
  }
  const silhouette = convexHull(body);
  shape(context, silhouette, palette.mouseWall);
  const shoulder = mouseContour(0.97).map(([x, y]) => place(surfacePoint(x * 0.995, y * 0.995)));
  shape(context, convexHull([...shoulder, ...mouseLevels.slice(2).flatMap(({ points }) =>
    points.map(([x, y]) => place(surfacePoint(x, y))))]), palette.mouseShade);
  shape(context, mouseLit.map(([x, y]) => place(surfacePoint(x - 0.25, y - 0.35))), palette.mouseTop);
  grainOver(context, silhouette, grain);

  // The primary button sinks and darkens while it is pressed.
  if (pressure > 0.01) {
    const plate = [];
    for (let i = 0; i <= 8; i++) {
      const y = split + (nose - split) * (i / 8);
      plate.push(place(surfacePoint(0.12, y, -press * pressure)));
    }
    for (let i = 8; i >= 0; i--) {
      const y = split + (nose - split) * (i / 8);
      const edge = mouseHalfWidth(y) * Math.sqrt(Math.max(0, 1 - mouseLevel(0, y) ** 2.3)) * 0.97;
      plate.push(place(surfacePoint(Math.max(0.12, edge), y, -press * pressure)));
    }
    shape(context, plate, `rgba(120, 80, 64, ${(0.16 * pressure).toFixed(3)})`);
  }

  // Seam between the buttons and across the palm rest.
  context.lineCap = 'round';
  const seam = [];
  for (let i = 0; i <= 10; i++) {
    const y = nose - 0.05 - (nose - 0.05 - split) * (i / 10);
    seam.push(place(surfacePoint(0, y)));
  }
  tracePath(context, seam, false);
  context.strokeStyle = palette.softInk;
  context.lineWidth = line * 0.7;
  context.stroke();
  const across = [];
  for (let i = 0; i <= 14; i++) {
    const x = -mouseSpec.width / 2 + mouseSpec.width * (i / 14);
    if (mouseLevel(x, split) < 0.97) across.push(place(surfacePoint(x, split)));
  }
  tracePath(context, across, false);
  context.stroke();

  // Scroll wheel.
  const wheel = roundedRect(0.85, 1.9, 0.4, 3).map(([x, y]) => place(surfacePoint(x, nose - 1.75 + y, 0.18)));
  shape(context, wheel, palette.wheel, palette.ink, line * 0.75);
  for (const offset of [-0.45, 0, 0.45]) {
    const a = place(surfacePoint(-0.3, nose - 1.75 + offset, 0.2));
    const b = place(surfacePoint(0.3, nose - 1.75 + offset, 0.2));
    context.beginPath();
    context.moveTo(a.x, a.y);
    context.lineTo(b.x, b.y);
    context.strokeStyle = palette.wheelShade;
    context.lineWidth = line * 0.55;
    context.stroke();
  }

  // Outline last so the ink sits on top of every fill.
  shape(context, silhouette, null, palette.ink, line);
}

// --- Layers ------------------------------------------------------------------

// Screen bounds of a set of points, padded and snapped to whole pixels.
function bounds(points, pad) {
  const xs = points.map(p => p.x);
  const ys = points.map(p => p.y);
  const left = Math.floor(Math.min(...xs) - pad);
  const top = Math.floor(Math.min(...ys) - pad);
  return { left, top, width: Math.ceil(Math.max(...xs) + pad) - left, height: Math.ceil(Math.max(...ys) + pad) - top };
}

// The area the keyboard can cover, including its walls and contact shadow.
export function keyboardBounds(projection, model, unit = 1) {
  const place = placer(projection, model.x, model.y, model.yaw);
  const corners = roundedRect(model.width + 1, model.depth + 1.5, 1, 1).flatMap(([x, y]) =>
    [place([x, y, 0]), place([x, y, keyboardSpec.viewerSideHeight + keyboardSpec.capHeight])]);
  return bounds(corners, 3 * unit);
}

// The area of the pad plus room for the mouse to travel and turn on it.
export function mouseAreaBounds(projection, pad, unit = 1) {
  const place = placer(projection, pad.x, pad.y, pad.yaw);
  const reach = mouseSpec.length * 0.5;
  const corners = roundedRect(pad.width + reach, pad.depth + reach, 1, 1).flatMap(([x, y]) =>
    [place([x, y, 0]), place([x, y, mouseSpec.wall + mouseSpec.dome + 0.5])]);
  return bounds(corners, 3 * unit);
}

// A canvas that covers only `area` of the stage, at the device pixel ratio.
// Smaller layers are much cheaper to clear, redraw and composite.
function createLayer(canvas) {
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not draw the desk props');
  const grain = createGrain(context);
  let size;
  return (area, draw) => {
    const scale = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
    const key = `${area.left},${area.top},${area.width}x${area.height}@${scale}`;
    if (size !== key) {
      size = key;
      canvas.width = Math.round(area.width * scale);
      canvas.height = Math.round(area.height * scale);
      Object.assign(canvas.style, {
        left: `${area.left}px`, top: `${area.top}px`, width: `${area.width}px`, height: `${area.height}px`,
      });
    }
    context.setTransform(scale, 0, 0, scale, -area.left * scale, -area.top * scale);
    context.clearRect(area.left, area.top, area.width, area.height);
    context.lineJoin = 'round';
    context.lineCap = 'round';
    draw(context, grain, scale);
  };
}

// An offscreen copy of a layer's area at the same scale, drawn once.
function bake(area, scale, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(area.width * scale);
  canvas.height = Math.round(area.height * scale);
  const context = canvas.getContext('2d');
  context.setTransform(scale, 0, 0, scale, -area.left * scale, -area.top * scale);
  context.lineJoin = 'round';
  context.lineCap = 'round';
  draw(context, createGrain(context));
  return canvas;
}

// The mouse and its pad change while the pointer moves, the keyboard while
// keys go down, so each has its own canvas and is redrawn on its own.
export function createDeskProps({ mouseCanvas, keyboardCanvas }) {
  const mouseLayer = createLayer(mouseCanvas);
  const keyboardLayer = createLayer(keyboardCanvas);
  let baked;
  return {
    drawMouse({ mouseArea, projection, pad, mouse, pressure = 0, unit = 1 }) {
      mouseLayer(mouseArea, (context, grain) => {
        drawPad(context, projection, pad, grain, 1.15 * unit);
        drawMouse(context, projection, mouse, pressure, grain, 1.15 * unit);
      });
    },
    // The case and the keys at rest are baked once. A press only repaints
    // the patch around that key: the case underneath, then every key that
    // reaches into the patch, from the cat's side forward.
    drawKeyboard({ keyboardArea: area, projection, keyboard, depths = new Map(), unit = 1 }) {
      keyboardLayer(area, (context, grain, scale) => {
        const line = 1.15 * unit;
        const place = placer(projection, keyboard.x, keyboard.y, keyboard.yaw);
        if (baked?.projection !== projection || baked.keyboard !== keyboard || baked.scale !== scale) {
          const plate = bake(area, scale, (c, g) => drawKeyboardCase(c, projection, keyboard, g, line));
          const full = bake(area, scale, (c, g) => {
            c.drawImage(plate, area.left, area.top, area.width, area.height);
            for (const key of keyboard.keys) drawKey(c, place, keyboard, key, 0, g, line);
          });
          const boxes = new Map(keyboard.keys.map(key => [key.id, keyBox(place, keyboard, key, line + 0.5)]));
          baked = { projection, keyboard, scale, plate, full, boxes };
        }
        context.drawImage(baked.full, area.left, area.top, area.width, area.height);
        for (const [id] of depths) {
          const patch = baked.boxes.get(id);
          if (!patch) continue;
          context.save();
          context.beginPath();
          context.rect(patch.left, patch.top, patch.right - patch.left, patch.bottom - patch.top);
          context.clip();
          context.clearRect(patch.left, patch.top, patch.right - patch.left, patch.bottom - patch.top);
          context.drawImage(baked.plate, area.left, area.top, area.width, area.height);
          for (const key of keyboard.keys) {
            const box = baked.boxes.get(key.id);
            if (box.right < patch.left || box.left > patch.right || box.bottom < patch.top || box.top > patch.bottom) continue;
            drawKey(context, place, keyboard, key, depths.get(key.id) ?? 0, grain, line);
          }
          context.restore();
        }
      });
    },
  };
}
