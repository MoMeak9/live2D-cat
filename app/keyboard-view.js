// Draws the turned key bed of the desk keyboard into a canvas.
//
// The painted keyboard faces the viewer, while the cat sits on the far side of
// the desk. The key bed is therefore rotated half a turn and laid back onto the
// tabletop with a perspective projection, so the spacebar faces the cat. Doing
// this per pixel keeps the keys sharp at any device pixel ratio (a CSS 3D layer
// is rasterized at a reduced scale) and lets each keycap sink independently.

const source = { width: 620, height: 151 };

// Keycaps traced from keyboard.png, in source pixels. Rows run from the far
// edge of the painted keyboard (row 0) to the spacebar row (row 2).
const rowSpans = [[12, 43], [43, 74], [77, 110]];
const columnSpans = [
  [[51, 110], [115, 168], [174, 224], [230, 281], [287, 337], [343, 393], [399, 448], [455, 504], [510, 567]],
  [[36, 81], [86, 135], [141, 191], [198, 250], [256, 307], [313, 364], [371, 423], [429, 478], [484, 533], [538, 582]],
  [[25, 106], [111, 168], [173, 438], [444, 502], [508, 592]],
];

export const keyLayout = columnSpans.flatMap((columns, row) => columns.map(([left, right], column) => {
  const [top, bottom] = rowSpans[row];
  return { id: `${row}-${column}`, row, column, left: left + 1.5, top: top + 1.5, right: right - 1.5, bottom: bottom - 1.5 };
}));

// Mirrors the original CSS: transform-origin 50% 37.7%, then
// perspective(52cqw) rotateZ(180deg) scaleY(√2) rotateX(-45deg).
const face = {
  originX: 0.5,
  originY: 0.377,
  perspective: 0.52,
  // Visible key bed in fractions of the face: top, bottom, and the left and
  // right edges at the top and at the bottom.
  clip: { top: 0.03, bottom: 0.77, topLeft: 0.073, topRight: 0.927, bottomLeft: 0.017, bottomRight: 0.983 },
};

const keyRadius = 8;
// How far a pressed cap moves, in source pixels, and how much darker it gets.
const keyTravel = 3.2;
const keyShade = 0.14;
// Cap travel is drawn in this many steps, which is finer than a device pixel.
const depthSteps = 8;

function insideKey(key, u, v) {
  if (u < key.left || u > key.right || v < key.top || v > key.bottom) return false;
  const dx = Math.max(key.left + keyRadius - u, 0, u - key.right + keyRadius);
  const dy = Math.max(key.top + keyRadius - v, 0, v - key.bottom + keyRadius);
  return dx * dx + dy * dy <= keyRadius * keyRadius;
}

function createProjection(width, height) {
  const ox = face.originX * width;
  const oy = face.originY * height;
  const k = Math.SQRT1_2 / (face.perspective * width);
  return {
    // Source pixels to keyboard-local CSS pixels.
    forward(u, v) {
      const x = u / source.width * width - ox;
      const y = v / source.height * height - oy;
      const w = 1 + k * y;
      return { x: ox - x / w, y: oy - y / w };
    },
    // Keyboard-local CSS pixels to source pixels.
    inverse(px, py) {
      const X = px - ox;
      const Y = py - oy;
      const w = 1 + k * Y;
      return { u: (ox - X / w) / width * source.width, v: (oy - Y / w) / height * source.height };
    },
  };
}

function insideFace(u, v) {
  const fy = v / source.height;
  const { top, bottom, topLeft, topRight, bottomLeft, bottomRight } = face.clip;
  if (fy < top || fy > bottom) return false;
  const mix = (fy - top) / (bottom - top);
  const fx = u / source.width;
  return fx >= topLeft + (bottomLeft - topLeft) * mix && fx <= topRight + (bottomRight - topRight) * mix;
}

