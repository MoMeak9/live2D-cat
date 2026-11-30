// The desk mouse follows the desktop pointer across its pad and shows the
// primary button going down. Positions are normalized to the pad: -1 to 1 on
// each axis, with 0 at its centre.

// After the user moves or clicks, keystrokes are left to the keyboard paw for
// this long so the mouse paw is not pulled away mid-gesture.
const reserveMs = 340;
// A click that is too short to see is held down for at least this long.
const minimumClickMs = 65;
// Smaller moves are treated as pointer jitter or window synchronization.
const intentDistance = 0.004;
// Slightly underdamped: the paw drags the mouse, and it settles with a hint
// of follow-through rather than easing in exponentially.
const stiffness = 26;
const damping = 0.86;

export function createMouseMotion() {
  const position = { x: 0, y: 0 };
  const velocity = { x: 0, y: 0 };
  const target = { x: 0, y: 0 };
  let lastIntent;
  let held = false;
  let releaseAt = 0;
  let pendingClick = false;
  let reservedUntil = 0;
  let pressure = 0;

  function step(dt) {
    for (const axis of ['x', 'y']) {
      const acceleration = stiffness * stiffness * (target[axis] - position[axis])
        - 2 * damping * stiffness * velocity[axis];
      velocity[axis] += acceleration * dt;
      position[axis] += velocity[axis] * dt;
    }
  }

  return {
    position,
    velocity,
    get pressure() {
      return pressure;
    },
    get held() {
      return held;
    },
    // Whether the user is busy with the mouse, so a keystroke should not
    // borrow the mouse paw.
    reserved(now) {
      return held || now < reservedUntil;
    },
    // Aims at a point on the desktop given as fractions of the screen.
    // Returns true when the pointer really moved.
    aim(u, v, now) {
      if (!Number.isFinite(u) || !Number.isFinite(v)) return false;
      target.x = 2 * Math.max(0, Math.min(1, u)) - 1;
      target.y = 2 * Math.max(0, Math.min(1, v)) - 1;
      // Ignore duplicate samples (including synchronization after a window
      // move). Accumulating tiny deltas still recognizes a slow, deliberate
      // movement.
      if (!lastIntent) {
        lastIntent = { ...target };
        return false;
      }
      if (Math.hypot(target.x - lastIntent.x, target.y - lastIntent.y) < intentDistance) return false;
      Object.assign(lastIntent, target);
      reservedUntil = now + reserveMs;
      return true;
    },
    // `deferred` replays the click once the paw is back on the mouse.
    press(now, deferred) {
      held = true;
      reservedUntil = now + reserveMs;
      releaseAt = now + minimumClickMs;
      pendingClick = deferred;
    },
    release(now) {
      held = false;
      reservedUntil = now + reserveMs;
    },
    reset() {
      held = false;
      pendingClick = false;
      reservedUntil = 0;
      releaseAt = 0;
      pressure = 0;
    },
    // Advances by `elapsed` milliseconds. The mouse only moves while the paw
    // grips it. Returns true while it still needs frames.
    update(now, elapsed, gripping, reducedMotion) {
      if (gripping) {
        if (reducedMotion) {
          Object.assign(position, target);
          velocity.x = velocity.y = 0;
        } else {
          let remaining = Math.min(90, elapsed) / 1000;
          while (remaining > 0) {
            const dt = Math.min(remaining, 1 / 240);
            step(dt);
            remaining -= dt;
          }
        }
        if (pendingClick) {
          releaseAt = now + minimumClickMs;
          pendingClick = false;
        }
      } else {
        velocity.x = velocity.y = 0;
      }

      const pressed = gripping && (held || now < releaseAt);
      const goal = Number(pressed);
      pressure += (goal - pressure) * (1 - Math.exp(-elapsed / (pressed ? 19 : 48)));
      if (Math.abs(pressure - goal) < 0.01) pressure = goal;

      const offTarget = Math.hypot(target.x - position.x, target.y - position.y);
      const settled = !gripping || (offTarget < intentDistance && Math.hypot(velocity.x, velocity.y) < 0.02);
      if (gripping && settled) {
        Object.assign(position, target);
        velocity.x = velocity.y = 0;
      }
      return !settled || pressure !== goal || (gripping && !held && now < releaseAt);
    },
  };
}
