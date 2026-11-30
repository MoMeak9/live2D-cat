// Runs everything on the desk in front of the cat: the paw activities, the
// mouse, the keycaps and the paws themselves. A single animation frame loop
// advances all of them together and stops as soon as the desk is still.

import { createDeskPaws } from './desk-paws.js';
import { createKeyboardView, measureKeys } from './keyboard-view.js';
import { createMouseMotion } from './mouse-motion.js';
import {
  createInputTyping, restPose, stretchDuration, stretchPose, typingDuration, typingPose,
} from './paw-motion.js';

const sceneWidth = 340;
const stretchVariants = ['left', 'right', 'pair'];
// How far the cat slides along its seat toward the keyboard, in scene units.
const seatReach = { x: 16, y: 3.8 };
// Visible travel of the primary mouse button, in CSS pixels.
const buttonTravel = 1.2;

function deskEdgeY(desk, x) {
  const { backLeft, backRight } = desk;
  return backLeft.y + (backRight.y - backLeft.y) * (x - backLeft.x) / (backRight.x - backLeft.x);
}

function offset(point, x, y) {
  return { x: point.x + x, y: point.y + y };
}

// Pose sides use screen coordinates. The cat's own right paw holds the mouse.
function mousePawPlanted(pose) {
  return !pose.left.travel && !pose.left.lift;
}

// The key under a paw: it switches halfway through a hop.
function keyUnder(paw) {
  return paw.hop < 0.5 ? paw.from : paw.to;
}

