// game.mjs — MYTHIC WARS combat engine: screens (menu / mode / select /
// intro / fight / roundEnd / results), rounds, combos, projectiles,
// ultimates, announcements. Combat runs in the original pixel coordinate
// space (1280x720, ground y=600) so every verified number — damage,
// ranges, hitstop, knockback, AI tuning — is unchanged; the 3D layer
// only maps those coordinates onto the arena (world x = (px-640)/100).
import { FIGHTERS, byId, attackDefs } from './data.mjs';
import { P1, P2 } from './input.mjs';
import { makeAI } from './ai.mjs';
import { SFX, startMusic, toggleMute } from './audio.mjs';

const W = 1280, GROUND = 600, ROUND_TIME = 60;
const wx = (px) => (px - 640) / 100;
const wy = (py) => (600 - py) / 100;
const EMPTY_INP = {
  left: false, right: false, up: false, down: false, block: false,
  light: false, heavy: false, special: false, dash: false, ultimate: false,
  jumpPressed: false, confirm: false,
};

function makeFighter(def, x, facing) {
  return {
    def, x, y: GROUND, vx: 0, vy: 0, facing,
    hp: def.stats.hp, maxHp: def.stats.hp, ghostHp: def.stats.hp,
    energy: 0, roundsWon: 0,
    state: 'idle', stateT: 0, stateDur: 0,
    attack: null, attackHit: false, attackKind: null, projSpawned: false,
    hitstun: 0, blockstun: 0, onGround: true,
    dashCd: 0, dashTime: 0, invuln: 0,
    combo: 0, comboTimer: 0, maxCombo: 0, totalDamage: 0,
    aura: false, energyGlow: false, ultAnim: 0, debugFreeze: false,
  };
}

export class Game {
  constructor(input, fx, ui) {
    this.input = input;
    this.fx = fx;
    this.ui = ui;
    this.hooks = { flash: () => {} }; // main wires hit-flash onto the 3D rig
    this.G = {
      screen: 'menu', mode: '1p',
      p1: null, p2: null, ai: null,
      round: 1, timer: ROUND_TIME, timerAcc: 0,
      announce: null, announceT: 0, announceDur: 0,
      hitstop: 0, slowmo: 0, ultSeq: null,
      projectiles: [], warnings: [],
      combo: { count: 0, side: 1, timer: 0 }, comboBreak: 0,
      selectP1: 0, selectP2: 1, selectStep: 0,
      selectTimer: 0, menuSel: 0, modeSel: 0, resultSel: 0,
      matchWinner: null, matchLoser: null, roundWinner: null,
      time: 0, muted: false, showHowto: false,
      introT: 0, roundEndT: 0,
    };
  }

  announce(text, sub, dur, color) {
    const G = this.G;
    G.announce = { text, sub: sub || '', color: color || '#ffd94a' };
    G.announceT = 0; G.announceDur = dur || 1100;
  }

  // ---- match flow ----
  startMatch(p1id, p2id, mode) {
    const G = this.G;
    G.mode = mode;
    G.p1 = makeFighter(byId(p1id), 420, 1);
    G.p2 = makeFighter(byId(p2id), 860, -1);
    G.ai = mode === '1p' ? makeAI('normal') : null;
    G.round = 1; G.projectiles = []; G.warnings = [];
    G.combo = { count: 0, side: 1, timer: 0 }; G.comboBreak = 0;
    G.matchWinner = null; G.matchLoser = null;
    this.fx.clear();
    this.startRound();
  }

  startRound() {
    const G = this.G;
    G.p1.x = 420; G.p2.x = 860;
    G.p1.y = G.p2.y = GROUND; G.p1.vx = G.p2.vx = 0; G.p1.vy = G.p2.vy = 0;
    G.p1.hp = G.p1.maxHp; G.p2.hp = G.p2.maxHp;
    G.p1.ghostHp = G.p1.maxHp; G.p2.ghostHp = G.p2.maxHp;
    G.p1.energy *= 0.5; G.p2.energy *= 0.5;
    G.p1.state = G.p2.state = 'idle'; G.p1.stateT = G.p2.stateT = 0;
    G.p1.stateDur = G.p2.stateDur = 0;
    G.p1.hitstun = G.p2.hitstun = 0;
    G.p1.debugFreeze = G.p2.debugFreeze = false;
    G.p1.facing = 1; G.p2.facing = -1;
    G.timer = ROUND_TIME; G.timerAcc = 0;
    G.projectiles = []; G.warnings = []; G.ultSeq = null;
    G.screen = 'intro';
    this.announce(G.round === 3 ? 'FINAL ROUND' : 'ROUND ' + G.round, 'THE ETERNAL ARENA', 1200);
    SFX.countdown();
    G.introT = 0;
  }

