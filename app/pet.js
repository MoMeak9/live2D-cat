import { createDeskPaws } from './desk-paws.js';
import { stretchDuration, stretchPose, typingDuration, typingPose } from './paw-motion.js';

const scene = document.querySelector('.desktop-pet');
const pet = document.querySelector('#pet');
const portrait = document.querySelector('#portrait');
const canvas = document.querySelector('#model');
const forepawsCanvas = document.querySelector('#desk-paws');
const keyboard = document.querySelector('#keyboard');
const mouse = document.querySelector('#mouse');
const feedback = document.querySelector('#feedback');
const status = document.querySelector('#status');
const desktop = window.pet;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const dragThreshold = 5;
const doubleTapInterval = 350;
const blinkLength = 0.23;
const look = { x: 0, y: 0 };
const targetLook = { x: 0, y: 0 };
const gaze = { x: 0, y: 0 };
const mousePosition = { x: 0, y: 0 };
const targetMousePosition = { x: 0, y: 0 };
const mouseOffset = { x: 0, y: 0 };
const neutralPose = typingPose(0);
const stretchVariants = ['left', 'right', 'pair'];
let gesture;
let lastTap = -Infinity;
let lastPat = -Infinity;
let feedbackTimer;
let interactive = true;
let mask;
let asleep = false;
let eyeClosure = 0;
let activity;
let activityFrame;
let queuedActivity;
let stretchIndex = 0;
let pose = neutralPose;
let sceneGeometry;
let catBounds;
let renderPaws;
let mouseFrame = 0;
let lastMouseFrame;
let nextIdleStretch = performance.now() + 19000 + Math.random() * 12000;

function scenePoint(selector) {
  const { left, top, width, height } = document.querySelector(selector).getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2 };
}

function deskEdgeY(backLeft, backRight, x) {
  return backLeft.y + (backRight.y - backLeft.y) * (x - backLeft.x) / (backRight.x - backLeft.x);
}

function translatePoint(point, x, y) {
  return { x: point.x + x, y: point.y + y };
}

function translateBounds(bounds, dx, dy) {
  const { x, y } = translatePoint(bounds, dx, dy);
  const { width, height } = bounds;
  return { x, y, left: x, top: y, right: x + width, bottom: y + height, width, height };
}

function updateMouseOffset() {
  const { horizontal, vertical } = sceneGeometry.mouseTravel;
  const x = Math.round((horizontal.x * mousePosition.x + vertical.x * mousePosition.y) * 100) / 100;
  const y = Math.round((horizontal.y * mousePosition.x + vertical.y * mousePosition.y) * 100) / 100;
  if (x === mouseOffset.x && y === mouseOffset.y) return;
  mouseOffset.x = x;
  mouseOffset.y = y;
  mouse.style.setProperty('--mouse-x', `${x}px`);
  mouse.style.setProperty('--mouse-y', `${y}px`);
}

function animateMouse(timestamp) {
  const elapsed = Math.max(0, Math.min(90, timestamp - lastMouseFrame));
  lastMouseFrame = timestamp;
  const progress = reducedMotion.matches ? 1 : 1 - Math.exp(-elapsed / 66);
  mousePosition.x += (targetMousePosition.x - mousePosition.x) * progress;
  mousePosition.y += (targetMousePosition.y - mousePosition.y) * progress;
  const settled = Math.hypot(targetMousePosition.x - mousePosition.x, targetMousePosition.y - mousePosition.y) < 0.004;
  if (settled) Object.assign(mousePosition, targetMousePosition);

  updateMouseOffset();
  drawDeskPaws(timestamp);
  mouseFrame = settled ? 0 : requestAnimationFrame(animateMouse);
}

function aimMouse(u, v) {
  if (!Number.isFinite(u) || !Number.isFinite(v)) return;
  targetMousePosition.x = 2 * Math.max(0, Math.min(1, u)) - 1;
  targetMousePosition.y = 2 * Math.max(0, Math.min(1, v)) - 1;
  if (mouseFrame || !sceneGeometry || (mousePosition.x === targetMousePosition.x && mousePosition.y === targetMousePosition.y)) return;
  lastMouseFrame = performance.now();
  mouseFrame = requestAnimationFrame(animateMouse);
}

