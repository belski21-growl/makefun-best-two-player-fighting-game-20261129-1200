// main.mjs — boot for MYTHIC WARS: LEGENDS COLLIDE (Three.js rebuild).
// Renderer + camera + lights, arena, fighters, game loop with hitstop /
// slow-mo, cinematic ultimate camera, 3D portrait snapshots for the HUD
// and select cards, and the window.__MW debug hooks used by the
// screenshot / playtest scripts.
import * as THREE from 'three';
import { FIGHTERS, byId } from './data.mjs';
import { buildArena } from './arena3d.mjs';
import { buildFighter, applyPose, flashFighter, disposeFighter, stage } from './fighter3d.mjs';
import { FX3D } from './effects3d.mjs';
import { Input } from './input.mjs';
import { UI } from './ui.mjs';
import { Game } from './game.mjs';
import { startMusic } from './audio.mjs';

const W = 1280, H = 720;
const wx = (px) => (px - 640) / 100;

// ---- renderer / scene / camera ----
// m7: a failed WebGL context must show a message, not crash the boot.
const container = document.getElementById('gl');
let renderer = null;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  container.appendChild(renderer.domElement);
} catch (e) {
  container.innerHTML = '<p style="color:#e8ecf2;padding:40px 20px;font-size:18px;text-align:center">MYTHIC WARS needs WebGL to run.<br>Please open this page in a browser with WebGL enabled.</p>';
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0714);
scene.fog = new THREE.FogExp2(0x140a1e, 0.020);

const camera = new THREE.PerspectiveCamera(38, W / H, 0.1, 100);
const CAM_BASE = new THREE.Vector3(0, 1.45, 10.4);
const CAM_ULT = new THREE.Vector3(0, 1.6, 8.4);
camera.position.copy(CAM_BASE);
camera.lookAt(0, 1.25, 0);

// ---- lights: hemisphere fill + warm key with shadows + cool rim ----
scene.add(new THREE.HemisphereLight(0xbbddff, 0x443322, 0.95));
const key = new THREE.DirectionalLight(0xfff2d0, 2.8);
key.position.set(4, 8, 6);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
key.shadow.camera.near = 1; key.shadow.camera.far = 30;
key.shadow.camera.left = -9; key.shadow.camera.right = 9;
key.shadow.camera.top = 9; key.shadow.camera.bottom = -4;
key.shadow.bias = -0.0005;
scene.add(key);
scene.add(key.target);
const rim = new THREE.DirectionalLight(0x7cc4ff, 2.1);
rim.position.set(-5, 4, -6);
scene.add(rim);
// H3: warm front fill so fighters separate from the dark background
const fill = new THREE.DirectionalLight(0xfff2d0, 0.7);
fill.position.set(0, 2, 8);
scene.add(fill);

// ---- world ----
const arena = buildArena(scene);
const fx = new FX3D(scene);
const input = new Input();
input.attach();
const ui = new UI();
const game = new Game(input, fx, ui);
ui.on('menuPick', (i) => game.menuPick(i));
ui.on('modePick', (i) => game.modePick(i));
ui.on('resultPick', (i) => game.resultPick(i));
ui.on('selectConfirm', () => game.selectConfirm());
ui.on('selectCard', (i) => game.selectCard(i));

