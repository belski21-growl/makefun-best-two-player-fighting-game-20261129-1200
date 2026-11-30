// main.mjs — boot for MYTHIC WARS: LEGENDS COLLIDE (Three.js rebuild).
// Renderer + camera + lights, arena, fighters, game loop with hitstop /
// slow-mo, cinematic ultimate camera, 3D portrait snapshots for the HUD
// and select cards, and the window.__MW debug hooks used by the
// screenshot / playtest scripts.
import * as THREE from 'three';
import { FIGHTERS, byId } from './data.mjs';
import { buildArena } from './arena3d.mjs';
import { buildFighter, applyPose, flashFighter } from './fighter3d.mjs';
import { FX3D } from './effects3d.mjs';
import { Input } from './input.mjs';
import { UI } from './ui.mjs';
import { Game } from './game.mjs';
import { startMusic } from './audio.mjs';

const W = 1280, H = 720;
const wx = (px) => (px - 640) / 100;

// ---- renderer / scene / camera ----
const container = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0714);
scene.fog = new THREE.FogExp2(0x140a1e, 0.020);

const camera = new THREE.PerspectiveCamera(38, W / H, 0.1, 100);
const CAM_BASE = new THREE.Vector3(0, 1.55, 10.4);
const CAM_ULT = new THREE.Vector3(0, 1.8, 9.2);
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
const rim = new THREE.DirectionalLight(0x7cc4ff, 1.7);
rim.position.set(-5, 4, -6);
scene.add(rim);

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
    if (viewP1) scene.remove(viewP1.group);
    viewP1 = buildFighter(src1.def);
    scene.add(viewP1.group);
  }
  if (!viewP2 || viewP2.def.id !== src2.def.id) {
    if (viewP2) scene.remove(viewP2.group);
    viewP2 = buildFighter(src2.def);
    scene.add(viewP2.group);
  }
  return [src1, src2];
}
game.hooks.flash = (side) => { if (side === 1 && viewP1) flashFighter(viewP1); if (side === 2 && viewP2) flashFighter(viewP2); };

// ---- 3D portrait snapshots (real models, rendered once at boot) ----
function snapshotPortraits() {
  const pr = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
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
  const pcam = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
  pcam.position.set(0.4, 1.45, 3.6);
  pcam.lookAt(0, 1.30, 0);
  const map = {};
  for (const def of FIGHTERS) {
    const view = buildFighter(def);
    const logical = { def, x: 640, y: 600, facing: 1, state: 'idle', stateT: 0, stateDur: 0, energy: 0 };
    applyPose(view, logical, 1200, 16);
    view.group.position.y = -0.12;
    pscene.add(view.group);
    pr.render(pscene, pcam);
    map[def.id] = pr.domElement.toDataURL('image/png');
    pscene.remove(view.group);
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
// Adaptive quality: software renderers (headless SwiftShader) run this scene
// at ~2 fps with shadows on. If the measured frame rate stays low, drop the
// shadow pass — the game stays fully playable and the look keeps its lights.
let fpsSamples = 0, fpsAccum = 0, perfChecked = false;
let timeScale = 1; // debug hook: speeds game time for scripted matches
const FULL_QUALITY = new URLSearchParams(location.search).has('full');
function perfCheck(rawDtSec) {
  if (perfChecked) return;
  fpsSamples++; fpsAccum += rawDtSec * 1000;
  if (fpsSamples >= 45) {
    perfChecked = true;
    const avgFps = 1000 / (fpsAccum / fpsSamples);
    window.__MW.fps = Math.round(avgFps);
    if (FULL_QUALITY) return; // screenshots: keep full shadows + resolution
    if (avgFps < 18) {
      renderer.shadowMap.enabled = false;
      key.castShadow = false;
      // render at 2/3 resolution in software rendering: fragment work is
      // the bottleneck there, and the canvas still displays at 1280x720
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5) * 0.66);
      renderer.setSize(W, H, false);
      window.__MW.lowPerf = true;
    }
  }
}

renderer.setAnimationLoop((loopT) => {
  const rawDt = lastLoopT ? Math.max(0, (loopT - lastLoopT) / 1000) : 0.016;
  lastLoopT = loopT;
  const dtMs = Math.min(100, rawDt * 1000) * timeScale;
  const now = performance.now();
  const G = game.G;
  perfCheck(rawDt);

  if (G.hitstop > 0) {
    G.hitstop -= dtMs;
  } else {
    const effDt = G.slowmo > 0 ? dtMs * 0.35 : dtMs;
    if (G.slowmo > 0) G.slowmo -= dtMs;
    game.update(effDt, now);
    fx.update(effDt);
    arena.update(effDt, now);
  }

  const [src1, src2] = ensureViews();
  applyPose(viewP1, src1, now, dtMs);
  applyPose(viewP2, src2, now, dtMs);
  routeScreen();
  if (G.p1 && G.p2) ui.updateHUD(G);

  // camera: follow the midpoint, dolly in during ultimates, shake on top
  const midX = (wx(src1.x) + wx(src2.x)) / 2;
  const k = 1 - Math.exp(-6 * (dtMs / 1000));
  smoothX += (THREE.MathUtils.clamp(midX * 0.5, -1.1, 1.1) - smoothX) * k;
  const ult = !!G.ultSeq;
  camTarget.lerp(ult ? CAM_ULT : CAM_BASE, 1 - Math.exp(-3.5 * (dtMs / 1000)));
  const shake = fx.shakeOffset();
  camera.position.set(camTarget.x + smoothX + shake.x, camTarget.y + shake.y, camTarget.z);
  const lookX = smoothX; // ultimate keeps both fighters framed (midpoint)
  lookTarget.lerp(new THREE.Vector3(lookX, ult ? 1.5 : 1.25, 0), 1 - Math.exp(-5 * (dtMs / 1000)));
  camera.lookAt(lookTarget);

  renderer.render(scene, camera);
  input.endFrame();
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
      fx.hitSpark(wx(f.x + (f === game.G.p1 ? 90 : -90)), (600 - (f.y - 130)) / 100, 0, f.def.colors.energy, true);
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
    if (!G.matchWinner) { G.p1.roundsWon = 2; G.matchWinner = G.p1; G.matchLoser = G.p2; }
    game.endMatch();
    return true;
  },
  toSelect() { game.G.screen = 'select'; game.G.selectStep = 0; game.G.selectP1 = 0; game.G.selectP2 = 1; return true; },
  toMenu() { game.toMenu(); return true; },
  timeScale(v) { timeScale = v; return true; },
  fighters: () => FIGHTERS.map((f) => f.id),
};