  endRound(winner) {
    const G = this.G;
    G.roundWinner = winner;
    winner.roundsWon++;
    const loser = winner === G.p1 ? G.p2 : G.p1;
    loser.state = 'ko'; loser.stateT = 0; loser.stateDur = 99999;
    winner.state = 'win'; winner.stateT = 0; winner.stateDur = 99999;
    G.screen = 'roundEnd';
    this.announce('FINISH!', winner.def.name + ' TAKES ROUND ' + G.round, 1600, '#ff4040');
    SFX.explosion();
    this.fx.addShake(12);
    G.roundEndT = 0;
    if (winner.roundsWon >= 2) {
      G.matchWinner = winner;
      G.matchLoser = loser;
    }
  }

  endMatch() {
    const G = this.G;
    G.screen = 'results';
    G.resultSel = 0;
    if (G.matchWinner === G.p1) SFX.victory(); else SFX.defeat();
    this.ui.fillResults(G);
  }

  toMenu() {
    const G = this.G;
    G.screen = 'menu'; G.menuSel = 0; G.showHowto = false;
    G.p1 = G.p2 = null; G.matchWinner = null; G.matchLoser = null;
    this.fx.clear();
    startMusic();
  }

  // ---- combat ----
  bodyRect(f) {
    const w = 84, h = 210 * (f.def.height || 1);
    let top = f.y - h;
    if (f.state === 'crouch') top = f.y - h * 0.72;
    if (f.state === 'ko') { top = f.y - 60; }
    return { x: f.x - w / 2, y: top, w: f.state === 'ko' ? 150 : w, h: f.y - top };
  }

  startAttack(f, kind) {
    const defs = attackDefs(f.def);
    const a = defs[kind];
    if (kind === 'special' && f.energy < a.cost) return false;
    if (kind === 'ultimate' && f.energy < a.cost) return false;
    if (kind === 'special') f.energy -= a.cost;
    if (kind === 'ultimate') f.energy = 0;
    f.attack = a; f.attackKind = kind; f.attackHit = false; f.projSpawned = false;
    f.state = kind === 'ultimate' ? 'ultimate' : kind;
    f.stateT = 0; f.stateDur = a.startup + a.active + a.recovery;
    f.vx = 0;
    if (kind === 'special') SFX.special();
    if (kind === 'ultimate') this.beginUltimate(f);
    return true;
  }

  beginUltimate(f) {
    const G = this.G;
    const foe = f === G.p1 ? G.p2 : G.p1;
    G.ultSeq = { caster: f, target: foe, t: 0, dur: 1500, hitDone: false };
    G.slowmo = 1000;
    SFX.ultimate();
    this.announce(f.def.ultimate, f.def.name + ' UNLEASHES THE ULTIMATE', 1500, f.def.colors.energy);
  }

  resolveUltimateHit() {
    const G = this.G;
    const u = G.ultSeq;
    if (!u || u.hitDone) return;
    u.hitDone = true;
    const f = u.caster, foe = u.target;
    const dist = Math.abs(foe.x - f.x);
    const id = f.def.id;
    const fx = this.fx;
    if (id === 'gatotkaca') {
      fx.skyStrike(wx(foe.x), wy(foe.y - 120));
      fx.burst(wx(foe.x), wy(foe.y - 60), 0.5, '#ffe45e', 40, 4, 1100);
    } else if (id === 'wukong') {
      for (let i = -1; i <= 1; i++) fx.burst(wx(f.x + i * 90), wy(f.y - 100), 0.5, '#ff9a3d', 16, 3, 1000);
      fx.ring(wx(foe.x), 0.06, 0, '#ff9a3d', 2.6, 900);
      fx.hitSpark(wx(foe.x), wy(foe.y - 110), 0, '#ff9a3d', true);
    } else if (id === 'anubis') {
      fx.burst(wx(foe.x), wy(foe.y - 100), 0.5, '#b14dff', 40, 4, 1100);
      fx.ring(wx(foe.x), 0.06, 0, '#b14dff', 2.8, 900);
      this.ui.flash('#b14dff', 0.3);
    } else {
      fx.skyStrike(wx(foe.x), wy(foe.y - 140), 0x7cc4ff);
      fx.skyStrike(wx(foe.x + 80), wy(foe.y - 100), 0x7cc4ff);
      fx.ring(wx(foe.x), 0.06, 0, '#7cc4ff', 3.0, 900);
    }
    if (dist < 620) this.applyHit(f, foe, u.caster.attack, true);
    else this.ui.floatText(foe.x, foe.y - 220, 'DODGED!', '#9fd8ff');
    fx.addShake(16);
    SFX.explosion();
  }

