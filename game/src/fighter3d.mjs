// fighter3d.mjs — procedural Three.js fighters. No GLB, no external art:
// every warrior is built from articulated geometry (a Group per joint —
// head, torso, pelvis, upper/lower arms, hands, thighs, shins, boots —
// plus a signature weapon), with big bold masses: thick limbs, heavy armor
// plates, oversized shoulder pads and a readable silhouette per fighter.
// The pose state machine from data.mjs drives the joint rotations, so the
// Canvas-era poses (idle / walk / crouch / jump / attacks / block / hit /
// ko / win / ultimate) map straight onto the 3D rig.
import * as THREE from 'three';
import { poseFor } from './data.mjs';

function std(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.25, ...opts });
}
function armorMat(color) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.32, metalness: 0.75 });
}
function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  return t;
}
const GLOW_TEX = glowTex();

function limbSegment(r, len, mat) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 12), mat);
  m.position.y = -len / 2;
  m.castShadow = true;
  return m;
}

export function buildFighter(def) {
  const C = def.colors;
  const h = def.height || 1;
  const skin = std(C.skin, { roughness: 0.6, metalness: 0.05 });
  const armor = armorMat(C.armor);
  const armorDark = armorMat(C.armorDark);
  const cloth = std(C.cloth, { roughness: 0.8, metalness: 0.05 });
  const glow = new THREE.MeshStandardMaterial({
    color: C.glow, emissive: new THREE.Color(C.energy), emissiveIntensity: 0.9,
    roughness: 0.4, metalness: 0.1,
  });
  const flashables = [skin, armor, armorDark, cloth];
  for (const m of flashables) m.userData.baseEmissive = m.emissive.clone();

  const group = new THREE.Group();      // root at the fighter's feet
  group.scale.setScalar(h);
  const body = new THREE.Group();       // everything above the feet
  group.add(body);

  // ---- ground shadow (stays on the floor even while jumping) ----
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.55, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  group.add(shadow);

  // ---- aura sprite behind the body (ultimate-ready glow) ----
  const aura = new THREE.Sprite(new THREE.SpriteMaterial({
    map: GLOW_TEX, color: new THREE.Color(C.energy), transparent: true, opacity: 0, depthWrite: false,
  }));
  aura.scale.set(3.4, 3.4, 1);
  aura.position.set(0, 1.35, -0.3);
  body.add(aura);

  // ---- pelvis / hips ----
  const hips = new THREE.Group();
  hips.position.y = 1.02;
  body.add(hips);
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.30, 0.36), armorDark);
  pelvis.castShadow = true;
  hips.add(pelvis);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.10, 0.40), cloth);
  belt.position.y = 0.12;
  hips.add(belt);
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.38, 0.30, 10), cloth);
  skirt.position.y = -0.16;
  hips.add(skirt);

  // ---- torso ----
  const torso = new THREE.Group();
  torso.position.y = 0.18;
  hips.add(torso);
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.27, 0.62, 12), armor);
  chest.position.y = 0.34;
  chest.castShadow = true;
  torso.add(chest);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.42, 0.42), armor);
  plate.position.y = 0.42;
  plate.castShadow = true;
  torso.add(plate);
  const emblem = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), glow);
  emblem.position.set(0, 0.46, 0.24);
  torso.add(emblem);
  // oversized shoulder pads — the silhouette anchor
  for (const s of [-1, 1]) {
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 10), s > 0 ? armor : armorDark);
    pad.position.set(s * 0.02, 0.62, s * 0.20);
    pad.scale.set(1, 0.85, 1);
    pad.castShadow = true;
    torso.add(pad);
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 8), glow);
    spike.position.set(s * 0.02, 0.82, s * 0.20);
    torso.add(spike);
  }

  // ---- head + headgear ----
  const headG = new THREE.Group();
  headG.position.y = 0.78;
  torso.add(headG);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 18, 14), skin);
  head.position.y = 0.10;
  head.castShadow = true;
  headG.add(head);
  // glowing eyes (two, read at small sizes)
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 8, 6),
      new THREE.MeshBasicMaterial({ color: def.id === 'anubis' ? C.glow : 0xffffff }),
    );
    eye.position.set(0.17, 0.13, s * 0.075);
    headG.add(eye);
  }
  if (def.id === 'gatotkaca') {
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 4), armor);
    crown.position.y = 0.38; crown.rotation.y = Math.PI / 4;
    headG.add(crown);
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.05, 0.12), armor);
      wing.position.set(-0.06, 0.26, s * 0.26);
      wing.rotation.z = s * 0.5;
      headG.add(wing);
    }
  } else if (def.id === 'wukong') {
    const circlet = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.035, 8, 20), armor);
    circlet.rotation.x = Math.PI / 2 - 0.35;
    circlet.position.y = 0.16;
    headG.add(circlet);
    for (const s of [-1, 1]) {
      const feather = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.02), cloth);
      feather.position.set(-0.05, 0.42, s * 0.10);
      feather.rotation.z = -s * 0.35;
      headG.add(feather);
    }
  } else if (def.id === 'anubis') {
    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.13, 0.16), armor);
    muzzle.position.set(0.28, 0.04, 0);
    headG.add(muzzle);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0x000000 }));
    nose.position.set(0.46, 0.05, 0);
    headG.add(nose);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.42, 6), armor);
      ear.position.set(-0.02, 0.44, s * 0.13);
      ear.rotation.z = -0.15;
      headG.add(ear);
    }
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.05, 8, 18), armorMat(C.cloth));
    collar.rotation.x = Math.PI / 2;
    collar.position.y = -0.06;
    headG.add(collar);
  } else if (def.id === 'thor') {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.23, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      std(0xc8ccd4, { roughness: 0.3, metalness: 0.85 }),
    );
    dome.position.y = 0.10;
    headG.add(dome);
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.04, 8, 12, Math.PI * 0.9), std(0xe8ecf2, { roughness: 0.35, metalness: 0.6 }));
      horn.position.set(0.0, 0.18, s * 0.20);
      horn.rotation.y = s * 0.5;
      horn.rotation.z = Math.PI * 0.55;
      headG.add(horn);
    }
  }

  // Thor's red cape + Wukong's tail (behind the torso)
  if (def.id === 'thor') {
    const cape = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.05, 0.62), cloth);
    cape.position.set(-0.26, -0.28, 0);
    cape.rotation.z = 0.10;
    cape.castShadow = true;
    torso.add(cape);
  }
  if (def.id === 'wukong') {
    const tail = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.055, 8, 16, Math.PI * 1.1), armorDark);
    tail.position.set(-0.28, -0.05, -0.05);
    tail.rotation.z = Math.PI * 0.72;
    hips.add(tail);
  }

  // ---- arms: shoulder group -> upper arm -> elbow group -> forearm -> fist ----
  function makeArm(zSide, front) {
    const shoulder = new THREE.Group();
    shoulder.position.set(0.02, 0.48, zSide * 0.19);
    torso.add(shoulder);
    const upper = limbSegment(0.155, 0.42, front ? armor : armorDark);
    shoulder.add(upper);
    const elbow = new THREE.Group();
    elbow.position.y = -0.42;
    shoulder.add(elbow);
    const fore = limbSegment(0.13, 0.38, skin);
    elbow.add(fore);
    const hand = new THREE.Group();
    hand.position.y = -0.40;
    elbow.add(hand);
    const fist = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), skin);
    fist.castShadow = true;
    hand.add(fist);
    return { shoulder, elbow, hand };
  }
  const armF = makeArm(1, true);
  const armB = makeArm(-1, false);

  // ---- legs: hip group -> thigh -> knee group -> shin -> boot ----
  function makeLeg(zSide, front) {
    const hip = new THREE.Group();
    hip.position.set(0.08, -0.04, zSide * 0.13);
    hips.add(hip);
    const thigh = limbSegment(0.18, 0.48, front ? armor : armorDark);
    hip.add(thigh);
    const knee = new THREE.Group();
    knee.position.y = -0.48;
    hip.add(knee);
    const shin = limbSegment(0.145, 0.44, skin);
    knee.add(shin);
    const foot = new THREE.Group();
    foot.position.y = -0.46;
    knee.add(foot);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.13, 0.20), armorDark);
    boot.position.set(0.08, -0.02, 0);
    boot.castShadow = true;
    foot.add(boot);
    return { hip, knee, foot };
  }
  const legF = makeLeg(1, true);
  const legB = makeLeg(-1, false);

  // ---- signature weapon, held in the front hand ----
  let weapon = null;
  if (def.weapon === 'staff') {
    weapon = new THREE.Group();
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.7, 8), armor);
    rod.castShadow = true;
    weapon.add(rod);
    for (const s of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), glow);
      cap.position.y = s * 0.85;
      weapon.add(cap);
    }
    weapon.rotation.z = 1.15;
    armF.hand.add(weapon);
  } else if (def.weapon === 'hammer') {
    weapon = new THREE.Group();
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.62, 8), std(0x8a6b3d, { roughness: 0.8 }));
    handle.position.y = -0.28;
    handle.castShadow = true;
    weapon.add(handle);
    const headBox = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.44, 0.22), std(0xc8ccd4, { roughness: 0.3, metalness: 0.85 }));
    headBox.position.y = -0.62;
    headBox.castShadow = true;
    weapon.add(headBox);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.24), glow);
    band.position.y = -0.62;
    weapon.add(band);
    weapon.rotation.z = 0.35;
    armF.hand.add(weapon);
  } else if (def.weapon === 'claws') {
    weapon = new THREE.Group();
    for (let i = -1; i <= 1; i++) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.34, 6), glow);
      claw.rotation.z = -Math.PI / 2;
      claw.position.set(0.22, 0, i * 0.09);
      weapon.add(claw);
    }
    armF.hand.add(weapon);
  } else {
    // Gatotkaca: crackling golden fist
    weapon = new THREE.Group();
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), glow);
    weapon.add(orb);
    armF.hand.add(weapon);
  }

  // ---- block shield shimmer (shown only while blocking) ----
  const shield = new THREE.Mesh(
    new THREE.CircleGeometry(0.55, 24),
    new THREE.MeshBasicMaterial({ color: 0x8cc8ff, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }),
  );
  shield.position.set(0.55, 0.35, 0);
  shield.visible = false;
  torso.add(shield);

  return {
    def, group, body, hips, torso, headG, armF, armB, legF, legB,
    weapon, aura, shield, shadow, glow, flashables,
    flash: 0, lastFacing: 1,
  };
}