function resizeDeskScene() {
  const width = scene.clientWidth;
  const height = scene.clientHeight;
  catBounds = pet.getBoundingClientRect();
  const pixelRatio = Math.min(3, window.devicePixelRatio);
  const backingWidth = Math.round(width * pixelRatio);
  const backingHeight = Math.round(height * pixelRatio);
  if (forepawsCanvas.width !== backingWidth) forepawsCanvas.width = backingWidth;
  if (forepawsCanvas.height !== backingHeight) forepawsCanvas.height = backingHeight;

  const backLeft = scenePoint('#desk-back-left');
  const backRight = scenePoint('#desk-back-right');
  const leftPawX = width * 0.398;
  const rightPawX = width * 0.591;
  const rightRestX = width * 0.624;
  const padCenter = scenePoint('#mouse-pad-center');
  const mouseHome = translatePoint(scenePoint('#mouse-contact'), -mouseOffset.x, -mouseOffset.y);
  sceneGeometry = {
    width,
    height,
    pixelRatio,
    keyboard: {
      left: scenePoint('#left-key-contact'),
      right: scenePoint('#right-key-contact'),
      bounds: keyboard.getBoundingClientRect(),
    },
    mouse: {
      home: mouseHome,
      bounds: translateBounds(mouse.getBoundingClientRect(), -mouseOffset.x, -mouseOffset.y),
    },
    mouseTravel: {
      horizontal: translatePoint(scenePoint('#mouse-pad-right'), -padCenter.x, -padCenter.y),
      vertical: translatePoint(scenePoint('#mouse-pad-near'), -padCenter.x, -padCenter.y),
    },
    desk: {
      backLeft,
      backRight,
      leftPawRoot: { x: leftPawX, y: deskEdgeY(backLeft, backRight, leftPawX) },
      rightPawRoot: { x: rightPawX, y: deskEdgeY(backLeft, backRight, rightPawX) },
      rightRest: { x: rightRestX, y: deskEdgeY(backLeft, backRight, rightRestX) + height * 0.009 },
    },
  };
  updateMouseOffset();
  drawDeskPaws();
}

function drawDeskPaws(timestamp = performance.now()) {
  if (!renderPaws || !sceneGeometry) return;
  const action = activity?.kind ?? 'rest';
  const motion = reducedMotion.matches ? 0.67 : 1;
  const reach = action === 'typing' ? 1 : motion;
  const { home, bounds } = sceneGeometry.mouse;
  renderPaws({
    ...sceneGeometry,
    mouse: {
      home,
      contact: translatePoint(home, mouseOffset.x, mouseOffset.y),
      bounds: translateBounds(bounds, mouseOffset.x, mouseOffset.y),
    },
    pose: {
      ...pose,
      left: { ...pose.left, lift: pose.left.lift * motion, reach: pose.left.reach * reach },
      right: { ...pose.right, lift: pose.right.lift * motion, reach: pose.right.reach * reach },
    },
    action,
    asleep,
    time: timestamp / 1000,
  });
}

function showFeedback(kind, symbols, announcement) {
  const particles = symbols.map(symbol => {
    const span = document.createElement('span');
    span.textContent = symbol;
    return span;
  });

  feedback.dataset.kind = kind;
  feedback.replaceChildren(...particles);
  status.textContent = announcement;
  clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => feedback.replaceChildren(), 1050);
}

function toggleSleep() {
  asleep = !asleep;
  if (asleep) {
    cancelActivity();
    showFeedback('sleep', ['Z', 'z'], '暹暹睡着了');
  } else {
    lastPat = performance.now() / 1000;
    deferIdleStretch();
    showFeedback('pet', ['♥'], '暹暹醒啦');
  }
  drawDeskPaws();
}

function pat() {
  if (asleep) {
    showFeedback('sleep', ['Z', 'z'], '暹暹在打盹');
    return;
  }

  lastPat = performance.now() / 1000;
  nextIdleStretch = Math.max(nextIdleStretch, performance.now() + 5000);
  showFeedback('pet', ['♥', '♥', '♥'], '暹暹蹭了蹭你');
}

function tap() {
  const at = performance.now();
  if (at - lastTap <= doubleTapInterval) {
    lastTap = -Infinity;
    toggleSleep();
  } else {
    lastTap = at;
    pat();
  }
}

function deferIdleStretch() {
  nextIdleStretch = performance.now() + 42000 + Math.random() * 35000;
}

