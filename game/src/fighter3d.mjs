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

// Staging yaw (radians): rotates BOTH fighters toward the camera so their
// faces read 3/4 instead of pure profile. 0 = gameplay default (fighters
// square off along the x-axis); screenshot staging sets ~0.55 via __MW.yaw().
// yawMinus (r4, via __MW.yaw2) is an EXTRA turn for facing -1 fighters
// only — e.g. Wukong in the ult shot, whose face must clear Anubis's
// silhouette. null = same yaw as the +1 side (r3 behaviour).
export const stage = { yaw: 0, yawMinus: null };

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
  // r4: rounded pelvis + belt band instead of flat boxes.
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.25, 0.30, 14), armorDark);
  pelvis.scale.set(1, 1, 0.68);
  pelvis.castShadow = true;
  hips.add(pelvis);
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.10, 14), cloth);
  belt.scale.set(1, 1, 0.68);
  belt.position.y = 0.12;
  hips.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.09, 0.05), glow);
  buckle.position.set(0, 0.12, 0.20);
  hips.add(buckle);
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.38, 0.30, 10), cloth);
  skirt.position.y = -0.16;
  hips.add(skirt);

  // ---- torso ----
  const torso = new THREE.Group();
  torso.position.y = 0.18;
  hips.add(torso);
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.27, 0.62, 18), armor);
  chest.position.y = 0.34;
  chest.castShadow = true;
  torso.add(chest);
  // r4: rounded breastplate shell instead of a flat box slab — the boxy
  // read in the cover/ult shots came from the box plate's flat faces.
  const plate = new THREE.Mesh(new THREE.SphereGeometry(0.30, 16, 12), armor);
  plate.position.y = 0.42;
  plate.scale.set(1.15, 0.75, 0.85);
  plate.castShadow = true;
  torso.add(plate);
  // layered trim band + second plate edge: armor reads as plates, not a box
  // r4: trim/waist are rounded bands now, not boxes.
  const trim = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.04, 8, 24), armorMat(C.cloth));
  trim.rotation.x = Math.PI / 2;
  trim.position.y = 0.60;
  torso.add(trim);
  const plateLow = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.27, 0.16, 14), armorDark);
  plateLow.position.y = 0.16;
  plateLow.castShadow = true;
  torso.add(plateLow);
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

  // ---- neck (fighters need one — no floating heads) ----
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.18, 10), skin);
  neck.position.y = 0.72;
  neck.castShadow = true;
  torso.add(neck);

  // ---- head + headgear ----
  const headG = new THREE.Group();
  headG.position.y = 0.78;
  torso.add(headG);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 18, 14), skin);
  head.position.y = 0.10;
  head.castShadow = true;
  headG.add(head);
  // Readable face: white sclera + dark pupil (glowing eyes for Anubis),
  // brows, nose and mouth — bold enough to read at contact-sheet size.
  const browMat = std(0x1a1210, { roughness: 0.7, metalness: 0 });
  const mouthMat = new THREE.MeshStandardMaterial({ color: 0x5a1a1a, roughness: 0.7 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0a0a0a });
  const scleraMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const s of [-1, 1]) {
    // r4: dark eye socket behind each eye so the eyes read as set INTO a
    // face, not isolated white balls stuck on a sphere. Skipped for
    // Anubis (his eyes are glowing sockets already). Eyes slightly
    // smaller (0.055 -> 0.048) for the same reason.
    if (def.id !== 'anubis') {
      const socket = new THREE.Mesh(
        new THREE.SphereGeometry(0.068, 10, 8),
        std(0x4a2410, { roughness: 0.85, metalness: 0 }),
      );
      socket.position.set(0.165, 0.14, s * 0.075);
      socket.scale.set(0.45, 1, 1.1);
      headG.add(socket);
    }
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.048, 10, 8),
      def.id === 'anubis'
        ? new THREE.MeshBasicMaterial({ color: C.glow })
        : scleraMat,
    );
    eye.position.set(0.175, 0.14, s * 0.075);
    headG.add(eye);
    if (def.id !== 'anubis') {
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), pupilMat);
      pupil.position.set(0.215, 0.14, s * 0.075);
      headG.add(pupil);
    }
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.022, 0.10), browMat);
    brow.position.set(0.18, 0.205, s * 0.075);
    brow.rotation.x = s * -0.30;
    headG.add(brow);
  }
  if (def.id !== 'wukong' && def.id !== 'anubis') {
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 0.06), skin);
    nose.position.set(0.21, 0.075, 0);
    headG.add(nose);
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.028, 0.11), mouthMat);
    mouth.position.set(0.195, -0.005, 0);
    headG.add(mouth);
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
    // gold jaw guard + red forehead jewel
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.10, 0.26), armorDark);
    jaw.position.set(0.14, -0.10, 0);
    headG.add(jaw);
    const jewel = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), glow);
    jewel.position.set(0.20, 0.24, 0);
    headG.add(jewel);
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
    // monkey muzzle + round ears + brow ridge
    const furLight = std(0xf2cf9a, { roughness: 0.7, metalness: 0 });
    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.19), furLight);
    muzzle.position.set(0.24, 0.02, 0);
    headG.add(muzzle);
    const wNose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0x1a0f08 }));
    wNose.position.set(0.34, 0.05, 0);
    headG.add(wNose);
    const wMouth = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.025, 0.10), mouthMat);
    wMouth.position.set(0.325, -0.03, 0);
    headG.add(wMouth);
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.24), skin);
    ridge.position.set(0.16, 0.20, 0);
    headG.add(ridge);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), furLight);
      ear.position.set(-0.02, 0.12, s * 0.21);
      ear.scale.set(0.5, 1, 1);
      headG.add(ear);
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
    // gold brow band + bared teeth so the jackal face reads, not just black
    const browBand = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.34), armorMat(C.cloth));
    browBand.position.set(0.17, 0.21, 0);
    headG.add(browBand);
    const teeth = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.03, 0.12),
      new THREE.MeshBasicMaterial({ color: 0xf2ead8 }));
    teeth.position.set(0.44, -0.035, 0);
    headG.add(teeth);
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
    // blond beard + mustache + hair locks — Thor's face
    const blond = std(0xd9b45b, { roughness: 0.75, metalness: 0 });
    const beard = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.22), blond);
    beard.position.set(0.15, -0.10, 0);
    headG.add(beard);
    const mustache = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 0.16), blond);
    mustache.position.set(0.20, 0.015, 0);
    headG.add(mustache);
    const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.20, 12, 8), blond);
    hairBack.position.set(-0.10, 0.14, 0);
    hairBack.scale.set(0.7, 1, 1);
    headG.add(hairBack);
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
    // vambrace: forearm armor over the lower half
    const vambrace = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.13, 0.26, 10), front ? armor : armorDark);
    vambrace.position.y = -0.22;
    vambrace.castShadow = true;
    elbow.add(vambrace);
    const hand = new THREE.Group();
    hand.position.y = -0.40;
    elbow.add(hand);
    // gloved hand: palm block + four curled fingers + thumb (no ball fists)
    // r4: fingers longer/thicker + a knuckle bump per finger so the fist
    // reads as a hand at contact-sheet size, not a flat-ended capsule.
    const gloveMat = def.id === 'anubis' ? armorDark : (front ? armor : armorDark);
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.13, 0.17), gloveMat);
    palm.castShadow = true;
    hand.add(palm);
    for (let i = 0; i < 4; i++) {
      const knuckle = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), gloveMat);
      knuckle.position.set(0.075, -0.045 + i * 0.032, -0.064 + i * 0.043);
      hand.add(knuckle);
      const finger = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.04, 0.04), gloveMat);
      finger.position.set(0.115, -0.045 + i * 0.032, -0.064 + i * 0.043);
      finger.rotation.z = -0.5;
      hand.add(finger);
    }
    const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.035, 0.035), gloveMat);
    thumb.position.set(0.06, 0.02, 0.10);
    thumb.rotation.x = 0.6;
    hand.add(thumb);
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
    // greave: shin armor over the lower half
    const greave = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.14, 0.30, 10), front ? armor : armorDark);
    greave.position.y = -0.24;
    greave.castShadow = true;
    knee.add(greave);
    const foot = new THREE.Group();
    foot.position.y = -0.46;
    knee.add(foot);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.13, 0.20), armorDark);
    boot.position.set(0.08, -0.02, 0);
    boot.castShadow = true;
    foot.add(boot);
    // sole + toe cap + ankle guard: a boot, not a capsule tip
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.045, 0.22), std(0x1a1210, { roughness: 0.85, metalness: 0 }));
    sole.position.set(0.08, -0.095, 0);
    foot.add(sole);
    const toe = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 0.20), front ? armor : armorDark);
    toe.position.set(0.26, -0.04, 0);
    foot.add(toe);
    const ankle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.22), cloth);
    ankle.position.set(-0.02, 0.06, 0);
    foot.add(ankle);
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
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.62, 8), std(0xa8873f, { roughness: 0.8 }));
    handle.position.y = -0.26;
    handle.castShadow = true;
    weapon.add(handle);
    // H3/r3: oversized hammer head + bright storm band — readable in
    // silhouette. Head raised (was -0.68, hung below the portrait frame)
    // and swung forward (rotation.z 0.55) so it clears the torso and
    // reads as a hammer in the 144px select portrait, not a grey fragment.
    // r4/Hermes: the head was a tall slab PARALLEL to the handle — a
    // diagonal grey fragment at 144 px. A hammer reads as a T: the head's
    // long axis must be PERPENDICULAR to the handle.
    const headBox = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.32, 0.32), std(0xd8dce6, { roughness: 0.25, metalness: 0.9 }));
    headBox.position.y = -0.60;
    headBox.castShadow = true;
    weapon.add(headBox);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.10, 0.34), glow);
    band.position.y = -0.60;
    weapon.add(band);
    weapon.rotation.z = 1.25;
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
    // H3: soul chain — gold links hanging from the back hand
    const chain = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const link = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.022, 6, 12), armorMat(C.cloth));
      link.position.y = -0.10 - i * 0.13;
      link.rotation.y = (i % 2) * Math.PI / 2;
      chain.add(link);
    }
    armB.hand.add(chain);
  } else {
    // Gatotkaca: crackling golden fist (r4: smaller orb so the fist, not
    // the glow ball, is what reads at the contact point).
    weapon = new THREE.Group();
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.10, 12, 10), glow);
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
  const pose = poseFor(f.state, f.stateT, f.stateDur, now, f.def && f.def.id);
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
  // r4 staging overrides (shot scripts only; gameplay never sets them):
  // headLeanOverride replaces the pose's head lean (e.g. Thor's recoil
  // head tilt in the cover shot), headYawOverride turns the face toward
  // the camera. Both default to the pose values / 0.
  const headLean = (f.headLeanOverride !== undefined && f.headLeanOverride !== null)
    ? f.headLeanOverride : pose.head;
  view.headG.rotation.z = -headLean * 0.8;
  view.headG.rotation.y = f.headYawOverride || 0;
  view.hips.position.y = 1.02 - pose.hipY / 100;
  view.group.position.set((f.x - 640) / 100, (600 - f.y) / 100, 0);
  // Staging yaw: both faces turn toward the camera (+z). Facing +1 turns
  // by -yaw, facing -1 by +yaw off PI — same 3/4 read on both sides.
  // r4: facing -1 may use stage.yawMinus (extra turn, e.g. Wukong's face
  // clearing Anubis in the ult shot); null = same yaw as the +1 side.
  const yawEff = f.facing > 0 ? stage.yaw : (stage.yawMinus ?? stage.yaw);
  view.group.rotation.y = f.facing > 0 ? -yawEff : Math.PI + yawEff;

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

// m6: release a rig's GPU resources when the fighter view is swapped out
// (or after a portrait snapshot). Materials are per-fighter; the shared
// GLOW_TEX texture is not owned by any material and is left alone.
export function disposeFighter(view) {
  if (!view || !view.group) return;
  view.group.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) m.dispose();
    }
  });
}