  spawnSpecialProjectile(f) {
    const G = this.G;
    const id = f.def.id;
    const dir = f.facing;
    if (id === 'thor') {
      const foe = f === G.p1 ? G.p2 : G.p1;
      G.warnings.push({ x: foe.x, t: 0, dur: 380, owner: f });
      return;
    }
    const y = f.y - 120;
    const slot = this.fx.projectileSlot(f.def.colors.energy);
    G.projectiles.push({
      x: f.x + dir * 60, y, vx: dir * (id === 'wukong' ? 11 : 8.5),
      owner: f, dmg: f.def.stats.specialDmg, kind: id, r: id === 'wukong' ? 26 : 18,
      color: f.def.colors.energy, spin: 0, life: 1600, slot,
    });
    this.fx.burst(wx(f.x + dir * 60), wy(y), 0.5, f.def.colors.energy, 10, 5, 300);
  }

  applyHit(att, vic, a, isUlt) {
    const G = this.G;
    const blocked = vic.state === 'block' && vic.facing === -att.facing && vic.onGround && !isUlt;
    const dmg = blocked ? Math.max(2, Math.round(a.dmg * 0.08)) : a.dmg;
    vic.hp = Math.max(0, vic.hp - dmg);
    att.totalDamage += dmg;
    att.energy = Math.min(100, att.energy + (blocked ? 3 : 8));
    vic.energy = Math.min(100, vic.energy + 5);
    const hx = vic.x - att.facing * 40, hy = vic.y - 120;
    if (blocked) {
      vic.blockstun = 260;
      this.fx.hitSpark(wx(hx), wy(hy), 0, '#9fd8ff', false);
      SFX.block();
      vic.vx = att.facing * 2;
      this.registerCombo(att, false);
    } else {
      vic.hitstun = a.hstun;
      vic.state = 'hit'; vic.stateT = 0; vic.stateDur = a.hstun;
      vic.vx = att.facing * a.kb; vic.vy = -a.kb * 0.35;
      this.hooks.flash(vic === G.p1 ? 1 : 2);
      this.fx.hitSpark(wx(hx), wy(hy), 0, att.def.colors.energy, a.dmg >= 90 || isUlt);
      this.fx.dust(wx(vic.x), 0, 8);
      if (a.dmg >= 90) SFX.heavy(); else SFX.light();
      G.hitstop = a.hs;
      this.registerCombo(att, true);
      this.ui.floatText(hx, hy - 30, String(dmg), '#ffffff');
      if (att.attackKind === 'special' && att.def.id === 'anubis') {
        vic.x += att.facing * -70; // soul chain drags the foe closer
      }
    }
    if (vic.hp <= 0) this.endRound(att);
  }

  registerCombo(att, landed) {
    const G = this.G;
    const side = att === G.p1 ? 1 : 2;
    if (!landed) {
      if (G.combo.count >= 2 && G.combo.side === side) G.comboBreak = 900;
      if (G.combo.side === side) G.combo.count = 0;
      return;
    }
    if (G.combo.side === side && G.combo.timer > 0) G.combo.count++;
    else { G.combo.count = 1; G.combo.side = side; }
    G.combo.timer = 1400;
    att.combo = G.combo.count;
    if (G.combo.count > att.maxCombo) att.maxCombo = G.combo.count;
  }