// Drive the rig from a fighter's combat state. f: {x, y, facing, state,
// stateT, stateDur, energy, aura}. dtMs decays the hit flash.
export function applyPose(view, f, now, dtMs = 16) {
  const pose = poseFor(f.state, f.stateT, f.stateDur, now);
  // After a rotation.y flip, the joint that reads as "front" swaps sides.
  const frontArm = f.facing > 0 ? view.armF : view.armB;
  const backArm = f.facing > 0 ? view.armB : view.armF;
  const frontLeg = f.facing > 0 ? view.legF : view.legB;
  const backLeg = f.facing > 0 ? view.legB : view.legF;
  if (view.weapon && view.weapon.parent !== frontArm.hand) frontArm.hand.add(view.weapon);

  frontArm.shoulder.rotation.z = pose.armF;
  frontArm.elbow.rotation.z = -pose.elbF;
  backArm.shoulder.rotation.z = pose.armB;
  backArm.elbow.rotation.z = -pose.elbB;
  frontLeg.hip.rotation.z = pose.legF;
  frontLeg.knee.rotation.z = -pose.kneeF;
  backLeg.hip.rotation.z = pose.legB;
  backLeg.knee.rotation.z = -pose.kneeB;

  view.torso.rotation.z = -pose.lean;
  view.headG.rotation.z = -pose.head * 0.8;
  view.hips.position.y = 1.02 - pose.hipY / 100;
  view.group.position.set((f.x - 640) / 100, (600 - f.y) / 100, 0);
  view.group.rotation.y = f.facing > 0 ? 0 : Math.PI;

  // ground shadow stays on the floor and shrinks while airborne
  const air = Math.max(0, (600 - f.y) / 100);
  view.shadow.position.y = -view.group.position.y + 0.02;
  const shScale = Math.max(0.55, 1 - air * 0.25);
  view.shadow.scale.setScalar(shScale);

  // aura while the ultimate is charged or being cast
  const charged = f.energy >= 100 || f.state === 'special' || f.state === 'ultimate';
  view.aura.material.opacity = charged ? 0.30 + 0.12 * Math.sin(now / 150) : 0;
  view.glow.emissiveIntensity = charged ? 1.6 + 0.6 * Math.sin(now / 150) : 0.9;
  view.shield.visible = f.state === 'block';

  // hit flash: white-hot for a few frames after taking a hit
  if (view.flash > 0) {
    view.flash = Math.max(0, view.flash - dtMs);
    const k = view.flash > 0 ? 1 : 0;
    for (const m of view.flashables) m.emissive.setRGB(k, k, k);
  } else {
    for (const m of view.flashables) m.emissive.copy(m.userData.baseEmissive);
  }
}

export function flashFighter(view) { view.flash = 130; }
