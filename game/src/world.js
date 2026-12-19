// Ridgeline Rescue — the world: terrain, rings, zones, strips, physics, scoring.
// One job: everything about the valley and how the plane moves through it.
import {
  BASE_SPEED, CRATES_PER_LOAD, DT, FUEL_DRAIN_FULL, FUEL_DRAIN_IDLE, FUEL_MAX,
  LIVES, LANDING_POINTS, MAX_BANK, MAX_PITCH_DOWN, MAX_PITCH_UP, MAX_SPEED,
  MIN_SPEED, RING_POINTS, RING_RADIUS, RING_TIME_BONUS, RING_Z, STRIP_HALF_LEN,
  STRIP_HALF_W, STRIP_Z, TIME_LIMIT, TURN_RATE, VALLEY_HALF_WIDTH, VALLEY_LENGTH,
  ZONE_POINTS, ZONE_RADIUS, ZONE_Z,
} from './config.js';
import { clamp, lerp, mulberry32, smoothstep } from './random.js';

const TAU = Math.PI * 2;

export class World {
  constructor(seed) {
    this.seed = seed >>> 0;
    this.rng = mulberry32(this.seed);
    // Seed-derived phases so every seed builds a different valley.
    this.p1 = this.rng() * TAU;
    this.p2 = this.rng() * TAU;
    this.p3 = this.rng() * TAU;
    this.p4 = this.rng() * TAU;
    this.windBase = (this.rng() * 2 - 1) * 5; // steady crosswind, m/s
    this.windDir = this.rng() < 0.5 ? 1 : -1;
    this.time = 0;
    this.build();
    this.resetRun();
  }

  // ---- terrain ------------------------------------------------------------
  floorH(z) {
    return 18 * Math.sin(z * 0.0011 + this.p1) + 9 * Math.sin(z * 0.0027 + this.p2);
  }

  ridgeH(x, z) {
    const ax = Math.abs(x);
    if (ax <= VALLEY_HALF_WIDTH) return 0;
    const t = (ax - VALLEY_HALF_WIDTH) / 160;
    return t * t * 260 * (0.75 + 0.25 * Math.sin(z * 0.0009 + this.p3));
  }

  riverX(z) {
    return 62 * Math.sin(z * 0.0016 + this.p4) + 28 * Math.sin(z * 0.0041 + this.p1);
  }

  terrainHeight(x, z) {
    let h = this.floorH(z) + this.ridgeH(x, z);
    // Dirt strips are flattened pads of valley floor.
    for (const s of this.strips) {
      const dx = Math.abs(x - s.x);
      const dz = Math.abs(z - s.z);
      if (dx < 46 && dz < 210) {
        const edge = Math.max((dx - 20) / 26, (dz - 170) / 40);
        const f = 1 - smoothstep(0, 1, edge);
        h = lerp(h, s.h, f);
      }
    }
    return h;
  }

  build() {
    this.strips = STRIP_Z.map((z, i) => ({
      index: i, x: (i % 2 === 0 ? -38 : 42) + (this.rng() * 20 - 10), z,
      h: 0, final: i === STRIP_Z.length - 1,
    }));
    for (const s of this.strips) s.h = this.floorH(s.z);
    this.zones = ZONE_Z.map((z, i) => ({
      index: i, z, x: (this.rng() * 2 - 1) * 110, supplied: false,
      h: this.floorH(z),
    }));
    this.rings = RING_Z.map((z, i) => ({
      index: i, z, x: (this.rng() * 2 - 1) * 120,
      y: 0, hit: false,
    }));
    for (const r of this.rings) r.y = this.terrainHeight(r.x, r.z) + 62 + this.rng() * 26;
    // Pine forest and rocky outcrops, kept clear of strips, zones and the river.
    this.trees = [];
    for (let i = 0; i < 520; i++) {
      const x = (this.rng() * 2 - 1) * 235;
      const z = this.rng() * VALLEY_LENGTH;
      if (Math.abs(x - this.riverX(z)) < 14) continue;
      if (this.strips.some((s) => Math.abs(x - s.x) < 34 && Math.abs(z - s.z) < 210)) continue;
      if (this.zones.some((zn) => Math.abs(x - zn.x) < 42 && Math.abs(z - zn.z) < 42)) continue;
      this.trees.push({ x, z, s: 0.7 + this.rng() * 0.9, shade: this.rng() });
    }
    this.rocks = [];
    for (let i = 0; i < 70; i++) {
      const x = (this.rng() * 2 - 1) * 260;
      const z = this.rng() * VALLEY_LENGTH;
      this.rocks.push({ x, z, s: 0.6 + this.rng() * 1.4 });
    }
  }

