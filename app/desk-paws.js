// Each cel is its own short, hand-drawn shape. The last implicit edge is
// left uninked on cuffs so they meet the cat without a line across the wrist.
const drawings = {
  grip: {
    outline: 'M 4 -30 Q 7 -28 7 -23 Q 7 -17 5 -14 Q 10 -13 10 -8 Q 10 -3 6 -1 Q 3 2 -2 1 Q -8 2 -11 -3 Q -13 -8 -10 -12 Q -7 -17 -6 -23 Q -6 -27 -5 -30',
    marking: 'M -15 -12 Q -9 -15 -3 -12 Q 3 -11 12 -15 L 14 5 H -15 Z',
    toes: 'M -5 -7 Q -6 -3 -4 0 M 2 -7 Q 2 -3 4 0',
  },
  curl: {
    outline: 'M 3 -19 Q 8 -17 8 -10 Q 12 -8 10 -3 Q 8 2 3 2 Q -2 4 -6 1 Q -11 0 -12 -5 Q -12 -11 -7 -13 Q -5 -17 -5 -20',
    marking: 'M -15 -10 Q -8 -13 -2 -10 Q 6 -7 11 -13 L 16 6 H -15 Z',
    toes: 'M -5 -6 Q -6 -2 -4 1 M 2 -5 Q 2 -1 4 1',
  },
  hover: {
    outline: 'M 4 -19 Q 8 -16 8 -11 Q 12 -9 12 -5 Q 12 -1 7 1 Q 3 4 -1 2 Q -6 3 -10 0 Q -14 -3 -12 -8 Q -11 -11 -7 -12 Q -5 -16 -5 -19',
    marking: 'M -16 -11 Q -10 -13 -4 -11 Q 4 -8 12 -12 L 15 6 H -16 Z',
    toes: 'M -5 -6 Q -6 -2 -4 1 M 3 -6 Q 3 -2 5 1',
  },
  press: {
    outline: 'M 5 -21 Q 8 -17 9 -10 Q 14 -9 14 -4 Q 14 0 9 1 Q 4 4 0 2 Q -5 4 -10 1 Q -15 0 -15 -5 Q -14 -10 -9 -11 Q -7 -15 -5 -21',
    marking: 'M -17 -10 Q -11 -13 -4 -9 Q 4 -7 14 -11 L 17 6 H -17 Z',
    toes: 'M -6 -5 Q -7 -1 -5 2 M 3 -5 Q 4 -1 6 1',
  },
};

function compileDrawings() {
  return Object.fromEntries(Object.entries(drawings).map(([name, drawing]) => [
    name,
    {
      outline: new Path2D(drawing.outline),
      marking: new Path2D(drawing.marking),
      toes: new Path2D(drawing.toes),
    },
  ]));
}

function getPaw(scene, side) {
  const { pose, action, mouse, keyboard, desk, width } = scene;
  const left = side === 'left';
  const cel = pose[side].cel;
  const unit = width / 340;

  if (action === 'typing' && cel === 'tuck') return null;
  if (action === 'typing' && (cel === 'hover' || cel === 'press')) {
    const key = keyboard[side];
    return {
      drawing: cel,
      x: key.x,
      y: key.y - (cel === 'hover' ? 5 * unit : 0),
      angle: left ? -0.04 : -0.10,
    };
  }

  if (action === 'stretch' && (cel === 'tuck' || cel === 'reach')) {
    const wrist = left ? desk.leftPawRoot : desk.rightPawRoot;
    return {
      drawing: cel === 'reach' ? 'hover' : 'curl',
      x: wrist.x + (left ? -5 : 8) * unit,
      y: wrist.y + (cel === 'reach' ? 14 : 4) * unit,
      angle: left ? 0.10 : -0.06,
    };
  }

  if (left) {
    return {
      drawing: 'grip',
      x: mouse.contact.x,
      y: mouse.contact.y,
      angle: 0.50,
    };
  }
  return { drawing: 'curl', x: desk.rightRest.x, y: desk.rightRest.y, angle: 0.06 };
}

function drawPaw(context, cels, paw, scale) {
  if (!paw) return;

  const { outline, marking, toes } = cels[paw.drawing];
  context.save();
  context.translate(paw.x, paw.y);
  context.rotate(paw.angle);
  context.scale(scale, scale);
  context.lineJoin = 'round';
  context.lineCap = 'round';
  context.fillStyle = '#f1d6bc';
  context.fill(outline);

  context.save();
  context.clip(outline);
  context.fillStyle = '#a67a6c';
  context.fill(marking);
  context.restore();

  context.strokeStyle = '#57382e';
  context.lineWidth = 1.25;
  context.stroke(outline);
  context.lineWidth = 0.95;
  context.stroke(toes);
  context.restore();
}

export function createDeskPaws(canvas) {
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not initialize the desk paw canvas');
  const cels = compileDrawings();
  return (scene) => {
    const { width, height, pixelRatio } = scene;
    const pixelsWide = Math.round(width * pixelRatio);
    const pixelsHigh = Math.round(height * pixelRatio);
    if (canvas.width !== pixelsWide) canvas.width = pixelsWide;
    if (canvas.height !== pixelsHigh) canvas.height = pixelsHigh;
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.clearRect(0, 0, width, height);
    const scale = width / 340;
    drawPaw(context, cels, getPaw(scene, 'left'), scale);
    drawPaw(context, cels, getPaw(scene, 'right'), scale);
  };
}
