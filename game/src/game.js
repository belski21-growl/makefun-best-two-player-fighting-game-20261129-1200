// game.js — MYTHIC WARS: LEGENDS COLLIDE. Main loop, combat engine,
// screens (menu / mode / select / intro / fight / results), rounds,
// combos, projectiles, ultimates, announcements and debug hooks used by
// the screenshot + playtest scripts (window.__MW).
(function () {
  'use strict';

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var W = 1280, H = 720, GROUND = 600, ROUND_TIME = 60;

  var Input = window.MWInput, Fighters = window.MWFighters,
      Arena = window.MWArena, FX = window.MWEffects,
      Hud = window.MWHud, Audio = window.MWAudio, AI = window.MWAI;

  // ---- attack definitions (ms) -------------------------------------------
  // startup / active / recovery, range in px, damage, knockback, hitstop.
  function attackDefs(def) {
    var s = def.stats;
    return {
      light:   { startup: 90,  active: 90,  recovery: 160, range: 120 * s.reach, dmg: s.lightDmg, kb: 4,  hs: 70,  hstun: 260 },
      heavy:   { startup: 200, active: 110, recovery: 300, range: 140 * s.reach, dmg: s.heavyDmg, kb: 11, hs: 120, hstun: 420 },
      special: { startup: 240, active: 120, recovery: 320, range: 170 * s.reach, dmg: s.specialDmg, kb: 9,  hs: 100, hstun: 380, cost: 20 },
      ultimate:{ startup: 500, active: 200, recovery: 600, range: 560, dmg: 300, kb: 22, hs: 220, hstun: 700, cost: 100 }
    };
  }

  function makeFighter(def, x, facing) {
    return {
      def: def, x: x, y: GROUND, vx: 0, vy: 0, facing: facing,
      hp: def.stats.hp, maxHp: def.stats.hp, ghostHp: def.stats.hp,
      energy: 0, roundsWon: 0,
      state: 'idle', stateT: 0, stateDur: 0,
      attack: null, attackHit: false, attackKind: null,
      hitstun: 0, blockstun: 0, onGround: true,
      dashCd: 0, dashTime: 0, invuln: 0,
      combo: 0, comboTimer: 0, maxCombo: 0, totalDamage: 0,
      aura: false, energyGlow: false, ultAnim: 0
    };
  }

  var G = {
    screen: 'menu', mode: '1p', // menu | mode | select | intro | fight | roundEnd | results
    p1: null, p2: null, ai: null,
    round: 1, timer: ROUND_TIME, timerAcc: 0,
    announce: null, announceT: 0, announceDur: 0,
    hitstop: 0, slowmo: 0, ultSeq: null,
    projectiles: [], warnings: [],
    combo: { count: 0, side: 1, timer: 0 }, comboBreak: 0,
    selectP1: 0, selectP2: 1, selectStep: 0, // 0 = P1 picking, 1 = P2/AI picking
    selectTimer: 0, menuSel: 0, modeSel: 0, resultSel: 0,
    matchWinner: null, roundWinner: null, time: 0,
    muted: false, showHowto: false
  };

  // ---- announcements ------------------------------------------------------
  function announce(text, sub, dur, color) {
    G.announce = { text: text, sub: sub || '', color: color || '#ffd94a' };
    G.announceT = 0; G.announceDur = dur || 1100;
  }

  // ---- match flow ---------------------------------------------------------
  function startMatch(p1id, p2id, mode) {
    G.mode = mode;
    G.p1 = makeFighter(Fighters.byId(p1id), 420, 1);
    G.p2 = makeFighter(Fighters.byId(p2id), 860, -1);
    G.ai = mode === '1p' ? AI.makeAI('normal') : null;
    G.round = 1; G.projectiles = []; G.warnings = [];
    G.combo = { count: 0, side: 1, timer: 0 }; G.comboBreak = 0;
    FX.clear();
    startRound();
  }

  function startRound() {
    G.p1.x = 420; G.p2.x = 860;
    G.p1.y = G.p2.y = GROUND; G.p1.vx = G.p2.vx = 0; G.p1.vy = G.p2.vy = 0;
    G.p1.hp = G.p1.maxHp; G.p2.hp = G.p2.maxHp;
    G.p1.ghostHp = G.p1.maxHp; G.p2.ghostHp = G.p2.maxHp;
    G.p1.energy = G.p1.energy * 0.5; G.p2.energy = G.p2.energy * 0.5;
    G.p1.state = G.p2.state = 'idle'; G.p1.stateT = G.p2.stateT = 0;
    G.p1.hitstun = G.p2.hitstun = 0;
    G.p1.facing = 1; G.p2.facing = -1;
    G.timer = ROUND_TIME; G.timerAcc = 0;
    G.projectiles = []; G.warnings = []; G.ultSeq = null;
    G.screen = 'intro';
    announce(G.round === 3 ? 'FINAL ROUND' : 'ROUND ' + G.round, 'THE ETERNAL ARENA', 1200);
    Audio.SFX.countdown();
    G.introT = 0;
  }

  function endRound(winner) {
    G.roundWinner = winner;
    winner.roundsWon++;
    var loser = winner === G.p1 ? G.p2 : G.p1;
    loser.state = 'ko'; loser.stateT = 0;
    winner.state = 'win'; winner.stateT = 0;
    G.screen = 'roundEnd';
    announce('FINISH!', winner.def.name + ' TAKES ROUND ' + G.round, 1600, '#ff4040');
    Audio.SFX.explosion();
    FX.addShake(12);
    G.roundEndT = 0;
    if (winner.roundsWon >= 2) {
      G.matchWinner = winner;
      G.matchLoser = loser;
    }
  }

  function endMatch() {
    G.screen = 'results';
    G.resultSel = 0;
    if (G.matchWinner === G.p1) Audio.SFX.victory(); else Audio.SFX.defeat();
  }

  function toMenu() {
    G.screen = 'menu'; G.menuSel = 0; G.showHowto = false;
    G.p1 = G.p2 = null; G.matchWinner = null;
    Audio.startMusic();
  }

  // ---- combat -------------------------------------------------------------
  function bodyRect(f) {
    var w = 84, h = 210 * (f.def.height || 1);
    var top = f.y - h;
    if (f.state === 'crouch') top = f.y - h * 0.72;
    if (f.state === 'ko') { top = f.y - 60; w = 150; }
    return { x: f.x - w / 2, y: top, w: w, h: f.y - top };
  }

  function startAttack(f, kind) {
    var defs = attackDefs(f.def);
    var a = defs[kind];
    if (kind === 'special' && f.energy < a.cost) return false;
    if (kind === 'ultimate' && f.energy < a.cost) return false;
    if (kind === 'special') f.energy -= a.cost;
    if (kind === 'ultimate') f.energy = 0;
    f.attack = a; f.attackKind = kind; f.attackHit = false;
    f.state = kind === 'ultimate' ? 'ultimate' : kind;
    f.stateT = 0; f.stateDur = a.startup + a.active + a.recovery;
    f.vx = 0;
    if (kind === 'special') Audio.SFX.special();
    if (kind === 'ultimate') beginUltimate(f);
    return true;
  }

  function beginUltimate(f) {
    var foe = f === G.p1 ? G.p2 : G.p1;
    G.ultSeq = { caster: f, target: foe, t: 0, dur: 1500, hitDone: false };
    G.slowmo = 1000;
    Audio.SFX.ultimate();
    announce(f.def.ultimate, f.def.name + ' UNLEASHES THE ULTIMATE', 1500, f.def.colors.energy);
  }

  function resolveUltimateHit() {
    var u = G.ultSeq; if (!u || u.hitDone) return;
    u.hitDone = true;
    var f = u.caster, foe = u.target;
    var dist = Math.abs(foe.x - f.x);
    var id = f.def.id;
    if (id === 'gatotkaca') {
      FX.skyStrike(foe.x, foe.y - 120);
      FX.burst(foe.x, foe.y - 60, '#ffe45e', 40, 12, 600, 6, 0.35);
    } else if (id === 'wukong') {
      for (var i = -1; i <= 1; i++) FX.burst(f.x + i * 90, f.y - 100, '#ff9a3d', 16, 6, 500, 4, 0.1);
      FX.energyRing(foe.x, foe.y - 100, '#ff9a3d', 260);
      FX.hitSpark(foe.x, foe.y - 110, '#ff9a3d', true);
    } else if (id === 'anubis') {
      FX.burst(foe.x, foe.y - 100, '#b14dff', 40, 9, 700, 5, 0.05);
      FX.energyRing(foe.x, foe.y - 80, '#b14dff', 280);
      FX.screenFlash('#b14dff', 0.3);
    } else {
      FX.skyStrike(foe.x, foe.y - 140);
      FX.skyStrike(foe.x + 80, foe.y - 100);
      FX.energyRing(foe.x, foe.y - 60, '#7cc4ff', 300);
    }
    if (dist < 620) applyHit(f, foe, u.caster.attack, true);
    else FX.floatText(foe.x, foe.y - 220, 'DODGED!', '#9fd8ff', 30);
    FX.addShake(16);
    Audio.SFX.explosion();
  }

  function spawnSpecialProjectile(f) {
    var id = f.def.id;
    var dir = f.facing;
    if (id === 'thor') {
      // storm falls from the sky onto the foe's position
      var foe = f === G.p1 ? G.p2 : G.p1;
      G.warnings.push({ x: foe.x, t: 0, dur: 380, owner: f });
      return;
    }
    var y = f.y - 120;
    var proj = {
      x: f.x + dir * 60, y: y, vx: dir * (id === 'wukong' ? 11 : 8.5),
      owner: f, dmg: f.def.stats.specialDmg, kind: id, r: id === 'wukong' ? 26 : 18,
      color: f.def.colors.energy, spin: 0, life: 1600
    };
    G.projectiles.push(proj);
    FX.burst(f.x + dir * 60, y, f.def.colors.energy, 10, 5, 300, 4, 0);
  }

  function applyHit(att, vic, a, isUlt) {
    var blocked = vic.state === 'block' && vic.facing === -att.facing && vic.onGround && !isUlt;
    var dmg = blocked ? Math.max(2, Math.round(a.dmg * 0.08)) : a.dmg;
    vic.hp = Math.max(0, vic.hp - dmg);
    att.totalDamage += dmg;
    att.energy = Math.min(100, att.energy + (blocked ? 3 : 8));
    vic.energy = Math.min(100, vic.energy + 5);
    var hx = vic.x - att.facing * 40, hy = vic.y - 120;
    if (blocked) {
      vic.blockstun = 260;
      FX.hitSpark(hx, hy, '#9fd8ff', false);
      Audio.SFX.block();
      vic.vx = att.facing * 2;
      registerCombo(att, false);
    } else {
      vic.hitstun = a.hstun;
      vic.state = 'hit'; vic.stateT = 0;
      vic.vx = att.facing * a.kb; vic.vy = -a.kb * 0.35;
      FX.hitSpark(hx, hy, att.def.colors.energy, a.dmg >= 90 || isUlt);
      FX.dust(vic.x, vic.y, 8);
      if (a.dmg >= 90) Audio.SFX.heavy(); else Audio.SFX.light();
      G.hitstop = a.hs;
      registerCombo(att, true);
      FX.floatText(hx, hy - 30, String(dmg), '#ffffff', 26);
      // Anubis chain drags the foe closer
      if (att.attackKind === 'special' && att.def.id === 'anubis') {
        vic.x += att.facing * -70;
      }
    }
    if (vic.hp <= 0) endRound(att);
  }

  function registerCombo(att, landed) {
    var side = att === G.p1 ? 1 : 2;
    if (!landed) {
      if (G.combo.count >= 2 && G.combo.side === side) { G.comboBreak = 900; }
      if (G.combo.side === side) G.combo.count = 0;
      return;
    }
    if (G.combo.side === side && G.combo.timer > 0) G.combo.count++;
    else { G.combo.count = 1; G.combo.side = side; }
    G.combo.timer = 1400;
    att.combo = G.combo.count;
    if (G.combo.count > att.maxCombo) att.maxCombo = G.combo.count;
  }

  function checkMeleeHit(att, vic) {
    if (!att.attack || att.attackHit) return;
    if (att.attackKind === 'ultimate') return; // ultimate damage comes only from resolveUltimateHit
    var a = att.attack;
    var t = att.stateT;
    if (t < a.startup || t > a.startup + a.active) return;
    var reach = a.range;
    var front = att.x + att.facing * reach;
    var r = bodyRect(vic);
    var hitX = att.facing > 0 ? (front >= r.x && att.x <= r.x + r.w) : (front <= r.x + r.w && att.x >= r.x);
    var hitY = (att.y - 170) < r.y + r.h && att.y > r.y;
    if (hitX && hitY) {
      att.attackHit = true;
      applyHit(att, vic, a, att.attackKind === 'ultimate');
    }
  }

  // ---- per-fighter update ---------------------------------------------------
  function updateFighter(f, foe, inp, dt) {
    f.stateT += dt;
    f.dashCd = Math.max(0, f.dashCd - dt);
    f.invuln = Math.max(0, f.invuln - dt);
    if (f.ghostHp > f.hp) f.ghostHp = Math.max(f.hp, f.ghostHp - dt * 0.06);
    if (f.comboTimer > 0) f.comboTimer -= dt;
    if (f.energy < 100) f.energy = Math.min(100, f.energy + dt * 0.0015);

    // hitstun / blockstun
    if (f.hitstun > 0) {
      f.hitstun -= dt;
      if (f.hitstun <= 0 && f.state === 'hit') { f.state = 'idle'; f.stateT = 0; }
    }
    if (f.blockstun > 0) {
      f.blockstun -= dt;
      if (f.blockstun <= 0 && f.state === 'block') { f.state = 'idle'; f.stateT = 0; }
    }
    var busy = f.state === 'light' || f.state === 'heavy' || f.state === 'special' || f.state === 'ultimate';
    var stunned = f.hitstun > 0 || f.blockstun > 0;
    if (f.state === 'ko' || f.state === 'win') busy = true;

    // facing (only when free)
    if (!busy && !stunned && f.onGround) f.facing = foe.x >= f.x ? 1 : -1;

    // attack animation end (only for attack states — ko/win persist)
    var atkState = f.state === 'light' || f.state === 'heavy' || f.state === 'special' || f.state === 'ultimate';
    if (atkState && f.stateT >= f.stateDur) {
      if (f.state === 'special' && !f.attackHit && f.attackKind === 'special' && f.stateT < f.stateDur + 1) {
        // projectile spawns at the end of startup (handled below)
      }
      var missed = f.attack && !f.attackHit && f.attackKind !== 'ultimate';
      if (missed && f.attackKind === 'light' || missed && f.attackKind === 'heavy') {
        // whiff breaks a running combo
        if (G.combo.side === (f === G.p1 ? 1 : 2) && G.combo.count >= 2) G.comboBreak = 900;
        if (G.combo.side === (f === G.p1 ? 1 : 2)) G.combo.count = 0;
      }
      f.state = 'idle'; f.stateT = 0; f.attack = null; f.attackKind = null;
    }
    // special projectile spawns once at startup end
    if (f.state === 'special' && f.attack && !f.projSpawned && f.stateT >= f.attack.startup) {
      f.projSpawned = true;
      spawnSpecialProjectile(f);
    }
    if (f.state !== 'special') f.projSpawned = false;

    if (!busy && !stunned) {
      var speed = f.def.stats.speed;
      if (f.state === 'crouch' && inp.down) { /* stay crouched */ }
      else if (inp.down && f.onGround) { f.state = 'crouch'; f.stateT = 0; }
      else if (f.state === 'crouch' && !inp.down) { f.state = 'idle'; f.stateT = 0; }

      if (inp.block && f.onGround && f.state !== 'crouch') { f.state = 'block'; f.stateT = 0; }
      else if (f.state === 'block' && !inp.block) { f.state = 'idle'; f.stateT = 0; }

      if (inp.jumpPressed && f.onGround && f.state !== 'crouch') {
        f.vy = -f.def.stats.jump; f.onGround = false; f.state = 'jump'; f.stateT = 0;
        Audio.SFX.jump(); FX.dust(f.x, f.y, 6);
      }
      if (inp.dash && f.dashCd <= 0 && f.onGround) {
        f.dashCd = 420; f.dashTime = 160;
        f.vx = (inp.left ? -1 : inp.right ? 1 : f.facing) * 13;
        Audio.SFX.dash(); FX.dust(f.x, f.y, 8);
      }
      if (inp.light) startAttack(f, 'light');
      else if (inp.heavy) startAttack(f, 'heavy');
      else if (inp.special) startAttack(f, 'special');
      else if (inp.ultimate) startAttack(f, 'ultimate');

      // movement
      if (f.onGround && f.state !== 'crouch' && f.state !== 'block') {
        var mv = 0;
        if (inp.left) mv -= 1;
        if (inp.right) mv += 1;
        f.vx = mv * speed;
        if (mv !== 0 && f.state === 'idle') { f.state = 'walk'; f.stateT = 0; }
        if (mv === 0 && f.state === 'walk') { f.state = 'idle'; f.stateT = 0; }
      } else if (f.onGround && (f.state === 'crouch' || f.state === 'block')) {
        f.vx = 0;
      }
    }

    // physics
    if (f.dashTime > 0) { f.dashTime -= dt; }
    else if (f.onGround) { /* vx set by input above */ }
    f.x += f.vx * (dt / 16);
    if (!f.onGround) {
      f.vy += 0.55 * (dt / 16);
      f.y += f.vy * (dt / 16);
      if (f.y >= GROUND) {
        f.y = GROUND; f.vy = 0; f.onGround = true;
        if (f.state === 'jump') { f.state = 'idle'; f.stateT = 0; }
        FX.dust(f.x, f.y, 5);
      }
    }
    // stage bounds + body push
    f.x = Math.max(70, Math.min(W - 70, f.x));
    var minDist = 74;
    if (Math.abs(f.x - foe.x) < minDist && f.y > GROUND - 30 && foe.y > GROUND - 30) {
      var push = (minDist - Math.abs(f.x - foe.x)) / 2;
      if (f.x < foe.x) { f.x -= push; foe.x += push; } else { f.x += push; foe.x -= push; }
      f.x = Math.max(70, Math.min(W - 70, f.x));
      foe.x = Math.max(70, Math.min(W - 70, foe.x));
    }
    // aura while ultimate is ready
    f.aura = f.energy >= 100;
    f.energyGlow = f.state === 'special' || f.state === 'ultimate';
  }

  function updateProjectiles(dt) {
    for (var i = G.projectiles.length - 1; i >= 0; i--) {
      var pr = G.projectiles[i];
      pr.life -= dt; pr.spin += dt * 0.02;
      pr.x += pr.vx * (dt / 16);
      var foe = pr.owner === G.p1 ? G.p2 : G.p1;
      var r = bodyRect(foe);
      if (pr.x > r.x - pr.r && pr.x < r.x + r.w + pr.r && pr.y > r.y && pr.y < r.y + r.h) {
        applyHit(pr.owner, foe, { dmg: pr.dmg, kb: 8, hs: 90, hstun: 340 }, false);
        FX.hitSpark(pr.x, pr.y, pr.color, true);
        G.projectiles.splice(i, 1);
        continue;
      }
      if (pr.life <= 0 || pr.x < -40 || pr.x > W + 40) G.projectiles.splice(i, 1);
    }
    for (var j = G.warnings.length - 1; j >= 0; j--) {
      var w = G.warnings[j];
      w.t += dt;
      if (w.t >= w.dur) {
        FX.skyStrike(w.x, GROUND - 130);
        var foe2 = w.owner === G.p1 ? G.p2 : G.p1;
        if (Math.abs(foe2.x - w.x) < 120 && foe2.onGround) {
          applyHit(w.owner, foe2, { dmg: w.owner.def.stats.specialDmg, kb: 10, hs: 110, hstun: 400 }, false);
        }
        G.warnings.splice(j, 1);
      }
    }
  }

  // ---- screens ---------------------------------------------------------------
  function drawCenterText(text, sub, color, scale) {
    ctx.save();
    ctx.translate(640, 300);
    // shrink the headline until it fits the screen (long ultimate names)
    ctx.font = '900 92px Impact, "Arial Black", sans-serif';
    var tw = ctx.measureText(text).width;
    var fit = tw > 1180 ? 1180 / tw : 1;
    ctx.scale(scale * fit, scale * fit);
    ctx.textAlign = 'center';
    ctx.font = '900 92px Impact, "Arial Black", sans-serif';
    ctx.lineWidth = 10; ctx.strokeStyle = '#000';
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = color; ctx.fillText(text, 0, 0);
    if (sub) {
      ctx.font = '900 26px Impact, "Arial Black", sans-serif';
      ctx.lineWidth = 5;
      ctx.strokeText(sub, 0, 48);
      ctx.fillStyle = '#fff'; ctx.fillText(sub, 0, 48);
    }
    ctx.restore();
  }

  function drawMenu(now) {
    Arena.drawMenuBackdrop(ctx, now, 16);
    var pulse = 0.75 + 0.25 * Math.sin(now / 400);
    ctx.textAlign = 'center';
    ctx.font = '900 96px Impact, "Arial Black", sans-serif';
    ctx.lineWidth = 12; ctx.strokeStyle = '#000';
    ctx.strokeText('MYTHIC WARS', 640, 190);
    var g = ctx.createLinearGradient(0, 110, 0, 200);
    g.addColorStop(0, '#ffe45e'); g.addColorStop(0.5, '#d4af37'); g.addColorStop(1, '#ff4040');
    ctx.fillStyle = g; ctx.fillText('MYTHIC WARS', 640, 190);
    ctx.font = '900 40px Impact, "Arial Black", sans-serif';
    ctx.lineWidth = 7;
    ctx.strokeText('LEGENDS COLLIDE', 640, 244);
    ctx.fillStyle = '#e8ecf2'; ctx.fillText('LEGENDS COLLIDE', 640, 244);
    ctx.font = '20px Georgia, serif'; ctx.fillStyle = '#cbb8d8';
    ctx.fillText('Legends collide. Only one will rise.', 640, 282);

    var items = ['PLAY', 'HOW TO PLAY', G.muted ? 'SOUND: OFF' : 'SOUND: ON'];
    for (var i = 0; i < items.length; i++) {
      var y = 360 + i * 64, sel = i === G.menuSel;
      ctx.fillStyle = sel ? 'rgba(212,175,55,' + (0.25 + 0.15 * pulse) + ')' : 'rgba(10,5,16,0.7)';
      ctx.fillRect(490, y - 34, 300, 48);
      ctx.strokeStyle = sel ? '#ffd94a' : '#5a4a6a'; ctx.lineWidth = 2;
      ctx.strokeRect(490, y - 34, 300, 48);
      ctx.font = '900 26px Impact, "Arial Black", sans-serif';
      ctx.fillStyle = sel ? '#ffd94a' : '#d8d0e0';
      ctx.fillText((sel ? '▶ ' : '') + items[i], 640, y);
    }
    ctx.font = '16px Georgia, serif'; ctx.fillStyle = '#9a8fa8';
    ctx.fillText('Four mythologies. One arena. Best of three rounds.', 640, 600);
    ctx.fillText('P1: A/D move · W jump · J/K/L attack · U block · I dash · O ultimate', 640, 630);
    ctx.fillText('2P local: Arrows + , . / · \' block · Shift dash · Enter ultimate', 640, 656);

    if (G.showHowto) {
      ctx.fillStyle = 'rgba(5,3,10,0.92)'; ctx.fillRect(240, 120, 800, 480);
      ctx.strokeStyle = '#d4af37'; ctx.lineWidth = 3; ctx.strokeRect(240, 120, 800, 480);
      ctx.fillStyle = '#ffd94a'; ctx.font = '900 34px Impact, "Arial Black", sans-serif';
      ctx.fillText('HOW TO PLAY', 640, 170);
      ctx.fillStyle = '#e8ecf2'; ctx.font = '19px Georgia, serif'; ctx.textAlign = 'left';
      var lines = [
        'PLAYER 1 — A/D move, W jump, S crouch, J light, K heavy,',
        'L special (20 energy), U block, I dash, O ultimate (100 energy).',
        '',
        'PLAYER 2 (local 2P) — Arrow keys move/jump/crouch,',
        '"," light, "." heavy, "/" special, "\'" block,',
        'Right Shift dash, Enter ultimate.',
        '',
        'Chain light into heavy into special for combos.',
        'Block to stop damage — a blocked hit only chips you.',
        'Win 2 rounds to take the match. Timer: 60 seconds.',
        '',
        'Press J / Enter to go back.'
      ];
      for (var l = 0; l < lines.length; l++) ctx.fillText(lines[l], 290, 215 + l * 30);
      ctx.textAlign = 'center';
    }
  }

  function drawModeSelect(now) {
    Arena.drawMenuBackdrop(ctx, now, 16);
    ctx.textAlign = 'center';
    ctx.font = '900 64px Impact, "Arial Black", sans-serif';
    ctx.lineWidth = 8; ctx.strokeStyle = '#000';
    ctx.strokeText('CHOOSE MODE', 640, 150);
    ctx.fillStyle = '#ffd94a'; ctx.fillText('CHOOSE MODE', 640, 150);
    var modes = [
      { t: '1P vs AI', d: 'Fight the arena champion. The AI approaches,\nblocks, and unleashes its ultimate when charged.' },
      { t: '2P LOCAL', d: 'Two players, one keyboard.\nP1: A/D/W/S + J/K/L/U/I/O · P2: Arrows + , . /' }
    ];
    for (var i = 0; i < 2; i++) {
      var x = 340 + i * 320, y = 260, sel = i === G.modeSel;
      ctx.fillStyle = sel ? 'rgba(212,175,55,0.25)' : 'rgba(10,5,16,0.75)';
      ctx.fillRect(x, y, 280, 240);
      ctx.strokeStyle = sel ? '#ffd94a' : '#5a4a6a'; ctx.lineWidth = sel ? 4 : 2;
      ctx.strokeRect(x, y, 280, 240);
      ctx.font = '900 36px Impact, "Arial Black", sans-serif';
      ctx.fillStyle = sel ? '#ffd94a' : '#e8ecf2';
      ctx.fillText(modes[i].t, x + 140, y + 60);
      ctx.font = '17px Georgia, serif'; ctx.fillStyle = '#cbb8d8';
      var parts = modes[i].d.split('\n');
      for (var p = 0; p < parts.length; p++) ctx.fillText(parts[p], x + 140, y + 110 + p * 26);
    }
    ctx.font = '18px Georgia, serif'; ctx.fillStyle = '#9a8fa8';
    ctx.fillText('A/D or ←/→ to choose · J or Enter to confirm · Esc for menu', 640, 580);
  }

  function drawSelect(now) {
    Arena.drawMenuBackdrop(ctx, now, 16);
    ctx.textAlign = 'center';
    var who = G.selectStep === 0 ? 'PLAYER 1 — CHOOSE YOUR LEGEND' : (G.mode === '2p' ? 'PLAYER 2 — CHOOSE YOUR LEGEND' : 'THE AI CHOOSES…');
    ctx.font = '900 52px Impact, "Arial Black", sans-serif';
    ctx.lineWidth = 8; ctx.strokeStyle = '#000';
    ctx.strokeText(who, 640, 96);
    ctx.fillStyle = '#ffd94a'; ctx.fillText(who, 640, 96);

    var cw = 250, ch = 330, gap = 30, x0 = (W - (cw * 4 + gap * 3)) / 2;
    for (var i = 0; i < 4; i++) {
      var def = Fighters.FIGHTERS[i];
      var x = x0 + i * (cw + gap), y = 140;
      var sel = (G.selectStep === 0 ? G.selectP1 : G.selectP2) === i;
      var picked = (G.selectStep === 1 && G.selectP1 === i) || (G.selectStep === 2 && G.selectP2 === i);
      ctx.fillStyle = sel ? 'rgba(212,175,55,0.22)' : 'rgba(10,5,16,0.78)';
      ctx.fillRect(x, y, cw, ch);
      ctx.strokeStyle = picked ? '#ff4040' : (sel ? '#ffd94a' : '#5a4a6a');
      ctx.lineWidth = sel || picked ? 4 : 2;
      ctx.strokeRect(x, y, cw, ch);
      // portrait
      ctx.drawImage(portraitCanvasFor(def), x + cw / 2 - 55, y + 18, 110, 110);
      ctx.font = '900 26px Impact, "Arial Black", sans-serif';
      ctx.fillStyle = def.colors.glow; ctx.fillText(def.name, x + cw / 2, y + 168);
      ctx.font = '15px Georgia, serif'; ctx.fillStyle = '#cbb8d8';
      ctx.fillText(def.origin + ' MYTHOLOGY', x + cw / 2, y + 194);
      ctx.fillText(def.style, x + cw / 2, y + 218);
      ctx.fillStyle = def.colors.energy;
      ctx.fillText('POWER: ' + def.power, x + cw / 2, y + 242);
      ctx.font = '14px Georgia, serif'; ctx.fillStyle = '#9a8fa8';
      wrapText(def.signature, x + 16, y + 268, cw - 32, 18);
      if (picked) {
        ctx.font = '900 20px Impact, "Arial Black", sans-serif';
        ctx.fillStyle = '#ff4040';
        ctx.fillText(G.selectStep === 1 && G.selectP1 === i ? 'P1 LOCKED' : 'P2 LOCKED', x + cw / 2, y + ch - 12);
      }
    }

    // big preview of the current pick
    var cur = Fighters.FIGHTERS[G.selectStep === 0 ? G.selectP1 : G.selectP2];
    ctx.font = '900 22px Impact, "Arial Black", sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText('ULTIMATE: ' + cur.ultimate, 640, 520);
    ctx.font = '16px Georgia, serif'; ctx.fillStyle = '#cbb8d8';
    ctx.fillText(cur.ultimateDesc, 640, 548);
    ctx.fillText('"' + cur.tagline + '"', 640, 576);
    ctx.font = '17px Georgia, serif'; ctx.fillStyle = '#9a8fa8';
    if (G.mode === '2p') ctx.fillText('P1: A/D choose · J confirm   |   P2: ←/→ choose · , confirm', 640, 620);
    else ctx.fillText('A/D or ←/→ to choose · J or Enter to confirm · Esc for menu', 640, 620);
  }

  var portraitCache2 = {};
  function portraitCanvasFor(def) {
    if (portraitCache2[def.id]) return portraitCache2[def.id];
    var c = document.createElement('canvas');
    c.width = 110; c.height = 110;
    Fighters.drawPortrait(c.getContext('2d'), def, 110, 0);
    portraitCache2[def.id] = c;
    return c;
  }

  function wrapText(text, x, y, maxW, lh) {
    var words = text.split(' '), line = '', yy = y;
    ctx.textAlign = 'left';
    for (var i = 0; i < words.length; i++) {
      var test = line ? line + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxW && line) { ctx.fillText(line, x, yy); line = words[i]; yy += lh; }
      else line = test;
    }
    ctx.fillText(line, x, yy);
    ctx.textAlign = 'center';
  }

  function drawFight(now, dt) {
    Arena.drawArena(ctx, now, dt);
    var sh = FX.shake();
    ctx.save();
    ctx.translate(sh.x, sh.y);
    // warnings (Thor sky strike telegraph)
    for (var i = 0; i < G.warnings.length; i++) {
      var w = G.warnings[i];
      var a = 0.4 + 0.4 * Math.sin(now / 60);
      ctx.fillStyle = 'rgba(255,60,60,' + a + ')';
      ctx.beginPath(); ctx.ellipse(w.x, GROUND + 10, 70, 14, 0, 0, Math.PI * 2); ctx.fill();
      ctx.font = '900 18px Impact, "Arial Black", sans-serif';
      ctx.textAlign = 'center'; ctx.fillStyle = '#ff8080';
      ctx.fillText('!', w.x, GROUND - 150);
    }
    // projectiles
    for (var j = 0; j < G.projectiles.length; j++) {
      var pr = G.projectiles[j];
      ctx.save();
      ctx.translate(pr.x, pr.y);
      if (pr.kind === 'wukong') ctx.rotate(pr.spin);
      var pg = ctx.createRadialGradient(0, 0, 2, 0, 0, pr.r + 14);
      pg.addColorStop(0, '#ffffff'); pg.addColorStop(0.4, pr.color); pg.addColorStop(1, pr.color + '00');
      ctx.fillStyle = pg;
      ctx.beginPath(); ctx.arc(0, 0, pr.r + 14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = pr.color;
      ctx.beginPath(); ctx.arc(0, 0, pr.r * 0.55, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    // fighters (loser drawn first)
    Fighters.drawFighter(ctx, G.p2, now);
    Fighters.drawFighter(ctx, G.p1, now);
    FX.draw(ctx);
    ctx.restore();

    Hud.drawHUD(ctx, G, now);

    // ultimate cinematic overlay
    if (G.ultSeq) {
      var u = G.ultSeq;
      ctx.fillStyle = 'rgba(5,2,12,' + Math.min(0.45, u.t / 400) + ')';
      ctx.fillRect(0, 0, W, H);
      ctx.save();
      ctx.translate(640, 360);
      var z = 1 + Math.min(0.12, u.t / 4000);
      ctx.scale(z, z);
      ctx.translate(-640, -360);
      ctx.restore();
    }
    if (G.announce) {
      var at = G.announceT / G.announceDur;
      var scale = at < 0.15 ? 0.6 + (at / 0.15) * 0.5 : 1.1 - Math.min(0.1, (at - 0.15) * 0.2);
      var alpha = at > 0.8 ? 1 - (at - 0.8) / 0.2 : 1;
      ctx.save(); ctx.globalAlpha = Math.max(0, alpha);
      drawCenterText(G.announce.text, G.announce.sub, G.announce.color, scale);
      ctx.restore();
    }
  }

  function drawResults(now) {
    Arena.drawMenuBackdrop(ctx, now, 16);
    var w = G.matchWinner, l = G.matchLoser;
    ctx.textAlign = 'center';
    var title = w === G.p1 ? (G.mode === '1p' ? 'VICTORY!' : 'PLAYER 1 WINS!') : (G.mode === '1p' ? 'DEFEAT!' : 'PLAYER 2 WINS!');
    ctx.font = '900 84px Impact, "Arial Black", sans-serif';
    ctx.lineWidth = 10; ctx.strokeStyle = '#000';
    ctx.strokeText(title, 640, 150);
    ctx.fillStyle = w === G.p1 ? '#ffd94a' : '#ff4040';
    ctx.fillText(title, 640, 150);
    ctx.drawImage(portraitCanvasFor(w.def), 640 - 70, 180, 140, 140);
    ctx.strokeStyle = '#d4af37'; ctx.lineWidth = 3; ctx.strokeRect(640 - 70, 180, 140, 140);
    ctx.font = '900 34px Impact, "Arial Black", sans-serif';
    ctx.fillStyle = w.def.colors.glow;
    ctx.fillText(w.def.name + ' — ' + w.def.ultimate, 640, 370);
    ctx.font = '20px Georgia, serif'; ctx.fillStyle = '#e8ecf2';
    ctx.fillText('Match score:  ' + G.p1.roundsWon + '  —  ' + G.p2.roundsWon, 640, 420);
    ctx.fillText('Max combo:  P1 ' + G.p1.maxCombo + ' hits   ·   P2 ' + G.p2.maxCombo + ' hits', 640, 456);
    ctx.fillText('Total damage dealt:  P1 ' + G.p1.totalDamage + '   ·   P2 ' + G.p2.totalDamage, 640, 492);
    ctx.fillText(G.p1.def.name + ' vs ' + G.p2.def.name + '  ·  The Eternal Arena', 640, 528);

    var opts = ['REMATCH', 'CHANGE FIGHTERS', 'MAIN MENU'];
    for (var i = 0; i < opts.length; i++) {
      var y = 580 + i * 0, sel = i === G.resultSel;
      var yy = 580;
      // lay options horizontally
      var ox = 340 + i * 300;
      ctx.fillStyle = sel ? 'rgba(212,175,55,0.3)' : 'rgba(10,5,16,0.7)';
      ctx.fillRect(ox, yy, 260, 46);
      ctx.strokeStyle = sel ? '#ffd94a' : '#5a4a6a'; ctx.lineWidth = 2;
      ctx.strokeRect(ox, yy, 260, 46);
      ctx.font = '900 22px Impact, "Arial Black", sans-serif';
      ctx.fillStyle = sel ? '#ffd94a' : '#d8d0e0';
      ctx.fillText(opts[i], ox + 130, yy + 31);
    }
    ctx.font = '16px Georgia, serif'; ctx.fillStyle = '#9a8fa8';
    ctx.fillText('A/D or ←/→ to choose · J or Enter to confirm', 640, 660);
  }

  // ---- main update ---------------------------------------------------------
  var last = 0;
  function loop(ts) {
    requestAnimationFrame(loop);
    var dt = Math.min(50, ts - last || 16);
    last = ts;
    G.time = ts;
    var now = ts;

    if (G.hitstop > 0) {
      G.hitstop -= dt;
      render(now, dt);
      Input.endFrame();
      return;
    }
    var effDt = G.slowmo > 0 ? dt * 0.35 : dt;
    if (G.slowmo > 0) G.slowmo -= dt;

    FX.update(effDt);
    if (G.announce) {
      G.announceT += dt;
      if (G.announceT >= G.announceDur) G.announce = null;
    }
    if (G.combo.timer > 0) { G.combo.timer -= dt; if (G.combo.timer <= 0) G.combo.count = 0; }
    if (G.comboBreak > 0) G.comboBreak -= dt;

    switch (G.screen) {
      case 'menu': updateMenu(); break;
      case 'mode': updateMode(); break;
      case 'select': updateSelect(); break;
      case 'intro': updateIntro(effDt); break;
      case 'fight': updateFight(effDt); break;
      case 'roundEnd': updateRoundEnd(effDt); break;
      case 'results': updateResults(); break;
    }
    render(now, effDt);
    Input.endFrame();
  }

  function updateMenu() {
    if (Input.wasPressed('ArrowUp') || Input.wasPressed('KeyW')) { G.menuSel = (G.menuSel + 2) % 3; Audio.SFX.select(); }
    if (Input.wasPressed('ArrowDown') || Input.wasPressed('KeyS')) { G.menuSel = (G.menuSel + 1) % 3; Audio.SFX.select(); }
    if (Input.wasPressed('Enter') || Input.wasPressed('KeyJ')) {
      if (G.showHowto) { G.showHowto = false; return; }
      Audio.SFX.select();
      if (G.menuSel === 0) { G.screen = 'mode'; G.modeSel = 0; }
      else if (G.menuSel === 1) G.showHowto = true;
      else { G.muted = Audio.toggleMute(); }
    }
    if (Input.wasPressed('Escape')) G.showHowto = false;
    // mouse: click a menu item
    if (Input.mouse.clicked) {
      var my = Input.mouse.y;
      for (var i = 0; i < 3; i++) {
        if (my >= 360 + i * 64 - 34 && my <= 360 + i * 64 + 14 && Input.mouse.x >= 490 && Input.mouse.x <= 790) {
          G.menuSel = i;
          if (i === 0) { G.screen = 'mode'; G.modeSel = 0; }
          else if (i === 1) G.showHowto = true;
          else G.muted = Audio.toggleMute();
        }
      }
    }
  }

  function updateMode() {
    if (Input.wasPressed('ArrowLeft') || Input.wasPressed('KeyA')) { G.modeSel = 0; Audio.SFX.select(); }
    if (Input.wasPressed('ArrowRight') || Input.wasPressed('KeyD')) { G.modeSel = 1; Audio.SFX.select(); }
    if (Input.wasPressed('Enter') || Input.wasPressed('KeyJ')) {
      Audio.SFX.select();
      G.mode = G.modeSel === 0 ? '1p' : '2p';
      G.screen = 'select'; G.selectStep = 0; G.selectP1 = 0; G.selectP2 = 1;
    }
    if (Input.wasPressed('Escape')) G.screen = 'menu';
    if (Input.mouse.clicked) {
      if (Input.mouse.x >= 340 && Input.mouse.x < 620 && Input.mouse.y >= 260 && Input.mouse.y <= 500) { G.modeSel = 0; G.mode = '1p'; G.screen = 'select'; G.selectStep = 0; G.selectP1 = 0; G.selectP2 = 1; }
      if (Input.mouse.x >= 660 && Input.mouse.x < 940 && Input.mouse.y >= 260 && Input.mouse.y <= 500) { G.modeSel = 1; G.mode = '2p'; G.screen = 'select'; G.selectStep = 0; G.selectP1 = 0; G.selectP2 = 1; }
    }
  }

  function updateSelect() {
    var step = G.selectStep;
    var cur = step === 0 ? 'selectP1' : 'selectP2';
    var left = step === 0 ? ['KeyA', 'ArrowLeft'] : (G.mode === '2p' ? ['ArrowLeft'] : []);
    var right = step === 0 ? ['KeyD', 'ArrowRight'] : (G.mode === '2p' ? ['ArrowRight'] : []);
    var confirm = step === 0 ? ['KeyJ', 'Enter'] : (G.mode === '2p' ? ['Comma', 'Enter'] : []);
    left.forEach(function (c) { if (Input.wasPressed(c)) { G[cur] = (G[cur] + 3) % 4; Audio.SFX.select(); } });
    right.forEach(function (c) { if (Input.wasPressed(c)) { G[cur] = (G[cur] + 1) % 4; Audio.SFX.select(); } });
    // mouse hover + click on cards
    if (Input.mouse.x >= 0) {
      var cw = 250, gap = 30, x0 = (W - (cw * 4 + gap * 3)) / 2;
      for (var i = 0; i < 4; i++) {
        var x = x0 + i * (cw + gap);
        if (Input.mouse.x >= x && Input.mouse.x <= x + cw && Input.mouse.y >= 140 && Input.mouse.y <= 470) {
          if (G[cur] !== i) { G[cur] = i; }
          if (Input.mouse.clicked) confirmPick();
        }
      }
    }
    confirm.forEach(function (c) { if (Input.wasPressed(c)) confirmPick(); });
    if (Input.wasPressed('Escape')) { G.screen = G.mode === '1p' || step === 0 ? 'mode' : 'select'; if (step === 1) G.selectStep = 0; else G.screen = 'mode'; }
    if (step === 1 && G.mode === '1p') {
      // AI picks a random different fighter after a short beat
      G.selectTimer += 16;
      if (G.selectTimer > 700) {
        var pool = [0, 1, 2, 3].filter(function (i) { return i !== G.selectP1; });
        G.selectP2 = pool[Math.floor(Math.random() * pool.length)];
        G.selectTimer = 0;
        startMatch(Fighters.FIGHTERS[G.selectP1].id, Fighters.FIGHTERS[G.selectP2].id, '1p');
      }
    }
  }

  function confirmPick() {
    Audio.SFX.select();
    if (G.selectStep === 0) { G.selectStep = 1; G.selectTimer = 0; }
    else {
      startMatch(Fighters.FIGHTERS[G.selectP1].id, Fighters.FIGHTERS[G.selectP2].id, G.mode);
    }
  }

  function updateIntro(dt) {
    G.introT += dt;
    if (G.introT > 1250) {
      G.screen = 'fight';
      announce('FIGHT!', '', 700, '#ffffff');
      Audio.SFX.fight();
    }
  }

  function updateFight(dt) {
    // timer
    G.timerAcc += dt;
    if (G.timerAcc >= 1000) {
      G.timerAcc -= 1000; G.timer--;
      if (G.timer <= 0) {
        var w = G.p1.hp === G.p2.hp ? (Math.random() < 0.5 ? G.p1 : G.p2) : (G.p1.hp > G.p2.hp ? G.p1 : G.p2);
        endRound(w);
        return;
      }
    }
    // ultimate cinematic
    if (G.ultSeq) {
      G.ultSeq.t += dt;
      if (G.ultSeq.t > 700 && !G.ultSeq.hitDone) resolveUltimateHit();
      if (G.ultSeq.t >= G.ultSeq.dur) G.ultSeq = null;
    }
    var p1in = Input.readPlayer(Input.P1);
    var p2in;
    if (G.mode === '2p') p2in = Input.readPlayer(Input.P2);
    else {
      G.ai.update(G.p2, G.p1, dt);
      p2in = G.ai.toInput(G.p2, G.p1);
      // AI attack presses are one-frame pulses: re-arm each plan tick
      if (G.ai.plan === 'light' || G.ai.plan === 'heavy' || G.ai.plan === 'special' || G.ai.plan === 'ultimate') {
        if (Math.random() < 0.5) { p2in.light = p2in.heavy = p2in.special = p2in.ultimate = false; }
      }
    }
    updateFighter(G.p1, G.p2, p1in, dt);
    updateFighter(G.p2, G.p1, p2in, dt);
    checkMeleeHit(G.p1, G.p2);
    checkMeleeHit(G.p2, G.p1);
    updateProjectiles(dt);
    if (Input.wasPressed('Escape')) { toMenu(); }
    if (Input.wasPressed('KeyM')) { G.muted = Audio.toggleMute(); }
  }

  function updateRoundEnd(dt) {
    G.roundEndT += dt;
    updateFighter(G.p1, G.p2, { left: false, right: false, up: false, down: false, block: false, light: false, heavy: false, special: false, dash: false, ultimate: false, jumpPressed: false, confirm: false }, dt);
    updateFighter(G.p2, G.p1, { left: false, right: false, up: false, down: false, block: false, light: false, heavy: false, special: false, dash: false, ultimate: false, jumpPressed: false, confirm: false }, dt);
    FX.update(dt);
    if (G.roundEndT > 2100) {
      if (G.matchWinner) endMatch();
      else { G.round++; startRound(); }
    }
  }

  function updateResults() {
    if (Input.wasPressed('ArrowLeft') || Input.wasPressed('KeyA')) { G.resultSel = (G.resultSel + 2) % 3; Audio.SFX.select(); }
    if (Input.wasPressed('ArrowRight') || Input.wasPressed('KeyD')) { G.resultSel = (G.resultSel + 1) % 3; Audio.SFX.select(); }
    if (Input.wasPressed('Enter') || Input.wasPressed('KeyJ')) {
      Audio.SFX.select();
      if (G.resultSel === 0) {
        var p1id = G.p1.def.id, p2id = G.p2.def.id, mode = G.mode;
        startMatch(p1id, p2id, mode);
      } else if (G.resultSel === 1) {
        G.screen = 'select'; G.selectStep = 0; G.selectP1 = 0; G.selectP2 = 1; G.selectTimer = 0;
      } else toMenu();
    }
    if (Input.mouse.clicked) {
      for (var i = 0; i < 3; i++) {
        var ox = 340 + i * 300;
        if (Input.mouse.x >= ox && Input.mouse.x <= ox + 260 && Input.mouse.y >= 580 && Input.mouse.y <= 626) {
          G.resultSel = i;
          if (i === 0) startMatch(G.p1.def.id, G.p2.def.id, G.mode);
          else if (i === 1) { G.screen = 'select'; G.selectStep = 0; G.selectP1 = 0; G.selectP2 = 1; G.selectTimer = 0; }
          else toMenu();
        }
      }
    }
  }

  function render(now, dt) {
    ctx.clearRect(0, 0, W, H);
    switch (G.screen) {
      case 'menu': drawMenu(now); break;
      case 'mode': drawModeSelect(now); break;
      case 'select': drawSelect(now); break;
      case 'intro': drawFight(now, dt); break;
      case 'fight': drawFight(now, dt); break;
      case 'roundEnd': drawFight(now, dt); break;
      case 'results': drawResults(now); break;
    }
  }

  // ---- debug hooks for screenshots + playtests ------------------------------
  window.__MW = {
    state: function () {
      return {
        screen: G.screen, mode: G.mode, round: G.round, timer: G.timer,
        p1: G.p1 ? { id: G.p1.def.id, hp: Math.round(G.p1.hp), energy: Math.round(G.p1.energy), x: Math.round(G.p1.x), state: G.p1.state, roundsWon: G.p1.roundsWon, maxCombo: G.p1.maxCombo, totalDamage: G.p1.totalDamage } : null,
        p2: G.p2 ? { id: G.p2.def.id, hp: Math.round(G.p2.hp), energy: Math.round(G.p2.energy), x: Math.round(G.p2.x), state: G.p2.state, roundsWon: G.p2.roundsWon, maxCombo: G.p2.maxCombo, totalDamage: G.p2.totalDamage } : null,
        combo: { count: G.combo.count, side: G.combo.side },
        matchWinner: G.matchWinner ? G.matchWinner.def.id : null,
        announce: G.announce ? G.announce.text : null
      };
    },
    // Jump straight into a fight (used by screenshot + playtest scripts).
    fight: function (p1id, p2id, mode) {
      startMatch(p1id || 'gatotkaca', p2id || 'thor', mode || '1p');
      G.screen = 'fight'; G.announce = null;
      G.p1.x = 520; G.p2.x = 760;
      return true;
    },
    setHp: function (side, hp) { var f = side === 1 ? G.p1 : G.p2; if (f) { f.hp = hp; f.ghostHp = hp; } return true; },
    setEnergy: function (side, e) { var f = side === 1 ? G.p1 : G.p2; if (f) f.energy = e; return true; },
    setPositions: function (x1, x2) { if (G.p1) G.p1.x = x1; if (G.p2) G.p2.x = x2; return true; },
    pose: function (side, state) {
      var f = side === 1 ? G.p1 : G.p2;
      if (f) {
        f.state = state; f.stateT = 0;
        // attack poses: freeze mid-swing so the pose reads in a still frame
        if (state === 'light' || state === 'heavy' || state === 'special') { f.stateDur = 1000; f.stateT = 450; }
        else f.stateDur = 99999;
      }
      return true;
    },
    ultimate: function (side) { var f = side === 1 ? G.p1 : G.p2; if (f) { f.energy = 100; startAttack(f, 'ultimate'); } return true; },
    specialFx: function (side) { var f = side === 1 ? G.p1 : G.p2; if (f) { FX.hitSpark(f.x + (f === G.p1 ? 90 : -90), f.y - 130, f.def.colors.energy, true); FX.energyRing(f.x, f.y - 110, f.def.colors.energy, 180); } return true; },
    forceKO: function (side) { var loser = side === 1 ? G.p1 : G.p2; var winner = side === 1 ? G.p2 : G.p1; if (loser) { loser.hp = 0; endRound(winner); } return true; },
    toResults: function () { if (!G.matchWinner) { G.p1.roundsWon = 2; G.matchWinner = G.p1; G.matchLoser = G.p2; } endMatch(); return true; },
    toSelect: function () { G.screen = 'select'; G.selectStep = 0; G.selectP1 = 0; G.selectP2 = 1; return true; },
    toMenu: function () { toMenu(); return true; },
    fighters: function () { return Fighters.FIGHTERS.map(function (f) { return f.id; }); }
  };

  Audio.startMusic();
  requestAnimationFrame(loop);
})();
