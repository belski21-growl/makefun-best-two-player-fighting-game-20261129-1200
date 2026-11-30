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
    dashCd: 0, dashTime: 0, invuln: 0, buffered: null,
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
      hitstop: 0, slowmo: 0, ultSeqs: [null, null], roundOver: false,
      projectiles: [], warnings: [],
      combo: { count: 0, side: 1, timer: 0 }, comboBreak: 0,
      selectP1: 0, selectP2: 1, selectStep: 0,
      selectTimer: 0, menuSel: 0, modeSel: 0, resultSel: 0,
      matchWinner: null, matchLoser: null, roundWinner: null,
      time: 0, muted: false, showHowto: false,
      introT: 0, roundEndT: 0,
    };
  }

  announce(text, sub, dur, color, ult) {
    const G = this.G;
    G.announce = { text, sub: sub || '', color: color || '#ffd94a', ult: !!ult };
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
    // m3: full combat/visual cleanup — no stale attack, dash, combo or
    // projectile state may leak from the previous round.
    for (const f of [G.p1, G.p2]) {
      f.attack = null; f.attackKind = null; f.attackHit = false; f.projSpawned = false;
      f.blockstun = 0; f.dashTime = 0; f.dashCd = 0; f.invuln = 0; f.buffered = null;
      f.combo = 0; f.comboTimer = 0; f.aura = false; f.energyGlow = false; f.ultAnim = 0;
    }
    for (const pr of G.projectiles) this.fx.releaseProjectile(pr.slot);
    G.projectiles = []; G.warnings = []; G.ultSeqs = [null, null];
    G.combo = { count: 0, side: 1, timer: 0 }; G.comboBreak = 0;
    G.roundOver = false;
    this.fx.clear();
    G.timer = ROUND_TIME; G.timerAcc = 0;
    G.screen = 'intro';
    this.announce(G.round === 3 ? 'FINAL ROUND' : 'ROUND ' + G.round, 'THE ETERNAL ARENA', 1200);
    SFX.countdown();
    G.introT = 0;
  }

  endRound(winner) {
    const G = this.G;
    // M3: atomic single resolution — a second endRound (same update, later
    // projectile, timeout) is rejected outright.
    if (G.roundOver || G.screen === 'roundEnd' || G.screen === 'results') return;
    G.roundOver = true;
    // Cancel any in-flight ultimates and clear attacks: nothing may hit
    // after the round is decided.
    G.ultSeqs = [null, null];
    for (const pr of G.projectiles) this.fx.releaseProjectile(pr.slot);
    G.projectiles = []; G.warnings = [];
    this.fx.hideWarning();
    for (const f of [G.p1, G.p2]) {
      f.attack = null; f.attackKind = null; f.attackHit = false; f.projSpawned = false;
      f.buffered = null; f.hitstun = 0; f.blockstun = 0; f.dashTime = 0;
    }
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
    // H5: stage the victory — winner left, loser right (KO pose), both
    // flanking the stats card instead of hiding behind it.
    if (G.matchWinner && G.matchLoser) {
      G.matchWinner.x = 400; G.matchLoser.x = 880;
      G.matchWinner.y = G.matchLoser.y = 600;
      G.matchWinner.facing = 1; G.matchLoser.facing = -1;
    }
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
    const slot = f === G.p1 ? 0 : 1;
    // B1: capture the attack data NOW. resolveUltimateHit() must never read
    // f.attack at resolve time — it may be null (interrupted) or a
    // different attack by then. M4: one sequence slot per player, so two
    // simultaneous ultimates never overwrite each other.
    const a = f.attack || attackDefs(f.def).ultimate;
    G.ultSeqs[slot] = {
      caster: f, target: foe, t: 0, dur: 1500, hitDone: false, fxT: 0,
      atk: { dmg: a.dmg, kb: a.kb, hs: a.hs, hstun: a.hstun },
      id: f.def.id, color: f.def.colors.energy,
    };
    G.slowmo = 1000;
    SFX.ultimate();
    this.announce(f.def.ultimate, f.def.name + ' UNLEASHES THE ULTIMATE', 1800, f.def.colors.energy, true);
  }

  resolveUltimateHit(u) {
    const G = this.G;
    // B1: resolve ONLY from the captured snapshot. If the caster was
    // interrupted the sequence is already cancelled (see applyHit) and
    // this never runs; every reference is validated before use.
    if (!u || u.hitDone || !u.caster || !u.target) return;
    if (G.roundOver || G.screen !== 'fight') return;
    u.hitDone = true;
    const f = u.caster, foe = u.target;
    const dist = Math.abs(foe.x - f.x);
    const id = u.id;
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
    // Concentrated impact flash at the point of contact.
    fx.impactFlash(wx(foe.x), wy(foe.y - 110), u.color);
    fx.speedLinesAt(wx(foe.x), wy(foe.y - 110), u.color);
    // r4/Hermes: airborne shockwave ring centred ON the contact point —
    // the flat ground ring alone read as a floor decal.
    fx.ringAir(wx(foe.x), wy(foe.y - 110), u.color, 2.2, 900);
    fx.sparkBurst(wx(foe.x), wy(foe.y - 110), u.color);
    if (dist < 620) {
      this.applyHit(f, foe, u.atk, true);
      // r3 cinematic impact hit-stop: extends the attack's own 220 ms
      // hitstop to ~700 ms at the exact impact moment, using the same
      // verified hitstop mechanism the main loop already consumes.
      // Cinematic only — no damage, frame data or hitstop mechanics change.
      G.hitstop = 700;
      this.ui.flash('#ffffff', 0.55);
    } else this.ui.floatText(foe.x, foe.y - 220, 'DODGED!', '#9fd8ff');
    fx.addShake(16);
    SFX.explosion();
    // r4: if the shot script armed the in-game freeze, freeze NOW, inside
    // the resolving step — a freeze requested from outside lands a whole
    // headless frame (~500-1000 ms of sim) late, by which time both
    // fighters have already left the strike/hit poses (r3's setup frame).
    // The 700 ms hitstop already blocks further updates this frame, so
    // the poses stay exactly at the impact moment. Staging only.
    this.hooks.onUltHit?.();
  }

  // Cancel a fighter's ultimate sequence (interrupted mid-cast). The
  // captured snapshot dies with it, so no stale resolve can fire later.
  cancelUltimate(f) {
    const G = this.G;
    const slot = f === G.p1 ? 0 : 1;
    if (G.ultSeqs[slot] && G.ultSeqs[slot].caster === f) G.ultSeqs[slot] = null;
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
    // M3: once the round is decided, no further damage may land.
    if (G.roundOver || G.screen !== 'fight') return;
    // B1: defensive validation — never dereference a destroyed attack.
    if (!att || !vic || !a || typeof a.dmg !== 'number') return;
    // M2: a victim entering hitstun drops their own attack outright, so a
    // leftover attack can never land as a ghost hit later. If the victim
    // was mid-ultimate, the ultimate is cancelled with it (B1: an
    // interrupted attack cannot continue applying damage).
    if (vic.attackKind === 'ultimate') this.cancelUltimate(vic);
    vic.attack = null; vic.attackKind = null; vic.attackHit = false; vic.projSpawned = false;
    vic.buffered = null;
    const blocked = vic.state === 'block' && vic.facing === -att.facing && vic.onGround && !isUlt;
    const dmg = blocked ? Math.max(2, Math.round(a.dmg * 0.08)) : a.dmg;
    vic.hp = Math.max(0, vic.hp - dmg);
    att.totalDamage += dmg;
    att.energy = Math.min(100, att.energy + (blocked ? 3 : 8));
    vic.energy = Math.min(100, vic.energy + 5);
    const hx = vic.x - att.facing * 40, hy = vic.y - 120;
    if (blocked) {
      vic.blockstun = 260;
      this.fx.hitSpark(wx(hx), wy(hy), 0, '#9fd8ff', false, att.facing);
      SFX.block();
      vic.vx = att.facing * 2;
      this.registerCombo(att, false, vic);
    } else {
      vic.hitstun = a.hstun;
      vic.state = 'hit'; vic.stateT = 0; vic.stateDur = a.hstun;
      vic.vx = att.facing * a.kb; vic.vy = -a.kb * 0.35;
      this.hooks.flash(vic === G.p1 ? 1 : 2);
      this.fx.hitSpark(wx(hx), wy(hy), 0, att.def.colors.energy, a.dmg >= 90 || isUlt, att.facing);
      this.fx.dust(wx(vic.x), 0, 8);
      if (a.dmg >= 90) SFX.heavy(); else SFX.light();
      G.hitstop = a.hs;
      this.registerCombo(att, true, vic);
      this.ui.floatText(hx, hy - 30, String(dmg), '#ffffff');
      // r4: record the last landed hit so a staged still can re-show the
      // genuine damage number that fired at impact (it fades in 950 ms
      // of wall time; headless capture lands after that). Values only —
      // no mechanic change.
      G.lastHit = { dmg, x: hx, y: hy - 30 };
      if (att.attackKind === 'special' && att.def.id === 'anubis') {
        vic.x += att.facing * -70; // soul chain drags the foe closer
      }
    }
    if (vic.hp <= 0) this.endRound(att);
  }

  registerCombo(att, landed, vic) {
    const G = this.G;
    const side = att === G.p1 ? 1 : 2;
    if (!landed) {
      if (G.combo.count >= 2 && G.combo.side === side) G.comboBreak = 900;
      if (G.combo.side === side) G.combo.count = 0;
      return;
    }
    // M6: a combo only continues while the victim's hitstun is UNBROKEN.
    // vic.hitstun here is the stun REMAINING from the previous hit (this
    // hit has not set its own stun yet); if the victim already recovered,
    // the hit starts a brand-new combo.
    const continuing = G.combo.side === side && G.combo.count > 0
      && G.combo.timer > 0 && vic && vic.hitstun > 0 && vic.state === 'hit';
    if (continuing) G.combo.count++;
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
    // M1: a special deals damage through exactly ONE path — its projectile
    // (or Thor's sky warning). It never also lands a melee hit.
    if (att.attackKind === 'special') return;
    // M2: a melee hit only counts while the attacker is actually in an
    // attacking state — a stale attack object alone is never enough.
    if (att.state !== 'light' && att.state !== 'heavy') return;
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
      if (f.hitstun <= 0 && f.state === 'hit') {
        f.state = 'idle'; f.stateT = 0;
        // M6: the victim fully recovered — any combo against them is over.
        const G2 = this.G;
        if (G2.combo.side === (f === G2.p1 ? 2 : 1) && G2.combo.count > 0) {
          G2.combo.count = 0; G2.combo.timer = 0;
        }
      }
    }
    if (f.blockstun > 0) {
      f.blockstun -= dt;
      if (f.blockstun <= 0 && f.state === 'block') { f.state = 'idle'; f.stateT = 0; }
    }
    // Knockback friction: without it a 22-kb ultimate slides the victim
    // ~900 px across the arena during 700 ms of hitstun. Decay keeps the
    // launch readable and the fighters in the same shot.
    if (f.hitstun > 0) f.vx *= 0.85;
    const busy = f.state === 'light' || f.state === 'heavy' || f.state === 'special' || f.state === 'ultimate';
    const stunned = f.hitstun > 0 || f.blockstun > 0;
    if (f.state === 'ko' || f.state === 'win') { /* stays busy */ }

    if (!busy && !stunned && f.onGround) f.facing = foe.x >= f.x ? 1 : -1;

    const atkState = f.state === 'light' || f.state === 'heavy' || f.state === 'special' || f.state === 'ultimate';
    // M6: input buffer — an attack pressed during recovery is queued and
    // fires the moment the current attack ends, so light → heavy →
    // special chains actually work instead of dropping the input.
    if (atkState && !f.debugFreeze && !stunned) {
      const inRecovery = f.attack && f.stateT >= f.attack.startup + f.attack.active;
      if (inRecovery && !f.buffered) {
        if (inp.light) f.buffered = 'light';
        else if (inp.heavy) f.buffered = 'heavy';
        else if (inp.special) f.buffered = 'special';
        else if (inp.ultimate) f.buffered = 'ultimate';
      }
    }
    // M6: attack-cancel — a buffered input fires at the START of recovery
    // (not at attack end), so light → heavy → special chains land while
    // the victim is still in hitstun. Without the cancel, attack totals
    // (340/610 ms) exceed hitstuns and no true combo could ever exist.
    if (atkState && !f.debugFreeze && !stunned && f.buffered && f.attack
        && f.stateT >= f.attack.startup + f.attack.active && f.stateT < f.stateDur) {
      const buffered = f.buffered;
      f.state = 'idle'; f.stateT = 0; f.attack = null; f.attackKind = null; f.buffered = null;
      this.startAttack(f, buffered);
    }
    if (atkState && !f.debugFreeze && f.stateT >= f.stateDur) {
      const missed = f.attack && !f.attackHit && f.attackKind !== 'ultimate';
      if (missed && (f.attackKind === 'light' || f.attackKind === 'heavy')) {
        if (G.combo.side === (f === G.p1 ? 1 : 2) && G.combo.count >= 2) G.comboBreak = 900;
        if (G.combo.side === (f === G.p1 ? 1 : 2)) G.combo.count = 0;
      }
      const buffered = f.buffered;
      f.state = 'idle'; f.stateT = 0; f.attack = null; f.attackKind = null; f.buffered = null;
      if (buffered && !stunned) this.startAttack(f, buffered);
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

      // m1: while dashing, the dash velocity owns vx — the ordinary
      // movement block must not overwrite it with walk speed / zero.
      if (f.dashTime <= 0 && f.onGround && f.state !== 'crouch' && f.state !== 'block') {
        let mv = 0;
        if (inp.left) mv -= 1;
        if (inp.right) mv += 1;
        f.vx = mv * speed;
        if (mv !== 0 && f.state === 'idle') { f.state = 'walk'; f.stateT = 0; }
        if (mv === 0 && f.state === 'walk') { f.state = 'idle'; f.stateT = 0; }
      } else if (f.dashTime <= 0 && f.onGround && (f.state === 'crouch' || f.state === 'block')) {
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
        this.fx.hitSpark(wx(pr.x), wy(pr.y), 0, pr.color, true, Math.sign(pr.vx) || 1);
        this.fx.releaseProjectile(pr.slot);
        G.projectiles.splice(i, 1);
        if (G.roundOver) return; // M3: lethal projectile ends all further hits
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
        if (G.roundOver) return; // M3: lethal warning strike ends the round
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
      if (G.showHowto) { G.showHowto = false; this.ui.setHowto(false); return; }
      this.menuPick(G.menuSel);
    }
    if (inp.wasPressed('Escape')) { G.showHowto = false; this.ui.setHowto(false); }
    this.ui._highlightMenu(G.menuSel);
  }
  menuPick(i) {
    const G = this.G;
    SFX.select();
    G.menuSel = i;
    if (i === 0) { G.screen = 'mode'; G.modeSel = 0; }
    else if (i === 1) { G.showHowto = !G.showHowto; this.ui.setHowto(G.showHowto); }
    else { G.muted = toggleMute(); this.ui.setMuted(G.muted); }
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
    // 1e-6 ms epsilon: repeated float adds of 1000/60 can land a hair
    // below 1000 at the exact second boundary and delay the tick a step.
    if (G.timerAcc >= 1000 - 1e-6) {
      G.timerAcc -= 1000; G.timer--;
      if (G.timer <= 0) {
        const w = G.p1.hp === G.p2.hp ? (Math.random() < 0.5 ? G.p1 : G.p2) : (G.p1.hp > G.p2.hp ? G.p1 : G.p2);
        this.endRound(w);
        return;
      }
    }
    // M4: one ultimate sequence per player, resolved in fixed P1-then-P2
    // order. If both resolve on the same step, the first lethal hit ends
    // the round (M3 guard) and the second resolve is skipped — never both.
    for (let s = 0; s < 2; s++) {
      const u = G.ultSeqs[s];
      if (!u) continue;
      u.t += dt;
      // Buildup FX: energy visibly gathers on the caster before the hit.
      if (u.t <= 700) {
        u.fxT += dt;
        if (u.fxT >= 110) {
          u.fxT = 0;
          this.fx.burst(wx(u.caster.x), wy(u.caster.y - 110), 0.5, u.color, 6, 2.5, 500);
        }
      }
      if (u.t > 700 && !u.hitDone) this.resolveUltimateHit(u);
      if (G.roundOver) return;
      if (u.t >= u.dur) G.ultSeqs[s] = null;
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
    if (G.roundOver) return; // M3: stop the update the moment a round ends
    this.updateFighter(G.p2, G.p1, p2in, dt);
    if (G.roundOver) return;
    this.checkMeleeHit(G.p1, G.p2, dt);
    if (G.roundOver) return;
    this.checkMeleeHit(G.p2, G.p1, dt);
    if (G.roundOver) return;
    this.updateProjectiles(dt);
    if (this.input.wasPressed('Escape')) this.toMenu();
    if (this.input.wasPressed('KeyM')) { G.muted = toggleMute(); this.ui.setMuted(G.muted); }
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
  // With the fixed-timestep accumulator, update() runs several times per
  // rendered frame. `firstStep` is true only for the first sub-step of a
  // frame: menu/mode/select/results read key EDGES, which must fire once
  // per frame, not once per sub-step (M5).
  update(dt, now, firstStep = true, frameDt = null) {
    const G = this.G;
    if (G.announce) {
      G.announceT += dt;
      if (G.announceT >= G.announceDur) G.announce = null;
    }
    if (G.combo.timer > 0) { G.combo.timer -= dt; if (G.combo.timer <= 0) G.combo.count = 0; }
    if (G.comboBreak > 0) G.comboBreak -= dt;
    switch (G.screen) {
      case 'menu': if (firstStep) this.updateMenu(); break;
      case 'mode': if (firstStep) this.updateMode(); break;
      case 'select': if (firstStep) this.updateSelect(frameDt ?? dt); break;
      case 'intro': this.updateIntro(dt); break;
      case 'fight': this.updateFight(dt); break;
      case 'roundEnd': this.updateRoundEnd(dt); break;
      case 'results': if (firstStep) this.updateResults(); break;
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
      // debug: ultimate sequence progress for impact-frame capture
      ultT: (G.ultSeqs[0] || G.ultSeqs[1] || { t: 0 }).t,
      ultHit: !!(G.ultSeqs[0] || G.ultSeqs[1] || {}).hitDone,
    };
  }
}