// Downscale the painting close to the output density once, so per-pixel
// bilinear sampling does not alias the hand-drawn outlines.
function prepareTexture(image, scale) {
  const width = Math.max(16, Math.min(source.width, Math.round(source.width * scale)));
  const height = Math.max(4, Math.round(width * source.height / source.width));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, width, height);
  const { data } = context.getImageData(0, 0, width, height);
  return { data, width, height, scaleX: width / source.width, scaleY: height / source.height };
}

function sample(texture, u, v, out, offset, shade) {
  const { data, width, height } = texture;
  const x = Math.max(0, Math.min(width - 1.001, u * texture.scaleX - 0.5));
  const y = Math.max(0, Math.min(height - 1.001, v * texture.scaleY - 0.5));
  const x0 = x | 0;
  const y0 = y | 0;
  const fx = x - x0;
  const fy = y - y0;
  const i00 = (y0 * width + x0) * 4;
  const i10 = i00 + 4;
  const i01 = i00 + width * 4;
  const i11 = i01 + 4;
  const w00 = (1 - fx) * (1 - fy);
  const w10 = fx * (1 - fy);
  const w01 = (1 - fx) * fy;
  const w11 = fx * fy;
  // Interpolate premultiplied colors so transparent texels do not bleed dark.
  const a00 = data[i00 + 3] * w00;
  const a10 = data[i10 + 3] * w10;
  const a01 = data[i01 + 3] * w01;
  const a11 = data[i11 + 3] * w11;
  const alpha = a00 + a10 + a01 + a11;
  if (alpha <= 0) {
    out[offset + 3] = 0;
    return;
  }
  for (let c = 0; c < 3; c++) {
    out[offset + c] = (data[i00 + c] * a00 + data[i10 + c] * a10 + data[i01 + c] * a01 + data[i11 + c] * a11)
      / alpha * shade;
  }
  out[offset + 3] = alpha;
}

