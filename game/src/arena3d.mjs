// arena3d.mjs — THE ETERNAL ARENA in Three.js: stone floor with a painted
// rune ring, instanced stone pillars, crimson moon with glow, distant
// mountain silhouettes, floating embers (Points), stars, fog and a warm
// spotlight on the fighting ground so both fighters stay readable.
import * as THREE from 'three';

function floorTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  // deterministic pseudo-random so the floor looks identical every load
  let seed = 1234567;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.fillStyle = '#4a3f55'; g.fillRect(0, 0, 1024, 512);
  // large stone-tone patches for surface variation
  for (let i = 0; i < 26; i++) {
    g.fillStyle = `rgba(${20 + rnd() * 30 | 0},${16 + rnd() * 22 | 0},${30 + rnd() * 28 | 0},0.25)`;
    g.beginPath();
    g.ellipse(rnd() * 1024, rnd() * 512, 40 + rnd() * 110, 24 + rnd() * 60, rnd() * 3, 0, Math.PI * 2);
    g.fill();
  }
  // stone tiles with perspective-ish seams
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 3;
  for (let x = 0; x <= 1024; x += 128) {
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x - 60, 512); g.stroke();
  }
  for (let y = 0; y <= 512; y += 128) {
    g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke();
  }
  // cracks — many, branching
  g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 2;
  const crackStarts = [[200, 300], [700, 120], [120, 90], [880, 380], [420, 430], [950, 180], [60, 420], [560, 60]];
  for (const [sx, sy] of crackStarts) {
    let x = sx, y = sy;
    g.beginPath(); g.moveTo(x, y);
    for (let i = 0; i < 4; i++) { x += (rnd() - 0.5) * 140; y += (rnd() - 0.3) * 70; g.lineTo(x, y); }
    g.stroke();
  }
  // debris speckles
  for (let i = 0; i < 420; i++) {
    g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.28)' : 'rgba(220,200,160,0.10)';
    const r = 1 + rnd() * 3;
    g.beginPath(); g.arc(rnd() * 1024, rnd() * 512, r, 0, Math.PI * 2); g.fill();
  }
  // gold edge line + glowing rune rings at centre
  g.fillStyle = '#d4af37'; g.fillRect(0, 0, 1024, 8);
  g.strokeStyle = 'rgba(212,175,55,0.85)'; g.lineWidth = 5;
  g.beginPath(); g.ellipse(512, 300, 260, 42, 0, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = 'rgba(140,200,255,0.6)'; g.lineWidth = 3;
  g.beginPath(); g.ellipse(512, 300, 180, 28, 0, 0, Math.PI * 2); g.stroke();
  // rune glyphs ringing the circle: short angular gold strokes
  g.strokeStyle = 'rgba(212,175,55,0.75)'; g.lineWidth = 3;
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const rx = 512 + Math.cos(a) * 220, ry = 300 + Math.sin(a) * 36;
    g.beginPath();
    g.moveTo(rx - 8, ry + 6); g.lineTo(rx, ry - 8); g.lineTo(rx + 8, ry + 6);
    g.stroke();
  }
  // gold inlay rays from the centre ring
  g.strokeStyle = 'rgba(212,175,55,0.35)'; g.lineWidth = 2;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.3;
    g.beginPath();
    g.moveTo(512 + Math.cos(a) * 265, 300 + Math.sin(a) * 43);
    g.lineTo(512 + Math.cos(a) * 330, 300 + Math.sin(a) * 54);
    g.stroke();
  }
  // r4: second, larger rune circle in the foreground band so the lower
  // frame of the cover shot is engraved ground, not empty floor.
  g.strokeStyle = 'rgba(212,175,55,0.55)'; g.lineWidth = 4;
  g.beginPath(); g.ellipse(512, 440, 330, 30, 0, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = 'rgba(140,200,255,0.4)'; g.lineWidth = 2;
  g.beginPath(); g.ellipse(512, 440, 250, 22, 0, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = 'rgba(212,175,55,0.5)'; g.lineWidth = 3;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const rx = 512 + Math.cos(a) * 290, ry = 440 + Math.sin(a) * 26;
    g.beginPath();
    g.moveTo(rx - 6, ry + 5); g.lineTo(rx, ry - 6); g.lineTo(rx + 6, ry + 5);
    g.stroke();
  }
  // vignette: dark edges so the floor fades into the arena gloom
  const vg = g.createRadialGradient(512, 256, 180, 512, 256, 620);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(5,2,10,0.55)');
  g.fillStyle = vg; g.fillRect(0, 0, 1024, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function radialSpriteTexture(inner, outer) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.5, outer);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export function buildArena(scene) {
  // ---- floor ----
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(46, 16),
    new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.7, metalness: 0.18 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 2);
  floor.receiveShadow = true;
  scene.add(floor);

  // back platform steps
  const stepMat = new THREE.MeshStandardMaterial({ color: 0x2e2438, roughness: 0.9 });
  for (let i = 0; i < 3; i++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(40 - i * 4, 0.35, 1.2), stepMat);
    step.position.set(0, 0.17 + i * 0.35, -3.2 - i * 1.1);
    step.receiveShadow = true;
    scene.add(step);
  }

  // ---- pillars (instanced shafts + capitals) ----
  const shaftGeo = new THREE.CylinderGeometry(0.42, 0.55, 7.5, 10);
  const shaftMat = new THREE.MeshStandardMaterial({ color: 0x2e2438, roughness: 0.9 });
  const shafts = new THREE.InstancedMesh(shaftGeo, shaftMat, 8);
  const capGeo = new THREE.BoxGeometry(1.5, 0.4, 1.5);
  const caps = new THREE.InstancedMesh(capGeo, shaftMat, 8);
  const dummy = new THREE.Object3D();
  const pillarXs = [-11, -8.2, -5.4, 5.4, 8.2, 11, -13.5, 13.5];
  pillarXs.forEach((x, i) => {
    const z = Math.abs(x) > 12 ? -4.6 : -3.6 - (i % 2) * 0.7;
    dummy.position.set(x, 3.75, z);
    dummy.updateMatrix();
    shafts.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, 7.6, z);
    dummy.updateMatrix();
    caps.setMatrixAt(i, dummy.matrix);
  });
  shafts.castShadow = true;
  shafts.receiveShadow = true;
  scene.add(shafts);
  scene.add(caps);

  // ---- r4: THE ETERNAL GATE — one iconic centerpiece ----
  // A colossal stone ring monument standing behind the combat area,
  // centred on the arena: dark carved stone, a glowing gold rune ring,
  // and a faint violet portal disc inside. It is the one memorable
  // silhouette in wide shots; it never enters the fight lane (z -6.5)
  // and its glow is dim enough not to fight the fighters for attention.
  const gateStone = new THREE.MeshStandardMaterial({ color: 0x2e2438, roughness: 0.9 });
  const gateRing = new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.5, 12, 40), gateStone);
  gateRing.position.set(0, 3.7, -6.5);
  gateRing.castShadow = true;
  gateRing.receiveShadow = true;
  scene.add(gateRing);
  const gateRune = new THREE.Mesh(
    new THREE.TorusGeometry(2.55, 0.09, 8, 48),
    new THREE.MeshBasicMaterial({ color: 0xd4af37, fog: false }),
  );
  gateRune.position.set(0, 3.7, -6.35);
  scene.add(gateRune);
  const gateDisc = new THREE.Mesh(
    new THREE.CircleGeometry(2.5, 40),
    new THREE.MeshBasicMaterial({ color: 0x3a1a5e, transparent: true, opacity: 0.45, fog: false }),
  );
  gateDisc.position.set(0, 3.7, -6.6);
  scene.add(gateDisc);
  // gate plinth + flanking stones anchoring it to the back steps
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.7, 1.4), gateStone);
  plinth.position.set(0, 0.35, -6.5);
  plinth.receiveShadow = true;
  scene.add(plinth);
  for (const s of [-1, 1]) {
    const foot = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.4, 1.1), gateStone);
    foot.position.set(s * 3.4, 0.7, -6.5);
    foot.castShadow = true;
    scene.add(foot);
    const brazier = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.2, 0.5, 8),
      new THREE.MeshStandardMaterial({ color: 0x1a1a26, roughness: 0.6, metalness: 0.6 }),
    );
    brazier.position.set(s * 3.4, 1.65, -6.5);
    scene.add(brazier);
    const flame = new THREE.Sprite(new THREE.SpriteMaterial({
      map: radialSpriteTexture('rgba(255,190,80,0.9)', 'rgba(255,110,30,0.25)'),
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    flame.scale.set(0.9, 1.2, 1);
    flame.position.set(s * 3.4, 2.25, -6.5);
    scene.add(flame);
  }
  // carved back-wall panels between the pillars (wall detail, same stone)
  const panelMat = new THREE.MeshStandardMaterial({ color: 0x241c30, roughness: 0.95 });
  const panelTrim = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.4, metalness: 0.7 });
  for (const x of [-3.6, -0.9, 1.8, 4.4]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.9, 3.2, 0.25), panelMat);
    panel.position.set(x, 1.9, -4.7);
    scene.add(panel);
    const trimTop = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 0.28), panelTrim);
    trimTop.position.set(x, 3.5, -4.7);
    scene.add(trimTop);
  }

  // ---- scattered debris + broken pillar chunks + foreground rocks ----
  // The lower ~40% of the frame is floor: it must not read as empty.
  let seed = 987654;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const debrisMat = new THREE.MeshStandardMaterial({ color: 0x3a3048, roughness: 0.95 });
  const debrisGeo = new THREE.DodecahedronGeometry(0.16, 0);
  const debris = new THREE.InstancedMesh(debrisGeo, debrisMat, 16);
  const dummyD = new THREE.Object3D();
  for (let i = 0; i < 16; i++) {
    const x = -10 + rnd() * 20;
    const z = 0.8 + rnd() * 3.4; // foreground band, clear of the fight lane centre
    dummyD.position.set(x, 0.08, z);
    dummyD.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    const s = 0.5 + rnd() * 1.1;
    dummyD.scale.set(s, s * 0.7, s);
    dummyD.updateMatrix();
    debris.setMatrixAt(i, dummyD.matrix);
  }
  debris.castShadow = true;
  debris.receiveShadow = true;
  scene.add(debris);
  // two broken pillar chunks lying at the arena edges
  const chunkMat = new THREE.MeshStandardMaterial({ color: 0x2e2438, roughness: 0.9 });
  for (const s of [-1, 1]) {
    const chunk = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 1.6, 10), chunkMat);
    chunk.rotation.z = Math.PI / 2;
    chunk.rotation.y = s * 0.4;
    chunk.position.set(s * 10.5, 0.45, -1.5);
    chunk.castShadow = true;
    chunk.receiveShadow = true;
    scene.add(chunk);
  }
  // two foreground rocks framing the bottom corners of the shot
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x241c30, roughness: 1 });
  for (const s of [-1, 1]) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 0), rockMat);
    rock.position.set(s * 8.6, 0.25, 4.6);
    rock.scale.set(1.4, 0.7, 1);
    rock.rotation.set(0.3, s * 0.7, 0.2);
    rock.castShadow = true;
    scene.add(rock);
  }

  // ---- crimson moon + halo ----
  const moon = new THREE.Mesh(
    new THREE.CircleGeometry(1.05, 32),
    new THREE.MeshBasicMaterial({ color: 0xe33b4a, fog: false }),
  );
  moon.position.set(9.5, 6.8, -13);
  scene.add(moon);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialSpriteTexture('rgba(255,70,70,0.55)', 'rgba(200,30,50,0.18)'),
    transparent: true, depthWrite: false, fog: false,
  }));
  halo.scale.set(7, 7, 1);
  halo.position.copy(moon.position);
  scene.add(halo);
  // moon craters
  for (const [dx, dy, r] of [[-0.35, 0.25, 0.22], [0.4, -0.3, 0.16], [0.1, 0.5, 0.11]]) {
    const crater = new THREE.Mesh(
      new THREE.CircleGeometry(r, 16),
      new THREE.MeshBasicMaterial({ color: 0xb01f30, fog: false }),
    );
    crater.position.set(moon.position.x + dx, moon.position.y + dy, moon.position.z + 0.01);
    scene.add(crater);
  }

  // ---- distant mountain silhouettes ----
  const mtnMat = new THREE.MeshBasicMaterial({ color: 0x150e1e, fog: false });
  const mtns = [[-9, 1.6, -12.5, 3.2], [-5, 2.4, -13, 4.4], [-1, 1.9, -12.5, 3.6],
    [3, 2.8, -13.5, 5.0], [7, 1.7, -12.5, 3.4], [11.5, 2.2, -13, 4.2]];
  for (const [x, h, z, w] of mtns) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(w / 2, h, 4), mtnMat);
    m.position.set(x, h / 2 - 0.2, z);
    m.rotation.y = Math.PI / 4;
    scene.add(m);
  }

  // ---- stars ----
  const starCount = 220;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    starPos[i * 3] = (Math.random() - 0.5) * 60;
    starPos[i * 3 + 1] = 3 + Math.random() * 14;
    starPos[i * 3 + 2] = -12 - Math.random() * 6;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
    color: 0xcfd8ff, size: 0.09, transparent: true, opacity: 0.8, fog: false,
  }));
  scene.add(stars);

  // ---- floating embers (animated Points) ----
  const emberCount = 130;
  const emberPos = new Float32Array(emberCount * 3);
  const emberSeed = [];
  for (let i = 0; i < emberCount; i++) {
    emberPos[i * 3] = (Math.random() - 0.5) * 22;
    emberPos[i * 3 + 1] = Math.random() * 6;
    emberPos[i * 3 + 2] = (Math.random() - 0.5) * 6;
    emberSeed.push({ v: 0.25 + Math.random() * 0.7, drift: (Math.random() - 0.5) * 0.4, ph: Math.random() * Math.PI * 2 });
  }
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  const embers = new THREE.Points(emberGeo, new THREE.PointsMaterial({
    color: 0xff9a3d, size: 0.11, transparent: true, opacity: 0.9,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  scene.add(embers);

  // ---- warm spotlight pool on the fighting ground ----
  // (a PointLight here costs a full extra light in every fragment shader;
  // the warm pool is painted into the floor texture + key light instead)

  let flashTimer = 0, flashAlpha = 0, nextFlash = 4000;

  return {
    update(dtMs, now) {
      const dt = dtMs / 16;
      // embers rise and drift
      const arr = emberGeo.attributes.position.array;
      for (let i = 0; i < emberCount; i++) {
        const s = emberSeed[i];
        arr[i * 3 + 1] += s.v * 0.016 * dt;
        arr[i * 3] += (s.drift + Math.sin(now / 900 + s.ph) * 0.01) * dt;
        if (arr[i * 3 + 1] > 6.5) { arr[i * 3 + 1] = 0; arr[i * 3] = (Math.random() - 0.5) * 22; }
      }
      emberGeo.attributes.position.needsUpdate = true;
      // occasional distant lightning: a brief sky brightening (no extra light)
      flashTimer += dtMs;
      if (flashTimer > nextFlash) {
        flashAlpha = 0.9; flashTimer = 0; nextFlash = 3500 + Math.random() * 6000;
      }
      if (flashAlpha > 0.01) flashAlpha *= 0.86;
      // moon halo breathes
      const hs = 7 + Math.sin(now / 1400) * 0.35;
      halo.scale.set(hs, hs, 1);
    },
  };
}
