// data.mjs — roster, attack numbers and pose state machine for MYTHIC WARS.
// Numbers are the playtest-verified combat data: damage, reach, hitstop and
// AI tuning are carried over unchanged from the playable Canvas build.
// A pose is a set of joint angles (radians). Arms/legs: 0 = hanging straight
// down, positive = swung forward toward the foe. Lean: positive = chest
// pushed forward. hipY: px the hips drop (crouch / knockdown).
export const FIGHTERS = [
  {
    id: 'gatotkaca', name: 'GATOTKACA', origin: 'INDONESIA',
    style: 'Heavy Aerial Striker', power: 'THUNDER',
    tagline: 'Son of the wind, fist of the storm.',
    signature: 'THUNDER PUNCH — a lightning-charged heavy fist.',
    ultimate: 'THUNDERBOLT OF PRINGGADANI',
    ultimateDesc: 'Soars skyward, gathers the storm, crashes down in a thunder explosion.',
    colors: { skin: '#c98a4b', armor: '#f2b705', armorDark: '#a67c00', cloth: '#8e1f2f', glow: '#ffe45e', energy: '#ffd94a' },
    stats: { speed: 3.4, jump: 15.5, hp: 1000, lightDmg: 42, heavyDmg: 95, specialDmg: 120, reach: 1.05, weight: 1.15 },
    weapon: 'fists', height: 1.06,
  },
  {
    id: 'wukong', name: 'SUN WUKONG', origin: 'CHINA',
    style: 'Fast Staff Trickster', power: 'CELESTIAL FIRE',
    tagline: 'The Monkey King — too fast to catch, too sly to hit.',
    signature: 'STAFF SPIN — a whirling golden staff that sweeps wide.',
    ultimate: '72 TRANSFORMATIONS',
    ultimateDesc: 'Clones burst forth and a giant celestial warrior lands one massive staff strike.',
    colors: { skin: '#e8b07a', armor: '#d42a1e', armorDark: '#7d130c', cloth: '#f2b705', glow: '#ff7a2e', energy: '#ff9a3d' },
    stats: { speed: 4.6, jump: 16.5, hp: 900, lightDmg: 34, heavyDmg: 78, specialDmg: 105, reach: 1.35, weight: 0.95 },
    weapon: 'staff', height: 0.94,
  },
  {
    id: 'anubis', name: 'ANUBIS', origin: 'EGYPT',
    style: 'Shadow Counter-Striker', power: 'UNDERWORLD',
    tagline: 'Weigher of souls. Judge of the dead.',
    signature: 'SOUL CHAIN — shadow chains lash out and drag the foe close.',
    ultimate: 'JUDGMENT OF THE UNDERWORLD',
    ultimateDesc: 'Dark chains bind the foe as underworld energy erupts beneath them.',
    colors: { skin: '#2b2b36', armor: '#2e2e40', armorDark: '#1a1a26', cloth: '#d4af37', glow: '#7dff5e', energy: '#b14dff' },
    stats: { speed: 4.1, jump: 15.0, hp: 950, lightDmg: 38, heavyDmg: 85, specialDmg: 130, reach: 1.15, weight: 1.0 },
    weapon: 'claws', height: 1.0,
  },
  {
    id: 'thor', name: 'THOR', origin: 'NORSE',
    style: 'Heavy Hammer Bruiser', power: 'STORM',
    tagline: 'God of thunder. The hammer always answers.',
    signature: 'HAMMER STRIKE — a slow, huge overhead swing.',
    ultimate: 'RAGNAROK HAMMERFALL',
    ultimateDesc: 'A storm gathers, the hammer charges, and Ragnarok falls in one blow.',
    colors: { skin: '#e8b07a', armor: '#3a6fd8', armorDark: '#1d3f8f', cloth: '#c8102e', glow: '#9fd8ff', energy: '#7cc4ff' },
    stats: { speed: 3.1, jump: 14.0, hp: 1100, lightDmg: 45, heavyDmg: 105, specialDmg: 125, reach: 1.2, weight: 1.25 },
    weapon: 'hammer', height: 1.08,
  },
];

export function byId(id) {
  for (const f of FIGHTERS) if (f.id === id) return f;
  return FIGHTERS[0];
}

// Attack table (ms): startup / active / recovery, range in px, damage,
// knockback, hitstop, hitstun. Ultimate is a single 300-damage hit.
export function attackDefs(def) {
  const s = def.stats;
  return {
    light: { startup: 90, active: 90, recovery: 160, range: 120 * s.reach, dmg: s.lightDmg, kb: 4, hs: 70, hstun: 400 },
    heavy: { startup: 200, active: 110, recovery: 300, range: 140 * s.reach, dmg: s.heavyDmg, kb: 11, hs: 120, hstun: 650 },
    special: { startup: 240, active: 120, recovery: 320, range: 170 * s.reach, dmg: s.specialDmg, kb: 9, hs: 100, hstun: 700, cost: 20 },
    ultimate: { startup: 500, active: 200, recovery: 600, range: 560, dmg: 300, kb: 22, hs: 220, hstun: 700, cost: 100 },
  };
}

