// Ridgeline Rescue — the renderer: dawn valley chase view, HUD and screens.
// One job: turn a World into pixels on a 1280x720 canvas. No assets, all procedural.
import { PALETTE, RING_RADIUS, STRIP_HALF_LEN, STRIP_HALF_W, VIEW_H, VIEW_W, ZONE_RADIUS } from './config.js';

const TAU = Math.PI * 2;
const CX = VIEW_W / 2;
// The chase camera sits this far behind the plane, so the strip under it, a
// zone it just passed and crates it just dropped stay in frame.
const CAM_BACK = 55;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawScene(ctx, world, ui) {
  const p = world.plane;
  const horizon = 296 + p.pitch * 5;
  drawSky(ctx, world, horizon);
  ctx.save();
  // The world rolls gently with the bank; the HUD never does.
  ctx.translate(CX, 430);
  ctx.rotate((-p.bank * 0.35 * Math.PI) / 180);
  ctx.translate(-CX, -430);
  drawRidges(ctx, world, horizon);
  drawGround(ctx, world, horizon);
  drawRiver(ctx, world, horizon);
  drawStrips(ctx, world, horizon);
  drawZones(ctx, world, horizon);
  drawTreesAndRocks(ctx, world, horizon);
  drawRings(ctx, world, horizon);
  drawCrates(ctx, world, horizon);
  drawPlaneShadow(ctx, world, horizon);
  ctx.restore();
  drawPlane(ctx, world);
  drawHud(ctx, world, ui);
  if (ui.state === 'title') drawTitle(ctx, world, ui);
  else if (ui.state === 'pause') drawCenterCard(ctx, 'PAUSED', 'P — resume   ·   R — restart   ·   M — mute');
  else if (ui.state === 'over') drawEndCard(ctx, world, ui, 'OUT OF LIVES', 'The valley keeps its secrets… for now.');
  else if (ui.state === 'complete') drawEndCard(ctx, world, ui, 'RUN COMPLETE!', 'Every zone supplied. The valley eats tonight.');
}

// Project a world point into screen space. Null when behind the camera.
function project(world, horizon, x, y, z) {
  const p = world.plane;
  const dz = z - (p.z - CAM_BACK);
  if (dz < 8) return null;
  const scale = 950 / (dz + 70);
  return {
    x: CX + (x - p.x) * scale,
    y: horizon - (y - p.y) * scale,
    s: scale,
    dz,
  };
}

// Like project, but a point at or behind the camera clamps to the near plane
// instead of vanishing: the near edge of a strip, a zone the plane is over,
// or a crate just dropped then fills the bottom of the frame, as it should.
function projectClamped(world, horizon, x, y, z) {
  const p = world.plane;
  const dz = Math.max(12, z - (p.z - CAM_BACK));
  const scale = 950 / (dz + 70);
  return {
    x: CX + (x - p.x) * scale,
    y: horizon - (y - p.y) * scale,
    s: scale,
    dz,
  };
}

function drawSky(ctx, world, horizon) {
  const g = ctx.createLinearGradient(0, 0, 0, horizon + 40);
  g.addColorStop(0, PALETTE.skyTop);
  g.addColorStop(0.55, PALETTE.skyMid);
  g.addColorStop(1, PALETTE.skyLow);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, horizon + 40);
  // Low dawn sun with a warm glow.
  const sunX = 980;
  const sunY = horizon - 92;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 150);
  glow.addColorStop(0, 'rgba(255, 217, 138, 0.9)');
  glow.addColorStop(0.35, 'rgba(255, 170, 90, 0.35)');
  glow.addColorStop(1, 'rgba(255, 170, 90, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 150, sunY - 150, 300, 300);
  ctx.fillStyle = PALETTE.sun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 30, 0, TAU);
  ctx.fill();
  // Thin dawn clouds drifting with the seed.
  ctx.fillStyle = 'rgba(245, 220, 200, 0.28)';
  for (let i = 0; i < 5; i++) {
    const cx = ((i * 271 + world.seed % 300) % 1400) - 60;
    const cy = 60 + i * 34;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 120 + i * 12, 9, 0, 0, TAU);
    ctx.fill();
  }
}