function stopActivity() {
  if (!activity) return;
  cancelAnimationFrame(activityFrame);
  activity = undefined;
  pose = neutralPose;
  delete pet.dataset.activity;
  keyboard.removeAttribute('data-typing');
  keyboard.removeAttribute('data-left');
  keyboard.removeAttribute('data-right');
  deferIdleStretch();
  drawDeskPaws();
}

function cancelActivity() {
  queuedActivity = undefined;
  stopActivity();
}

function advanceActivity(timestamp) {
  const time = timestamp - activity.start;
  const typing = activity.kind === 'typing';
  if (time >= (typing ? typingDuration : stretchDuration)) {
    const { automatic } = activity;
    stopActivity();
    if (!automatic) status.textContent = typing ? '暹暹敲完键盘了' : '暹暹伸完爪了';
    const queued = queuedActivity;
    queuedActivity = undefined;
    if (queued) startActivity(queued);
    return;
  }

  pose = typing ? typingPose(time) : stretchPose(time, activity.variant);
  if (typing) {
    keyboard.toggleAttribute('data-left', pose.left.down);
    keyboard.toggleAttribute('data-right', pose.right.down);
  }
  drawDeskPaws(timestamp);
  activityFrame = requestAnimationFrame(advanceActivity);
}

function startActivity(kind, automatic = false) {
  if (activity) {
    if (activity.kind !== kind && !automatic) queuedActivity = kind;
    return;
  }

  const typing = kind === 'typing';
  const variant = typing ? undefined : stretchVariants[stretchIndex++ % stretchVariants.length];
  asleep = false;
  lastPat = -Infinity;
  activity = { kind, start: performance.now(), variant, automatic };
  pet.dataset.activity = kind;
  if (!automatic) {
    clearTimeout(feedbackTimer);
    feedback.replaceChildren();
    status.textContent = typing ? '暹暹开始敲键盘了' : '暹暹伸了伸爪';
  }
  if (typing) keyboard.dataset.typing = '';
  drawDeskPaws();
  activityFrame = requestAnimationFrame(advanceActivity);
}

function readSilhouette() {
  const sample = document.createElement('canvas');
  sample.height = 96;
  sample.width = Math.round(sample.height * portrait.naturalWidth / portrait.naturalHeight);
  const context = sample.getContext('2d', { willReadFrequently: true });
  if (!context) return;
  context.drawImage(portrait, 0, 0, sample.width, sample.height);
  try {
    mask = context.getImageData(0, 0, sample.width, sample.height);
  } catch (error) {
    console.warn('Using the portrait bounds for input.', error);
  }
}

function isOverCat(x, y) {
  const desk = sceneGeometry?.desk;
  if (desk && y >= deskEdgeY(desk.backLeft, desk.backRight, x)) return false;
  const bounds = catBounds ?? pet.getBoundingClientRect();
  if (!mask) {
    return x >= bounds.left && x < bounds.right && y >= bounds.top && y < bounds.bottom;
  }

  const scale = Math.min(bounds.width / mask.width, bounds.height / mask.height);
  const sampleX = Math.floor((x - bounds.left - (bounds.width - mask.width * scale) / 2) / scale);
  const sampleY = Math.floor((y - bounds.top - (bounds.height - mask.height * scale) / 2) / scale);
  // A small margin keeps animated edges and thin whiskers easy to reach.
  const margin = 2;
  for (let row = Math.max(0, sampleY - margin); row <= Math.min(mask.height - 1, sampleY + margin); row++) {
    for (let col = Math.max(0, sampleX - margin); col <= Math.min(mask.width - 1, sampleX + margin); col++) {
      if (mask.data[(row * mask.width + col) * 4 + 3] > 56) return true;
    }
  }
  return false;
}

function setInteractive(enabled) {
  if (enabled === interactive) return;
  interactive = enabled;
  desktop?.setInteractive?.(enabled);
}

function followCursor(x, y) {
  const { left, top, width, height } = catBounds ?? pet.getBoundingClientRect();
  const relativeX = (x - left - width * 0.393) / (width * 0.34);
  const relativeY = (y - top - height * 0.302) / (height * 0.27);
  targetLook.x = Math.atan(relativeX) * 2 / Math.PI;
  targetLook.y = Math.atan(relativeY) * 2 / Math.PI;
}

