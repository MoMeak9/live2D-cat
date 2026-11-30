// Runs everything on the desk in front of the cat: the paw activities, the
// mouse, the keycaps and the paws themselves. A single animation frame loop
// advances all of them together and stops as soon as the desk is still.

import { createDeskPaws } from './desk-paws.js';
import {
  createDeskProjection, createDeskProps, createKeyboardModel, createMouseModel, createPadModel,
  keyboardBounds, keyboardKeyPoints, mouseAreaBounds, mouseContactPoint,
} from './desk-props.js';
import { createMouseMotion } from './mouse-motion.js';
import {
  createInputTyping, restPose, stretchDuration, stretchPose, typingDuration, typingPose,
} from './paw-motion.js';

const sceneWidth = 340;
const stretchVariants = ['right', 'left', 'pair'];
// How far the cat slides along its seat toward the keyboard, in cat units.
const seatReach = { x: 16, y: 3.8 };
// The cat's shoulders, as fractions of its portrait (`#pet`). The arms hang
// from here, so they follow the cat wherever pet.css places it.
const shoulders = { left: 0.40, right: 0.58, y: 0.635 };

// The props in desk centimetres (see desk-props.js). The tabletop is treated
// as 60 × 21 cm, which sets how strongly depth is foreshortened.
const deskSize = { width: 60, depth: 21 };
const keyboardPlacement = { x: 35.5, y: 6.6, yaw: 0 };
const padPlacement = { x: 12.6, y: 9.4, width: 15, depth: 12 };
const mousePlacement = { x: 13.2, y: 9.2, yaw: 0.62 };
// How far the mouse travels from the middle of its pad, in centimetres.
const mouseTravel = { x: 2.5, y: 2.8 };

function deskEdgeY(desk, x) {
  const { backLeft, backRight } = desk;
  return backLeft.y + (backRight.y - backLeft.y) * (x - backLeft.x) / (backRight.x - backLeft.x);
}

// Pose sides use screen coordinates. The cat's own right paw holds the mouse.
function mousePawPlanted(pose) {
  return !pose.left.travel && !pose.left.lift;
}

// The key under a paw: it switches halfway through a hop.
function keyUnder(paw) {
  return paw.hop < 0.5 ? paw.from : paw.to;
}

