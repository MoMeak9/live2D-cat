const artUrl = new URL('./assets/desk-paws.png', import.meta.url);
const poseSize = 192;
const toes = { x: 96, y: 174 };
const poses = { rest: 0, lifted: 1, forward: 2, pressed: 3 };
const maximumAngle = Math.PI * 0.18;

function mixPoint(start, end, ratio) {
  return {
    x: start.x + (end.x - start.x) * ratio,
    y: start.y + (end.y - start.y) * ratio,
  };
}

function getPaw({ pose, action, mouse, keyboard, desk, side }) {
  const left = side === 'left';
  const state = pose[side];
  const root = left ? desk.leftPawRoot : desk.rightPawRoot;
  const resting = left ? mouse.contact : (desk.rightRest ?? keyboard.right);
  const lift = state.lift;
  const reach = state.reach;

  if (action === 'typing') {
    const key = keyboard[side];
    const approach = state.down ? 1 : Math.min(1, reach / 0.92);
    const contact = mixPoint(resting, key, approach);
    const workingRoot = mixPoint(root, { x: key.x - (left ? 22 : 16), y: root.y }, approach * 0.7);
    contact.y -= state.down ? 0 : lift * 20;
    const art = state.down ? poses.pressed : lift > 0.16 ? poses.lifted : poses.rest;
    return { art, root: workingRoot, contact, lift };
  }

  if (action === 'stretch') {
    const contact = {
      x: resting.x + (left ? -1 : 1) * reach * 9,
      y: resting.y + reach * 15 - lift * 16,
    };
    const art = reach > 0.38 ? poses.forward : lift > 0.19 ? poses.lifted : poses.rest;
    return { art, root, contact, lift };
  }

  return { art: poses.rest, root, contact: resting, lift: 0 };
}

function drawPaw(context, image, paw, scale, flip) {
  const { contact, root, art, lift } = paw;
  // The art is always oriented from its upper wrist toward the near desk
  // edge. The authored frames are rotated as a whole around the toe point.
  const angle = Math.max(-maximumAngle, Math.min(maximumAngle,
    Math.atan2(root.x - contact.x, Math.max(12, contact.y - root.y))));
  context.save();
  context.translate(contact.x, contact.y);
  context.rotate(angle);
  context.fillStyle = `rgba(60, 40, 28, ${0.17 - Math.min(lift, 1) * 0.09})`;
  context.filter = 'blur(2px)';
  context.beginPath();
  context.ellipse(1, 0, 40 * scale, 12 * scale, 0, 0, Math.PI * 2);
  context.fill();
  context.filter = 'none';
  if (flip) context.scale(-1, 1);
  context.drawImage(image, art * poseSize, 0, poseSize, poseSize,
    -toes.x * scale, -toes.y * scale, poseSize * scale, poseSize * scale);
  context.restore();
}

function concealWristsBehindDesk(context, scene) {
  const { backLeft, backRight } = scene.desk;
  const slope = (backRight.y - backLeft.y) / (backRight.x - backLeft.x);
  const edge = context.createLinearGradient(
    backLeft.x, backLeft.y - 6,
    backLeft.x - slope * 9, backLeft.y + 3,
  );
  edge.addColorStop(0, 'transparent');
  edge.addColorStop(1, '#fff');
  // The paws can overlap the desk lip while their soft upper seams stay
  // hidden with the body on the far side.
  context.globalCompositeOperation = 'destination-in';
  context.fillStyle = edge;
  context.fillRect(0, 0, scene.width, scene.height);
  context.globalCompositeOperation = 'source-over';
}

export async function createDeskPaws(canvas) {
  const image = new Image();
  image.src = artUrl.href;
  await image.decode();
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not initialize the desk paw canvas');
  return (scene) => {
    const { width, height, pixelRatio } = scene;
    const pixelsWide = Math.round(width * pixelRatio);
    const pixelsHigh = Math.round(height * pixelRatio);
    if (canvas.width !== pixelsWide) canvas.width = pixelsWide;
    if (canvas.height !== pixelsHigh) canvas.height = pixelsHigh;
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.clearRect(0, 0, width, height);
    const scale = width / 340 * 0.43;
    drawPaw(context, image, getPaw({ ...scene, side: 'left' }), scale, false);
    drawPaw(context, image, getPaw({ ...scene, side: 'right' }), scale, true);
    concealWristsBehindDesk(context, scene);
  };
}
