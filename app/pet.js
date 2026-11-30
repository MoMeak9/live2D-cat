import { createDeskScene } from './desk-scene.js';
import { getSkin } from './skins.js';

const scene = document.querySelector('.desktop-pet');
const pet = document.querySelector('#pet');
const portrait = document.querySelector('#portrait');
const canvas = document.querySelector('#model');
const feedback = document.querySelector('#feedback');
const status = document.querySelector('#status');
const desktop = window.pet;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const dragThreshold = 5;
const doubleTapInterval = 350;
const blinkLength = 0.2;
// Center of the face inside the transparent portrait, shared by gaze and pats.
const face = { x: 0.48, y: 0.425 };
const look = { x: 0, y: 0 };
const targetLook = { x: 0, y: 0 };
const gaze = { x: 0, y: 0 };
let gesture;
let lastTap = -Infinity;
let lastPat = -Infinity;
let patSide = 0;
let feedbackTimer;
let interactive = true;
let mask;
let asleep = false;
let eyeClosure = 0;
let catBounds;
let nextIdleStretch = performance.now() + 19000 + Math.random() * 12000;
let skin = getSkin(desktop?.getSkin?.());
let catModel;

function showSkin() {
  if (!portrait.src.endsWith(skin.portrait.slice(1))) portrait.src = skin.portrait;
  pet.setAttribute('aria-label', `戳戳${skin.name}`);
  scene.setAttribute('aria-label', skin.name);
  scene.dataset.skin = skin.id;
}
showSkin();

const desk = createDeskScene({
  scene,
  pet,
  mouseCanvas: document.querySelector('#mouse-layer'),
  keyboardCanvas: document.querySelector('#keyboard-layer'),
  paws: document.querySelector('#desk-paws'),
  pawColors: skin.paws,
  reducedMotion,
  onStart(kind, automatic) {
    if (kind === 'input') return;
    asleep = false;
    lastPat = -Infinity;
    if (automatic) return;
    clearTimeout(feedbackTimer);
    feedback.replaceChildren();
    status.textContent = kind === 'typing' ? `${skin.name}开始敲键盘了` : `${skin.name}伸了伸爪`;
  },
  onEnd(kind, automatic, finished) {
    deferIdleStretch();
    if (finished && !automatic) status.textContent = kind === 'typing' ? `${skin.name}敲完键盘了` : `${skin.name}伸完爪了`;
  },
});

function resizeScene() {
  catBounds = pet.getBoundingClientRect();
  desk.resize();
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
    desk.cancel();
    desk.releaseMouse();
    showFeedback('sleep', ['Z', 'z'], `${skin.name}睡着了`);
  } else {
    lastPat = performance.now() / 1000;
    deferIdleStretch();
    showFeedback('pet', ['♥'], `${skin.name}醒啦`);
  }
}