function movePointer(event) {
  followCursor(event.clientX, event.clientY);
  if (!desktop?.onCursorMoved) aimMouse(event.clientX / scene.clientWidth, event.clientY / scene.clientHeight);

  if (gesture?.id === event.pointerId) {
    if (Math.hypot(event.screenX - gesture.x, event.screenY - gesture.y) >= dragThreshold) {
      gesture.moved = true;
      pet.dataset.dragging = '';
    }
    return;
  }

  setInteractive(isOverCat(event.clientX, event.clientY));
}

function endGesture(event) {
  if (event && event.pointerId !== gesture?.id) return;
  if (!gesture) return;

  const { x, y, moved } = gesture;
  gesture = undefined;
  delete pet.dataset.dragging;
  desktop?.endDrag();

  if (event?.type === 'pointerup') {
    const movedAtRelease = Math.hypot(event.screenX - x, event.screenY - y) >= dragThreshold;
    if (moved || movedAtRelease) {
      lastTap = -Infinity;
      nextIdleStretch = Math.max(nextIdleStretch, performance.now() + 5000);
    } else {
      tap();
    }
    setInteractive(isOverCat(event.clientX, event.clientY));
  }
}

pet.addEventListener('pointerdown', event => {
  if (gesture || event.button !== 0 || !isOverCat(event.clientX, event.clientY)) return;
  gesture = { id: event.pointerId, x: event.screenX, y: event.screenY, moved: false };
  setInteractive(true);
  pet.setPointerCapture(event.pointerId);
  desktop?.beginDrag();
});

window.addEventListener('pointermove', movePointer);
for (const eventName of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  pet.addEventListener(eventName, endGesture);
}

document.documentElement.addEventListener('pointerleave', () => {
  if (!desktop?.onCursorMoved) {
    targetLook.x = 0;
    targetLook.y = 0;
  }
  if (!gesture) setInteractive(false);
});

desktop?.onCursorMoved?.(({ x, y, screenU, screenV }) => {
  followCursor(x, y);
  aimMouse(screenU, screenV);
  if (!gesture) setInteractive(isOverCat(x, y));
});
desktop?.onTypingRequested?.(() => startActivity('typing'));
desktop?.onStretchRequested?.(() => startActivity('stretch'));

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    cancelActivity();
  } else {
    nextIdleStretch = Math.max(nextIdleStretch, performance.now() + 8000);
  }
});

window.addEventListener('blur', () => endGesture());
pet.addEventListener('click', event => {
  if (event.detail === 0) pat();
});

window.addEventListener('keydown', event => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;

  if (event.key === 'Escape') {
    event.preventDefault();
    cancelActivity();
    desktop?.hide();
  } else if (event.key.toLowerCase() === 'n') {
    event.preventDefault();
    toggleSleep();
  } else if (event.key.toLowerCase() === 't') {
    event.preventDefault();
    startActivity('typing');
  } else if (event.key.toLowerCase() === 's') {
    event.preventDefault();
    startActivity('stretch');
  } else if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
    event.preventDefault();
    desktop?.openMenu();
  }
});

if (portrait.complete && portrait.naturalWidth) {
  readSilhouette();
} else {
  portrait.addEventListener('load', readSilhouette, { once: true });
}

function resizeCanvas() {
  const scale = Math.min(3, window.devicePixelRatio);
  const { width, height } = pet.getBoundingClientRect();
  const pixelsWide = Math.max(1, Math.round(width * scale));
  const pixelsHigh = Math.max(1, Math.round(height * scale));
  if (canvas.width !== pixelsWide) canvas.width = pixelsWide;
  if (canvas.height !== pixelsHigh) canvas.height = pixelsHigh;
}