export function createKeyboardView(keyboard, canvas, image) {
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not draw the keyboard');
  // Requested and drawn travel of each pressed cap, in steps of 1/depthSteps.
  const depths = new Map();
  const drawn = new Map();
  let layout;

  // Works out, once per size, which source texel every canvas pixel shows and
  // which keycap (if any) it belongs to. Presses then only touch the pixels
  // of their own cap.
  function measure() {
    const width = keyboard.offsetWidth;
    const height = keyboard.offsetHeight;
    if (!width || !height || !image.naturalWidth) return undefined;
    const projection = createProjection(width, height);
    const scale = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
    const { top, bottom, topLeft, topRight, bottomLeft, bottomRight } = face.clip;
    const corners = [[topLeft, top], [topRight, top], [bottomRight, bottom], [bottomLeft, bottom]]
      .map(([u, v]) => projection.forward(u * source.width, v * source.height));
    const left = Math.floor(Math.min(...corners.map(p => p.x))) - 1;
    const upper = Math.floor(Math.min(...corners.map(p => p.y))) - 1;
    const pixelsWide = Math.round((Math.ceil(Math.max(...corners.map(p => p.x))) + 1 - left) * scale);
    const pixelsHigh = Math.round((Math.ceil(Math.max(...corners.map(p => p.y))) + 1 - upper) * scale);
    // About two texels per output pixel: the vertical axis is stretched by √2
    // and foreshortened, so this keeps detail without aliasing.
    const texture = prepareTexture(image, (width * scale * 1.15) / source.width);
    const pixels = context.createImageData(pixelsWide, pixelsHigh);
    const coords = new Float32Array(pixelsWide * pixelsHigh * 2);
    const owners = new Int16Array(pixelsWide * pixelsHigh).fill(-1);
    const keys = keyLayout.map(key => ({ ...key, indices: [], x0: pixelsWide, y0: pixelsHigh, x1: 0, y1: 0 }));
    for (let y = 0, index = 0; y < pixelsHigh; y++) {
      for (let x = 0; x < pixelsWide; x++, index++) {
        const { u, v } = projection.inverse(left + (x + 0.5) / scale, upper + (y + 0.5) / scale);
        if (!insideFace(u, v)) continue;
        coords[index * 2] = u;
        coords[index * 2 + 1] = v;
        sample(texture, u, v, pixels.data, index * 4, 1);
        const owner = keys.findIndex(key => insideKey(key, u, v));
        if (owner < 0) continue;
        const key = keys[owner];
        owners[index] = owner;
        key.indices.push(index);
        key.x0 = Math.min(key.x0, x);
        key.y0 = Math.min(key.y0, y);
        key.x1 = Math.max(key.x1, x + 1);
        key.y1 = Math.max(key.y1, y + 1);
      }
    }
    for (const key of keys) key.indices = Int32Array.from(key.indices);
    return { width, height, scale, left, upper, pixelsWide, pixelsHigh, texture, keys, pixels, coords,
      base: new Uint8ClampedArray(pixels.data), byId: new Map(keys.map(key => [key.id, key])) };
  }

  function paintKey(key, step) {
    const { texture, pixels, coords, base } = layout;
    const out = pixels.data;
    const depth = step / depthSteps;
    // A pressed cap slides toward the viewer and darkens; the gap left behind
    // it shows the dark key well of the painting.
    const travel = keyTravel * depth;
    const shade = 1 - keyShade * depth;
    for (const index of key.indices) {
      const offset = index * 4;
      if (!step) {
        out[offset] = base[offset];
        out[offset + 1] = base[offset + 1];
        out[offset + 2] = base[offset + 2];
        out[offset + 3] = base[offset + 3];
      } else {
        sample(texture, coords[index * 2], coords[index * 2 + 1] + travel, out, offset, shade);
      }
    }
    if (key.x1 > key.x0) context.putImageData(pixels, 0, 0, key.x0, key.y0, key.x1 - key.x0, key.y1 - key.y0);
  }

  function resize() {
    const scale = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
    if (layout && layout.width === keyboard.offsetWidth && layout.height === keyboard.offsetHeight
      && layout.scale === scale) return true;
    const next = measure();
    if (!next) return false;
    layout = next;
    canvas.width = layout.pixelsWide;
    canvas.height = layout.pixelsHigh;
    canvas.style.left = `${layout.left}px`;
    canvas.style.top = `${layout.upper}px`;
    canvas.style.width = `${layout.pixelsWide / layout.scale}px`;
    canvas.style.height = `${layout.pixelsHigh / layout.scale}px`;
    context.putImageData(layout.pixels, 0, 0);
    drawn.clear();
    render();
    keyboard.dataset.keys = '';
    return true;
  }

  function render() {
    if (!layout) return;
    for (const key of layout.keys) {
      const step = depths.get(key.id) ?? 0;
      if (step === (drawn.get(key.id) ?? 0)) continue;
      if (step) drawn.set(key.id, step);
      else drawn.delete(key.id);
      paintKey(key, step);
    }
  }

  return {
    resize,
    render,
    // Sets each cap's travel (0 up, 1 fully pressed). Unlisted keys rise.
    setDepths(values) {
      depths.clear();
      for (const [id, depth] of values) {
        const step = Math.round(Math.min(1, depth) * depthSteps);
        if (step > 0) depths.set(id, step);
      }
    },
  };
}

// Centres of all keycaps in scene coordinates. This only needs the layout of
// `.keyboard`, so paws find their keys even if the canvas is unavailable.
export function measureKeys(keyboard) {
  const width = keyboard.offsetWidth;
  const height = keyboard.offsetHeight;
  const points = new Map();
  if (!width || !height) return points;
  const projection = createProjection(width, height);
  // Undo the element's own rotation and skew about its centre.
  const { transform } = getComputedStyle(keyboard);
  const matrix = new DOMMatrix(transform === 'none' ? undefined : transform);
  const originX = keyboard.offsetLeft + width / 2;
  const originY = keyboard.offsetTop + height / 2;
  for (const key of keyLayout) {
    const local = projection.forward((key.left + key.right) / 2, (key.top + key.bottom) / 2);
    const point = matrix.transformPoint(new DOMPoint(local.x - width / 2, local.y - height / 2));
    points.set(key.id, { x: originX + point.x, y: originY + point.y });
  }
  return points;
}