  // Swept active-window test: at low frame rates stateT can jump past the
  // whole active window in one frame, so a hit counts if the window was
  // crossed between the previous frame and this one — not only while
  // stateT sits inside it.
  checkMeleeHit(att, vic, dt) {
    if (!att.attack || att.attackHit) return;
    if (att.attackKind === 'ultimate') return; // ultimate damage comes only from resolveUltimateHit
    const a = att.attack;
    const t = att.stateT;
    if (t < a.startup || t - dt > a.startup + a.active) return;
    const reach = a.range;
    const front = att.x + att.facing * reach;
    const r = this.bodyRect(vic);
    const hitX = att.facing > 0 ? (front >= r.x && att.x <= r.x + r.w) : (front <= r.x + r.w && att.x >= r.x);
    const hitY = (att.y - 170) < r.y + r.h && att.y > r.y;
    if (hitX && hitY) {
      att.attackHit = true;
      this.applyHit(att, vic, a, att.attackKind === 'ultimate');
    }
  }

  updateFighter(f, foe, inp, dt) {
    const G = this.G;
    if (!f.debugFreeze) f.stateT += dt;
    f.dashCd = Math.max(0, f.dashCd - dt);
    f.invuln = Math.max(0, f.invuln - dt);
    if (f.ghostHp > f.hp) f.ghostHp = Math.max(f.hp, f.ghostHp - dt * 0.06);
    if (f.comboTimer > 0) f.comboTimer -= dt;
    if (f.energy < 100) f.energy = Math.min(100, f.energy + dt * 0.0015);

    if (f.hitstun > 0) {
      f.hitstun -= dt;
      if (f.hitstun <= 0 && f.state === 'hit') { f.state = 'idle'; f.stateT = 0; }
    }
    if (f.blockstun > 0) {
      f.blockstun -= dt;
      if (f.blockstun <= 0 && f.state === 'block') { f.state = 'idle'; f.stateT = 0; }
    }
    const busy = f.state === 'light' || f.state === 'heavy' || f.state === 'special' || f.state === 'ultimate';
    const stunned = f.hitstun > 0 || f.blockstun > 0;
    if (f.state === 'ko' || f.state === 'win') { /* stays busy */ }

    if (!busy && !stunned && f.onGround) f.facing = foe.x >= f.x ? 1 : -1;

    const atkState = f.state === 'light' || f.state === 'heavy' || f.state === 'special' || f.state === 'ultimate';
    if (atkState && !f.debugFreeze && f.stateT >= f.stateDur) {
      const missed = f.attack && !f.attackHit && f.attackKind !== 'ultimate';
      if (missed && (f.attackKind === 'light' || f.attackKind === 'heavy')) {
        if (G.combo.side === (f === G.p1 ? 1 : 2) && G.combo.count >= 2) G.comboBreak = 900;
        if (G.combo.side === (f === G.p1 ? 1 : 2)) G.combo.count = 0;
      }
      f.state = 'idle'; f.stateT = 0; f.attack = null; f.attackKind = null;
    }
    if (f.state === 'special' && f.attack && !f.projSpawned && f.stateT >= f.attack.startup) {
      f.projSpawned = true;
      this.spawnSpecialProjectile(f);
    }
    if (f.state !== 'special') f.projSpawned = false;

    if (!busy && !stunned && !f.debugFreeze) {
      const speed = f.def.stats.speed;
      if (f.state === 'crouch' && inp.down) { /* stay crouched */ }
      else if (inp.down && f.onGround) { f.state = 'crouch'; f.stateT = 0; }
      else if (f.state === 'crouch' && !inp.down) { f.state = 'idle'; f.stateT = 0; }

      if (inp.block && f.onGround && f.state !== 'crouch') { f.state = 'block'; f.stateT = 0; }
      else if (f.state === 'block' && !inp.block) { f.state = 'idle'; f.stateT = 0; }

      if (inp.jumpPressed && f.onGround && f.state !== 'crouch') {
        f.vy = -f.def.stats.jump; f.onGround = false; f.state = 'jump'; f.stateT = 0;
        SFX.jump(); this.fx.dust(wx(f.x), 0, 6);
      }
      if (inp.dash && f.dashCd <= 0 && f.onGround) {
        f.dashCd = 420; f.dashTime = 160;
        f.vx = (inp.left ? -1 : inp.right ? 1 : f.facing) * 13;
        SFX.dash(); this.fx.dust(wx(f.x), 0, 8);
      }
      if (inp.light) this.startAttack(f, 'light');
      else if (inp.heavy) this.startAttack(f, 'heavy');
      else if (inp.special) this.startAttack(f, 'special');
      else if (inp.ultimate) this.startAttack(f, 'ultimate');

      if (f.onGround && f.state !== 'crouch' && f.state !== 'block') {
        let mv = 0;
        if (inp.left) mv -= 1;
        if (inp.right) mv += 1;
        f.vx = mv * speed;
        if (mv !== 0 && f.state === 'idle') { f.state = 'walk'; f.stateT = 0; }
        if (mv === 0 && f.state === 'walk') { f.state = 'idle'; f.stateT = 0; }
      } else if (f.onGround && (f.state === 'crouch' || f.state === 'block')) {
        f.vx = 0;
      }
    }

    if (f.dashTime > 0) f.dashTime -= dt;
    f.x += f.vx * (dt / 16);
    if (!f.onGround) {
      f.vy += 0.55 * (dt / 16);
      f.y += f.vy * (dt / 16);
      if (f.y >= GROUND) {
        f.y = GROUND; f.vy = 0; f.onGround = true;
        if (f.state === 'jump') { f.state = 'idle'; f.stateT = 0; }
        this.fx.dust(wx(f.x), 0, 5);
      }
    }
    f.x = Math.max(70, Math.min(W - 70, f.x));
    const minDist = 74;
    if (Math.abs(f.x - foe.x) < minDist && f.y > GROUND - 30 && foe.y > GROUND - 30) {
      const push = (minDist - Math.abs(f.x - foe.x)) / 2;
      if (f.x < foe.x) { f.x -= push; foe.x += push; } else { f.x += push; foe.x -= push; }
      f.x = Math.max(70, Math.min(W - 70, f.x));
      foe.x = Math.max(70, Math.min(W - 70, foe.x));
    }
    f.aura = f.energy >= 100;
    f.energyGlow = f.state === 'special' || f.state === 'ultimate';
  }

