import { createDeskPaws } from './desk-paws.js';
import { createInputTyping, stretchDuration, stretchPose, typingDuration, typingPose } from './paw-motion.js';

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
const mouseReserveMs = 340;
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
let patSide = 0;
let feedbackTimer;
let interactive = true;
let mask;
let asleep = false;
let eyeClosure = 0;
let activity;
let typingVariant = 0;
let activityFrame;
let queuedActivity;
let stretchIndex = 0;
let pose = neutralPose;
let sceneGeometry;
let catBounds;
let renderPaws;
const seatOffset = { x: 0, y: 0 };
let seat = 0;
let lastSeatFrame = performance.now();
let seatFrame = 0;
let mouseFrame = 0;
let lastMouseFrame;
let mouseHeld = false;
let mouseReservedUntil = 0;
let lastIntentPosition;
let pendingMouseClick = false;
let mouseReleaseAt = 0;
let mousePressure = 0;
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
  const gripping = mousePawIsPlanted();
  if (gripping) {
    mousePosition.x += (targetMousePosition.x - mousePosition.x) * progress;
    mousePosition.y += (targetMousePosition.y - mousePosition.y) * progress;
    if (pendingMouseClick) {
      mouseReleaseAt = timestamp + 65;
      pendingMouseClick = false;
    }
  }
  const pressed = gripping && (mouseHeld || timestamp < mouseReleaseAt);
  const pressureTarget = Number(pressed);
  mousePressure += (pressureTarget - mousePressure) * (1 - Math.exp(-elapsed / (pressed ? 19 : 48)));
  const pressureSettled = Math.abs(mousePressure - pressureTarget) < 0.01;
  if (pressureSettled) mousePressure = pressureTarget;
  mouse.style.setProperty('--button-dip', `${(mousePressure * 1.2).toFixed(2)}px`);
  mouse.style.setProperty('--primary-pressure', mousePressure.toFixed(3));
  const settled = !gripping || Math.hypot(targetMousePosition.x - mousePosition.x, targetMousePosition.y - mousePosition.y) < 0.004;
  if (gripping && settled) Object.assign(mousePosition, targetMousePosition);

  updateMouseOffset();
  drawDeskPaws();
  mouseFrame = settled && pressureSettled && (mouseHeld || !pressed) ? 0 : requestAnimationFrame(animateMouse);
}

// Pose sides use screen coordinates. The cat's own right paw holds the mouse.
function mousePawIsPlanted() {
  return !pose.left.travel && !pose.left.lift;
}

function startMouseFrame() {
  if (mouseFrame || !sceneGeometry) return;
  lastMouseFrame = performance.now();
  const gripping = mousePawIsPlanted();
  const moving = gripping && (mousePosition.x !== targetMousePosition.x || mousePosition.y !== targetMousePosition.y);
  const pressed = gripping && (pendingMouseClick || mouseHeld || lastMouseFrame < mouseReleaseAt);
  if (!moving && mousePressure === Number(pressed) && !(gripping && pendingMouseClick)) return;
  mouseFrame = requestAnimationFrame(animateMouse);
}

function aimMouse(u, v) {
  if (!Number.isFinite(u) || !Number.isFinite(v)) return;
  targetMousePosition.x = 2 * Math.max(0, Math.min(1, u)) - 1;
  targetMousePosition.y = 2 * Math.max(0, Math.min(1, v)) - 1;
  // Ignore duplicate samples (including synchronization after a window move).
  // Accumulating tiny deltas still recognizes a slow, deliberate movement.
  if (!lastIntentPosition) {
    lastIntentPosition = { ...targetMousePosition };
  } else if (Math.hypot(targetMousePosition.x - lastIntentPosition.x, targetMousePosition.y - lastIntentPosition.y) >= 0.004) {
    Object.assign(lastIntentPosition, targetMousePosition);
    const now = performance.now();
    mouseReservedUntil = now + mouseReserveMs;
    if (activity?.kind === 'stretch' && activity.automatic) stopActivity();
    if (activity?.kind === 'input') activity.motion.returnToMouse(now);
  }
  startMouseFrame();
}

function resizeDeskScene() {
  const width = scene.clientWidth;
  const height = scene.clientHeight;
  catBounds = pet.getBoundingClientRect();
  const pixelRatio = Math.min(3, window.devicePixelRatio);

  const backLeft = scenePoint('#desk-back-left');
  const backRight = scenePoint('#desk-back-right');
  const leftPawX = width * 0.398;
  const rightPawX = width * 0.591;
  const padCenter = scenePoint('#mouse-pad-center');
  const mouseHome = translatePoint(scenePoint('#mouse-contact'), -mouseOffset.x, -mouseOffset.y - mousePressure * 1.2);
  sceneGeometry = {
    width,
    height,
    pixelRatio,
    keyboard: {
      left: scenePoint('#left-key-contact'),
      right: scenePoint('#right-key-contact'),
    },
    mouseHome,
    mouseTravel: {
      horizontal: translatePoint(scenePoint('#mouse-pad-right'), -padCenter.x, -padCenter.y),
      vertical: translatePoint(scenePoint('#mouse-pad-near'), -padCenter.x, -padCenter.y),
    },
    desk: {
      backLeft,
      backRight,
      leftPawRoot: { x: leftPawX, y: deskEdgeY(backLeft, backRight, leftPawX) },
      rightPawRoot: { x: rightPawX, y: deskEdgeY(backLeft, backRight, rightPawX) },
    },
  };
  updateMouseOffset();
  drawDeskPaws();
}

