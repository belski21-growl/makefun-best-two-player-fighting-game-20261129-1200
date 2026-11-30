// ai.mjs — fair AI opponent: approaches, attacks in range, blocks sometimes,
// retreats, uses specials and ultimate when charged. Reaction delays and
// randomness keep it challenging without cheating: it reads only the same
// distance / energy the player can see, never the player's inputs.
import { attackDefs } from './data.mjs';
export function makeAI(difficulty) {
  const ai = {
    thinkTimer: 0,
    plan: 'approach', // approach | retreat | block | jump | dash | light | heavy | special | ultimate
    planTimer: 0,
    reactionMs: difficulty === 'hard' ? 140 : 220,
    blockChance: difficulty === 'hard' ? 0.38 : 0.28,
    aggression: difficulty === 'hard' ? 0.75 : 0.6,
  };

  // Decide what to do. Called every frame; re-plans on a timer.
  ai.update = function (me, foe, dt) {
    ai.thinkTimer -= dt;
    ai.planTimer -= dt;
    // m2: re-plan ONLY when BOTH timers expired — either timer still
    // running means the current plan (and reaction delay) still stands.
    if (ai.thinkTimer > 0 || ai.planTimer > 0) return ai.plan;
    ai.thinkTimer = ai.reactionMs + Math.random() * 160;

    const dist = Math.abs(foe.x - me.x);
    const foeAttacking = foe.state === 'light' || foe.state === 'heavy' || foe.state === 'special';
    // m2: startup is 90–240 MILLISECONDS (attackDefs), not 0.4 ms. Compare
    // stateT against the foe's actual startup so the telegraph-block
    // reads a real attack wind-up.
    const foeAtk = foeAttacking ? attackDefs(foe.def)[foe.state] : null;
    const foeInStartup = !!foeAtk && foe.stateT < foeAtk.startup;

    // Ultimate when full — the fair, readable way to lose a round.
    if (me.energy >= 100 && dist < 320 && Math.random() < 0.8) {
      ai.plan = 'ultimate'; ai.planTimer = 300; return ai.plan;
    }
    // Block a telegraphed attack sometimes (never perfect).
    if (foeInStartup && dist < 260 && Math.random() < ai.blockChance) {
      ai.plan = 'block'; ai.planTimer = 260 + Math.random() * 200; return ai.plan;
    }
    // Retreat when low on health sometimes.
    if (me.hp < me.maxHp * 0.25 && Math.random() < 0.25) {
      ai.plan = 'retreat'; ai.planTimer = 500 + Math.random() * 400; return ai.plan;
    }
    // In range: attack, weighted by aggression.
    if (dist < 150) {
      const r = Math.random();
      if (r < 0.45) ai.plan = 'light';
      else if (r < 0.65) ai.plan = 'heavy';
      else if (r < 0.8 && me.energy >= 20) ai.plan = 'special';
      else if (r < 0.88) ai.plan = 'block';
      else ai.plan = 'retreat';
      ai.planTimer = 220 + Math.random() * 200;
      return ai.plan;
    }
    // Mid range: close in, sometimes dash or jump in.
    if (dist < 420) {
      const m = Math.random();
      if (m < 0.12) ai.plan = 'dash';
      else if (m < 0.2) ai.plan = 'jump';
      else if (m < 0.3 && me.energy >= 20) ai.plan = 'special';
      else ai.plan = 'approach';
      ai.planTimer = 300 + Math.random() * 300;
      return ai.plan;
    }
    // Far: approach, occasionally throw a special.
    if (Math.random() < 0.12 && me.energy >= 20) { ai.plan = 'special'; ai.planTimer = 300; return ai.plan; }
    ai.plan = 'approach'; ai.planTimer = 400 + Math.random() * 300;
    return ai.plan;
  };

  // Convert a plan into held keys for this frame.
  ai.toInput = function (me, foe) {
    const dir = foe.x > me.x ? 1 : -1;
    const inp = {
      left: false, right: false, up: false, down: false, block: false,
      light: false, heavy: false, special: false, dash: false, ultimate: false,
      jumpPressed: false, confirm: false,
    };
    switch (ai.plan) {
      case 'approach': if (dir > 0) inp.right = true; else inp.left = true; break;
      case 'retreat': if (dir > 0) inp.left = true; else inp.right = true; break;
      case 'block': inp.block = true; break;
      case 'jump': inp.jumpPressed = true; inp.up = true; if (dir > 0) inp.right = true; else inp.left = true; break;
      case 'dash': inp.dash = true; if (dir > 0) inp.right = true; else inp.left = true; break;
      case 'light': inp.light = true; break;
      case 'heavy': inp.heavy = true; break;
      case 'special': inp.special = true; break;
      case 'ultimate': inp.ultimate = true; break;
      default: break;
    }
    return inp;
  };

  return ai;
}