// ---- fighter views (rebuilt when the picked fighter changes) ----
let viewP1 = null, viewP2 = null;
const demoP1 = { def: byId('gatotkaca'), x: 420, y: 600, facing: 1, state: 'idle', stateT: 0, stateDur: 0, energy: 0 };
const demoP2 = { def: byId('thor'), x: 860, y: 600, facing: -1, state: 'idle', stateT: 0, stateDur: 0, energy: 0 };
function ensureViews() {
  const G = game.G;
  const src1 = G.p1 || demoP1;
  const src2 = G.p2 || demoP2;
  if (!viewP1 || viewP1.def.id !== src1.def.id) {
    // m6: dispose the old rig's GPU resources instead of leaking them.
    if (viewP1) { scene.remove(viewP1.group); disposeFighter(viewP1); }
    viewP1 = buildFighter(src1.def);
    scene.add(viewP1.group);
  }
  if (!viewP2 || viewP2.def.id !== src2.def.id) {
    if (viewP2) { scene.remove(viewP2.group); disposeFighter(viewP2); }
    viewP2 = buildFighter(src2.def);
    scene.add(viewP2.group);
  }
  return [src1, src2];
}
game.hooks.flash = (side) => { if (side === 1 && viewP1) flashFighter(viewP1); if (side === 2 && viewP2) flashFighter(viewP2); };
// r4: in-game ult-hit freeze (see game.mjs resolveUltimateHit). Armed only
// by the shot script via __MW.freezeOnUltHit — never in live play.
let autoFreezeUlt = false;
game.hooks.onUltHit = () => { if (autoFreezeUlt) { fxFrozen = true; timeScale = 0; } };

// ---- 3D portrait snapshots (real models, rendered once at boot) ----
// m7: portrait rendering is best-effort — a failure returns {} and the
// game continues with empty portrait slots instead of failing the boot.
function portraitBackdropTexture(colorHex) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 110, 8, 128, 128, 128);
  grad.addColorStop(0, colorHex);
  grad.addColorStop(0.55, colorHex);
  grad.addColorStop(1, 'rgba(10,6,18,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}
function snapshotPortraits() {
  let pr;
  try {
    pr = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch (e) { return {}; }
  pr.setSize(144, 144, false);
  pr.toneMapping = THREE.ACESFilmicToneMapping;
  pr.toneMappingExposure = 1.08;
  const pscene = new THREE.Scene();
  pscene.add(new THREE.HemisphereLight(0xbbddff, 0x443322, 1.0));
  const pkey = new THREE.DirectionalLight(0xfff2d0, 2.8);
  pkey.position.set(3, 5, 4);
  pscene.add(pkey);
  const prim = new THREE.DirectionalLight(0x7cc4ff, 1.4);
  prim.position.set(-4, 3, -3);
  pscene.add(prim);
  // front fill so dark fighters (Anubis) stay readable in the HUD
  const pfill = new THREE.DirectionalLight(0xffffff, 1.3);
  pfill.position.set(0.5, 1.2, 5);
  pscene.add(pfill);
  const pcam = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
  // 3/4 front view: the model's face points +x, so the camera must sit
  // toward +x or the portrait shows the back of the head. Pulled back
  // slightly (r3) so Thor's raised hammer head fits inside the frame.
  // r4: a touch closer (3.2) + lookAt up (1.2) so faces read bigger at
  // 144 px; the hammer still fits (verified in shot 2).
  pcam.position.set(2.7, 1.5, 3.2);
  pcam.lookAt(0, 1.2, 0);
  const map = {};
  for (const def of FIGHTERS) {
    const view = buildFighter(def);
    const logical = { def, x: 640, y: 600, facing: 1, state: 'idle', stateT: 0, stateDur: 0, energy: 0 };
    applyPose(view, logical, 1200, 16);
    view.group.position.y = -0.12;
    // glowing backdrop in the fighter's energy colour — separates dark
    // silhouettes (Anubis) from the dark HUD background
    const bg = new THREE.Sprite(new THREE.SpriteMaterial({
      map: portraitBackdropTexture(def.colors.energy), transparent: true, opacity: 0.85, depthWrite: false,
    }));
    bg.scale.set(3.2, 3.2, 1);
    bg.position.set(0, 1.35, -1.0);
    pscene.add(bg);
    pscene.add(view.group);
    try {
      pr.render(pscene, pcam);
      map[def.id] = pr.domElement.toDataURL('image/png');
    } catch (e) { /* leave this portrait empty */ }
    pscene.remove(view.group);
    pscene.remove(bg);
    bg.material.map.dispose();
    bg.material.dispose();
    disposeFighter(view); // m6: no leaked rigs from portrait generation
  }
  pr.dispose();
  return map;
}
ui.setPortraits(snapshotPortraits());

// ---- screen routing ----
let lastScreen = null;
function routeScreen() {
  const s = game.G.screen;
  if (s === lastScreen) return;
  lastScreen = s;
  if (s === 'intro' || s === 'fight' || s === 'roundEnd') ui.showScreen('fight');
  else ui.showScreen(s);
}

// ---- main loop ----
let lastLoopT = 0;
const camTarget = new THREE.Vector3().copy(CAM_BASE);
const lookTarget = new THREE.Vector3(0, 1.25, 0);
let smoothX = 0;
let camZoom = 1; // debug hook: screenshot staging push-in (1 = normal)
// Adaptive quality: software renderers (headless SwiftShader) run this scene
// at ~2 fps with shadows on. Sample in 3-second WALL-TIME windows (m5:
// frame-count windows decide after 9–22 s at 2 fps and never re-check),
// and re-sample every window until a downgrade sticks, so combat spikes
// are caught too. `?full` keeps full quality for screenshots.
let fpsSamples = 0, fpsAccum = 0, perfChecked = false;
let timeScale = 1; // debug hook: speeds game time for scripted matches
const FULL_QUALITY = new URLSearchParams(location.search).has('full');
function perfCheck(rawDtSec) {
  if (perfChecked || !renderer) return;
  fpsSamples++; fpsAccum += rawDtSec * 1000;
  if (fpsAccum < 3000) return;
  const avgFps = fpsSamples / (fpsAccum / 1000);
  if (window.__MW) window.__MW.fps = Math.round(avgFps);
  fpsSamples = 0; fpsAccum = 0;
  if (FULL_QUALITY) return; // screenshots: keep full shadows + resolution
  if (avgFps < 18) {
    perfChecked = true;
    renderer.shadowMap.enabled = false;
    key.castShadow = false;
    // render at 2/3 resolution in software rendering: fragment work is
    // the bottleneck there, and the canvas still displays at 1280x720
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5) * 0.66);
    renderer.setSize(W, H, false);
    window.__MW.lowPerf = true;
  }
}