  resetRun() {
    const s0 = this.strips[0];
    this.plane = {
      x: s0.x, y: s0.h + 1.5, z: s0.z - 120, heading: 0,
      speed: 0, pitch: 0, bank: 0, throttle: 0, fuel: FUEL_MAX, grounded: true,
    };
    this.score = 0;
    this.crates = CRATES_PER_LOAD;
    this.droppedZone = -1; // the zone the autopilot already dropped a crate for
    this.cratesAir = [];
    this.lives = LIVES;
    this.timeLeft = TIME_LIMIT;
    this.ringsHit = 0;
    this.zonesDone = 0;
    this.lastStrip = 0;
    this.landedOnce = false;
    this.stalled = false;
    this.message = '';
    this.messageUntil = 0;
    this.events = [];
  }

  // ---- helpers ------------------------------------------------------------
  nextRing() {
    return this.rings.find((r) => !r.hit && r.z > this.plane.z - 30) || null;
  }

  nextZone() {
    return this.zones.find((zn) => !zn.supplied && zn.z > this.plane.z - 30) || null;
  }

  nextStrip() {
    return this.strips.find((s) => s.z > this.plane.z - 200) || null;
  }

  // Is (x, z) on a flattened strip pad (the same bounds a landing checks)?
  onStripPad(x, z) {
    return this.strips.some(
      (s) => Math.abs(x - s.x) < STRIP_HALF_W + 4 && Math.abs(z - s.z) < STRIP_HALF_LEN,
    );
  }

  windAt() {
    const gust = 4.5 * Math.sin(this.time * 0.45 + this.plane.z * 0.0021);
    return (this.windBase + gust) * this.windDir;
  }

  say(text) {
    this.message = text;
    this.messageUntil = this.time + 3.2;
  }