function pat(side = 0) {
  if (asleep) {
    showFeedback('sleep', ['Z', 'z'], `${skin.name}在打盹`);
    return;
  }

  lastPat = performance.now() / 1000;
  patSide = side;
  nextIdleStretch = Math.max(nextIdleStretch, performance.now() + 5000);
  showFeedback('pet', ['♥', '♥', '♥'], `${skin.name}歪了歪头`);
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

async function changeSkin(id) {
  const next = getSkin(id);
  if (next === skin) return;
  skin = next;
  // Wait for the textures so the body, portrait and paws change together.
  try {
    await catModel?.setSkin(next);
  } catch (error) {
    console.warn('Could not load the cat skin.', error);
  }
  if (skin !== next) return;
  showSkin();
  desk.setPawColors(skin.paws);
  showFeedback('pet', ['✦', '♥', '✦'], `换成${skin.name}啦`);
}

function deferIdleStretch() {
  nextIdleStretch = performance.now() + 42000 + Math.random() * 35000;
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
  if (y >= desk.edgeY(x)) return false;
  x -= desk.seat.x;
  y -= desk.seat.y;
  const bounds = catBounds ?? pet.getBoundingClientRect();
  if (!mask) {
    return x >= bounds.left && x < bounds.right && y >= bounds.top && y < bounds.bottom;
  }

  const scale = Math.min(bounds.width / mask.width, bounds.height / mask.height);
  const sampleX = Math.floor((x - bounds.left - (bounds.width - mask.width * scale) / 2) / scale);
  const sampleY = Math.floor((y - bounds.top - (bounds.height - mask.height * scale) / 2) / scale);
  // A small margin keeps the animated outline easy to reach.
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
  const relativeX = (x - desk.seat.x - left - width * face.x) / (width * 0.34);
  const relativeY = (y - desk.seat.y - top - height * face.y) / (height * 0.27);
  targetLook.x = Math.atan(relativeX) * 2 / Math.PI;
  targetLook.y = Math.atan(relativeY) * 2 / Math.PI;
}

function movePointer(event) {
  followCursor(event.clientX, event.clientY);
  if (!desktop?.onCursorMoved) desk.aim(event.clientX / scene.clientWidth, event.clientY / scene.clientHeight);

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
      tap(Math.max(-1, Math.min(1, (event.clientX - desk.seat.x - bounds.left - bounds.width * face.x) / (bounds.width * 0.23))));
    }
    setInteractive(isOverCat(event.clientX, event.clientY));
  }
}

pet.addEventListener('pointerdown', event => {
  if (gesture || event.button !== 0 || !isOverCat(event.clientX, event.clientY)) return;
  gesture = { id: event.pointerId, x: event.screenX, y: event.screenY, moved: false };
  if (desk.mouseHeld) desk.releaseMouse();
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
  desk.aim(screenU, screenV);
  if (!gesture) setInteractive(isOverCat(x, y));
});
desktop?.onTypingRequested?.(() => desk.start('typing'));
desktop?.onStretchRequested?.(() => desk.start('stretch'));
desktop?.onSkinChanged?.(id => void changeSkin(id));

