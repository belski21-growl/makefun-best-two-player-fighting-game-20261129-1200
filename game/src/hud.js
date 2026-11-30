// hud.js — fighting-game HUD: health bars, energy + ultimate meters,
// portraits, names, timer, round pips, combo counter, low-health warning.
// Crimson + gold, glowing blue/purple energy. Layout follows the classic
// two-bar top layout (health left/right, timer centre).
(function () {
  'use strict';

  var portraitCache = {};

  function portraitCanvas(def, size) {
    var key = def.id + size;
    if (portraitCache[key]) return portraitCache[key];
    var c = document.createElement('canvas');
    c.width = size; c.height = size;
    window.MWFighters.drawPortrait(c.getContext('2d'), def, size, 0);
    portraitCache[key] = c;
    return c;
  }

  function bar(ctx, x, y, w, h, frac, color, ghostFrac, flip) {
    ctx.fillStyle = '#0a0508';
    ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ctx.fillStyle = '#3d0a12';
    ctx.fillRect(x, y, w, h);
    // ghost (recent damage, drains slowly)
    if (ghostFrac > frac) {
      ctx.fillStyle = '#e8e8e8';
      if (flip) ctx.fillRect(x + w * frac, y, w * (ghostFrac - frac), h);
      else ctx.fillRect(x, y, w * (ghostFrac - frac), h);
    }
    var grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, color); grad.addColorStop(1, '#7d0a1a');
    ctx.fillStyle = grad;
    if (flip) ctx.fillRect(x + w * (1 - frac), y, w * frac, h);
    else ctx.fillRect(x, y, w * frac, h);
    ctx.strokeStyle = '#d4af37'; ctx.lineWidth = 2;
    ctx.strokeRect(x - 2, y - 2, w + 4, h + 4);
  }

  function meter(ctx, x, y, w, h, frac, color, flip) {
    ctx.fillStyle = '#0a0508'; ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = '#14102a'; ctx.fillRect(x, y, w, h);
    var g = ctx.createLinearGradient(x, y, x + w, y);
    g.addColorStop(0, color); g.addColorStop(1, '#e8b6ff');
    ctx.fillStyle = g;
    if (flip) ctx.fillRect(x + w * (1 - frac), y, w * frac, h);
    else ctx.fillRect(x, y, w * frac, h);
    ctx.strokeStyle = 'rgba(212,175,55,0.8)'; ctx.lineWidth = 1;
    ctx.strokeRect(x - 1, y - 1, w + 2, h + 2);
  }

  // g: game state snapshot {p1, p2, round, timer, mode, phase}
  function drawHUD(ctx, g, now) {
    var p1 = g.p1, p2 = g.p2;
    var bw = 460, bh = 26, y = 26;

    // portraits
    ctx.save();
    ctx.drawImage(portraitCanvas(p1.def, 64), 24, 14, 64, 64);
    ctx.drawImage(portraitCanvas(p2.def, 64), 1280 - 88, 14, 64, 64);
    ctx.strokeStyle = '#d4af37'; ctx.lineWidth = 3;
    ctx.strokeRect(24, 14, 64, 64); ctx.strokeRect(1280 - 88, 14, 64, 64);
    ctx.restore();

    // health bars (P1 drains right-to-left visually from centre? classic: P1 left, P2 right)
    bar(ctx, 100, y, bw, bh, p1.hp / p1.maxHp, '#ffd94a', p1.ghostHp / p1.maxHp, false);
    bar(ctx, 1280 - 100 - bw, y, bw, bh, p2.hp / p2.maxHp, '#ffd94a', p2.ghostHp / p2.maxHp, true);

    // names under bars
    ctx.font = '900 20px Impact, "Arial Black", sans-serif';
    ctx.textAlign = 'left';
    ctx.lineWidth = 4; ctx.strokeStyle = '#000';
    ctx.strokeText(p1.def.name, 100, y + bh + 24);
    ctx.fillStyle = p1.def.colors.glow; ctx.fillText(p1.def.name, 100, y + bh + 24);
    ctx.textAlign = 'right';
    ctx.strokeText(p2.def.name, 1280 - 100, y + bh + 24);
    ctx.fillStyle = p2.def.colors.glow; ctx.fillText(p2.def.name, 1280 - 100, y + bh + 24);

    // round pips next to names
    for (var i = 0; i < 2; i++) {
      ctx.beginPath(); ctx.arc(100 + 8 + i * 20, y + bh + 42, 6, 0, Math.PI * 2);
      ctx.fillStyle = p1.roundsWon > i ? '#ffd94a' : '#3a2a1a'; ctx.fill();
      ctx.strokeStyle = '#d4af37'; ctx.stroke();
      ctx.beginPath(); ctx.arc(1280 - 100 - 8 - i * 20, y + bh + 42, 6, 0, Math.PI * 2);
      ctx.fillStyle = p2.roundsWon > i ? '#ffd94a' : '#3a2a1a'; ctx.fill();
      ctx.strokeStyle = '#d4af37'; ctx.stroke();
    }

    // timer in the centre
    ctx.fillStyle = '#0a0508';
    ctx.beginPath(); ctx.arc(640, 52, 40, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d4af37'; ctx.lineWidth = 3; ctx.stroke();
    ctx.font = '900 34px Impact, "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    var tColor = g.timer <= 10 ? '#ff4040' : '#ffe9a8';
    ctx.lineWidth = 4; ctx.strokeStyle = '#000';
    ctx.strokeText(String(Math.max(0, Math.ceil(g.timer))), 640, 64);
    ctx.fillStyle = tColor; ctx.fillText(String(Math.max(0, Math.ceil(g.timer))), 640, 64);

    // round label under timer
    ctx.font = '900 15px Impact, "Arial Black", sans-serif';
    ctx.fillStyle = '#d4af37';
    ctx.fillText('ROUND ' + g.round, 640, 112);

    // energy + ultimate meters
    var mw = 300, mh = 12, my = 108;
    meter(ctx, 100, my, mw, mh, p1.energy / 100, '#4d8dff', false);
    meter(ctx, 1280 - 100 - mw, my, mw, mh, p2.energy / 100, '#4d8dff', true);
    ctx.font = '900 12px Impact, "Arial Black", sans-serif';
    ctx.textAlign = 'left'; ctx.fillStyle = '#9fd8ff';
    ctx.fillText('ENERGY', 100, my + mh + 14);
    ctx.textAlign = 'right';
    ctx.fillText('ENERGY', 1280 - 100, my + mh + 14);

    // ultimate ready glow
    if (p1.energy >= 100) {
      var pulse = 0.6 + 0.4 * Math.sin(now / 150);
      ctx.fillStyle = 'rgba(255,217,74,' + pulse + ')';
      ctx.font = '900 16px Impact, "Arial Black", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('ULTIMATE READY — press O', 100, my + mh + 34);
    }
    if (p2.energy >= 100 && g.mode === '2p') {
      var pulse2 = 0.6 + 0.4 * Math.sin(now / 150);
      ctx.fillStyle = 'rgba(255,217,74,' + pulse2 + ')';
      ctx.font = '900 16px Impact, "Arial Black", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('ULTIMATE READY — press Enter', 1280 - 100, my + mh + 34);
    }

    // low-health warning: pulsing red vignette + text
    var low = null;
    if (p1.hp / p1.maxHp <= 0.25) low = p1;
    if (p2.hp / p2.maxHp <= 0.25) low = p2;
    if (low && g.phase === 'fight') {
      var a = 0.10 + 0.08 * Math.sin(now / 200);
      var vg = ctx.createRadialGradient(640, 360, 200, 640, 360, 720);
      vg.addColorStop(0, 'rgba(255,0,0,0)'); vg.addColorStop(1, 'rgba(255,0,0,' + a + ')');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, 1280, 720);
      ctx.font = '900 22px Impact, "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4; ctx.strokeStyle = '#000';
      ctx.strokeText('LOW HEALTH', 640, 160);
      ctx.fillStyle = '#ff4040'; ctx.fillText('LOW HEALTH', 640, 160);
    }

    // combo counter (side of the attacker)
    if (g.combo.count >= 2) {
      var cx = g.combo.side === 1 ? 220 : 1280 - 220;
      ctx.textAlign = 'center';
      ctx.font = '900 46px Impact, "Arial Black", sans-serif';
      ctx.lineWidth = 6; ctx.strokeStyle = '#000';
      ctx.strokeText(g.combo.count + ' HIT', cx, 260);
      ctx.fillStyle = '#ffd94a'; ctx.fillText(g.combo.count + ' HIT', cx, 260);
      ctx.font = '900 26px Impact, "Arial Black", sans-serif';
      ctx.strokeText('COMBO', cx, 292);
      ctx.fillStyle = '#fff'; ctx.fillText('COMBO', cx, 292);
    }
    if (g.comboBreak > 0) {
      ctx.textAlign = 'center';
      ctx.font = '900 30px Impact, "Arial Black", sans-serif';
      ctx.lineWidth = 5; ctx.strokeStyle = '#000';
      ctx.strokeText('COMBO BREAK', 640, 300);
      ctx.fillStyle = '#b14dff'; ctx.fillText('COMBO BREAK', 640, 300);
    }
  }

  window.MWHud = { drawHUD: drawHUD };
})();