function drawDeskPaws() {
  if (!sceneGeometry) return;
  // A single right-hand tap needs little movement. Shift across the seat as
  // the left shoulder joins it, keeping both targets underneath the chest.
  const reach = (pose.left.travel ?? 0) * 0.80 + (pose.right.travel ?? 0) * 0.20;
  const target = reach * (reducedMotion.matches ? 0.25 : 1);
  const now = performance.now();
  const dt = Math.max(0, now - lastSeatFrame);
  seat += (target - seat) * (1 - Math.exp(-dt / 78));
  lastSeatFrame = now;
  if (Math.abs(target - seat) < 0.001) seat = target;
  const unit = sceneGeometry.width / 340;
  const x = seat * 16 * unit;
  const y = seat * 3.8 * unit;
  if (x !== seatOffset.x || y !== seatOffset.y) {
    seatOffset.x = x;
    seatOffset.y = y;
    pet.style.setProperty('--work-x', `${x.toFixed(2)}px`);
    pet.style.setProperty('--work-y', `${y.toFixed(2)}px`);
  }
  if (!activity && seat !== target && !seatFrame) {
    seatFrame = requestAnimationFrame(() => { seatFrame = 0; drawDeskPaws(); });
  }
  if (!renderPaws) return;
  const { desk } = sceneGeometry;
  const shiftRoot = root => ({
    x: root.x + x,
    y: deskEdgeY(desk.backLeft, desk.backRight, root.x + x),
  });
  renderPaws({
    ...sceneGeometry,
    desk: { ...desk, leftPawRoot: shiftRoot(desk.leftPawRoot), rightPawRoot: shiftRoot(desk.rightPawRoot) },
    mouse: { contact: translatePoint(sceneGeometry.mouseHome, mouseOffset.x, mouseOffset.y + mousePressure * 1.2), pressure: mousePressure },
    pose,
    reducedMotion: reducedMotion.matches,
    action: activity?.kind ?? 'rest',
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
    resetMouseButton();
    showFeedback('sleep', ['Z', 'z'], '暹暹睡着了');
  } else {
    lastPat = performance.now() / 1000;
    deferIdleStretch();
    showFeedback('pet', ['♥'], '暹暹醒啦');
  }
  drawDeskPaws();
}

function pat(side = 0) {
  if (asleep) {
    showFeedback('sleep', ['Z', 'z'], '暹暹在打盹');
    return;
  }

  lastPat = performance.now() / 1000;
  patSide = side;
  nextIdleStretch = Math.max(nextIdleStretch, performance.now() + 5000);
  showFeedback('pet', ['♥', '♥', '♥'], '暹暹蹭了蹭你');
}

function tap(side) {
  const at = performance.now();
  if (at - lastTap <= doubleTapInterval) {
    lastTap = -Infinity;
    toggleSleep();
  } else {
    lastTap = at;
    pat(side);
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
  startMouseFrame();
  drawDeskPaws();
}

function cancelActivity() {
  queuedActivity = undefined;
  stopActivity();
}

function advanceActivity(timestamp) {
  const time = timestamp - activity.start;
  const typing = activity.kind !== 'stretch';
  if (activity.kind === 'input') {
    pose = activity.motion.poseAt(timestamp);
  } else if (time < (typing ? typingDuration : stretchDuration)) {
    pose = typing ? typingPose(time, activity.variant) : stretchPose(time, activity.variant);
  } else {
    pose = null;
  }
  if (!pose) {
    const { automatic } = activity;
    stopActivity();
    if (!automatic) status.textContent = typing ? '暹暹敲完键盘了' : '暹暹伸完爪了';
    const queued = queuedActivity;
    queuedActivity = undefined;
    if (queued) startActivity(queued);
    return;
  }

  if (typing) {
    keyboard.toggleAttribute('data-left', pose.left.down);
    keyboard.toggleAttribute('data-right', pose.right.down);
  }
  startMouseFrame();
  drawDeskPaws();
  activityFrame = requestAnimationFrame(advanceActivity);
}

function startActivity(kind, automatic = false) {
  if (!automatic && activity?.kind === 'input') stopActivity();
  if (activity) {
    if (activity.kind !== kind && !automatic) queuedActivity = kind;
    return;
  }

  const typing = kind === 'typing';
  const variant = typing ? typingVariant++ : stretchVariants[stretchIndex++ % stretchVariants.length];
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
  x -= seatOffset.x;
  y -= seatOffset.y;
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
  const relativeX = (x - seatOffset.x - left - width * 0.393) / (width * 0.34);
  const relativeY = (y - seatOffset.y - top - height * 0.302) / (height * 0.27);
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
      const bounds = catBounds ?? pet.getBoundingClientRect();
      tap(Math.max(-1, Math.min(1, (event.clientX - seatOffset.x - bounds.left - bounds.width * 0.39) / (bounds.width * 0.23))));
    }
    setInteractive(isOverCat(event.clientX, event.clientY));
  }
}