export function createDeskScene({
  scene, pet, mouseCanvas, keyboardCanvas, paws, pawColors, reducedMotion, onStart, onEnd,
}) {
  const mouseMotion = createMouseMotion();
  const seat = { value: 0, x: 0, y: 0 };
  // What each layer last drew; null forces a redraw.
  const drawn = { mouse: null, keys: null, dip: 0 };
  let geometry;
  let pose = restPose;
  let activity;
  let queued;
  let typingVariant = 0;
  let stretchIndex = 0;
  let frame = 0;
  let lastFrame = 0;
  let deskPaws;
  let props;

  try {
    deskPaws = createDeskPaws(paws, pawColors);
  } catch (error) {
    console.warn('The foreground paws could not render.', error);
  }
  try {
    props = createDeskProps({ mouseCanvas, keyboardCanvas });
  } catch (error) {
    console.warn('The keyboard and mouse could not render.', error);
  }

  // Moving to a display with another pixel density redraws the props sharply.
  function watchPixelRatio() {
    matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`).addEventListener('change', () => {
      resize();
      watchPixelRatio();
    }, { once: true });
  }
  watchPixelRatio();

  function point(selector) {
    const origin = scene.getBoundingClientRect();
    const { left, top, width, height } = scene.querySelector(selector).getBoundingClientRect();
    return { x: left - origin.left + width / 2, y: top - origin.top + height / 2 };
  }

  function resize() {
    const width = scene.clientWidth;
    const height = scene.clientHeight;
    if (!width || !height) return;
    const desk = { backLeft: point('#desk-back-left'), backRight: point('#desk-back-right') };
    const catScale = parseFloat(getComputedStyle(scene).getPropertyValue('--cat-scale')) || 1;
    // Measure the portrait's layout box; the seat shift is a separate offset.
    const portrait = {
      left: pet.offsetLeft, top: pet.offsetTop, width: pet.offsetWidth, height: pet.offsetHeight,
    };
    const shoulder = fraction => ({
      x: portrait.left + portrait.width * fraction,
      y: portrait.top + portrait.height * shoulders.y,
    });
    desk.leftShoulder = shoulder(shoulders.left);
    desk.rightShoulder = shoulder(shoulders.right);
    const projection = createDeskProjection(
      ['#desk-top-left', '#desk-top-right', '#desk-front-right', '#desk-front-left'].map(point), deskSize);
    const keyboard = createKeyboardModel(keyboardPlacement);
    const pad = createPadModel(padPlacement);
    const homeMouse = createMouseModel(mousePlacement);
    const unit = width / sceneWidth;
    geometry = {
      width,
      height,
      unit,
      catScale,
      // The stage can sit higher than the window (pet.css); pointer
      // coordinates are converted with this offset.
      top: scene.getBoundingClientRect().top,
      desk,
      projection,
      keyboard,
      pad,
      keyboardArea: keyboardBounds(projection, keyboard, unit),
      mouseArea: mouseAreaBounds(projection, pad, unit),
      keyPoints: keyboardKeyPoints(projection, keyboard),
      mouseCenter: projection.project(homeMouse.x, homeMouse.y),
    };
    drawn.mouse = null;
    drawn.keys = null;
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
    const catUnit = geometry.unit * geometry.catScale;
    const x = seat.value * seatReach.x * catUnit;
    const y = seat.value * seatReach.y * catUnit;
    if (x !== seat.x || y !== seat.y) {
      seat.x = x;
      seat.y = y;
      pet.style.setProperty('--work-x', `${x.toFixed(2)}px`);
      pet.style.setProperty('--work-y', `${y.toFixed(2)}px`);
    }
    return seat.value !== target;
  }

  // Places and draws the mouse. Returns what the paw needs to hold it.
  function renderMouse() {
    const { projection, desk, unit } = geometry;
    const { position, velocity, pressure } = mouseMotion;
    const x = mousePlacement.x + position.x * mouseTravel.x;
    const y = mousePlacement.y + position.y * mouseTravel.y;
    // The mouse turns with the forearm that holds it and leans a little into
    // quick moves. Measure from the resting shoulder so the seat shift does
    // not turn a mouse that nobody is holding.
    const { leftShoulder } = desk;
    const forearm = from => Math.atan2(leftShoulder.x - from.x, Math.max(unit, from.y - leftShoulder.y));
    const lean = reducedMotion.matches ? 0 : Math.max(-0.06, Math.min(0.06, -velocity.x * 0.012));
    const turn = 0.46 * (forearm(projection.project(x, y)) - forearm(geometry.mouseCenter)) + lean;
    const model = createMouseModel({ x, y, yaw: mousePlacement.yaw + turn });
    const state = `${x.toFixed(2)} ${y.toFixed(2)} ${model.yaw.toFixed(3)} ${pressure.toFixed(2)}`;
    if (state !== drawn.mouse) {
      drawn.mouse = state;
      props?.drawMouse({ ...geometry, mouse: model, pressure });
    }
    return { contact: mouseContactPoint(projection, model, pressure), pressure, lean };
  }

  function renderKeys() {
    const depths = new Map();
    let total = 0;
    for (const paw of [pose.left, pose.right]) {
      if (!paw.press) continue;
      const id = keyUnder(paw);
      // A press lasts a few frames; five steps of about half a pixel each
      // look continuous and keep keyboard repaints rare.
      const depth = Math.round(paw.press * 5) / 5;
      if (depth) depths.set(id, Math.max(depths.get(id) ?? 0, depth));
      total += paw.press;
    }
    const state = [...depths].sort().join(' ');
    if (state !== drawn.keys) {
      drawn.keys = state;
      props?.drawKeyboard({ ...geometry, depths });
    }
    // Firm strikes rock the whole keyboard by a fraction of a pixel.
    const dip = Math.round(Math.min(1, total) * 0.4 * geometry.unit * 100) / 100;
    if (dip !== drawn.dip) {
      drawn.dip = dip;
      keyboardCanvas.style.translate = dip ? `0 ${dip}px` : '';
    }
    return depths.size > 0;
  }

  function render(now, elapsed = 0) {
    if (!geometry) return false;
    advanceActivity(now);
    const mouseBusy = mouseMotion.update(now, elapsed, mousePawPlanted(pose), reducedMotion.matches);
    const seatBusy = updateSeat(elapsed);
    const { desk } = geometry;
    // The shoulders slide with the cat along its seat.
    const shift = ({ x, y }) => ({ x: x + seat.x, y: y + seat.y });
    const shifted = { ...desk, leftShoulder: shift(desk.leftShoulder), rightShoulder: shift(desk.rightShoulder) };
    const mouseState = renderMouse();
    const keysBusy = renderKeys();
    const pawsBusy = deskPaws?.draw({
      ...geometry,
      elapsed,
      pawScale: geometry.catScale,
      desk: shifted,
      keyPoint: id => geometry.keyPoints.get(id),
      mouse: mouseState,
      pose,
      reducedMotion: reducedMotion.matches,
      action: activity?.kind ?? 'rest',
    });
    return Boolean(activity) || mouseBusy || seatBusy || keysBusy || Boolean(pawsBusy);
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
    // Repaints the paws in another skin's colours.
    setPawColors(colors) {
      deskPaws?.setColors(colors);
      if (render(performance.now())) wake();
    },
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
    // The back edge of the desk at window coordinate `x`, in window
    // coordinates; the cat is hidden below it.
    edgeY(x) {
      return geometry ? deskEdgeY(geometry.desk, x) + geometry.top : Infinity;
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