export function createDeskScene({ scene, pet, keyboard, keyCanvas, keyArt, mouse, paws, reducedMotion, onStart, onEnd }) {
  const mouseMotion = createMouseMotion();
  const seat = { value: 0, x: 0, y: 0 };
  const mouseOffset = { x: 0, y: 0 };
  let geometry;
  let pose = restPose;
  let activity;
  let queued;
  let typingVariant = 0;
  let stretchIndex = 0;
  let frame = 0;
  let lastFrame = 0;
  let renderPaws;
  let keys;
  let keyboardDip = 0;
  const mouseStyle = {};

  try {
    renderPaws = createDeskPaws(paws);
  } catch (error) {
    console.warn('The foreground paws could not render.', error);
  }

  function setupKeyboard() {
    try {
      keys = createKeyboardView(keyboard, keyCanvas, keyArt);
      if (geometry) resize();
    } catch (error) {
      keys = undefined;
      console.warn('Using the painted keyboard without moving keys.', error);
    }
  }
  if (keyArt.complete && keyArt.naturalWidth) setupKeyboard();
  else keyArt.addEventListener('load', setupKeyboard, { once: true });

  // Moving to a display with another pixel density redraws the keys sharply.
  function watchPixelRatio() {
    matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`).addEventListener('change', () => {
      resize();
      watchPixelRatio();
    }, { once: true });
  }
  watchPixelRatio();

  function scenePoint(element) {
    const origin = scene.getBoundingClientRect();
    const { left, top, width, height } = element.getBoundingClientRect();
    return { x: left - origin.left + width / 2, y: top - origin.top + height / 2 };
  }

  function point(selector) {
    return scenePoint(scene.querySelector(selector));
  }

  function resize() {
    const width = scene.clientWidth;
    const height = scene.clientHeight;
    if (!width || !height) return;
    const backLeft = point('#desk-back-left');
    const backRight = point('#desk-back-right');
    const desk = { backLeft, backRight };
    const leftPawX = width * 0.398;
    const rightPawX = width * 0.591;
    desk.leftPawRoot = { x: leftPawX, y: deskEdgeY(desk, leftPawX) };
    desk.rightPawRoot = { x: rightPawX, y: deskEdgeY(desk, rightPawX) };
    const padCenter = point('#mouse-pad-center');
    keys?.resize();
    geometry = {
      width,
      height,
      unit: width / sceneWidth,
      desk,
      keyPoints: measureKeys(keyboard),
      // The contact marker moves with the mouse, so measure its home position
      // by removing the offset that is currently applied.
      mouseHome: offset(point('#mouse-contact'), -mouseOffset.x, -mouseOffset.y - mouseMotion.pressure * buttonTravel),
      mouseTravel: {
        horizontal: offset(point('#mouse-pad-right'), -padCenter.x, -padCenter.y),
        vertical: offset(point('#mouse-pad-near'), -padCenter.x, -padCenter.y),
      },
    };
    if (render(performance.now())) wake();
  }

  function wake() {
    if (frame || !geometry) return;
    lastFrame = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function setActivity(next) {
    activity = next;
    if (next) pet.dataset.activity = next.kind;
    else delete pet.dataset.activity;
  }

  function stop(finished = false) {
    if (!activity) return;
    const { kind, automatic } = activity;
    setActivity(undefined);
    pose = restPose;
    onEnd?.(kind, automatic, finished);
    wake();
  }

  function start(kind, automatic = false) {
    if (!automatic && activity?.kind === 'input') stop();
    if (activity) {
      if (activity.kind !== kind && !automatic) queued = kind;
      return;
    }
    const typing = kind === 'typing';
    const variant = typing ? typingVariant++ : stretchVariants[stretchIndex++ % stretchVariants.length];
    setActivity({ kind, start: performance.now(), variant, automatic });
    onStart?.(kind, automatic);
    wake();
  }

  function stopAutomaticStretch() {
    if (activity?.kind === 'stretch' && activity.automatic) stop();
  }

  function advanceActivity(now) {
    if (!activity) return;
    const time = now - activity.start;
    let next;
    if (activity.kind === 'input') next = activity.motion.poseAt(now);
    else if (activity.kind === 'typing') next = time < typingDuration ? typingPose(time, activity.variant) : null;
    else next = time < stretchDuration ? stretchPose(time, activity.variant) : null;
    if (next) {
      pose = next;
      return;
    }
    stop(true);
    const kind = queued;
    queued = undefined;
    if (kind) {
      start(kind);
      advanceActivity(now);
    }
  }

  function updateSeat(elapsed) {
    // A single right-hand tap needs little movement. Shift across the seat as
    // the left shoulder joins it, keeping both targets underneath the chest.
    const reach = pose.left.travel * 0.80 + pose.right.travel * 0.20;
    const target = reach * (reducedMotion.matches ? 0.25 : 1);
    seat.value += (target - seat.value) * (1 - Math.exp(-elapsed / 78));
    if (Math.abs(target - seat.value) < 0.001) seat.value = target;
    const x = seat.value * seatReach.x * geometry.unit;
    const y = seat.value * seatReach.y * geometry.unit;
    if (x !== seat.x || y !== seat.y) {
      seat.x = x;
      seat.y = y;
      pet.style.setProperty('--work-x', `${x.toFixed(2)}px`);
      pet.style.setProperty('--work-y', `${y.toFixed(2)}px`);
    }
    return seat.value !== target;
  }

  function writeStyle(element, cache, name, value) {
    if (cache[name] === value) return;
    cache[name] = value;
    element.style.setProperty(name, value);
  }

  // Mouse offset, swivel and button state. Returns the paw contact point.
  function renderMouse() {
    const { horizontal, vertical } = geometry.mouseTravel;
    const { position, velocity, pressure } = mouseMotion;
    mouseOffset.x = Math.round((horizontal.x * position.x + vertical.x * position.y) * 100) / 100;
    mouseOffset.y = Math.round((horizontal.y * position.x + vertical.y * position.y) * 100) / 100;
    const contact = offset(geometry.mouseHome, mouseOffset.x, mouseOffset.y + pressure * buttonTravel);
    // The mouse turns with the forearm that holds it, and leans a little into
    // quick moves. The paw applies the same angles, so the grip stays put.
    // Measure from the resting shoulder so the seat shift does not turn a
    // mouse that nobody is holding.
    const { leftPawRoot } = geometry.desk;
    const forearm = (from) => Math.atan2(leftPawRoot.x - from.x, Math.max(geometry.unit, from.y - leftPawRoot.y));
    const lean = reducedMotion.matches ? 0 : Math.max(-0.06, Math.min(0.06, -velocity.x * 0.012));
    const turn = 0.46 * (forearm(contact) - forearm(geometry.mouseHome)) + lean;
    writeStyle(mouse, mouseStyle, '--mouse-x', `${mouseOffset.x}px`);
    writeStyle(mouse, mouseStyle, '--mouse-y', `${mouseOffset.y}px`);
    writeStyle(mouse, mouseStyle, '--mouse-turn', `${(turn * 180 / Math.PI).toFixed(2)}deg`);
    writeStyle(mouse, mouseStyle, '--button-dip', `${(pressure * buttonTravel).toFixed(2)}px`);
    writeStyle(mouse, mouseStyle, '--primary-pressure', pressure.toFixed(3));
    return { contact, pressure, lean };
  }

  function renderKeys() {
    const depths = new Map();
    let total = 0;
    for (const paw of [pose.left, pose.right]) {
      if (!paw.press) continue;
      const id = keyUnder(paw);
      depths.set(id, Math.max(depths.get(id) ?? 0, paw.press));
      total += paw.press;
    }
    keys?.setDepths(depths);
    keys?.render();
    // Firm strikes rock the whole keyboard by a fraction of a pixel.
    const dip = Math.round(Math.min(1, total) * 0.4 * geometry.unit * 100) / 100;
    if (dip !== keyboardDip) {
      keyboardDip = dip;
      keyboard.style.setProperty('--keyboard-dip', `${dip}px`);
    }
    return depths.size > 0;
  }

  function render(now, elapsed = 0) {
    if (!geometry) return false;
    advanceActivity(now);
    const mouseBusy = mouseMotion.update(now, elapsed, mousePawPlanted(pose), reducedMotion.matches);
    const seatBusy = updateSeat(elapsed);
    const { desk } = geometry;
    const shiftRoot = root => ({ x: root.x + seat.x, y: deskEdgeY(desk, root.x + seat.x) });
    const shifted = { ...desk, leftPawRoot: shiftRoot(desk.leftPawRoot), rightPawRoot: shiftRoot(desk.rightPawRoot) };
    const mouseState = renderMouse();
    const keysBusy = renderKeys();
    renderPaws?.({
      ...geometry,
      desk: shifted,
      keyPoint: id => geometry.keyPoints.get(id),
      mouse: mouseState,
      pose,
      reducedMotion: reducedMotion.matches,
      action: activity?.kind ?? 'rest',
    });
    return Boolean(activity) || mouseBusy || seatBusy || keysBusy;
  }

  function tick(timestamp) {
    frame = 0;
    const elapsed = Math.max(0, Math.min(90, timestamp - lastFrame));
    lastFrame = timestamp;
    // Ending an activity may already have requested the next frame.
    if (render(timestamp, elapsed) && !frame) frame = requestAnimationFrame(tick);
  }

  return {
    resize,
    start,
    stopAutomaticStretch,
    // Stops the current activity and forgets any queued one.
    cancel() {
      queued = undefined;
      stop();
    },
    get activity() {
      return activity;
    },
    get pose() {
      return pose;
    },
    get seat() {
      return seat;
    },
    // The back edge of the desk at `x`; the cat is hidden below it.
    edgeY(x) {
      return geometry ? deskEdgeY(geometry.desk, x) : Infinity;
    },
    get mouseHeld() {
      return mouseMotion.held;
    },
    // Follows the desktop pointer with the mouse (fractions of the screen).
    aim(u, v) {
      const now = performance.now();
      if (mouseMotion.aim(u, v, now)) {
        stopAutomaticStretch();
        if (activity?.kind === 'input') activity.motion.returnToMouse(now);
      }
      wake();
    },
    // A keystroke somewhere on the desktop.
    keyTap() {
      const now = performance.now();
      stopAutomaticStretch();
      if (activity && activity.kind !== 'input') return;
      if (!activity) {
        setActivity({ kind: 'input', start: now, automatic: true, motion: createInputTyping() });
        onStart?.('input', true);
      }
      activity.motion.tap(now, mouseMotion.reserved(now));
      wake();
    },
    // The primary mouse button went down or up somewhere on the desktop.
    mouseButton(down) {
      const now = performance.now();
      if (down) {
        stopAutomaticStretch();
        mouseMotion.press(now, activity?.kind === 'input' && !mousePawPlanted(pose));
        activity?.motion?.returnToMouse(now);
      } else {
        mouseMotion.release(now);
      }
      wake();
    },
    releaseMouse() {
      mouseMotion.reset();
      wake();
    },
    // Input following was switched off or restarted.
    resetInput() {
      if (activity?.kind === 'input') stop();
      mouseMotion.reset();
      wake();
    },
  };
}