pet.addEventListener('pointerdown', event => {
  if (gesture || event.button !== 0 || !isOverCat(event.clientX, event.clientY)) return;
  gesture = { id: event.pointerId, x: event.screenX, y: event.screenY, moved: false };
  if (mouseHeld) resetMouseButton();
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

function resetMouseButton() {
  mouseHeld = false;
  pendingMouseClick = false;
  mouseReservedUntil = 0;
  mouseReleaseAt = 0;
  mousePressure = 0;
  mouse.style.removeProperty('--button-dip');
  mouse.style.removeProperty('--primary-pressure');
  drawDeskPaws();
}

desktop?.onInputActivity?.(pulses => {
  if (pulses === 'reset') {
    if (activity?.kind === 'input') stopActivity();
    resetMouseButton();
    return;
  }
  if (document.hidden || asleep || gesture) return;
  const now = performance.now();
  for (const pulse of pulses) {
    if (pulse === 'K') {
      if (activity?.kind === 'stretch' && activity.automatic) stopActivity();
      if (activity && activity.kind !== 'input') continue;
      if (!activity) {
        activity = { kind: 'input', start: now, automatic: true, motion: createInputTyping() };
        pet.dataset.activity = 'input';
        keyboard.dataset.typing = '';
        activityFrame = requestAnimationFrame(advanceActivity);
      }
      activity.motion.tap(now, mouseHeld || now < mouseReservedUntil);
    } else if (pulse === 'D' || pulse === 'U') {
      mouseHeld = pulse === 'D';
      mouseReservedUntil = now + mouseReserveMs;
      if (mouseHeld) {
        if (activity?.kind === 'stretch' && activity.automatic) stopActivity();
        mouseReleaseAt = now + 65;
        pendingMouseClick = activity?.kind === 'input' && !mousePawIsPlanted();
        activity?.motion?.returnToMouse(now);
      }
      startMouseFrame();
    }
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    cancelActivity();
    resetMouseButton();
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
    let bodyLean = 0;
    let bodyShift = 0;

    function frame(timestamp) {
      if (!running) return;
      const patAge = timestamp / 1000 - lastPat;
      if (timestamp - lastFrame < (activity || patAge < 1.2 ? 12 : 29)) {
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
      const contact = Math.max(0, Math.min(1, patAge / 0.12));
      const react = contact * contact * (3 - 2 * contact) * Math.exp(-Math.max(0, patAge - 0.18) * 4.7);
      const settle = patAge > 0.18 && patAge < 1.2
        ? Math.sin((patAge - 0.18) * 8) * Math.exp(-(patAge - 0.18) * 4) : 0;
      const motion = reducedMotion.matches ? 0.67 : 1;
      const cursorLean = asleep || reducedMotion.matches ? 0 : 1;
      const attention = pose.focus * motion;
      const awakeIdle = !activity && !asleep && !reducedMotion.matches;
      const idleShift = awakeIdle ? look.x * 0.16 + Math.sin(time * 0.33) * 0.055 : 0;
      const settling = 1 - Math.exp(-elapsed * 18);
      bodyShift += ((pose.bodyShift + idleShift) * motion - bodyShift) * settling;
      bodyLean += ((pose.bodyLean + react * 0.34 - settle * 0.17) * motion - bodyLean) * settling;

      if (!activity && !asleep && !gesture && !reducedMotion.matches && timestamp >= nextIdleStretch) {
        startActivity('stretch', true);
      }

      if (time > nextBlink + blinkLength) nextBlink = time + 2.3 + Math.random() * 3.2;
      const blinkProgress = Math.max(0, (time - nextBlink) / blinkLength);
      const blink = blinkProgress < 1 ? Math.sin(blinkProgress * Math.PI) : 0;

      const headX = targetLook.x * 0.68 * cursorLean * (1 - attention) + (pose.focusX + patSide * react * 0.32) * motion;
      const headY = targetLook.y * 0.6 * cursorLean * (1 - attention) + (pose.headNod + react * 0.52 - settle * 0.18) * motion;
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
          tilt: reducedMotion.matches ? 0 : look.x * 0.36 + bodyShift * 0.31 + patSide * react * 0.36,
          blink: Math.max(blink, eyeClosure, react * 0.75, pose.squint * motion),
          tail: reducedMotion.matches || asleep ? 0 : tail,
          pet: reducedMotion.matches ? 0 : react,
          bodyLean,
          bodyShift,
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

function startDeskPaws() {
  try {
    renderPaws = createDeskPaws(forepawsCanvas);
    drawDeskPaws();
  } catch (error) {
    console.warn('The foreground paws could not render.', error);
  }
}

resizeDeskScene();
const sceneObserver = new ResizeObserver(resizeDeskScene);
sceneObserver.observe(scene);
window.addEventListener('resize', resizeDeskScene);
startDeskPaws();
void startModel();