desktop?.onInputActivity?.(pulses => {
  if (pulses === 'reset') {
    desk.resetInput();
    return;
  }
  if (document.hidden || asleep || gesture) return;
  for (const pulse of pulses) {
    if (pulse === 'K') desk.keyTap();
    else if (pulse === 'D' || pulse === 'U') desk.mouseButton(pulse === 'D');
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    desk.cancel();
    desk.releaseMouse();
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
    desk.cancel();
    desktop?.hide();
  } else if (event.key.toLowerCase() === 'n') {
    event.preventDefault();
    toggleSleep();
  } else if (event.key.toLowerCase() === 't') {
    event.preventDefault();
    desk.start('typing');
  } else if (event.key.toLowerCase() === 's') {
    event.preventDefault();
    desk.start('stretch');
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
    const requested = skin;
    const model = await createCatModel(canvas, requested);
    catModel = model;
    // The skin may have changed while the model loaded.
    if (requested !== skin) await model.setSkin(skin);
    observer = new ResizeObserver(resizeCanvas);
    observer.observe(pet);
    window.addEventListener('resize', resizeCanvas);
    const start = performance.now();
    let running = true;
    let lastFrame = start - 34;
    let nextBlink = 2.3;
    let tailTime = 0;
    let tailFlickAt = 4.5 + Math.random() * 3;
    let tail = 0;
    let bodyLean = 0;
    let bodyShift = 0;

    function frame(timestamp) {
      if (!running) return;
      const patAge = timestamp / 1000 - lastPat;
      const { activity, pose } = desk;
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
      const contact = Math.max(0, Math.min(1, patAge / 0.08));
      const react = contact * contact * (3 - 2 * contact) * Math.exp(-Math.max(0, patAge - 0.14) * 5.4);
      const settle = patAge > 0.14 && patAge < 1
        ? Math.sin((patAge - 0.14) * 10) * Math.exp(-(patAge - 0.14) * 5) : 0;
      const motion = reducedMotion.matches ? 0.67 : 1;
      const cursorLean = asleep || reducedMotion.matches ? 0 : 1;
      const attention = pose.focus * motion;
      const awakeIdle = !activity && !asleep && !reducedMotion.matches;
      const idleShift = awakeIdle ? look.x * 0.16 + Math.sin(time * 0.33) * 0.055 : 0;
      const settling = 1 - Math.exp(-elapsed * 18);
      bodyShift += ((pose.bodyShift + idleShift - patSide * react * 0.27) * motion - bodyShift) * settling;
      bodyLean += ((pose.bodyLean + react * 0.53 - settle * 0.22) * motion - bodyLean) * settling;

      if (!activity && !asleep && !gesture && !reducedMotion.matches && timestamp >= nextIdleStretch) {
        desk.start('stretch', true);
      }

      if (time > nextBlink + blinkLength) nextBlink = time + 2.3 + Math.random() * 3.2;
      const blinkProgress = Math.max(0, (time - nextBlink) / blinkLength);
      const blink = blinkProgress < 1 ? Math.sin(blinkProgress * Math.PI) : 0;

      const headX = targetLook.x * 0.68 * cursorLean * (1 - attention) + (pose.focusX - patSide * react * 0.42) * motion;
      const headY = targetLook.y * 0.6 * cursorLean * (1 - attention)
        + (pose.headNod + react * 0.68 - settle * 0.26 + eyeClosure * 0.58) * motion;
      const eyeX = targetLook.x * (1 - attention) + pose.focusX * attention;
      const eyeY = targetLook.y * (1 - attention) + 0.83 * attention;
      look.x += (headX - look.x) * tracking;
      look.y += (headY - look.y) * tracking;
      gaze.x += ((asleep ? 0 : eyeX) - gaze.x) * eyeTracking;
      gaze.y += ((asleep ? 0 : eyeY) - gaze.y) * eyeTracking;
      eyeClosure += (Number(asleep) - eyeClosure) * tracking;

      if (awakeIdle) tailTime += elapsed;
      const flickLength = 0.94;
      if (tailTime >= tailFlickAt + flickLength || (!awakeIdle && tailTime >= tailFlickAt)) {
        tailFlickAt = tailTime + 9 + Math.random() * 9;
      }
      const phase = (tailTime - tailFlickAt) / flickLength;
      // Two outward flicks in one smooth envelope, with a lighter second beat.
      const flick = phase > 0 && phase < 1
        ? Math.sin(Math.PI * phase) * (0.48 + 0.35 * Math.cos(4 * Math.PI * (phase - 0.26))) * (1 - 0.22 * phase)
        : 0;
      const sway = (1 + Math.sin(tailTime * 1.32)) * 0.13 + Math.sin(tailTime * 0.54) * 0.025;
      const tailTarget = awakeIdle ? sway + flick + Math.sin(time * 7) * react * 0.14 : 0;
      tail += (tailTarget - tail) * (1 - Math.exp(-elapsed * 13));

      try {
        model.draw({
          breath: reducedMotion.matches ? 0.5 : (Math.sin(time * (asleep ? 1 : 1.37)) + 1) / 2,
          headX: look.x,
          headY: look.y,
          eyeX: gaze.x,
          eyeY: gaze.y,
          tilt: reducedMotion.matches ? 0 : look.x * 0.32 + bodyShift * 0.3 - patSide * (react * 0.8 - settle * 0.22),
          blink: Math.max(blink, eyeClosure, react * 0.87, pose.squint * motion),
          tail,
          bodyLean,
          bodyShift,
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

resizeScene();
const sceneObserver = new ResizeObserver(resizeScene);
sceneObserver.observe(scene);
window.addEventListener('resize', resizeScene);
void startModel();
