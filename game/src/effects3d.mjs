// effects3d.mjs — combat VFX in Three.js: a pooled particle system (one
// Points draw for every spark, ember burst and dust puff), expanding
// shockwave rings, jagged lightning bolts and screen shake. Effects never
// hide the fighters: bursts are small, fast and additive.
import * as THREE from 'three';

const MAX_PARTICLES = 700;

export class FX3D {
  constructor(scene) {
    this.scene = scene;
    this.pos = new Float32Array(MAX_PARTICLES * 3);
    this.col = new Float32Array(MAX_PARTICLES * 3);
    this.vel = new Float32Array(MAX_PARTICLES * 3);
    this.life = new Float32Array(MAX_PARTICLES);
    this.maxLife = new Float32Array(MAX_PARTICLES);
    this.baseCol = new Float32Array(MAX_PARTICLES * 3);
    this.head = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    // H2: soft radial dot texture — sparks render as glowing orbs, not
    // flat squares (square particles read as confetti/dust).
    const dc = document.createElement('canvas'); dc.width = dc.height = 64;
    const dg = dc.getContext('2d');
    const dgrad = dg.createRadialGradient(32, 32, 1, 32, 32, 32);
    dgrad.addColorStop(0, 'rgba(255,255,255,1)');
    dgrad.addColorStop(0.4, 'rgba(255,255,255,0.8)');
    dgrad.addColorStop(1, 'rgba(255,255,255,0)');
    dg.fillStyle = dgrad; dg.fillRect(0, 0, 64, 64);
    this._dotTex = new THREE.CanvasTexture(dc);
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 0.42, map: this._dotTex, vertexColors: true, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.points.frustumCulled = false;
    scene.add(this.points);

    // shockwave rings (pooled)
    this.rings = [];
    for (let i = 0; i < 6; i++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.22, 0.70, 32),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.visible = false;
      scene.add(ring);
      this.rings.push({ mesh: ring, t: 0, dur: 500, maxR: 2, color: new THREE.Color(0xffffff) });
    }
    // lightning bolts (pooled lines)
    this.bolts = [];
    for (let i = 0; i < 4; i++) {
      const geoB = new THREE.BufferGeometry();
      geoB.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12 * 3), 3));
      const line = new THREE.Line(geoB, new THREE.LineBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      line.visible = false;
      line.frustumCulled = false;
      scene.add(line);
      this.bolts.push({ line, t: 0, dur: 260 });
    }
    // projectile meshes (pooled glowing orbs)
    this.projectiles = [];
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      const core = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 12, 10),
        new THREE.MeshBasicMaterial({ color: 0xffffff }),
      );
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({
        color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false,
        blending: THREE.AdditiveBlending,
      }));
      halo.scale.set(1.4, 1.4, 1);
      g.add(core); g.add(halo);
      g.visible = false;
      scene.add(g);
      this.projectiles.push({ group: g, core, halo, active: false, spin: 0 });
    }
    // Thor sky-strike telegraph ring (pooled, one at a time)
    this.warnRing = new THREE.Mesh(
      new THREE.RingGeometry(0.6, 0.8, 32),
      new THREE.MeshBasicMaterial({ color: 0xff4040, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.warnRing.rotation.x = -Math.PI / 2;
    this.warnRing.position.y = 0.03;
    this.warnRing.visible = false;
    scene.add(this.warnRing);

    this.shakeMag = 0;
    this._color = new THREE.Color();
    // H2 speed lines: short radial streaks from the impact point (pooled)
    this.speedLines = [];
    for (let i = 0; i < 12; i++) {
      const geoL = new THREE.BufferGeometry();
      geoL.setAttribute('position', new THREE.BufferAttribute(new Float32Array(2 * 3), 3));
      const line = new THREE.Line(geoL, new THREE.LineBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      line.visible = false;
      line.frustumCulled = false;
      scene.add(line);
      this.speedLines.push({ line, t: 0, dur: 500 });
    }
    // impact flash sprites (pooled): a bright radial pop exactly at the
    // point of contact, so a hit reads as an explosion, not confetti
    const fc = document.createElement('canvas'); fc.width = fc.height = 128;
    const fg = fc.getContext('2d');
    const fgrad = fg.createRadialGradient(64, 64, 2, 64, 64, 64);
    fgrad.addColorStop(0, 'rgba(255,255,255,1)');
    fgrad.addColorStop(0.35, 'rgba(255,255,255,0.7)');
    fgrad.addColorStop(1, 'rgba(255,255,255,0)');
    fg.fillStyle = fgrad; fg.fillRect(0, 0, 128, 128);
    this._flashTex = new THREE.CanvasTexture(fc);
    this.flashes = [];
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this._flashTex, color: 0xffffff, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      s.visible = false;
      scene.add(s);
      this.flashes.push({ sprite: s, t: 0, dur: 260 });
    }
    // r4: SHARP radial spark burst (pooled sprites). The old impact read
    // as a soft glow because everything at the contact point was a radial
    // gradient; this texture is hard tapered spikes on fixed deterministic
    // angles — a collision, not a light. Used by the cover staging hook
    // (specialFx) and ult impacts; frozen by fxFreeze like the flashes.
    const bc = document.createElement('canvas'); bc.width = bc.height = 256;
    const bg = bc.getContext('2d');
    bg.translate(128, 128);
    const spikes = 14;
    for (let i = 0; i < spikes; i++) {
      const a = (i / spikes) * Math.PI * 2 + (i % 2 ? 0.11 : -0.07);
      const len = i % 3 === 0 ? 122 : (i % 3 === 1 ? 96 : 78);
      const w = i % 3 === 0 ? 7 : 5;
      bg.save();
      bg.rotate(a);
      const grad = bg.createLinearGradient(0, 0, len, 0);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.45, 'rgba(255,240,180,0.95)');
      grad.addColorStop(1, 'rgba(255,220,120,0)');
      bg.fillStyle = grad;
      bg.beginPath();
      bg.moveTo(6, -w); bg.lineTo(len, 0); bg.lineTo(6, w); bg.closePath();
      bg.fill();
      bg.restore();
    }
    const core = bg.createRadialGradient(0, 0, 1, 0, 0, 34);
    core.addColorStop(0, 'rgba(255,255,255,1)');
    core.addColorStop(0.5, 'rgba(255,240,190,0.85)');
    core.addColorStop(1, 'rgba(255,220,120,0)');
    bg.fillStyle = core;
    bg.beginPath(); bg.arc(0, 0, 34, 0, Math.PI * 2); bg.fill();
    this._burstTex = new THREE.CanvasTexture(bc);
    this.bursts = [];
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this._burstTex, color: 0xffffff, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      s.visible = false;
      scene.add(s);
      this.bursts.push({ sprite: s, t: 0, dur: 900, base: 2.1 });
    }
    // r4: AIRBORNE shockwave rings (pooled, vertical — facing the camera).
    // Hermes r3: the flat ground ring reads as a floor decal, not a
    // shockwave at a contact point. These stand upright AT the impact.
    this.ringsAir = [];
    for (let i = 0; i < 3; i++) {
      const ringA = new THREE.Mesh(
        new THREE.RingGeometry(0.42, 0.62, 40),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
      );
      ringA.visible = false;
      scene.add(ringA);
      this.ringsAir.push({ mesh: ringA, t: 0, dur: 900, maxR: 2.2 });
    }
  }

  _spawn(x, y, z, vx, vy, vz, life, colorHex) {
    const i = this.head;
    this.head = (this.head + 1) % MAX_PARTICLES;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = life; this.maxLife[i] = life;
    this._color.set(colorHex);
    this.baseCol[i * 3] = this._color.r; this.baseCol[i * 3 + 1] = this._color.g; this.baseCol[i * 3 + 2] = this._color.b;
    // park dead particles far below the floor until spawned
    this.pos[i * 3 + 1] = y;
  }

  // A burst of sparks at world (x, y, z). speed in units/sec, life in ms.
  burst(x, y, z, colorHex, n = 18, speed = 5, life = 450, size = 1) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2;
      const up = (Math.random() - 0.25) * speed;
      const r = (0.3 + Math.random() * 0.7) * speed;
      this._spawn(
        x, y, z,
        Math.cos(a) * r, up, (Math.random() - 0.5) * r * 0.8,
        life * (0.6 + Math.random() * 0.6), colorHex,
      );
    }
  }
  // A burst biased along the attack direction (+1 / -1 on x): sparks fly
  // AWAY from the attacker through the victim, concentrated at the hit.
  burstDir(x, y, z, colorHex, n = 18, speed = 5, life = 450, dirX = 1) {
    for (let k = 0; k < n; k++) {
      const along = (0.5 + Math.random() * 1.1) * speed * dirX;
      const up = (Math.random() - 0.35) * speed * 0.9;
      const r = (Math.random() - 0.5) * speed * 0.5;
      this._spawn(
        x, y, z, along, up, r,
        life * (0.6 + Math.random() * 0.6), colorHex,
      );
    }
  }
  // H2: radial speed lines bursting out of the impact point.
  // r4: 12 lines (was 8), longer reach, 500 ms life so the streaks read
  // in a still as well as in motion.
  speedLinesAt(x, y, colorHex) {
    for (let i = 0; i < this.speedLines.length; i++) {
      const s = this.speedLines[i];
      const a = (i / this.speedLines.length) * Math.PI * 2 + (i % 2 ? 0.26 : -0.13);
      const r0 = 0.25, r1 = 1.1 + (i % 3) * 0.35;
      const arr = s.line.geometry.attributes.position.array;
      arr[0] = x + Math.cos(a) * r0; arr[1] = y + Math.sin(a) * r0; arr[2] = 0.6;
      arr[3] = x + Math.cos(a) * r1; arr[4] = y + Math.sin(a) * r1; arr[5] = 0.6;
      s.line.geometry.attributes.position.needsUpdate = true;
      s.line.material.color.set(colorHex);
      s.t = s.dur; s.line.visible = true;
    }
  }
  // r4: sharp starburst sprite at the exact impact point (see constructor).
  sparkBurst(x, y, colorHex, scale = 2.1) {
    const slot = this.bursts.find((b) => b.t <= 0) || this.bursts[0];
    slot.sprite.position.set(x, y, 0.65);
    slot.sprite.material.color.set(colorHex);
    slot.sprite.scale.set(scale, scale, 1);
    slot.sprite.material.opacity = 1;
    slot.sprite.visible = true;
    slot.base = scale;
    slot.t = slot.dur;
  }
  hitSpark(x, y, z, colorHex, big = false, dir = 1) {
    // Long lives on purpose: at low frame rates a 300 ms burst can die
    // before the next frame is even presented. ~1 s keeps the impact
    // visible in stills as well as in motion.
    this.burstDir(x, y, 0.5, 0xffffff, big ? 22 : 10, big ? 3.2 : 2.4, 700, dir);
    this.burstDir(x, y, 0.5, colorHex, big ? 30 : 16, big ? 4 : 3, 1000, dir);
    if (big) { this.ring(x, 0.06, z, colorHex, 1.6, 900); this.speedLinesAt(x, y, colorHex); }
  }
  // Bright radial pop at the exact impact point.
  impactFlash(x, y, colorHex) {
    const slot = this.flashes.find((f) => f.t <= 0) || this.flashes[0];
    slot.sprite.position.set(x, y, 0.6);
    slot.sprite.material.color.set(colorHex);
    slot.sprite.scale.set(2.4, 2.4, 1);
    slot.sprite.material.opacity = 1;
    slot.sprite.visible = true;
    slot.t = slot.dur;
  }
  dust(x, z, n = 8) {
    this.burst(x, 0.12, z, 0x9a8fa8, n, 1.6, 500);
  }
  ring(x, y, z, colorHex, maxR = 2, dur = 450) {
    const slot = this.rings.find((r) => r.t <= 0) || this.rings[0];
    slot.mesh.position.set(x, y, z);
    slot.mesh.material.color.set(colorHex);
    slot.t = dur; slot.dur = dur; slot.maxR = maxR;
    slot.mesh.visible = true;
  }
  // r4: vertical shockwave ring centred on (x, y) — an airborne ring AT
  // the contact point, not a floor decal.
  ringAir(x, y, colorHex, maxR = 2.2, dur = 900) {
    const slot = this.ringsAir.find((r) => r.t <= 0) || this.ringsAir[0];
    slot.mesh.position.set(x, y, 0.6);
    slot.mesh.material.color.set(colorHex);
    slot.t = dur; slot.dur = dur; slot.maxR = maxR;
    slot.mesh.visible = true;
  }
  // Jagged bolt from (x1,y1,z1) to (x2,y2,z2), e.g. sky -> fighter.
  bolt(x1, y1, z1, x2, y2, z2, colorHex) {
    const slot = this.bolts.find((b) => b.t <= 0) || this.bolts[0];
    const arr = slot.line.geometry.attributes.position.array;
    for (let i = 0; i < 12; i++) {
      const t = i / 11;
      const jag = i === 0 || i === 11 ? 0 : (Math.random() - 0.5) * 0.7;
      arr[i * 3] = x1 + (x2 - x1) * t + jag;
      arr[i * 3 + 1] = y1 + (y2 - y1) * t;
      arr[i * 3 + 2] = z1 + (z2 - z1) * t + (Math.random() - 0.5) * 0.3;
    }
    slot.line.geometry.attributes.position.needsUpdate = true;
    slot.line.material.color.set(colorHex);
    slot.t = slot.dur;
    slot.line.visible = true;
  }
  skyStrike(x, y, colorHex = 0xffe45e) {
    this.bolt(x + (Math.random() - 0.5), 7.5, -0.5, x, y, 0, colorHex);
    this.burst(x, y, 0.5, colorHex, 26, 3.5, 1000);
    this.ring(x, 0.06, 0, colorHex, 2.2, 900);
  }
  addShake(mag) { this.shakeMag = Math.max(this.shakeMag, mag); }
  showWarning(x) {
    this.warnRing.position.x = x;
    this.warnRing.visible = true;
  }
  hideWarning() { this.warnRing.visible = false; }
  clear() {
    this.life.fill(0);
    for (let i = 0; i < MAX_PARTICLES; i++) this.pos[i * 3 + 1] = -50;
    for (const p of this.projectiles) { p.active = false; p.group.visible = false; }
    this.hideWarning();
    this.shakeMag = 0;
  }
  projectileSlot(colorHex) {
    const slot = this.projectiles.find((p) => !p.active);
    if (!slot) return null;
    slot.active = true;
    slot.core.material.color.set(colorHex);
    slot.halo.material.color.set(colorHex);
    slot.group.visible = true;
    return slot;
  }
  releaseProjectile(slot) {
    if (slot) { slot.active = false; slot.group.visible = false; }
  }

  update(dtMs) {
    const dt = dtMs / 1000;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dtMs;
      if (this.life[i] <= 0) { this.pos[i * 3 + 1] = -50; this.col[i * 3] = this.col[i * 3 + 1] = this.col[i * 3 + 2] = 0; continue; }
      this.vel[i * 3 + 1] -= 1.2 * dt; // light gravity: sparks hang in the air
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      if (this.pos[i * 3 + 1] < 0.03) { this.pos[i * 3 + 1] = 0.03; this.vel[i * 3 + 1] *= -0.3; }
      const f = 0.3 + 0.7 * (this.life[i] / this.maxLife[i]);
      this.col[i * 3] = this.baseCol[i * 3] * f;
      this.col[i * 3 + 1] = this.baseCol[i * 3 + 1] * f;
      this.col[i * 3 + 2] = this.baseCol[i * 3 + 2] * f;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
    for (const r of this.rings) {
      if (r.t <= 0) { r.mesh.visible = false; continue; }
      r.t -= dtMs;
      const prog = 1 - Math.max(0, r.t) / r.dur;
      const s = 0.2 + prog * r.maxR;
      r.mesh.scale.set(s, s, 1);
      r.mesh.material.opacity = 0.9 * (1 - prog * 0.7);
    }
    for (const r of this.ringsAir) {
      if (r.t <= 0) { r.mesh.visible = false; continue; }
      r.t -= dtMs;
      const prog = 1 - Math.max(0, r.t) / r.dur;
      const s = 0.2 + prog * r.maxR;
      r.mesh.scale.set(s, s, 1);
      r.mesh.material.opacity = 0.95 * (1 - prog * 0.75);
    }
    for (const b of this.bolts) {
      if (b.t <= 0) { b.line.visible = false; continue; }
      b.t -= dtMs;
      b.line.material.opacity = Math.max(0, b.t / b.dur);
    }
    for (const s of this.speedLines) {
      if (s.t <= 0) { s.line.visible = false; continue; }
      s.t -= dtMs;
      s.line.material.opacity = Math.max(0, s.t / s.dur);
    }
    for (const f of this.flashes) {
      if (f.t <= 0) { f.sprite.visible = false; continue; }
      f.t -= dtMs;
      const prog = 1 - Math.max(0, f.t) / f.dur;
      const s = 2.4 * (1 - prog * 0.45);
      f.sprite.scale.set(s, s, 1);
      f.sprite.material.opacity = Math.max(0, 1 - prog);
    }
    for (const b of this.bursts) {
      if (b.t <= 0) { b.sprite.visible = false; continue; }
      b.t -= dtMs;
      const prog = 1 - Math.max(0, b.t) / b.dur;
      const s = (b.base || 2.1) * (1 + prog * 0.35);
      b.sprite.scale.set(s, s, 1);
      b.sprite.material.opacity = Math.max(0, 1 - prog * 0.8);
    }
    this.shakeMag = Math.max(0, this.shakeMag - dtMs * 0.03);
    if (this.warnRing.visible) {
      const pulse = 0.5 + 0.3 * Math.sin(performance.now() / 60);
      this.warnRing.material.opacity = pulse;
      const s = 1 + 0.08 * Math.sin(performance.now() / 90);
      this.warnRing.scale.set(s, s, 1);
    }
  }
  shakeOffset() {
    const m = this.shakeMag * this.shakeMag * 0.004;
    return {
      x: (Math.random() - 0.5) * m,
      y: (Math.random() - 0.5) * m,
    };
  }
}
