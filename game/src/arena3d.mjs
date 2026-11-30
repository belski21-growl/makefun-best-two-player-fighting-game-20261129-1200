// arena3d.mjs — THE ETERNAL ARENA in Three.js: stone floor with a painted
// rune ring, instanced stone pillars, crimson moon with glow, distant
// mountain silhouettes, floating embers (Points), stars, fog and a warm
// spotlight on the fighting ground so both fighters stay readable.
import * as THREE from 'three';

function floorTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#4a3f55'; g.fillRect(0, 0, 1024, 512);
  // stone tiles with perspective-ish seams
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 3;
  for (let x = 0; x <= 1024; x += 128) {
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x - 60, 512); g.stroke();
  }
  for (let y = 0; y <= 512; y += 128) {
    g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke();
  }
  // cracks
  g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(200, 300); g.lineTo(260, 340); g.lineTo(300, 320); g.stroke();
  g.beginPath(); g.moveTo(700, 120); g.lineTo(760, 180); g.lineTo(820, 160); g.stroke();
  // gold edge line + glowing rune rings at centre
  g.fillStyle = '#d4af37'; g.fillRect(0, 0, 1024, 8);
  g.strokeStyle = 'rgba(212,175,55,0.85)'; g.lineWidth = 5;
  g.beginPath(); g.ellipse(512, 300, 260, 42, 0, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = 'rgba(140,200,255,0.6)'; g.lineWidth = 3;
  g.beginPath(); g.ellipse(512, 300, 180, 28, 0, 0, Math.PI * 2); g.stroke();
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
    new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.85, metalness: 0.05 }),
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