// M5: fixed-timestep simulation. The combat sim advances in 16.67 ms
// steps no matter the render FPS, so a 2 FPS headless run plays at wall
// speed instead of 20–50%. Visual layers (fx/arena/poses) still update
// once per rendered frame.
const STEP = 1000 / 60;
let simAcc = 0;
let fxFrozen = false; // debug hook: freeze particles/flash/rings for staged shots
if (renderer) renderer.setAnimationLoop((loopT) => {
  const rawDt = lastLoopT ? Math.max(0, (loopT - lastLoopT) / 1000) : 0.016;
  lastLoopT = loopT;
  // M5: rawDt clamp must cover one full slow frame (~700 ms headless
  // SwiftShader) — clamping at 500 ms silently discarded ~200 ms/frame
  // and the sim ran at ~70% of wall time. 1000 ms matches the
  // accumulator cap; still bounds tab-switch catch-up.
  const dtMs = Math.min(1000, rawDt * 1000) * timeScale;
  const now = performance.now();
  const G = game.G;
  perfCheck(rawDt);

  simAcc += dtMs;
  // M5: cap must cover one full slow frame (~700 ms headless SwiftShader
  // after the extra fill light) — a 500 ms cap discarded ~200 ms/frame
  // and the sim ran at ~70% of wall time. 1000 ms + 60 steps/frame
  // keeps sim == wall without risking a spiral (still bounded).
  if (simAcc > 1000) simAcc = 1000; // bound the catch-up spiral
  let steps = 0, consumed = false;
  while (simAcc >= STEP && steps < 60) {
    simAcc -= STEP; steps++;
    if (G.hitstop > 0) { G.hitstop -= STEP; continue; }
    const effDt = G.slowmo > 0 ? STEP * 0.35 : STEP;
    if (G.slowmo > 0) G.slowmo -= STEP;
    game.update(effDt, now, steps === 1, dtMs);
    consumed = true;
  }
  // M5: input edges survive a rendered frame that hitstop swallowed
  // whole — they are only cleared once a simulation step consumed them.
  // fxFrozen: staged screenshots freeze particles/flash/rings so the
  // impact burst stays concentrated at the contact point instead of
  // dispersing over the ~500 ms headless frame that follows the spawn.
  if (!fxFrozen) fx.update(dtMs);
  arena.update(dtMs, now);

  const [src1, src2] = ensureViews();
  applyPose(viewP1, src1, now, dtMs);
  applyPose(viewP2, src2, now, dtMs);
  routeScreen();
  if (G.p1 && G.p2) ui.updateHUD(G);

  // camera: follow the midpoint, dolly in during ultimates, shake on top
  const midX = (wx(src1.x) + wx(src2.x)) / 2;
  const k = 1 - Math.exp(-6 * (dtMs / 1000));
  smoothX += (THREE.MathUtils.clamp(midX * 0.5, -1.1, 1.1) - smoothX) * k;
  const ult = !!(G.ultSeqs[0] || G.ultSeqs[1]);
  camTarget.lerp(ult ? CAM_ULT : CAM_BASE, 1 - Math.exp(-3.5 * (dtMs / 1000)));
  const shake = fx.shakeOffset();
  camera.position.set(camTarget.x + smoothX + shake.x, camTarget.y + shake.y, camTarget.z * camZoom);
  const lookX = smoothX; // ultimate keeps both fighters framed (midpoint)
  lookTarget.lerp(new THREE.Vector3(lookX, ult ? 1.5 : 1.25, 0), 1 - Math.exp(-5 * (dtMs / 1000)));
  camera.lookAt(lookTarget);

  renderer.render(scene, camera);
  if (window.__MW) window.__MW.frame++;
  if (consumed) input.endFrame();
});

