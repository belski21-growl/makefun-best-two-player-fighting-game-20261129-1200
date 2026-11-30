// arena.js — THE ETERNAL ARENA: one stage, drawn procedurally.
// Dark sky + crimson moon + pillars + stone platform, but with a strong
// warm spotlight on the fighting ground so both fighters stay readable
// even at small screenshot sizes.
(function () {
  'use strict';

  var W = 1280, H = 720, GROUND_Y = 600;
  var embers = [];
  for (var i = 0; i < 46; i++) {
    embers.push({
      x: Math.random() * W, y: Math.random() * H,
      s: 1 + Math.random() * 2.6, v: 0.25 + Math.random() * 0.7,
      drift: (Math.random() - 0.5) * 0.4, ph: Math.random() * Math.PI * 2
    });
  }
  var flashTimer = 0, flashAlpha = 0, nextFlash = 4000;

  function pillar(ctx, x, w, top, shade) {
    ctx.fillStyle = shade;
    ctx.fillRect(x - w / 2, top, w, GROUND_Y - top);
    ctx.fillStyle = 'rgba(255,220,150,0.10)';
    ctx.fillRect(x - w / 2, top, 6, GROUND_Y - top);
    // capital + base
    ctx.fillStyle = '#2c2536';
    ctx.fillRect(x - w / 2 - 10, top - 14, w + 20, 16);
    ctx.fillRect(x - w / 2 - 8, GROUND_Y - 18, w + 16, 18);
    // carved band
    ctx.fillStyle = 'rgba(212,175,55,0.35)';
    ctx.fillRect(x - w / 2, top + 34, w, 5);
    ctx.fillRect(x - w / 2, top + 46, w, 3);
  }

  function drawArena(ctx, now, dt) {
    // sky
    var sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#0b0714'); sky.addColorStop(0.45, '#1a0f24');
    sky.addColorStop(0.75, '#33121e'); sky.addColorStop(1, '#120a18');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);

    // distant lightning (random flashes)
    flashTimer += dt;
    if (flashTimer > nextFlash) {
      flashAlpha = 0.55; flashTimer = 0; nextFlash = 3500 + Math.random() * 6000;
    }
    if (flashAlpha > 0.01) {
      ctx.fillStyle = 'rgba(190,210,255,' + (flashAlpha * 0.5) + ')';
      ctx.fillRect(0, 0, W, 300);
      ctx.strokeStyle = 'rgba(230,240,255,' + flashAlpha + ')';
      ctx.lineWidth = 3;
      ctx.beginPath();
      var lx = 200 + Math.random() * 300;
      ctx.moveTo(lx, 0); ctx.lineTo(lx + 40, 90); ctx.lineTo(lx - 10, 150); ctx.lineTo(lx + 50, 240);
      ctx.stroke();
      flashAlpha *= 0.86;
    }

    // crimson moon + halo
    var mg = ctx.createRadialGradient(1010, 130, 10, 1010, 130, 170);
    mg.addColorStop(0, 'rgba(255,70,70,0.55)'); mg.addColorStop(0.5, 'rgba(200,30,50,0.18)'); mg.addColorStop(1, 'rgba(200,30,50,0)');
    ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(1010, 130, 170, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e33b4a';
    ctx.beginPath(); ctx.arc(1010, 130, 58, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b01f30';
    ctx.beginPath(); ctx.arc(990, 115, 14, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(1030, 150, 9, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(1015, 105, 6, 0, Math.PI * 2); ctx.fill();

    // far ruins silhouette
    ctx.fillStyle = '#150e1e';
    ctx.beginPath();
    ctx.moveTo(0, 470); ctx.lineTo(90, 430); ctx.lineTo(150, 470); ctx.lineTo(240, 400);
    ctx.lineTo(300, 470); ctx.lineTo(420, 440); ctx.lineTo(520, 470); ctx.lineTo(640, 420);
    ctx.lineTo(760, 470); ctx.lineTo(900, 430); ctx.lineTo(1000, 470); ctx.lineTo(1120, 440);
    ctx.lineTo(1280, 470); ctx.lineTo(1280, 600); ctx.lineTo(0, 600); ctx.closePath(); ctx.fill();

    // pillars (back row, dimmer; front row, warmer)
    pillar(ctx, 120, 64, 210, '#241c30');
    pillar(ctx, 1160, 64, 210, '#241c30');
    pillar(ctx, 300, 54, 300, '#2a2138');
    pillar(ctx, 980, 54, 300, '#2a2138');
    pillar(ctx, 60, 84, 150, '#2e2438');
    pillar(ctx, 1220, 84, 150, '#2e2438');

    // floating embers
    for (var i = 0; i < embers.length; i++) {
      var e = embers[i];
      e.y -= e.v * (dt / 16); e.x += e.drift * (dt / 16) + Math.sin(now / 900 + e.ph) * 0.2;
      if (e.y < -10) { e.y = H; e.x = Math.random() * W; }
      var a = 0.35 + 0.4 * Math.abs(Math.sin(now / 500 + e.ph));
      ctx.fillStyle = 'rgba(255,' + (140 + Math.floor(60 * Math.sin(e.ph))) + ',60,' + a + ')';
      ctx.beginPath(); ctx.arc(e.x, e.y, e.s, 0, Math.PI * 2); ctx.fill();
    }

    // fog bands
    ctx.fillStyle = 'rgba(120,90,140,0.07)';
    ctx.fillRect(0, 480, W, 60);
    ctx.fillStyle = 'rgba(120,90,140,0.05)';
    ctx.fillRect(0, 540, W, 50);

    // stone platform
    var plat = ctx.createLinearGradient(0, GROUND_Y, 0, H);
    plat.addColorStop(0, '#4a3f55'); plat.addColorStop(0.25, '#38303f'); plat.addColorStop(1, '#17121d');
    ctx.fillStyle = plat; ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
    ctx.fillStyle = '#d4af37';
    ctx.fillRect(0, GROUND_Y, W, 4);
    ctx.fillStyle = 'rgba(212,175,55,0.25)';
    ctx.fillRect(0, GROUND_Y + 12, W, 2);
    // floor tiles + cracks
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2;
    for (var tx = 80; tx < W; tx += 160) {
      ctx.beginPath(); ctx.moveTo(tx, GROUND_Y + 8); ctx.lineTo(tx - 30, H); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(0, GROUND_Y + 55); ctx.lineTo(W, GROUND_Y + 55); ctx.stroke();
    // glowing rune ring at center
    ctx.strokeStyle = 'rgba(212,175,55,0.5)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(640, GROUND_Y + 52, 210, 22, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(140,200,255,0.35)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(640, GROUND_Y + 52, 150, 15, 0, 0, Math.PI * 2); ctx.stroke();

    // warm spotlight on the fighting ground — fighters must read clearly
    var spot = ctx.createRadialGradient(640, GROUND_Y - 40, 60, 640, GROUND_Y - 40, 620);
    spot.addColorStop(0, 'rgba(255,214,130,0.30)'); spot.addColorStop(0.6, 'rgba(255,190,110,0.10)'); spot.addColorStop(1, 'rgba(255,190,110,0)');
    ctx.fillStyle = spot; ctx.fillRect(0, 0, W, H);
  }

  // Menu backdrop: silhouettes of warriors + embers over the arena.
  function drawMenuBackdrop(ctx, now, dt) {
    drawArena(ctx, now, dt);
    ctx.fillStyle = 'rgba(5,3,10,0.55)'; ctx.fillRect(0, 0, W, H);
    // two duelling silhouettes
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#05030a';
    // left silhouette (raised fist)
    ctx.beginPath();
    ctx.moveTo(330, 600); ctx.lineTo(360, 420); ctx.lineTo(330, 330); ctx.lineTo(370, 300);
    ctx.lineTo(400, 350); ctx.lineTo(430, 330); ctx.lineTo(470, 420); ctx.lineTo(500, 600);
    ctx.closePath(); ctx.fill();
    // right silhouette (hammer raised)
    ctx.beginPath();
    ctx.moveTo(800, 600); ctx.lineTo(830, 430); ctx.lineTo(800, 340); ctx.lineTo(850, 290);
    ctx.lineTo(880, 330); ctx.lineTo(920, 310); ctx.lineTo(950, 350); ctx.lineTo(930, 430);
    ctx.lineTo(970, 600); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  window.MWArena = {
    W: W, H: H, GROUND_Y: GROUND_Y,
    drawArena: drawArena, drawMenuBackdrop: drawMenuBackdrop
  };
})();