  // ---- the step -----------------------------------------------------------
  // ctrl: { throttle 0..1, pitchDeg target, bankDeg target, drop bool }.
  // Returns the events that happened this step (ring, zone, land, crash, ...).
  step(ctrl) {
    const p = this.plane;
    const evs = [];
    if (this.lives <= 0) return evs; // run already over: the loop stops stepping
    this.time += DT;
    this.timeLeft = Math.max(0, this.timeLeft - DT);

    // Throttle and attitude ease toward their targets.
    p.throttle = clamp(ctrl.throttle, 0, 1);
    const pitchTarget = clamp(ctrl.pitchDeg, MAX_PITCH_DOWN, MAX_PITCH_UP);
    const bankTarget = clamp(ctrl.bankDeg, -MAX_BANK, MAX_BANK);
    p.pitch += clamp(pitchTarget - p.pitch, -26 * DT, 26 * DT);
    p.bank += clamp(bankTarget - p.bank, -70 * DT, 70 * DT);

    // Speed chases the throttle, and the plane turns with its bank.
    // A plane on the ground with the throttle eased off, or taxiing off a
    // strip pad onto rough ground, aims at a full stop: without this it
    // would roll forever at idle speed (16 m/s) and drive off the end of
    // the strip into the valley. Take-off still needs throttle above 0.55
    // on a pad, so this never fights a take-off roll.
    const rollingStop = p.grounded && (p.throttle < 0.35 || !this.onStripPad(p.x, p.z));
    const targetSpeed = rollingStop
      ? 0
      : BASE_SPEED + p.throttle * (MAX_SPEED - BASE_SPEED);
    p.speed += (targetSpeed - p.speed) * Math.min(1, 0.55 * DT);
    if (rollingStop) {
      p.speed += (0 - p.speed) * Math.min(1, 1.4 * DT);
    }
    p.heading += ((p.bank * Math.PI) / 180) * p.speed * TURN_RATE * DT;
    p.heading = ((p.heading + Math.PI) % TAU + TAU) % TAU - Math.PI;

    // Climb, sink and stall.
    const pitchRad = (p.pitch * Math.PI) / 180;
    this.stalled = p.speed < MIN_SPEED && !p.grounded;
    let vy = p.speed * Math.sin(pitchRad);
    if (this.stalled) vy -= 7;
    if (!p.grounded) p.y += vy * DT;
    if (!p.grounded) {
      p.z += p.speed * Math.cos(p.heading) * DT;
      p.x += p.speed * Math.sin(p.heading) * DT + this.windAt() * DT;
    }

    // Fuel burns; empty tanks glide.
    if (!p.grounded) {
      p.fuel -= (FUEL_DRAIN_IDLE + p.throttle * FUEL_DRAIN_FULL) * DT;
      if (p.fuel <= 0) {
        p.fuel = 0;
        p.throttle = 0;
        if (p.speed < MIN_SPEED) this.stalled = true;
      }
    }

    // Rings: fly through the glowing hoop.
    for (const r of this.rings) {
      if (r.hit) continue;
      const dx = p.x - r.x;
      const dy = p.y - r.y;
      const dz = p.z - r.z;
      if (dx * dx + dy * dy + dz * dz < RING_RADIUS * RING_RADIUS) {
        r.hit = true;
        this.ringsHit += 1;
        this.score += RING_POINTS;
        this.timeLeft += RING_TIME_BONUS;
        this.say(`RING! +${RING_POINTS}  (+${RING_TIME_BONUS}s)`);
        evs.push({ type: 'ring', ring: r.index, score: this.score });
      }
    }

    // Drop a crate over a zone.
    if (ctrl.drop && this.crates > 0 && !p.grounded) {
      this.crates -= 1;
      this.cratesAir.push({ x: p.x, y: p.y - 2, z: p.z, vy: 0 });
      evs.push({ type: 'drop', crates: this.crates });
    }

    // Falling crates: wind drift, then a thud on the ground.
    for (const c of this.cratesAir) {
      c.vy += 13 * DT;
      c.y -= c.vy * DT;
      c.x += this.windAt() * DT;
      c.z += 2 * DT;
      const ground = this.terrainHeight(c.x, c.z);
      if (c.y <= ground + 0.5) {
        c.landed = true;
        const zone = this.zones.find((zn) => !zn.supplied && Math.abs(zn.z - c.z) < 60);
        if (zone && Math.hypot(c.x - zone.x, c.z - zone.z) < ZONE_RADIUS) {
          zone.supplied = true;
          this.zonesDone += 1;
          this.score += ZONE_POINTS;
          this.say(`SUPPLY DELIVERED! +${ZONE_POINTS}`);
          evs.push({ type: 'zone', zone: zone.index, score: this.score });
        } else {
          this.say('Crate missed the zone.');
          evs.push({ type: 'miss' });
        }
      }
    }
    this.cratesAir = this.cratesAir.filter((c) => !c.landed);

    // Ground contact: a landing on a strip, or a crash everywhere else.
    const ground = this.terrainHeight(p.x, p.z);
    const strip = this.strips.find(
      (s) => Math.abs(p.x - s.x) < STRIP_HALF_W + 4 && Math.abs(p.z - s.z) < STRIP_HALF_LEN,
    );
    if (!p.grounded && p.y <= ground + 0.6) {
      const soft = Math.abs(vy) < 4.5 && p.speed < 38 && Math.abs(p.bank) < 20 && strip;
      if (soft) {
        p.grounded = true;
        p.y = strip.h + 1.2;
        p.pitch = 0;
        p.bank = 0;
        this.lastStrip = strip.index;
        this.landedOnce = true;
        p.fuel = FUEL_MAX;
        this.crates = CRATES_PER_LOAD;
        this.score += LANDING_POINTS;
        this.say(strip.final && this.zonesDone === this.zones.length
          ? 'FINAL STRIP — RUN COMPLETE!'
          : `LANDED! Refuelled, +${LANDING_POINTS}`);
        evs.push({ type: 'land', strip: strip.index, score: this.score });
        if (strip.final && this.zonesDone === this.zones.length) {
          evs.push({ type: 'win', score: this.score });
        }
      } else {
        evs.push(...this.crash(strip ? 'Hit the strip too hard.' : 'Crashed into the terrain.'));
      }
    }

    // Take off again from a strip once the pilot throttles up and pulls back.
    if (p.grounded && p.throttle > 0.55 && ctrl.pitchDeg > 4 && p.speed > 26) {
      p.grounded = false;
      p.y = ground + 1.5;
      this.say('Airborne!');
    }
    // Rolling along the ground keeps the plane on the strip pad.
    if (p.grounded) {
      p.y = ground + 1.2;
      p.z += p.speed * DT;
      // Rough ground is not a runway: taxiing off a strip pad drags the
      // plane to a stop instead of letting it cruise through the forest
      // at full throttle. (A take-off roll stays on the pad: the plane
      // starts 120 m before the strip centre and lifts off well inside it.)
      const onPad = this.onStripPad(p.x, p.z);
      if (!onPad) p.speed += (0 - p.speed) * Math.min(1, 1.8 * DT);
    }

    // Flying past the valley's end without finishing is a missed run, not a crash.
    if (p.z > VALLEY_LENGTH + 200) {
      evs.push(...this.crash('Flew out of the valley.'));
    }
    if (this.timeLeft <= 0) {
      evs.push({ type: 'timeout', score: this.score });
    }
    this.events = evs;
    return evs;
  }

  crash(reason) {
    this.lives -= 1;
    this.say(reason);
    if (this.lives <= 0) {
      return [{ type: 'crash', reason }, { type: 'gameover', score: this.score }];
    }
    const s = this.strips[this.lastStrip];
    const p = this.plane;
    p.x = s.x;
    p.y = s.h + 1.5;
    p.z = s.z - 120;
    p.heading = 0;
    p.speed = 0;
    p.pitch = 0;
    p.bank = 0;
    p.throttle = 0;
    p.fuel = FUEL_MAX;
    p.grounded = true;
    this.crates = CRATES_PER_LOAD;
    this.cratesAir = [];
    return [{ type: 'crash', reason }, { type: 'respawn', strip: s.index, lives: this.lives }];
  }
}