  updateProjectiles(dt) {
    const G = this.G;
    for (let i = G.projectiles.length - 1; i >= 0; i--) {
      const pr = G.projectiles[i];
      pr.life -= dt; pr.spin += dt * 0.02;
      pr.x += pr.vx * (dt / 16);
      const foe = pr.owner === G.p1 ? G.p2 : G.p1;
      const r = this.bodyRect(foe);
      if (pr.slot) {
        pr.slot.group.position.set(wx(pr.x), wy(pr.y), 0.35);
        pr.slot.group.rotation.z = pr.spin;
      }
      if (pr.x > r.x - pr.r && pr.x < r.x + r.w + pr.r && pr.y > r.y && pr.y < r.y + r.h) {
        this.applyHit(pr.owner, foe, { dmg: pr.dmg, kb: 8, hs: 90, hstun: 340 }, false);
        this.fx.hitSpark(wx(pr.x), wy(pr.y), 0, pr.color, true);
        this.fx.releaseProjectile(pr.slot);
        G.projectiles.splice(i, 1);
        continue;
      }
      if (pr.life <= 0 || pr.x < -40 || pr.x > W + 40) {
        this.fx.releaseProjectile(pr.slot);
        G.projectiles.splice(i, 1);
      }
    }
    for (let j = G.warnings.length - 1; j >= 0; j--) {
      const w = G.warnings[j];
      w.t += dt;
      if (w.t >= w.dur) {
        this.fx.skyStrike(wx(w.x), wy(GROUND - 130), 0x7cc4ff);
        const foe2 = w.owner === G.p1 ? G.p2 : G.p1;
        if (Math.abs(foe2.x - w.x) < 120 && foe2.onGround) {
          this.applyHit(w.owner, foe2, { dmg: w.owner.def.stats.specialDmg, kb: 10, hs: 110, hstun: 400 }, false);
        }
        G.warnings.splice(j, 1);
      }
    }
    if (G.warnings.length) this.fx.showWarning(wx(G.warnings[0].x));
    else this.fx.hideWarning();
  }