function drawRidges(ctx, world, horizon) {
  const layers = [
    { col: PALETTE.ridgeFar, base: 26, amp: 46, par: 0.012, snow: true },
    { col: PALETTE.ridgeMid, base: 12, amp: 34, par: 0.03, snow: false },
    { col: PALETTE.ridgeNear, base: 2, amp: 22, par: 0.055, snow: false },
  ];
  layers.forEach((L, li) => {
    const off = world.plane.z * L.par;
    ctx.fillStyle = L.col;
    ctx.beginPath();
    ctx.moveTo(-4, horizon + 4);
    for (let x = -4; x <= VIEW_W + 4; x += 16) {
      const t = (x + off) * 0.004 + li * 1.7 + world.p1;
      const y = horizon - L.base - Math.abs(Math.sin(t * 1.3)) * L.amp
        - Math.abs(Math.sin(t * 3.1 + 2)) * L.amp * 0.35;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(VIEW_W + 4, horizon + 4);
    ctx.closePath();
    ctx.fill();
    if (L.snow) {
      // Snowcaps on the far peaks: white triangles at fixed seeded spots.
      ctx.fillStyle = PALETTE.snow;
      for (let i = 0; i < 9; i++) {
        const sx = ((i * 173 + 60 + (world.seed % 97)) % 1300) - 10;
        const t = (sx + off) * 0.004 + li * 1.7 + world.p1;
        const sy = horizon - L.base - Math.abs(Math.sin(t * 1.3)) * L.amp
          - Math.abs(Math.sin(t * 3.1 + 2)) * L.amp * 0.35;
        ctx.beginPath();
        ctx.moveTo(sx - 13, sy + 9);
        ctx.lineTo(sx, sy - 4);
        ctx.lineTo(sx + 13, sy + 9);
        ctx.closePath();
        ctx.fill();
      }
    }
  });
}

function drawGround(ctx, world, horizon) {
  const g = ctx.createLinearGradient(0, horizon, 0, VIEW_H);
  g.addColorStop(0, PALETTE.groundFar);
  g.addColorStop(1, PALETTE.groundNear);
  ctx.fillStyle = g;
  ctx.fillRect(0, horizon, VIEW_W, VIEW_H - horizon);
  // Valley side shading: darker toward the screen edges (the ridges close in).
  const edge = ctx.createLinearGradient(0, 0, VIEW_W, 0);
  edge.addColorStop(0, 'rgba(20, 30, 16, 0.55)');
  edge.addColorStop(0.22, 'rgba(20, 30, 16, 0)');
  edge.addColorStop(0.78, 'rgba(20, 30, 16, 0)');
  edge.addColorStop(1, 'rgba(20, 30, 16, 0.55)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, horizon, VIEW_W, VIEW_H - horizon);
}

function drawRiver(ctx, world, horizon) {
  const pts = [];
  for (let dz = 30; dz <= 1300; dz += 45) {
    const z = world.plane.z + dz;
    const rx = world.riverX(z);
    const y = world.floorH(z);
    const c = project(world, horizon, rx, y + 0.5, z);
    if (c) pts.push(c);
  }
  if (pts.length < 3) return;
  ctx.strokeStyle = PALETTE.river;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < pts.length; i++) {
    ctx.lineWidth = Math.max(1.5, pts[i].s * 11);
    ctx.beginPath();
    if (i > 0) {
      ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
      ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    }
  }
  // Sunlight glint on the water.
  ctx.strokeStyle = 'rgba(255, 220, 150, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  pts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
  ctx.stroke();
}

function drawStrips(ctx, world, horizon) {
  for (const s of world.strips) {
    const dz = s.z - world.plane.z;
    if (dz < -STRIP_HALF_LEN - 40 || dz > 1600) continue;
    const corners = [
      projectClamped(world, horizon, s.x - STRIP_HALF_W, s.h, s.z - STRIP_HALF_LEN),
      projectClamped(world, horizon, s.x + STRIP_HALF_W, s.h, s.z - STRIP_HALF_LEN),
      projectClamped(world, horizon, s.x + STRIP_HALF_W, s.h, s.z + STRIP_HALF_LEN),
      projectClamped(world, horizon, s.x - STRIP_HALF_W, s.h, s.z + STRIP_HALF_LEN),
    ];
    if (corners.some((c) => c === null)) continue;
    ctx.fillStyle = PALETTE.strip;
    ctx.beginPath();
    corners.forEach((c, i) => (i === 0 ? ctx.moveTo(c.x, c.y) : ctx.lineTo(c.x, c.y)));
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = PALETTE.stripEdge;
    ctx.lineWidth = Math.max(1, corners[0].s * 1.2);
    ctx.stroke();
    // Centre dashes.
    ctx.strokeStyle = 'rgba(245, 240, 224, 0.85)';
    ctx.lineWidth = Math.max(1, corners[0].s * 0.8);
    ctx.setLineDash([8, 10]);
    const a = projectClamped(world, horizon, s.x, s.h, s.z - STRIP_HALF_LEN + 12);
    const b = projectClamped(world, horizon, s.x, s.h, s.z + STRIP_HALF_LEN - 12);
    if (a && b) {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    if (dz > 0 && dz < 900) {
      const label = projectClamped(world, horizon, s.x, s.h + 4, s.z);
      if (label) {
        ctx.fillStyle = '#fff';
        ctx.font = `bold ${Math.max(11, Math.round(label.s * 9))}px monospace`;
        ctx.textAlign = 'center';
        ctx.fillText(s.final ? 'FINAL STRIP' : `STRIP ${s.index + 1}`, label.x, label.y - 14);
      }
    }
  }
}

function drawZones(ctx, world, horizon) {
  for (const zn of world.zones) {
    const dz = zn.z - world.plane.z;
    if (dz < -80 || dz > 1600) continue;
    const c = projectClamped(world, horizon, zn.x, zn.h, zn.z);
    if (!c) continue;
    const rx = ZONE_RADIUS * c.s;
    const ry = Math.max(2, rx * 0.34);
    ctx.fillStyle = zn.supplied ? 'rgba(120, 200, 120, 0.25)' : 'rgba(255, 107, 53, 0.22)';
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, rx, ry, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = zn.supplied ? '#7fd07f' : PALETTE.zone;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, rx, ry, 0, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, rx * 0.55, ry * 0.55, 0, 0, TAU);
    ctx.stroke();
    // Smoke beacon: grey puffs rising and looping, animated by world time.
    // Their size is capped so a zone right under the camera does not fill
    // the frame with one giant puff.
    if (!zn.supplied) {
      const ss = Math.min(c.s, 2.5);
      for (let i = 0; i < 4; i++) {
        const age = ((world.time * 0.35 + i * 0.25) % 1);
        const px = c.x + Math.sin(age * 9 + zn.index) * 4;
        const py = c.y - age * 46 * ss - 6;
        const pr = (3 + age * 9) * ss;
        ctx.fillStyle = `rgba(207, 200, 189, ${0.75 - age * 0.55})`;
        ctx.beginPath();
        ctx.arc(px, py, Math.max(1.5, pr), 0, TAU);
        ctx.fill();
      }
      if (dz > 0 && dz < 900) {
        ctx.fillStyle = '#fff';
        ctx.font = `bold ${Math.max(11, Math.round(c.s * 10))}px monospace`;
        ctx.textAlign = 'center';
        ctx.fillText('DROP ZONE', c.x, c.y - ry - 52 * c.s);
      }
    }
  }
}

function drawTreesAndRocks(ctx, world, horizon) {
  const p = world.plane;
  const near = world.trees
    .filter((t) => t.z > p.z - 45 && t.z < p.z + 1150)
    .sort((a, b) => b.z - a.z);
  for (const t of near.slice(0, 150)) {
    const y = world.terrainHeight(t.x, t.z);
    const c = project(world, horizon, t.x, y, t.z);
    if (!c || c.x < -30 || c.x > VIEW_W + 30) continue;
    const h = Math.max(3, 15 * t.s * c.s);
    const w = h * 0.55;
    ctx.fillStyle = t.shade > 0.5 ? PALETTE.pineLight : PALETTE.pine;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y - h);
    ctx.lineTo(c.x - w, c.y);
    ctx.lineTo(c.x + w, c.y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(60, 40, 20, 0.9)';
    ctx.fillRect(c.x - 1, c.y - 1, 2, Math.max(2, h * 0.18));
  }
  for (const r of world.rocks) {
    if (r.z < p.z - 45 || r.z > p.z + 900) continue;
    const y = world.terrainHeight(r.x, r.z);
    const c = project(world, horizon, r.x, y, r.z);
    if (!c || c.x < -20 || c.x > VIEW_W + 20) continue;
    const s = Math.max(2, 6 * r.s * c.s);
    ctx.fillStyle = PALETTE.rock;
    ctx.beginPath();
    ctx.moveTo(c.x - s, c.y);
    ctx.lineTo(c.x - s * 0.4, c.y - s * 0.8);
    ctx.lineTo(c.x + s * 0.5, c.y - s * 0.6);
    ctx.lineTo(c.x + s, c.y);
    ctx.closePath();
    ctx.fill();
  }
}

function drawRings(ctx, world, horizon) {
  for (const r of world.rings) {
    if (r.hit) continue;
    const dz = r.z - world.plane.z;
    if (dz < -40 || dz > 1600) continue;
    const c = projectClamped(world, horizon, r.x, r.y, r.z);
    if (!c) continue;
    const rad = Math.max(4, RING_RADIUS * c.s);
    const pulse = 0.75 + 0.25 * Math.sin(world.time * 4 + r.index);
    ctx.save();
    ctx.shadowColor = PALETTE.ringGlow;
    ctx.shadowBlur = 22 * pulse;
    ctx.strokeStyle = PALETTE.ring;
    ctx.lineWidth = Math.max(2, rad * 0.14);
    ctx.beginPath();
    ctx.arc(c.x, c.y, rad, 0, TAU);
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(c.x, c.y, rad * 0.82, 0, TAU);
    ctx.stroke();
    if (dz > 0 && dz < 700) {
      ctx.fillStyle = PALETTE.ring;
      ctx.font = `bold ${Math.max(11, Math.round(c.s * 9))}px monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(`RING +100  ·  ${Math.round(dz)}m`, c.x, c.y - rad - 8);
    }
  }
}

function drawCrates(ctx, world, horizon) {
  for (const c of world.cratesAir) {
    const pt = projectClamped(world, horizon, c.x, c.y, c.z);
    if (!pt) continue;
    const s = Math.max(3, 3.2 * pt.s);
    // Little parachute canopy.
    ctx.fillStyle = 'rgba(245, 240, 224, 0.9)';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y - s * 1.6, s * 1.5, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 240, 224, 0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pt.x - s * 1.4, pt.y - s * 1.6);
    ctx.lineTo(pt.x, pt.y);
    ctx.moveTo(pt.x + s * 1.4, pt.y - s * 1.6);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    ctx.fillStyle = '#a4713a';
    ctx.fillRect(pt.x - s / 2, pt.y - s / 2, s, s);
    ctx.strokeStyle = '#5d3d1c';
    ctx.strokeRect(pt.x - s / 2, pt.y - s / 2, s, s);
  }
}

function drawPlaneShadow(ctx, world, horizon) {
  const p = world.plane;
  if (p.grounded) return;
  const ground = world.terrainHeight(p.x, p.z + 30);
  const agl = p.y - ground;
  if (agl > 160) return;
  const c = project(world, horizon, p.x, ground + 0.5, p.z + 30);
  if (!c) return;
  const r = Math.max(4, 26 * c.s * (1 - agl / 200));
  ctx.fillStyle = `rgba(10, 12, 8, ${0.35 * (1 - agl / 200)})`;
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, r, r * 0.3, 0, 0, TAU);
  ctx.fill();
}

function drawPlane(ctx, world) {
  const p = world.plane;
  const px = CX;
  const py = 468 + Math.sin(world.time * 1.4) * (p.grounded ? 0 : 1.5);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate((p.bank * 0.55 * Math.PI) / 180);
  ctx.scale(1, 1 - Math.abs(p.pitch) * 0.008);
  // Tail.
  ctx.fillStyle = PALETTE.planeRed;
  ctx.beginPath();
  ctx.moveTo(-52, 2);
  ctx.lineTo(-72, -16);
  ctx.lineTo(-64, -2);
  ctx.lineTo(-72, 8);
  ctx.lineTo(-52, 8);
  ctx.closePath();
  ctx.fill();
  // Main wings.
  ctx.fillStyle = PALETTE.planeWhite;
  ctx.beginPath();
  ctx.moveTo(-14, -4);
  ctx.lineTo(6, -34);
  ctx.lineTo(16, -34);
  ctx.lineTo(10, -2);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-14, 6);
  ctx.lineTo(4, 34);
  ctx.lineTo(14, 34);
  ctx.lineTo(8, 4);
  ctx.closePath();
  ctx.fill();
  // Fuselage.
  ctx.fillStyle = PALETTE.planeRed;
  ctx.beginPath();
  ctx.ellipse(-6, 0, 62, 13, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = PALETTE.planeWhite;
  ctx.beginPath();
  ctx.ellipse(-6, 0, 62, 13, 0, Math.PI * 0.92, Math.PI * 1.08);
  ctx.fill();
  // Cockpit window.
  ctx.fillStyle = '#bfe3f2';
  ctx.beginPath();
  ctx.ellipse(22, -4, 13, 7, -0.15, 0, TAU);
  ctx.fill();
  // Nose + spinning prop.
  ctx.fillStyle = PALETTE.planeDark;
  ctx.beginPath();
  ctx.arc(56, 0, 6, 0, TAU);
  ctx.fill();
  const spin = world.time * 22;
  ctx.strokeStyle = 'rgba(40, 40, 48, 0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(58, 0, 4, 26, spin % Math.PI, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = PALETTE.planeWhite;
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('RR-7', -30, 4);
  ctx.restore();
}

// ---- HUD ------------------------------------------------------------------
function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.hudBg;
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
}

function drawHud(ctx, world, ui) {
  const p = world.plane;
  const kt = Math.round(p.speed * 1.944);
  const aglFt = Math.max(0, Math.round((p.y - world.terrainHeight(p.x, p.z)) * 3.281));
  const hdg = Math.round((((p.heading * 180) / Math.PI) % 360 + 360) % 360);
  const mm = Math.floor(world.timeLeft / 60);
  const ss = String(Math.floor(world.timeLeft % 60)).padStart(2, '0');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // Top-left: flight instruments.
  panel(ctx, 14, 12, 300, 64);
  ctx.fillStyle = PALETTE.hudAccent;
  ctx.font = 'bold 13px monospace';
  ctx.fillText('SPD', 26, 32);
  ctx.fillText('ALT', 116, 32);
  ctx.fillText('HDG', 206, 32);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 22px monospace';
  ctx.fillText(`${kt}`, 26, 60);
  ctx.fillText(`${aglFt}`, 116, 60);
  ctx.fillText(`${String(hdg).padStart(3, '0')}°`, 206, 60);
  ctx.fillStyle = PALETTE.hudAccent;
  ctx.font = '11px monospace';
  ctx.fillText('kt', 66, 60);
  ctx.fillText('ft', 168, 60);

  // Top-centre: next objective.
  const zone = world.nextZone();
  const obj = zone
    ? `NEXT DROP ${Math.max(0, Math.round(zone.z - p.z))}m  ·  ${world.zonesDone}/6 ZONES`
    : world.zonesDone === world.zones.length
      ? 'ALL ZONES SUPPLIED — LAND ON THE FINAL STRIP'
      : 'LAND ON A STRIP TO REFUEL';
  panel(ctx, CX - 230, 12, 460, 34);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 15px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(obj, CX, 35);

  // Top-right: score, time, crates, lives.
  panel(ctx, VIEW_W - 314, 12, 300, 64);
  ctx.fillStyle = PALETTE.hudAccent;
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('SCORE', VIEW_W - 302, 32);
  ctx.fillText('TIME', VIEW_W - 212, 32);
  ctx.fillText('CRATES', VIEW_W - 132, 32);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 22px monospace';
  ctx.fillText(`${world.score}`, VIEW_W - 302, 60);
  ctx.fillStyle = world.timeLeft < 30 ? PALETTE.hudWarn : PALETTE.hudText;
  ctx.fillText(`${mm}:${ss}`, VIEW_W - 212, 60);
  ctx.fillStyle = PALETTE.hudText;
  ctx.fillText(`${world.crates}  ♥${world.lives}`, VIEW_W - 132, 60);

  // Bottom-left: fuel gauge.
  panel(ctx, 14, VIEW_H - 52, 250, 40);
  ctx.fillStyle = PALETTE.hudAccent;
  ctx.font = 'bold 12px monospace';
  ctx.fillText('FUEL', 26, VIEW_H - 22);
  const fw = 150;
  ctx.fillStyle = '#222a3a';
  roundRect(ctx, 84, VIEW_H - 36, fw, 14, 4);
  ctx.fill();
  ctx.fillStyle = p.fuel < 25 ? PALETTE.hudWarn : '#7fd07f';
  roundRect(ctx, 84, VIEW_H - 36, Math.max(4, (fw * p.fuel) / 100), 14, 4);
  ctx.fill();
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 12px monospace';
  ctx.fillText(`${Math.round(p.fuel)}%`, 240 - 6, VIEW_H - 22);

  // Bottom-right: wind arrow + strength.
  const wind = world.windAt();
  panel(ctx, VIEW_W - 214, VIEW_H - 52, 200, 40);
  ctx.fillStyle = PALETTE.hudAccent;
  ctx.font = 'bold 12px monospace';
  ctx.fillText('WIND', VIEW_W - 202, VIEW_H - 22);
  const wx = VIEW_W - 140;
  const wy = VIEW_H - 30;
  ctx.strokeStyle = PALETTE.hudText;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(wx - Math.sign(wind) * 22, wy);
  ctx.lineTo(wx + Math.sign(wind) * 22, wy);
  ctx.moveTo(wx + Math.sign(wind) * 22, wy);
  ctx.lineTo(wx + Math.sign(wind) * 14, wy - 6);
  ctx.moveTo(wx + Math.sign(wind) * 22, wy);
  ctx.lineTo(wx + Math.sign(wind) * 14, wy + 6);
  ctx.stroke();
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 13px monospace';
  ctx.fillText(`${Math.abs(Math.round(wind * 1.944))} kt`, VIEW_W - 96, VIEW_H - 22);

  // Centre message + warnings.
  if (world.message && world.time < world.messageUntil) {
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.font = 'bold 24px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(world.message, CX, 130);
  }
  if (world.stalled && ui.state === 'play') {
    ctx.fillStyle = Math.floor(world.time * 4) % 2 === 0 ? '#ff3b30' : '#ffd23e';
    ctx.font = 'bold 30px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('STALL! — THROTTLE UP (W)', CX, 170);
  } else if (p.fuel < 25 && !p.grounded && ui.state === 'play') {
    ctx.fillStyle = PALETTE.hudWarn;
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('LOW FUEL — LAND ON A STRIP', CX, 170);
  }
  if (ui.state === 'play') {
    ctx.fillStyle = 'rgba(245, 242, 232, 0.75)';
    ctx.font = '12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('W/S throttle · ←/→ or A/D bank · ↑/↓ pitch · SPACE drop crate · P pause · M mute', CX, VIEW_H - 10);
  }
}

// ---- screens ---------------------------------------------------------------
function dim(ctx) {
  ctx.fillStyle = 'rgba(8, 10, 22, 0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function drawTitle(ctx, world, ui) {
  dim(ctx);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudAccent;
  ctx.font = 'bold 64px monospace';
  ctx.fillText('RIDGELINE RESCUE', CX, 190);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '20px monospace';
  ctx.fillText('A STOL bush-pilot run at dawn — fly the valley, feed its villages.', CX, 228);
  ctx.font = 'bold 17px monospace';
  ctx.fillStyle = '#ffd98a';
  const lines = [
    'W / S — throttle up / down        ← → or A / D — bank & turn',
    '↑ / ↓ — climb / descend           SPACE — drop a supply crate',
    'Fly rings +100  ·  Supply a zone +250  ·  Land on a strip +150 & refuel',
    '3 lives. Mind the ridges, the stall and the crosswind.',
  ];
  lines.forEach((l, i) => ctx.fillText(l, CX, 300 + i * 30));
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 22px monospace';
  ctx.fillText(ui.best > 0 ? `BEST SCORE  ${ui.best}` : 'NO FLIGHTS LOGGED YET — MAKE THIS ONE COUNT', CX, 452);
  ctx.fillStyle = Math.floor(world.time * 2) % 2 === 0 ? PALETTE.hudAccent : PALETTE.hudText;
  ctx.font = 'bold 26px monospace';
  ctx.fillText('PRESS ENTER OR CLICK TO FLY', CX, 520);
  ctx.fillStyle = 'rgba(245, 242, 232, 0.6)';
  ctx.font = '13px monospace';
  ctx.fillText(`Seed ${world.seed}  ·  Valley ${Math.round(12500 / 1000)} km  ·  6 drop zones  ·  10 rings  ·  4 dirt strips`, CX, 566);
}

function drawCenterCard(ctx, title, sub) {
  dim(ctx);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 48px monospace';
  ctx.fillText(title, CX, 330);
  ctx.font = '18px monospace';
  ctx.fillStyle = PALETTE.hudAccent;
  ctx.fillText(sub, CX, 380);
}

function drawEndCard(ctx, world, ui, title, sub) {
  dim(ctx);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudAccent;
  ctx.font = 'bold 52px monospace';
  ctx.fillText(title, CX, 210);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '20px monospace';
  ctx.fillText(sub, CX, 250);
  ctx.font = 'bold 22px monospace';
  const rows = [
    `SCORE   ${world.score}`,
    `ZONES SUPPLIED   ${world.zonesDone} / 6`,
    `RINGS FLOWN   ${world.ringsHit} / 10`,
    `TIME LEFT   ${Math.floor(world.timeLeft / 60)}:${String(Math.floor(world.timeLeft % 60)).padStart(2, '0')}`,
    `BEST SCORE   ${Math.max(ui.best, world.score)}`,
  ];
  rows.forEach((r, i) => ctx.fillText(r, CX, 320 + i * 36));
  ctx.fillStyle = Math.floor(world.time * 2) % 2 === 0 ? PALETTE.hudAccent : PALETTE.hudText;
  ctx.font = 'bold 24px monospace';
  ctx.fillText('PRESS R TO FLY AGAIN', CX, 540);
}
