// Ridgeline Rescue — shot staging + autopilot.
// One job: given ?shot=start|play|drop|end&seed=N, play the real rules forward from a
// fresh world with a simple autopilot so the frame is what a short real game looks like.
// Same seed always gives the same frame.
import { DT } from './config.js';
import { clamp } from './random.js';

// Steer toward the next ring, then the next zone, then the next strip; keep clear of
// terrain, hold speed, and drop a crate when over a zone.
export function autoControl(world) {
  const p = world.plane;
  const ring = world.nextRing();
  const zone = world.nextZone();
  const strip = world.nextStrip();
  const terrainAhead = world.terrainHeight(p.x, p.z + 120);
  let tx = 0;
  let ty = terrainAhead + 85;
  let mode = 'fly';
  // Land mode only once airborne, only for a strip still ahead, and only
  // for a strip past the one the plane last used: from the start strip the
  // next strip is 120 m ahead, so without these gates the autopilot would
  // sit in land mode on the ground — throttle capped at 0.45, pitch at 4 —
  // and could never take off (take-off needs throttle > 0.55 and pitch >
  // 4). It would just taxi to the strip instead of flying there. Without
  // the lastStrip gate it would also try to land back on the strip it
  // just took off from the moment it got airborne.
  if (world.shotMode === 'land' && !p.grounded && strip && strip.index > world.lastStrip && strip.z - p.z > 0 && strip.z - p.z < 1500) {
    mode = 'land';
    tx = strip.x;
    // A gentle glide slope onto the strip pad.
    ty = strip.h + 1 + Math.max(0, strip.z - p.z) * 0.04;
  } else if (ring && (!zone || ring.z <= zone.z) && ring.z - p.z < 1300) {
    // Chase whichever objective comes first along the valley: ring or zone.
    tx = ring.x;
    ty = ring.y;
  } else if (zone && zone.z - p.z < 1600) {
    // Aim upwind of the zone: the crate drifts while it falls, so the plane
    // must be upwind of the target when it lets go.
    const agl = Math.max(10, p.y - world.terrainHeight(p.x, p.z));
    const fallTime = Math.sqrt((2 * agl) / 13);
    tx = zone.x - world.windAt() * fallTime;
    // A low drop run: the zone stays in frame while the crate falls.
    ty = world.terrainHeight(zone.x, zone.z) + 42;
  } else if (strip) {
    tx = strip.x;
    ty = world.terrainHeight(strip.x, strip.z) + 85;
  }
  // Never fly into a ridge: stay above the terrain ahead — except on final
  // approach, when the strip pad itself is the target.
  if (mode !== 'land') ty = Math.max(ty, terrainAhead + 45);
  const dx = tx - p.x;
  // Wind-compensated heading: aim for a lateral speed that closes the gap,
  // minus the crosswind's push, so the plane crabs into the wind instead of
  // drifting downwind of every target.
  const wind = world.windAt();
  const vxDes = clamp(dx * 0.3, -14, 14);
  const desiredHeading = Math.asin(clamp((vxDes - wind) / Math.max(p.speed, 10), -0.6, 0.6));
  const headingErr = desiredHeading - p.heading;
  let bank = clamp(headingErr * 120, -32, 32);
  // In landing mode, line up on the strip centre and slow down.
  let throttle = 0.72;
  let pitch = clamp((ty - p.y) * 0.22, -8, 12);
  if (mode === 'land') {
    // Line up hard and early: the strip is only 26 m wide and the wind pushes.
    // A PD loop on lateral position: the heading loop is sluggish (the plane
    // turns at ~7°/s), so commanding lateral speed from position error alone
    // makes the plane hunt across the centreline in a ±12 m limit cycle and
    // it can touch down 20 m off-centre, off the strip. Subtracting a share
    // of the lateral speed the plane already has damps the swing out.
    const vxGround = p.speed * Math.sin(p.heading) + wind;
    const vxLand = clamp(dx * 0.5 - vxGround * 0.55, -10, 10);
    const headLand = Math.asin(clamp((vxLand - wind) / Math.max(p.speed, 10), -0.5, 0.5));
    bank = clamp((headLand - p.heading) * 120, -30, 30);
    throttle = p.speed > 30 ? 0.22 : 0.45;
    // Flare onto the pad once close — aim just BELOW the pad, not at it:
    // a proportional controller aiming at the ground itself shallows to a
    // zero sink rate before the touchdown line and the plane skims over
    // the whole strip without ever touching down. Aiming 2 m under it
    // keeps a gentle sink rate through the line, and the error — and the
    // sink rate with it — has shrunk to ~1 m/s by touchdown, so the
    // landing still counts as soft. The glide slope guides the approach
    // from farther out, with a firmer gain so the plane actually tracks it.
    const distToStrip = strip.z - p.z;
    if (distToStrip < 250) ty = strip.h - 2;
    // In the flare, level the wings: a touchdown is only a landing when the
    // plane is near level, so the bank authority shrinks right at the pad —
    // but not to 12°: with the heading already pointing off-centre when the
    // flare starts, 12° turns too slowly (~3°/s) to stop a lateral drift
    // before touchdown. 18° still lands soft (the limit is 20°) and turns
    // fast enough to hold the centreline.
    const bankCap = distToStrip < 250 ? 18 : 30;
    bank = clamp(bank, -bankCap, bankCap);
    pitch = clamp((ty - p.y) * (distToStrip < 250 ? 0.8 : 0.35), -9, 4);
  }
  let drop = false;
  // One crate per zone: autoControl returns a level, not an edge — without
  // this the plane would drop a crate on EVERY step inside the drop window
  // (both crates aboard, one step apart) instead of one.
  if (zone && world.crates > 0 && world.droppedZone !== zone.index && p.z - zone.z > -12 && p.z - zone.z < 4) {
    // Lead the drop upwind: the crate drifts while it falls.
    const agl = Math.max(10, p.y - world.terrainHeight(p.x, p.z));
    const fallTime = Math.sqrt((2 * agl) / 13);
    const predX = p.x + wind * fallTime;
    if (Math.abs(predX - zone.x) < 14) {
      world.droppedZone = zone.index;
      drop = true;
    }
  }
  return { throttle, pitchDeg: pitch, bankDeg: bank, drop };
}

function stepAuto(world, n) {
  for (let i = 0; i < n; i++) {
    world.step(autoControl(world), DT);
    if (world.lives <= 0 || world.timeLeft <= 0) break;
  }
}

// Stage one shot on a fresh world. Returns the game state the frame should show.
export function stageShot(world, shot) {
  if (shot === 'start') {
    return 'title';
  }
  if (shot === 'play') {
    stepAuto(world, 60 * 13);
    return 'play';
  }
  if (shot === 'drop') {
    // Fly until the autopilot drops a crate, then let it fall a little.
    for (let i = 0; i < 60 * 120; i++) {
      const before = world.crates;
      world.step(autoControl(world), DT);
      if (world.crates < before) {
        stepAuto(world, 30);
        break;
      }
      if (world.lives <= 0) break;
    }
    return 'play';
  }
  if (shot === 'end') {
    // Fly toward the first strip and land on it.
    world.shotMode = 'land';
    for (let i = 0; i < 60 * 260; i++) {
      world.step(autoControl(world), DT);
      if (world.plane.grounded && world.landedOnce) break;
      if (world.lives <= 0) break;
    }
    if (world.plane.grounded && world.landedOnce) return 'play';
    return world.lives <= 0 ? 'over' : 'play';
  }
  return 'title';
}
