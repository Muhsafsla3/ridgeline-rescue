// Ridgeline Rescue — game loop, state machine and sound.
// One job: own the frame, the screens, and the WebAudio bleeps. The world does the flying.
import { DT, VIEW_H, VIEW_W } from './config.js';
import { parseSeed } from './random.js';
import { World } from './world.js';
import { drawScene } from './render.js';
import { Input } from './input.js';
import { autoControl, stageShot } from './shots.js';

const BEST_KEY = 'ridgeline-rescue-best';

function loadBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY) || 0) || 0;
  } catch {
    return 0;
  }
}

function saveBest(score) {
  try {
    localStorage.setItem(BEST_KEY, String(score));
  } catch {
    // Storage unavailable (private mode, file://): the run still counts.
  }
}

// Tiny WebAudio bleeps only — no audio files. Engine hum follows the throttle.
class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 60;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      this.engineOsc.connect(filter);
      filter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc.start();
    } catch {
      this.ctx = null;
    }
  }

  engine(throttle, running) {
    if (!this.ctx || !this.engineGain) return;
    const t = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(
      this.muted || !running ? 0 : 0.02 + throttle * 0.025, t, 0.1,
    );
    this.engineOsc.frequency.setTargetAtTime(52 + throttle * 95, t, 0.1);
  }

  blip(freq, dur, type, vol, slideTo) {
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      gain.gain.setValueAtTime(vol || 0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch {
      // Sound is garnish; a failure never stops the game.
    }
  }

  ring() {
    this.blip(880, 0.18, 'sine', 0.14);
    setTimeout(() => this.blip(1318, 0.28, 'sine', 0.12), 90);
  }

  thud() {
    this.blip(130, 0.22, 'sine', 0.2, 55);
  }

  land() {
    this.thud();
    setTimeout(() => this.blip(220, 0.16, 'triangle', 0.1), 120);
  }

  crash() {
    if (!this.ctx || this.muted) return;
    try {
      const len = Math.floor(this.ctx.sampleRate * 0.4);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const gain = this.ctx.createGain();
      gain.gain.value = 0.25;
      src.connect(gain);
      gain.connect(this.ctx.destination);
      src.start();
    } catch {
      // See above: sound never stops the game.
    }
  }
}

function main() {
  const canvas = document.getElementById('game');
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
  const ctx = canvas.getContext('2d');
  const params = new URLSearchParams(window.location.search);
  const seed = parseSeed(params.get('seed'));
  const world = new World(seed);
  const input = new Input();
  const sfx = new Sfx();
  input.onFirstGesture = () => sfx.ensure();
  input.attach(canvas);
  let state = 'title';
  let best = loadBest();

  const ui = () => ({ state, best, muted: sfx.muted });

  function startRun() {
    world.resetRun();
    input.throttle = 0;
    state = 'play';
  }

  function finishRun(complete) {
    state = complete ? 'complete' : 'over';
    if (world.score > best) {
      best = world.score;
      saveBest(best);
    }
  }

  function handleEvents(evs) {
    for (const ev of evs) {
      if (ev.type === 'ring') sfx.ring();
      else if (ev.type === 'zone') sfx.thud();
      else if (ev.type === 'land') sfx.land();
      else if (ev.type === 'crash') sfx.crash();
      else if (ev.type === 'win') finishRun(true);
      else if (ev.type === 'gameover' || ev.type === 'timeout') finishRun(false);
    }
  }

  // Shot staging (?shot=start|play|drop|end&seed=N): play the real rules forward
  // with the autopilot, render one frame, and stop. Screenshots take it from here.
  const shot = params.get('shot');
  if (shot) {
    state = stageShot(world, shot);
    drawScene(ctx, world, ui());
    window.__RR = { world, input, get state() { return state; } };
    return;
  }

  // Test hook: the play-test drives the real game through this handle.
  window.__RR = { world, input, sfx, get state() { return state; }, startRun };

  let last = performance.now();
  let acc = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.1) dt = 0.1;

    if (input.wasPressed('KeyM')) {
      sfx.muted = !sfx.muted;
    }
    if (state === 'title') {
      world.time += dt; // valley stays alive behind the title (smoke, sun, rings)
      if (input.wasPressed('Enter') || input.wasPressed('MouseClick')) {
        sfx.ensure();
        startRun();
      }
    } else if (state === 'play') {
      if (input.wasPressed('KeyP')) {
        state = 'pause';
      } else {
        acc += dt;
        while (acc >= DT) {
          acc -= DT;
          const evs = world.step(input.controls(DT), DT);
          handleEvents(evs);
          if (state !== 'play') break;
        }
        sfx.engine(world.plane.throttle, state === 'play');
      }
    } else if (state === 'pause') {
      sfx.engine(0, false);
      if (input.wasPressed('KeyP') || input.wasPressed('Enter')) state = 'play';
      // KeyR is handled by the shared check below (play or pause): calling
      // startRun() here too would reset the run twice on one press.
    } else if (state === 'over' || state === 'complete') {
      sfx.engine(0, false);
      world.time += dt;
      if (input.wasPressed('KeyR') || input.wasPressed('Enter')) startRun();
    }
    if (input.wasPressed('KeyR') && (state === 'play' || state === 'pause')) startRun();
    drawScene(ctx, world, ui());
    input.endFrame();
  }
  requestAnimationFrame(frame);
}

main();