  // ---- screen updates ----
  updateMenu() {
    const G = this.G, inp = this.input;
    if (inp.wasPressed('ArrowUp') || inp.wasPressed('KeyW')) { G.menuSel = (G.menuSel + 2) % 3; SFX.select(); }
    if (inp.wasPressed('ArrowDown') || inp.wasPressed('KeyS')) { G.menuSel = (G.menuSel + 1) % 3; SFX.select(); }
    if (inp.wasPressed('Enter') || inp.wasPressed('KeyJ')) {
      if (G.showHowto) { G.showHowto = false; return; }
      this.menuPick(G.menuSel);
    }
    if (inp.wasPressed('Escape')) G.showHowto = false;
    this.ui._highlightMenu(G.menuSel);
  }
  menuPick(i) {
    const G = this.G;
    SFX.select();
    G.menuSel = i;
    if (i === 0) { G.screen = 'mode'; G.modeSel = 0; }
    else if (i === 1) G.showHowto = !G.showHowto;
    else { G.muted = toggleMute(); }
  }
  updateMode() {
    const G = this.G, inp = this.input;
    if (inp.wasPressed('ArrowLeft') || inp.wasPressed('KeyA')) { G.modeSel = 0; SFX.select(); }
    if (inp.wasPressed('ArrowRight') || inp.wasPressed('KeyD')) { G.modeSel = 1; SFX.select(); }
    if (inp.wasPressed('Enter') || inp.wasPressed('KeyJ')) this.modePick(G.modeSel);
    if (inp.wasPressed('Escape')) G.screen = 'menu';
    this.ui._highlightMode(G.modeSel);
  }
  modePick(i) {
    const G = this.G;
    SFX.select();
    G.modeSel = i;
    G.mode = i === 0 ? '1p' : '2p';
    G.screen = 'select'; G.selectStep = 0; G.selectP1 = 0; G.selectP2 = 1; G.selectTimer = 0;
  }
  updateSelect(dt) {
    const G = this.G, inp = this.input;
    const step = G.selectStep;
    const cur = step === 0 ? 'selectP1' : 'selectP2';
    const left = step === 0 ? ['KeyA', 'ArrowLeft'] : (G.mode === '2p' ? ['ArrowLeft'] : []);
    const right = step === 0 ? ['KeyD', 'ArrowRight'] : (G.mode === '2p' ? ['ArrowRight'] : []);
    const confirm = step === 0 ? ['KeyJ', 'Enter'] : (G.mode === '2p' ? ['Comma', 'Enter'] : []);
    for (const c of left) if (inp.wasPressed(c)) { G[cur] = (G[cur] + 3) % 4; SFX.select(); }
    for (const c of right) if (inp.wasPressed(c)) { G[cur] = (G[cur] + 1) % 4; SFX.select(); }
    for (const c of confirm) if (inp.wasPressed(c)) this.selectConfirm();
    if (inp.wasPressed('Escape')) {
      if (step === 1) G.selectStep = 0; else G.screen = 'mode';
    }
    if (step === 1 && G.mode === '1p') {
      G.selectTimer += dt;
      if (G.selectTimer > 700) {
        const pool = [0, 1, 2, 3].filter((i) => i !== G.selectP1);
        G.selectP2 = pool[Math.floor(Math.random() * pool.length)];
        G.selectTimer = 0;
        this.startMatch(FIGHTERS[G.selectP1].id, FIGHTERS[G.selectP2].id, '1p');
      }
    }
    this.ui.setSelect(G.selectStep, G.selectP1, G.selectP2, G.mode, G.selectStep >= 1);
  }
  selectCard(i) {
    const G = this.G;
    const cur = G.selectStep === 0 ? 'selectP1' : 'selectP2';
    G[cur] = i;
    SFX.select();
    this.ui.setSelect(G.selectStep, G.selectP1, G.selectP2, G.mode, G.selectStep >= 1);
  }
  selectConfirm() {
    const G = this.G;
    SFX.select();
    if (G.selectStep === 0) { G.selectStep = 1; G.selectTimer = 0; }
    else this.startMatch(FIGHTERS[G.selectP1].id, FIGHTERS[G.selectP2].id, G.mode);
  }
  updateIntro(dt) {
    const G = this.G;
    G.introT += dt;
    if (G.introT > 1250) {
      G.screen = 'fight';
      this.announce('FIGHT!', '', 700, '#ffffff');
      SFX.fight();
    }
  }
  updateFight(dt) {
    const G = this.G;
    G.timerAcc += dt;
    if (G.timerAcc >= 1000) {
      G.timerAcc -= 1000; G.timer--;
      if (G.timer <= 0) {
        const w = G.p1.hp === G.p2.hp ? (Math.random() < 0.5 ? G.p1 : G.p2) : (G.p1.hp > G.p2.hp ? G.p1 : G.p2);
        this.endRound(w);
        return;
      }
    }
    if (G.ultSeq) {
      G.ultSeq.t += dt;
      if (G.ultSeq.t > 700 && !G.ultSeq.hitDone) this.resolveUltimateHit();
      if (G.ultSeq.t >= G.ultSeq.dur) G.ultSeq = null;
    }
    const p1in = this.input.readPlayer(P1);
    let p2in;
    if (G.mode === '2p') p2in = this.input.readPlayer(P2);
    else {
      G.ai.update(G.p2, G.p1, dt);
      p2in = G.ai.toInput(G.p2, G.p1);
      if (G.ai.plan === 'light' || G.ai.plan === 'heavy' || G.ai.plan === 'special' || G.ai.plan === 'ultimate') {
        if (Math.random() < 0.5) { p2in.light = p2in.heavy = p2in.special = p2in.ultimate = false; }
      }
    }
    this.updateFighter(G.p1, G.p2, p1in, dt);
    this.updateFighter(G.p2, G.p1, p2in, dt);
    this.checkMeleeHit(G.p1, G.p2, dt);
    this.checkMeleeHit(G.p2, G.p1, dt);
    this.updateProjectiles(dt);
    if (this.input.wasPressed('Escape')) this.toMenu();
    if (this.input.wasPressed('KeyM')) { G.muted = toggleMute(); }
  }
  updateRoundEnd(dt) {
    const G = this.G;
    G.roundEndT += dt;
    this.updateFighter(G.p1, G.p2, EMPTY_INP, dt);
    this.updateFighter(G.p2, G.p1, EMPTY_INP, dt);
    if (G.roundEndT > 2100) {
      if (G.matchWinner) this.endMatch();
      else { G.round++; this.startRound(); }
    }
  }
  updateResults() {
    const G = this.G, inp = this.input;
    if (inp.wasPressed('ArrowLeft') || inp.wasPressed('KeyA')) { G.resultSel = (G.resultSel + 2) % 3; SFX.select(); }
    if (inp.wasPressed('ArrowRight') || inp.wasPressed('KeyD')) { G.resultSel = (G.resultSel + 1) % 3; SFX.select(); }
    if (inp.wasPressed('Enter') || inp.wasPressed('KeyJ')) this.resultPick(G.resultSel);
    this.ui.highlightResults(G.resultSel);
  }
  resultPick(i) {
    const G = this.G;
    SFX.select();
    G.resultSel = i;
    if (i === 0) this.startMatch(G.p1.def.id, G.p2.def.id, G.mode);
    else if (i === 1) {
      G.screen = 'select'; G.selectStep = 0; G.selectP1 = 0; G.selectP2 = 1; G.selectTimer = 0;
    } else this.toMenu();
  }