async function startModel() {
  let observer;
  try {
    resizeCanvas();
    const { createCatModel } = await import('./model.js');
    const model = await createCatModel(canvas);
    observer = new ResizeObserver(resizeCanvas);
    observer.observe(pet);
    window.addEventListener('resize', resizeCanvas);
    const start = performance.now();
    let running = true;
    let lastFrame = start - 34;
    let nextBlink = 2.3;
    let tailFlickAt = 5 + Math.random() * 8;
    let tailFlickSide = 1;

    function frame(timestamp) {
      if (!running) return;
      if (timestamp - lastFrame < (activity ? 12 : 29)) {
        requestAnimationFrame(frame);
        return;
      }

      if (document.hidden) {
        requestAnimationFrame(frame);
        return;
      }

      const elapsed = Math.min(0.12, (timestamp - lastFrame) / 1000);
      lastFrame = timestamp;
      const time = Math.max(0, (timestamp - start) / 1000);
      const tracking = 1 - Math.exp(-elapsed * 7.2);
      const eyeTracking = 1 - Math.exp(-elapsed * 17);
      const react = Math.max(0, 1 - (timestamp / 1000 - lastPat) / 0.65);
      const motion = reducedMotion.matches ? 0.67 : 1;
      const cursorLean = asleep || reducedMotion.matches ? 0 : 1;
      const attention = pose.focus * motion;

      if (!activity && !asleep && !gesture && !reducedMotion.matches && timestamp >= nextIdleStretch) {
        startActivity('stretch', true);
      }

      if (time > nextBlink + blinkLength) nextBlink = time + 2.3 + Math.random() * 3.2;
      const blinkProgress = Math.max(0, (time - nextBlink) / blinkLength);
      const blink = blinkProgress < 1 ? Math.sin(blinkProgress * Math.PI) : 0;

      const headX = targetLook.x * 0.68 * cursorLean * (1 - attention) + pose.focusX * motion;
      const headY = targetLook.y * 0.6 * cursorLean * (1 - attention) + pose.headNod * motion;
      const eyeX = targetLook.x * (1 - attention) + pose.focusX * attention;
      const eyeY = targetLook.y * (1 - attention) + 0.83 * attention;
      look.x += (headX - look.x) * tracking;
      look.y += (headY - look.y) * tracking;
      gaze.x += ((asleep ? 0 : eyeX) - gaze.x) * eyeTracking;
      gaze.y += ((asleep ? 0 : eyeY) - gaze.y) * eyeTracking;
      eyeClosure += (Number(asleep) - eyeClosure) * tracking;

      if (time > tailFlickAt + 1.15) {
        tailFlickAt = time + 8 + Math.random() * 16;
        tailFlickSide = Math.random() < 0.5 ? -1 : 1;
      }
      const flickProgress = (time - tailFlickAt) / 1.15;
      const flick = flickProgress > 0 && flickProgress < 1
        ? tailFlickSide * Math.sin(flickProgress * Math.PI * 1.62) * (1 - flickProgress) * 0.68
        : 0;
      const restingTail = Math.sin(time * 0.43) * 0.055 + Math.sin(time * 0.89 + 1.2) * 0.024;
      const tail = (restingTail + flick + Math.sin(time * 7) * react * 0.27) * (activity ? 0.32 : 1);

      try {
        model.draw({
          time,
          breath: reducedMotion.matches ? 0.5 : (Math.sin(time * (asleep ? 1 : 1.37)) + 1) / 2,
          headX: look.x,
          headY: look.y,
          eyeX: gaze.x,
          eyeY: gaze.y,
          tilt: reducedMotion.matches ? 0 : look.x * 0.36 + pose.focusX * 0.16,
          blink: Math.max(blink, eyeClosure, react * 0.38, pose.squint * motion),
          tail: reducedMotion.matches || asleep ? 0 : tail,
          pet: reducedMotion.matches ? 0 : react,
          bodyLean: pose.bodyLean * motion,
          asleep,
        });
        if (!pet.hasAttribute('data-live')) pet.dataset.live = '';
        requestAnimationFrame(frame);
      } catch (error) {
        usePortrait(error);
      }
    }

    function usePortrait(error) {
      running = false;
      console.warn('The cat model could not render.', error);
      delete pet.dataset.live;
      window.removeEventListener('resize', resizeCanvas);
      observer.disconnect();
    }

    canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      usePortrait(new Error('WebGL context lost'));
      canvas.addEventListener('webglcontextrestored', startModel, { once: true });
    }, { once: true });
    requestAnimationFrame(frame);
  } catch (error) {
    observer?.disconnect();
    window.removeEventListener('resize', resizeCanvas);
    console.warn('Using the cat portrait while the model is unavailable.', error);
  }
}

async function startDeskPaws() {
  try {
    renderPaws = await createDeskPaws(forepawsCanvas);
    drawDeskPaws();
  } catch (error) {
    console.warn('The foreground paws could not render.', error);
  }
}

resizeDeskScene();
const sceneObserver = new ResizeObserver(resizeDeskScene);
sceneObserver.observe(scene);
window.addEventListener('resize', resizeDeskScene);
void startDeskPaws();
void startModel();
