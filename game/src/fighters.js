// fighters.js — fighter roster data + procedural vector drawing.
// Four public-domain mythological fighters, each with distinct colours,
// silhouette, weapon, stats and ultimate. No external art: every figure is
// drawn from code so the four silhouettes read differently at small sizes.
(function () {
  'use strict';

  var FIGHTERS = [
    {
      id: 'gatotkaca', name: 'GATOTKACA', origin: 'INDONESIA',
      style: 'Heavy Aerial Striker', power: 'THUNDER',
      tagline: 'Son of the wind, fist of the storm.',
      signature: 'THUNDER PUNCH — a lightning-charged heavy fist.',
      ultimate: 'THUNDERBOLT OF PRINGGADANI',
      ultimateDesc: 'Soars skyward, gathers the storm, crashes down in a thunder explosion.',
      colors: { skin: '#c98a4b', armor: '#f2b705', armorDark: '#a67c00', cloth: '#8e1f2f', glow: '#ffe45e', energy: '#ffd94a' },
      stats: { speed: 3.4, jump: 15.5, hp: 1000, lightDmg: 42, heavyDmg: 95, specialDmg: 120, reach: 1.05, weight: 1.15 },
      weapon: 'fists', height: 1.06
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
      weapon: 'staff', height: 0.94
    },
    {
      id: 'anubis', name: 'ANUBIS', origin: 'EGYPT',
      style: 'Shadow Counter-Striker', power: 'UNDERWORLD',
      tagline: 'Weigher of souls. Judge of the dead.',
      signature: 'SOUL CHAIN — shadow chains lash out and drag the foe close.',
      ultimate: 'JUDGMENT OF THE UNDERWORLD',
      ultimateDesc: 'Dark chains bind the foe as underworld energy erupts beneath them.',
      colors: { skin: '#1a1a22', armor: '#0d0d12', armorDark: '#000000', cloth: '#d4af37', glow: '#7dff5e', energy: '#b14dff' },
      stats: { speed: 4.1, jump: 15.0, hp: 950, lightDmg: 38, heavyDmg: 85, specialDmg: 130, reach: 1.15, weight: 1.0 },
      weapon: 'claws', height: 1.0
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
      weapon: 'hammer', height: 1.08
    }
  ];

  function byId(id) {
    for (var i = 0; i < FIGHTERS.length; i++) if (FIGHTERS[i].id === id) return FIGHTERS[i];
    return FIGHTERS[0];
  }

  // ---- pose helpers -------------------------------------------------------
  // A pose is a set of joint angles (radians, 0 = straight down for legs,
  // 0 = straight forward for arms). Facing is applied by the caller via
  // ctx scale; all angles are drawn facing +x.
  function poseFor(state, stateT, stateDur, now) {
    // stateT/stateDur in ms; prog = 0..1 progress inside the current attack.
    // Idle/walk loop on wall-clock time so they keep breathing while standing.
    var prog = stateDur > 0 ? Math.min(1, stateT / stateDur) : 0;
    var p = {
      hipY: 0, lean: 0,           // body offsets
      legF: 0.12, legB: -0.12, kneeF: 0.25, kneeB: 0.25, // legs
      armF: 0.5, armB: -0.4, elbF: 0.9, elbB: 0.9,      // arms
      head: 0, crouch: 0
    };
    switch (state) {
      case 'idle':
        var s = Math.sin(now / 350);
        p.hipY = s * 2; p.armF = 0.55 + s * 0.05; p.armB = -0.45 - s * 0.05;
        p.legF = 0.10; p.legB = -0.10; p.lean = 0.04;
        break;
      case 'walk':
        var w = Math.sin(now / 130);
        p.legF = w * 0.55; p.legB = -w * 0.55; p.kneeF = 0.5 + Math.max(0, -w) * 0.4;
        p.kneeB = 0.5 + Math.max(0, w) * 0.4; p.armF = -w * 0.3 + 0.4; p.armB = w * 0.3 - 0.3;
        p.hipY = Math.abs(Math.cos(now / 130)) * -2; p.lean = 0.08;
        break;
      case 'crouch':
        p.crouch = 1; p.hipY = 34; p.legF = 1.15; p.legB = -0.9; p.kneeF = 1.5; p.kneeB = 1.6;
        p.armF = 0.9; p.armB = 0.2; p.lean = 0.25;
        break;
      case 'jump':
        p.legF = 0.9; p.legB = -0.7; p.kneeF = 1.4; p.kneeB = 1.2; p.armF = -0.6; p.armB = -1.2;
        p.hipY = -6; p.lean = -0.06;
        break;
      case 'light': // quick jab / staff poke
        var e = Math.sin(prog * Math.PI);
        p.armF = 1.55 * e + 0.3; p.elbF = 0.15; p.lean = 0.18 * e;
        p.legF = 0.35; p.legB = -0.3; p.armB = -0.9;
        break;
      case 'heavy': // big overhead / cross swing
        var h = Math.sin(prog * Math.PI);
        p.armF = 2.6 * h - 0.6; p.elbF = 0.25; p.armB = -1.4 * h - 0.2;
        p.lean = 0.35 * h; p.legF = 0.55; p.legB = -0.5; p.hipY = 4 * h;
        break;
      case 'special':
        var sp = Math.sin(prog * Math.PI);
        p.armF = 2.2 * sp; p.armB = 2.2 * sp; p.elbF = 0.3; p.elbB = 0.3;
        p.lean = -0.15 * sp; p.legF = 0.5; p.legB = -0.5; p.hipY = 6 * sp;
        break;
      case 'block':
        p.armF = 1.35; p.armB = 1.35; p.elbF = 1.5; p.elbB = 1.5;
        p.legF = 0.3; p.legB = -0.35; p.lean = -0.08;
        break;
      case 'hit':
        p.lean = -0.35; p.armF = -0.5; p.armB = -0.9; p.legF = -0.25; p.legB = 0.35; p.head = -0.25;
        break;
      case 'ko':
        p.crouch = 1; p.hipY = 96; p.lean = 1.35; p.legF = 0.15; p.legB = 0.1;
        p.armF = 0.3; p.armB = -0.3;
        break;
      case 'win':
        var wv = Math.sin(now / 180);
        p.armF = -2.4; p.armB = -2.4; p.elbF = 0.2; p.elbB = 0.2;
        p.hipY = -8 + wv * 3; p.legF = 0.15; p.legB = -0.15; p.lean = -0.1;
        break;
    }
    return p;
  }

  function limb(ctx, x1, y1, x2, y2, w, color) {
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }

  // Draw one fighter. f: {def, x, y (feet), facing: 1|-1, state, stateT, aura}
  function drawFighter(ctx, f, now) {
    var def = f.def, C = def.colors;
    var H = 215 * (def.height || 1);
    var p = poseFor(f.state, f.stateT, f.stateDur, now);
    var fx = f.facing;
    var glow = (f.state === 'special' || f.state === 'ultimate' || f.aura) ? 1 : 0;

    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.scale(fx, 1);

    // ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath(); ctx.ellipse(0, 4, 62, 10, 0, 0, Math.PI * 2); ctx.fill();

    // energy aura glow behind the body
    if (glow || f.energyGlow) {
      var g = ctx.createRadialGradient(0, -H * 0.55, 10, 0, -H * 0.55, H * 0.75);
      g.addColorStop(0, C.energy + 'aa'); g.addColorStop(1, C.energy + '00');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, -H * 0.55, H * 0.75, 0, Math.PI * 2); ctx.fill();
    }

    var hipY = -H * 0.52 + p.hipY, shY = -H * 0.86 + p.hipY * 0.7;
    var hipX = p.lean * 30, shX = hipX + p.lean * 40;

    // tail (Wukong) behind everything
    if (def.id === 'wukong') {
      ctx.strokeStyle = C.armorDark; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(hipX - 8, hipY + 6);
      var wag = Math.sin(now / 300) * 10;
      ctx.quadraticCurveTo(hipX - 55, hipY - 10 + wag, hipX - 70, hipY - 55 + wag);
      ctx.stroke();
    }
    // cape (Thor) behind body
    if (def.id === 'thor') {
      ctx.fillStyle = C.cloth;
      ctx.beginPath();
      ctx.moveTo(shX - 6, shY + 4);
      ctx.quadraticCurveTo(shX - 55, shY + 60, shX - 42, hipY + H * 0.42);
      ctx.lineTo(shX + 10, hipY + H * 0.42);
      ctx.closePath(); ctx.fill();
    }

    // legs: hip -> knee -> foot
    var legLen = H * 0.27;
    function leg(ang, knee, front) {
      var kx = hipX + Math.sin(ang) * legLen, ky = hipY + Math.cos(ang) * legLen;
      var footX = kx + Math.sin(ang - knee) * legLen * 0.95;
      var footY = Math.min(0, ky + Math.cos(ang - knee) * legLen * 0.95);
      var col = front ? C.armor : C.armorDark;
      limb(ctx, hipX, hipY, kx, ky, 15, col);
      limb(ctx, kx, ky, footX, footY, 13, C.skin);
      // boot
      ctx.fillStyle = C.armorDark;
      ctx.beginPath(); ctx.ellipse(footX + 6, footY - 3, 13, 7, 0, 0, Math.PI * 2); ctx.fill();
    }
    leg(p.legB, p.kneeB, false);
    leg(p.legF, p.kneeF, true);

    // torso: armored chest plate
    ctx.save();
    ctx.translate((hipX + shX) / 2, (hipY + shY) / 2);
    ctx.rotate(p.lean * 0.6);
    ctx.fillStyle = C.armor;
    ctx.beginPath();
    ctx.moveTo(-26, 34); ctx.lineTo(-30, -28); ctx.quadraticCurveTo(0, -44, 30, -28);
    ctx.lineTo(26, 34); ctx.quadraticCurveTo(0, 44, -26, 34); ctx.fill();
    ctx.fillStyle = C.armorDark;
    ctx.fillRect(-26, 18, 52, 8); // belt
    // chest emblem
    ctx.fillStyle = C.glow;
    ctx.beginPath(); ctx.arc(0, -8, 7, 0, Math.PI * 2); ctx.fill();
    // shoulder pads
    ctx.fillStyle = C.armorDark;
    ctx.beginPath(); ctx.arc(-26, -30, 13, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(26, -30, 13, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // head
    var hx = shX + p.lean * 14, hy = shY - 26 + p.head * 20;
    ctx.fillStyle = C.skin;
    ctx.beginPath(); ctx.arc(hx + 4, hy, 17, 0, Math.PI * 2); ctx.fill();
    // glowing eyes
    ctx.fillStyle = def.id === 'anubis' ? C.glow : '#fff';
    ctx.beginPath(); ctx.arc(hx + 12, hy - 3, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#111';
    ctx.beginPath(); ctx.arc(hx + 13, hy - 3, 1.6, 0, Math.PI * 2); ctx.fill();

    if (def.id === 'gatotkaca') {
      // winged golden crown
      ctx.fillStyle = C.armor;
      ctx.beginPath(); ctx.moveTo(hx - 12, hy - 12); ctx.lineTo(hx + 4, hy - 30); ctx.lineTo(hx + 18, hy - 12); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = C.glow; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(hx - 12, hy - 14); ctx.quadraticCurveTo(hx - 30, hy - 26, hx - 34, hy - 8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(hx + 18, hy - 14); ctx.quadraticCurveTo(hx + 34, hy - 26, hx + 38, hy - 8); ctx.stroke();
    } else if (def.id === 'wukong') {
      // circlet + twin feathers
      ctx.strokeStyle = C.armor; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(hx + 4, hy - 4, 17, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      ctx.strokeStyle = C.cloth; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(hx - 2, hy - 18); ctx.quadraticCurveTo(hx - 14, hy - 44, hx - 26, hy - 46); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(hx + 8, hy - 20); ctx.quadraticCurveTo(hx + 6, hy - 46, hx + 14, hy - 52); ctx.stroke();
    } else if (def.id === 'anubis') {
      // jackal head: dark muzzle + tall ears
      ctx.fillStyle = C.armor;
      ctx.beginPath(); ctx.moveTo(hx + 6, hy - 2); ctx.lineTo(hx + 34, hy + 6); ctx.lineTo(hx + 6, hy + 12); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#000';
      ctx.beginPath(); ctx.arc(hx + 33, hy + 6, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = C.armor;
      ctx.beginPath(); ctx.moveTo(hx - 6, hy - 14); ctx.lineTo(hx - 2, hy - 44); ctx.lineTo(hx + 8, hy - 16); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(hx + 8, hy - 14); ctx.lineTo(hx + 16, hy - 42); ctx.lineTo(hx + 22, hy - 12); ctx.closePath(); ctx.fill();
      // gold collar
      ctx.strokeStyle = C.cloth; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(hx + 2, shY + 2, 20, 0.3, Math.PI - 0.3); ctx.stroke();
    } else if (def.id === 'thor') {
      // horned helmet
      ctx.fillStyle = '#c8ccd4';
      ctx.beginPath(); ctx.arc(hx + 4, hy - 6, 18, Math.PI, 0); ctx.fill();
      ctx.fillRect(hx - 14, hy - 8, 36, 6);
      ctx.strokeStyle = '#e8ecf2'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(hx - 12, hy - 12); ctx.quadraticCurveTo(hx - 30, hy - 30, hx - 34, hy - 12); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(hx + 20, hy - 12); ctx.quadraticCurveTo(hx + 38, hy - 30, hx + 42, hy - 12); ctx.stroke();
    }

    // arms: shoulder -> elbow -> hand
    var armLen = H * 0.24;
    function arm(ang, elb, front, weapon) {
      var ex = shX + Math.sin(ang) * armLen, ey = shY + Math.cos(ang) * armLen;
      var handX = ex + Math.sin(ang - elb) * armLen, handY = ey + Math.cos(ang - elb) * armLen;
      limb(ctx, shX, shY, ex, ey, 13, front ? C.armor : C.armorDark);
      limb(ctx, ex, ey, handX, handY, 11, C.skin);
      ctx.fillStyle = C.skin;
      ctx.beginPath(); ctx.arc(handX, handY, 8, 0, Math.PI * 2); ctx.fill();
      return { x: handX, y: handY };
    }
    var backHand = arm(p.armB, p.elbB, false, false);
    var frontHand = arm(p.armF, p.elbF, true, true);

    // weapons in the front hand
    if (def.weapon === 'staff') {
      var sa = p.armF - p.elbF + 1.35; // staff held across the hand
      ctx.save(); ctx.translate(frontHand.x, frontHand.y); ctx.rotate(sa);
      ctx.strokeStyle = C.armor; ctx.lineWidth = 8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-58, 0); ctx.lineTo(58, 0); ctx.stroke();
      ctx.fillStyle = C.glow;
      ctx.beginPath(); ctx.arc(-58, 0, 7, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(58, 0, 7, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (def.weapon === 'hammer') {
      var ha = p.armF - p.elbF + 0.9;
      ctx.save(); ctx.translate(frontHand.x, frontHand.y); ctx.rotate(ha);
      ctx.strokeStyle = '#8a6b3d'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -42); ctx.stroke();
      ctx.fillStyle = '#c8ccd4';
      ctx.fillRect(-20, -62, 40, 24);
      ctx.fillStyle = C.energy;
      ctx.fillRect(-20, -62, 40, 5);
      ctx.restore();
    } else if (def.weapon === 'claws') {
      ctx.strokeStyle = C.energy; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (var c = -1; c <= 1; c++) {
        ctx.beginPath(); ctx.moveTo(frontHand.x, frontHand.y);
        ctx.lineTo(frontHand.x + 16, frontHand.y + c * 7); ctx.stroke();
      }
    } else if (def.id === 'gatotkaca' && (f.state === 'light' || f.state === 'heavy' || f.state === 'special')) {
      // crackling fist
      ctx.fillStyle = C.glow;
      ctx.beginPath(); ctx.arc(frontHand.x, frontHand.y, 12, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = C.energy; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(frontHand.x, frontHand.y - 16); ctx.lineTo(frontHand.x + 5, frontHand.y - 4);
      ctx.lineTo(frontHand.x - 3, frontHand.y + 2); ctx.lineTo(frontHand.x + 6, frontHand.y + 12);
      ctx.stroke();
    }

    // block shield shimmer
    if (f.state === 'block') {
      ctx.strokeStyle = 'rgba(140,200,255,0.85)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(shX + 34, shY - 10, 46, -1.1, 1.1); ctx.stroke();
    }
    ctx.restore();
  }

  // Small portrait head for HUD / select cards (drawn on a 2d context).
  function drawPortrait(ctx, def, size, t) {
    var C = def.colors;
    ctx.save();
    ctx.clearRect(0, 0, size, size);
    var cx = size / 2, cy = size / 2 + size * 0.06, r = size * 0.30;
    var g = ctx.createRadialGradient(cx, cy, 4, cx, cy, size * 0.62);
    var bgMid = def.id === 'anubis' ? '#3a2a55' : C.armorDark;
    g.addColorStop(0, C.armor); g.addColorStop(0.7, bgMid); g.addColorStop(1, '#0a0a12');
    ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = C.skin;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    // two eyes read better at small sizes; Anubis eyes glow green
    ctx.fillStyle = def.id === 'anubis' ? C.glow : '#fff';
    ctx.beginPath(); ctx.arc(cx + r * 0.4, cy - r * 0.15, r * 0.14, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx - r * 0.4, cy - r * 0.15, r * 0.14, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#111';
    ctx.beginPath(); ctx.arc(cx + r * 0.45, cy - r * 0.15, r * 0.07, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx - r * 0.35, cy - r * 0.15, r * 0.07, 0, Math.PI * 2); ctx.fill();
    if (def.id === 'gatotkaca') {
      ctx.fillStyle = C.armor;
      ctx.beginPath(); ctx.moveTo(cx - r * 0.8, cy - r * 0.5); ctx.lineTo(cx, cy - r * 1.5); ctx.lineTo(cx + r * 0.8, cy - r * 0.5); ctx.closePath(); ctx.fill();
    } else if (def.id === 'wukong') {
      ctx.strokeStyle = C.armor; ctx.lineWidth = size * 0.05;
      ctx.beginPath(); ctx.arc(cx, cy - r * 0.1, r * 1.02, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    } else if (def.id === 'anubis') {
      ctx.fillStyle = C.armor;
      ctx.beginPath(); ctx.moveTo(cx - r * 0.5, cy - r * 0.7); ctx.lineTo(cx - r * 0.4, cy - r * 1.7); ctx.lineTo(cx - r * 0.05, cy - r * 0.8); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx + r * 0.3, cy - r * 0.75); ctx.lineTo(cx + r * 0.5, cy - r * 1.7); ctx.lineTo(cx + r * 0.65, cy - r * 0.7); ctx.closePath(); ctx.fill();
      ctx.fillStyle = C.armor;
      ctx.beginPath(); ctx.moveTo(cx + r * 0.3, cy); ctx.lineTo(cx + r * 1.25, cy + r * 0.3); ctx.lineTo(cx + r * 0.3, cy + r * 0.5); ctx.closePath(); ctx.fill();
    } else if (def.id === 'thor') {
      ctx.fillStyle = '#c8ccd4';
      ctx.beginPath(); ctx.arc(cx, cy - r * 0.25, r * 1.02, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = '#e8ecf2'; ctx.lineWidth = size * 0.045; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx - r * 0.8, cy - r * 0.5); ctx.quadraticCurveTo(cx - r * 1.4, cy - r * 1.2, cx - r * 1.3, cy - r * 0.4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + r * 0.8, cy - r * 0.5); ctx.quadraticCurveTo(cx + r * 1.4, cy - r * 1.2, cx + r * 1.3, cy - r * 0.4); ctx.stroke();
    }
    ctx.restore();
  }

  window.MWFighters = { FIGHTERS: FIGHTERS, byId: byId, drawFighter: drawFighter, drawPortrait: drawPortrait };
})();
