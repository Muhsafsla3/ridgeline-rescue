// Ridgeline Rescue — input: keyboard first, mouse only for menus.
// One job: turn key presses and clicks into the control shape world.step wants.
import { MAX_PITCH_DOWN, MAX_PITCH_UP } from './config.js';
import { clamp } from './random.js';

export class Input {
  constructor() {
    this.down = new Set();
    this.pressed = new Set();
    this.throttle = 0;
    this.dropTaken = false;
    this.onFirstGesture = null;
  }

  attach(canvas) {
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (!e.repeat) this.pressed.add(e.code);
      this.down.add(e.code);
      if (this.onFirstGesture) this.onFirstGesture();
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.down.clear());
    canvas.addEventListener('mousedown', () => {
      this.pressed.add('MouseClick');
      if (this.onFirstGesture) this.onFirstGesture();
    });
  }

  // Edge-triggered keys, consumed once per frame by the game loop.
  wasPressed(code) {
    return this.pressed.has(code);
  }

  endFrame() {
    this.pressed.clear();
    this.dropTaken = false;
  }

  // The live control shape for world.step, from held keys.
  controls(dt) {
    if (this.down.has('KeyW')) this.throttle = clamp(this.throttle + 0.9 * dt, 0, 1);
    if (this.down.has('KeyS')) this.throttle = clamp(this.throttle - 0.9 * dt, 0, 1);
    let pitch = 0;
    if (this.down.has('ArrowUp')) pitch = MAX_PITCH_UP;
    else if (this.down.has('ArrowDown')) pitch = MAX_PITCH_DOWN;
    let bank = 0;
    if (this.down.has('ArrowLeft') || this.down.has('KeyA')) bank = -32;
    else if (this.down.has('ArrowRight') || this.down.has('KeyD')) bank = 32;
    // Space is an edge: one press drops one crate, even when the frame
    // runs several physics substeps (each substep would otherwise see the
    // same press and drop a crate of its own).
    const drop = this.wasPressed('Space') && !this.dropTaken;
    if (drop) this.dropTaken = true;
    return {
      throttle: this.throttle,
      pitchDeg: pitch,
      bankDeg: bank,
      drop,
    };
  }
}
