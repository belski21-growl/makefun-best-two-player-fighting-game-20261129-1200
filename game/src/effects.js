// effects.js — combat particles, hit sparks, shockwaves, lightning bolts,
// floating combat text and screen shake. Pure canvas, no assets.
(function () {
  'use strict';

  var particles = [];
  var texts = [];
  var bolts = [];
  var shakeMag = 0, shakeX = 0, shakeY = 0;
  var flash = { alpha: 0, color: '#ffffff' };

  function rand(a, b) { return a + Math.random() * (b - a); }

  function addShake(mag) { shakeMag = Math.max(shakeMag, mag); }

  function screenFlash(color, alpha) { flash.color = color; flash.alpha = alpha; }

  function burst(x, y, color, n, speed, life, size, gravity) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = speed * (0.3 + Math.random() * 0.7);
      particles.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - speed * 0.25,
        life: life * (0.6 + Math.random() * 0.4), maxLife: life,
        size: size * (0.6 + Math.random() * 0.8), color: color,
        grav: gravity === undefined ? 0.25 : gravity, shrink: true
      });
    }
  }

  function hitSpark(x, y, color, big) {
    burst(x, y, color || '#ffd94a', big ? 26 : 12, big ? 9 : 6, 380, big ? 5 : 3.5, 0.3);
    burst(x, y, '#ffffff', big ? 8 : 4, big ? 6 : 4, 200, 2.5, 0.1);
    if (big) { addShake(7); screenFlash('#ffffff', 0.18); }
    else addShake(2.5);
  }

  function dust(x, y, n) { burst(x, y, '#9a8fa8', n || 10, 3, 500, 5, -0.05); }

  function energyRing(x, y, color, maxR) {
    particles.push({ ring: true, x: x, y: y, r: 8, maxR: maxR || 160, life: 420, maxLife: 420, color: color });
  }

  function lightningBolt(x1, y1, x2, y2, color) {
    var pts = [{ x: x1, y: y1 }];
    var segs = 7;
    for (var i = 1; i < segs; i++) {
      var t = i / segs;
      pts.push({ x: x1 + (x2 - x1) * t + rand(-26, 26), y: y1 + (y2 - y1) * t + rand(-10, 10) });
    }
    pts.push({ x: x2, y: y2 });
    bolts.push({ pts: pts, life: 220, maxLife: 220, color: color || '#ffe45e' });
  }

  function skyStrike(x, y) {
    lightningBolt(x + rand(-60, 60), -10, x, y, '#cfe6ff');
    lightningBolt(x + rand(-40, 40), -10, x, y, '#ffe45e');
    screenFlash('#cfe6ff', 0.22); addShake(10);
    burst(x, y, '#ffe45e', 30, 10, 500, 5, 0.3);
    energyRing(x, y, '#ffd94a', 200);
  }

  function floatText(x, y, str, color, size) {
    texts.push({ x: x, y: y, str: str, color: color || '#ffd94a', size: size || 30, life: 900, maxLife: 900 });
  }

  function update(dt) {
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      if (p.ring) { p.r += (p.maxR - p.r) * 0.12; continue; }
      p.vy += p.grav * (dt / 16); p.x += p.vx * (dt / 16); p.y += p.vy * (dt / 16);
    }
    for (var j = texts.length - 1; j >= 0; j--) {
      texts[j].life -= dt; texts[j].y -= dt * 0.05;
      if (texts[j].life <= 0) texts.splice(j, 1);
    }
    for (var k = bolts.length - 1; k >= 0; k--) {
      bolts[k].life -= dt;
      if (bolts[k].life <= 0) bolts.splice(k, 1);
    }
    if (shakeMag > 0.2) {
      shakeX = rand(-shakeMag, shakeMag); shakeY = rand(-shakeMag, shakeMag);
      shakeMag *= 0.82;
    } else { shakeX = 0; shakeY = 0; shakeMag = 0; }
    if (flash.alpha > 0.005) flash.alpha *= 0.8; else flash.alpha = 0;
  }

  function draw(ctx) {
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      var a = Math.max(0, p.life / p.maxLife);
      if (p.ring) {
        ctx.globalAlpha = a;
        ctx.strokeStyle = p.color; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1;
        continue;
      }
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (p.shrink ? a : 1), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (var j = 0; j < bolts.length; j++) {
      var b = bolts[j];
      ctx.globalAlpha = Math.max(0, b.life / b.maxLife);
      ctx.strokeStyle = b.color; ctx.lineWidth = 4; ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(b.pts[0].x, b.pts[0].y);
      for (var k = 1; k < b.pts.length; k++) ctx.lineTo(b.pts[k].x, b.pts[k].y);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (var t = 0; t < texts.length; t++) {
      var ft = texts[t];
      ctx.globalAlpha = Math.min(1, ft.life / (ft.maxLife * 0.5));
      ctx.font = '900 ' + ft.size + 'px Impact, "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 5; ctx.strokeStyle = '#000';
      ctx.strokeText(ft.str, ft.x, ft.y);
      ctx.fillStyle = ft.color; ctx.fillText(ft.str, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;
    if (flash.alpha > 0.005) {
      ctx.fillStyle = flash.color; ctx.globalAlpha = flash.alpha;
      ctx.fillRect(0, 0, 1280, 720);
      ctx.globalAlpha = 1;
    }
  }

  function clear() { particles.length = 0; texts.length = 0; bolts.length = 0; shakeMag = 0; flash.alpha = 0; }

  window.MWEffects = {
    burst: burst, hitSpark: hitSpark, dust: dust, energyRing: energyRing,
    lightningBolt: lightningBolt, skyStrike: skyStrike, floatText: floatText,
    addShake: addShake, screenFlash: screenFlash,
    update: update, draw: draw, clear: clear,
    shake: function () { return { x: shakeX, y: shakeY }; }
  };
})();