export function poseFor(state, stateT, stateDur, now, id) {
  const prog = stateDur > 0 ? Math.min(1, stateT / stateDur) : 0;
  const p = {
    hipY: 0, lean: 0,
    legF: 0.12, legB: -0.12, kneeF: 0.25, kneeB: 0.25,
    armF: 0.5, armB: -0.4, elbF: 0.9, elbB: 0.9,
    head: 0, crouch: 0,
  };
  switch (state) {
    case 'idle': {
      const s = Math.sin(now / 350);
      p.hipY = s * 2; p.armF = 0.55 + s * 0.05; p.armB = -0.45 - s * 0.05;
      p.legF = 0.10; p.legB = -0.10; p.lean = 0.04;
      // per-fighter idle stance: same rig, four different silhouettes
      if (id === 'wukong') { // low, springy, arms loose and wide
        p.hipY += 7; p.legF = 0.26; p.legB = -0.26; p.kneeF = 0.45; p.kneeB = 0.45;
        p.armF = 0.85; p.armB = -0.75; p.elbF = 0.6; p.elbB = 0.6; p.lean = 0.12;
      } else if (id === 'gatotkaca') { // heroic upright, chest out, wide base
        p.hipY -= 2; p.legF = 0.20; p.legB = -0.20; p.lean = 0.0;
        p.armF = 0.45; p.armB = -0.35;
      } else if (id === 'anubis') { // regal, still, arms close to the body
        p.legF = 0.06; p.legB = -0.06; p.lean = 0.0;
        p.armF = 0.30; p.armB = -0.25; p.elbF = 1.1; p.elbB = 1.1;
      } else if (id === 'thor') { // heavy wide brawler, hammer-side low
        p.legF = 0.24; p.legB = -0.24; p.kneeF = 0.35; p.kneeB = 0.35;
        p.lean = 0.10; p.armF = 0.40; p.armB = -0.55; p.hipY += 3;
      }
      break;
    }
    case 'walk': {
      const w = Math.sin(now / 130);
      p.legF = w * 0.55; p.legB = -w * 0.55;
      p.kneeF = 0.5 + Math.max(0, -w) * 0.4; p.kneeB = 0.5 + Math.max(0, w) * 0.4;
      p.armF = -w * 0.3 + 0.4; p.armB = w * 0.3 - 0.3;
      p.hipY = Math.abs(Math.cos(now / 130)) * -2; p.lean = 0.08;
      break;
    }
    case 'crouch':
      p.crouch = 1; p.hipY = 34; p.legF = 1.15; p.legB = -0.9;
      p.kneeF = 1.5; p.kneeB = 1.6; p.armF = 0.9; p.armB = 0.2; p.lean = 0.25;
      break;
    case 'jump':
      p.legF = 0.9; p.legB = -0.7; p.kneeF = 1.4; p.kneeB = 1.2;
      p.armF = -0.6; p.armB = -1.2; p.hipY = -6; p.lean = -0.06;
      break;
    case 'light': { // quick jab / staff poke
      const e = Math.sin(prog * Math.PI);
      p.armF = 1.55 * e + 0.3; p.elbF = 0.15; p.lean = 0.18 * e;
      p.legF = 0.35; p.legB = -0.3; p.armB = -0.9;
      break;
    }
    case 'heavy': { // big overhead / cross swing
      const h = Math.sin(prog * Math.PI);
      p.armF = 2.6 * h - 0.6; p.elbF = 0.25; p.armB = -1.4 * h - 0.2;
      p.lean = 0.35 * h; p.legF = 0.55; p.legB = -0.5; p.hipY = 4 * h;
      break;
    }
    case 'special': {
      const sp = Math.sin(prog * Math.PI);
      p.armF = 2.2 * sp; p.armB = 2.2 * sp; p.elbF = 0.3; p.elbB = 0.3;
      p.lean = -0.15 * sp; p.legF = 0.5; p.legB = -0.5; p.hipY = 6 * sp;
      break;
    }
    case 'block':
      p.armF = 1.35; p.armB = 1.35; p.elbF = 1.5; p.elbB = 1.5;
      p.legF = 0.3; p.legB = -0.35; p.lean = -0.08;
      break;
    case 'hit':
      // r3: harder recoil so a landed hit (esp. the ult impact frame)
      // reads as being thrown back, not just standing. Pose only.
      // r4/Hermes: still not unmistakable at shot distance — lean harder.
      p.lean = -0.6; p.armF = -0.9; p.armB = -1.2; p.legF = -0.4; p.legB = 0.5; p.head = -0.4;
      break;
    case 'ko':
      p.crouch = 1; p.hipY = 96; p.lean = 1.35; p.legF = 0.15; p.legB = 0.1;
      p.armF = 0.3; p.armB = -0.3;
      break;
    case 'win': {
      const wv = Math.sin(now / 180);
      p.armF = -2.4; p.armB = -2.4; p.elbF = 0.2; p.elbB = 0.2;
      p.hipY = -8 + wv * 3; p.legF = 0.15; p.legB = -0.15; p.lean = -0.1;
      break;
    }
    case 'ultimate': { // anticipation: arms rise, body coils — then the
      // strike slams the front arm FORWARD onto the foe at the hit moment
      // (prog ~0.55, when resolveUltimateHit lands). r4/Hermes: the r3
      // pose kept the claw up by the caster's own shoulder at impact, so
      // no contact was ever visible — this was a setup frame, not an
      // impact frame. Pose angles only — no frame data changes.
      const u = Math.sin(prog * Math.PI);
      const strike = Math.exp(-Math.pow((prog - 0.55) / 0.12, 2));
      p.armF = -2.2 * u + 0.3 + 3.2 * strike; p.armB = -2.2 * u - 0.2;
      p.elbF = 0.3; p.elbB = 0.3;
      p.lean = -0.3 * u + 0.15 * strike; p.legF = 0.5; p.legB = -0.5; p.hipY = -10 * u;
      break;
    }
    default:
      break;
  }
  return p;
}