  // ---- per-frame update (called by main; hitstop/slowmo handled there) ----
  update(dt, now) {
    const G = this.G;
    if (G.announce) {
      G.announceT += dt;
      if (G.announceT >= G.announceDur) G.announce = null;
    }
    if (G.combo.timer > 0) { G.combo.timer -= dt; if (G.combo.timer <= 0) G.combo.count = 0; }
    if (G.comboBreak > 0) G.comboBreak -= dt;
    switch (G.screen) {
      case 'menu': this.updateMenu(); break;
      case 'mode': this.updateMode(); break;
      case 'select': this.updateSelect(dt); break;
      case 'intro': this.updateIntro(dt); break;
      case 'fight': this.updateFight(dt); break;
      case 'roundEnd': this.updateRoundEnd(dt); break;
      case 'results': this.updateResults(); break;
      default: break;
    }
  }

  state() {
    const G = this.G;
    return {
      screen: G.screen, mode: G.mode, round: G.round, timer: G.timer,
      p1: G.p1 ? { id: G.p1.def.id, hp: Math.round(G.p1.hp), energy: Math.round(G.p1.energy), x: Math.round(G.p1.x), state: G.p1.state, roundsWon: G.p1.roundsWon, maxCombo: G.p1.maxCombo, totalDamage: G.p1.totalDamage } : null,
      p2: G.p2 ? { id: G.p2.def.id, hp: Math.round(G.p2.hp), energy: Math.round(G.p2.energy), x: Math.round(G.p2.x), state: G.p2.state, roundsWon: G.p2.roundsWon, maxCombo: G.p2.maxCombo, totalDamage: G.p2.totalDamage } : null,
      combo: { count: G.combo.count, side: G.combo.side },
      matchWinner: G.matchWinner ? G.matchWinner.def.id : null,
      announce: G.announce ? G.announce.text : null,
    };
  }
}