window.addEventListener('resize', () => {
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
});

Object.assign(window, { renderer, scene });
window.__FX = fx; // debug: inspect the particle pool
startMusic();

// ---- debug hooks for screenshots + playtests (same surface as the Canvas build) ----
window.__MW = {
  state: () => game.state(),
  fight(p1id, p2id, mode) {
    game.startMatch(p1id || 'gatotkaca', p2id || 'thor', mode || '1p');
    game.G.screen = 'fight'; game.G.announce = null;
    game.G.p1.x = 520; game.G.p2.x = 760;
    return true;
  },
  setHp(side, hp) { const f = side === 1 ? game.G.p1 : game.G.p2; if (f) { f.hp = hp; f.ghostHp = hp; } return true; },
  setEnergy(side, e) { const f = side === 1 ? game.G.p1 : game.G.p2; if (f) f.energy = e; return true; },
  setPositions(x1, x2) { if (game.G.p1) game.G.p1.x = x1; if (game.G.p2) game.G.p2.x = x2; return true; },
  setCombo(n, side) { game.G.combo.count = n; game.G.combo.side = side || 1; game.G.combo.timer = 5000; return true; },
  pose(side, state) {
    const f = side === 1 ? game.G.p1 : game.G.p2;
    if (f) {
      f.state = state; f.stateT = 0;
      if (state === 'light' || state === 'heavy' || state === 'special') { f.stateDur = 1000; f.stateT = 450; }
      else f.stateDur = 99999;
      f.debugFreeze = true;
    }
    return true;
  },
  unpose(side) {
    const f = side === 1 ? game.G.p1 : game.G.p2;
    if (f) { f.debugFreeze = false; f.state = 'idle'; f.stateT = 0; f.stateDur = 0; }
    return true;
  },
  ultimate(side) {
    const f = side === 1 ? game.G.p1 : game.G.p2;
    if (f) { f.energy = 100; game.startAttack(f, 'ultimate'); }
    return true;
  },
  specialFx(side) {
    const f = side === 1 ? game.G.p1 : game.G.p2;
    if (f) {
      const ix = wx(f.x + (f === game.G.p1 ? 90 : -90)), iy = (600 - (f.y - 130)) / 100;
      fx.hitSpark(ix, iy, 0, f.def.colors.energy, true);
      fx.impactFlash(ix, iy, f.def.colors.energy);
      // r4: sharp radial starburst exactly at the fist-to-chest contact
      // point — the soft glow alone read as light, not a collision.
      fx.sparkBurst(ix, iy, f.def.colors.energy);
      fx.ring(wx(f.x), 0.06, 0, f.def.colors.energy, 1.8, 900);
    }
    return true;
  },
  forceKO(side) {
    const loser = side === 1 ? game.G.p1 : game.G.p2;
    const winner = side === 1 ? game.G.p2 : game.G.p1;
    if (loser) { loser.hp = 0; game.endRound(winner); }
    return true;
  },
  toResults() {
    const G = game.G;
    // m7: calling this before a match exists used to dereference null p1.
    if (!G.p1 || !G.p2) return false;
    if (!G.matchWinner) { G.p1.roundsWon = 2; G.matchWinner = G.p1; G.matchLoser = G.p2; }
    game.endMatch();
    return true;
  },
  toSelect() { game.G.screen = 'select'; game.G.selectStep = 0; game.G.selectP1 = 0; game.G.selectP2 = 1; return true; },
  toMenu() { game.toMenu(); return true; },
  // r4: re-show the genuine last damage number at the frozen impact
  // frame (it fired at the hit via floatText and faded in 950 ms of wall
  // time; the value comes from the game state, never typed in). Floated
  // up-left of the burst with a heavy outline — v3 put it INSIDE the
  // white-hot burst core, where white-on-white was invisible (probe:
  // the element existed at (659,330) but could not be seen).
  showDmg() {
    const h = game.G.lastHit;
    if (h) {
      ui.floatText(h.x - 40, h.y - 180, String(h.dmg), '#ffffff');
      const els = document.querySelectorAll('.float-text');
      const el = els[els.length - 1];
      if (el) {
        el.style.fontSize = '46px';
        el.style.textShadow = '3px 3px 0 #000, -2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 0 0 14px #000';
        // Staged still only: hold the number fully opaque AND cancel its
        // 950 ms removal — a headless screenshot takes ~5 s (probe), so
        // the element was always gone by capture time (v3/v4/v5). Live
        // floats are untouched: only this staged span is held.
        el.style.animation = 'none';
        el.style.opacity = '1';
        if (el._rmTimer) clearTimeout(el._rmTimer);
      }
    }
    return !!h;
  },
  timeScale(v) { timeScale = v; return true; },
  zoom(v) { camZoom = v; return true; },
  // r3 staging hooks: 3/4 face yaw (radians, 0 = gameplay default) and
  // particle freeze for impact-frame screenshots. Cosmetic only — no
  // combat state, positions, damage or timing is touched.
  yaw(v) { stage.yaw = v; return true; },
  // r4: extra yaw for the facing -1 fighter only (Wukong's face clearing
  // Anubis in the ult shot) + per-fighter head overrides for staged
  // shots (Thor's recoil head tilt in the cover shot). Staging only.
  yaw2(v) { stage.yawMinus = v; return true; },
  // r4: arm the in-game freeze that fires inside resolveUltimateHit, the
  // moment the ult lands. Without this the freeze lands a headless frame
  // late and both fighters are already back to idle (r3 setup frame).
  freezeOnUltHit(v) { autoFreezeUlt = !!v; return true; },
  headLean(side, v) {
    const f = side === 1 ? game.G.p1 : game.G.p2;
    if (f) f.headLeanOverride = v;
    return true;
  },
  headYaw(side, v) {
    const f = side === 1 ? game.G.p1 : game.G.p2;
    if (f) f.headYawOverride = v;
    return true;
  },
  fxFreeze(v) { fxFrozen = !!v; return true; },
  frame: 0, // rendered-frame counter (combo bursts sync to frame boundaries)
  fighters: () => FIGHTERS.map((f) => f.id),
};
