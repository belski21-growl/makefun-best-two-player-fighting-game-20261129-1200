// ui.mjs — DOM interface: crisp HUD overlay (portraits, health + energy
// bars, timer, round pips, combo counter), menu / mode / select / results
// screens, centre announcements and floating damage numbers. The 3D scene
// renders underneath; all text and bars are DOM so they stay sharp.
import { FIGHTERS } from './data.mjs';

export class UI {
  constructor() {
    const $ = (id) => document.getElementById(id);
    this.el = {
      hud: $('hud'), announce: $('announce'), announceText: $('announce-text'),
      announceSub: $('announce-sub'), combo: $('combo'), comboBreak: $('combo-break'),
      timer: $('timer'), roundLabel: $('round-label'),
      p1hp: $('p1-hp'), p1ghost: $('p1-ghost'), p1en: $('p1-en'),
      p2hp: $('p2-hp'), p2ghost: $('p2-ghost'), p2en: $('p2-en'),
      p1name: $('p1-name'), p2name: $('p2-name'),
      p1port: $('p1-port'), p2port: $('p2-port'),
      p1pips: $('p1-pips'), p2pips: $('p2-pips'),
      p1ult: $('p1-ult'), p2ult: $('p2-ult'),
      menu: $('screen-menu'), mode: $('screen-mode'), select: $('screen-select'),
      results: $('screen-results'), floatLayer: $('float-layer'), flash: $('flash'),
      menuItems: [...document.querySelectorAll('#screen-menu .menu-item')],
      modeCards: [...document.querySelectorAll('#screen-mode .mode-card')],
      selectCards: $('select-cards'), selectTitle: $('select-title'),
      selectUlt: $('select-ult'), selectDesc: $('select-desc'), selectTag: $('select-tag'),
      resTitle: $('res-title'), resWinner: $('res-winner'), resScore: $('res-score'),
      resCombo: $('res-combo'), resDamage: $('res-damage'), resSub: $('res-sub'),
      resultBtns: [...document.querySelectorAll('#screen-results .res-btn')],
      lockBtn: $('lock-in'), selectHint: $('select-hint'),
      howto: $('howto'), soundItem: document.querySelectorAll('#screen-menu .menu-item')[2],
    };
    this.handlers = {};
    this.portraits = {};
    this._buildSelectCards();
    this._bind();
  }

  on(name, fn) { this.handlers[name] = fn; }

  _bind() {
    this.el.menuItems.forEach((b, i) => b.addEventListener('click', () => this.handlers.menuPick?.(i)));
    this.el.modeCards.forEach((b, i) => b.addEventListener('click', () => this.handlers.modePick?.(i)));
    this.el.resultBtns.forEach((b, i) => b.addEventListener('click', () => this.handlers.resultPick?.(i)));
    this.el.lockBtn.addEventListener('click', () => this.handlers.selectConfirm?.());
  }

  _buildSelectCards() {
    this.el.selectCards.innerHTML = '';
    for (let i = 0; i < FIGHTERS.length; i++) {
      const def = FIGHTERS[i];
      const card = document.createElement('div');
      card.className = 'fighter-card';
      card.dataset.idx = i;
      card.innerHTML = `
        <div class="card-portrait"><img alt="${def.name} portrait"></div>
        <div class="card-name" style="color:${def.colors.glow}">${def.name}</div>
        <div class="card-origin">${def.origin} MYTHOLOGY</div>
        <div class="card-style">${def.style}</div>
        <div class="card-power" style="color:${def.colors.energy}">POWER: ${def.power}</div>
        <div class="card-sig">${def.signature}</div>
        <div class="card-lock"></div>`;
      card.addEventListener('click', () => this.handlers.selectCard?.(i));
      this.el.selectCards.appendChild(card);
    }
  }

  // Portraits are snapshots of the real 3D models, rendered at boot.
  setPortraits(map) {
    this.portraits = map;
    for (const card of this.el.selectCards.children) {
      const def = FIGHTERS[+card.dataset.idx];
      const img = card.querySelector('img');
      if (map[def.id]) img.src = map[def.id];
    }
  }

  // m8: menu state (how-to panel, SOUND label) must reach the DOM.
  setHowto(visible) {
    if (this.el.howto) this.el.howto.classList.toggle('hidden', !visible);
  }
  setMuted(muted) {
    if (this.el.soundItem) this.el.soundItem.textContent = muted ? 'SOUND: OFF' : 'SOUND: ON';
  }

  showScreen(name) {
    for (const key of ['menu', 'mode', 'select', 'results']) {
      this.el[key].classList.toggle('hidden', key !== name);
    }
    const inFight = name === 'fight';
    this.el.hud.classList.toggle('hidden', !inFight);
    if (name === 'menu') this._highlightMenu(0);
  }

  _highlightMenu(sel) {
    this.el.menuItems.forEach((b, i) => b.classList.toggle('sel', i === sel));
  }
  _highlightMode(sel) {
    this.el.modeCards.forEach((b, i) => b.classList.toggle('sel', i === sel));
  }
  highlightResults(sel) {
    this.el.resultBtns.forEach((b, i) => b.classList.toggle('sel', i === sel));
  }

  setSelect(step, p1Idx, p2Idx, mode, p1Locked) {
    const cards = [...this.el.selectCards.children];
    const cur = step === 0 ? p1Idx : p2Idx;
    cards.forEach((card, i) => {
      card.classList.toggle('sel', i === cur);
      card.classList.toggle('p1', p1Locked && i === p1Idx);
      card.classList.toggle('p2', step === 2 && i === p2Idx);
      const lock = card.querySelector('.card-lock');
      lock.textContent = (p1Locked && i === p1Idx) ? 'P1 LOCKED'
        : (step === 2 && i === p2Idx) ? 'P2 LOCKED' : '';
    });
    this.el.selectTitle.textContent = step === 0
      ? 'PLAYER 1 — CHOOSE YOUR LEGEND'
      : (mode === '2p' ? 'PLAYER 2 — CHOOSE YOUR LEGEND' : 'THE AI CHOOSES…');
    const def = FIGHTERS[cur];
    this.el.selectUlt.textContent = 'ULTIMATE: ' + def.ultimate;
    this.el.selectDesc.textContent = def.ultimateDesc;
    this.el.selectTag.textContent = '"' + def.tagline + '"';
    this.el.selectHint.textContent = mode === '2p'
      ? 'P1: A/D choose · J confirm   |   P2: ←/→ choose · , confirm'
      : 'A/D or ←/→ to choose · J or Enter to confirm · Esc for menu';
  }

  fillResults(g) {
    const w = g.matchWinner, l = g.matchLoser;
    const title = w === g.p1 ? (g.mode === '1p' ? 'VICTORY!' : 'PLAYER 1 WINS!') : (g.mode === '1p' ? 'DEFEAT!' : 'PLAYER 2 WINS!');
    this.el.resTitle.textContent = title;
    this.el.resTitle.style.color = w === g.p1 ? '#ffd94a' : '#ff4040';
    this.el.resWinner.src = this.portraits[w.def.id] || '';
    // H4: explicit P1/P2 mapping + correct singular/plural ("1 hit").
    const hits = (n) => `${n} hit${n === 1 ? '' : 's'}`;
    this.el.resScore.textContent = `Match score:  ${g.p1.roundsWon}  —  ${g.p2.roundsWon}`;
    this.el.resCombo.textContent = `Max combo:  P1 ${hits(g.p1.maxCombo)}   ·   P2 ${hits(g.p2.maxCombo)}`;
    this.el.resDamage.textContent = `Total damage dealt:  P1 ${g.p1.totalDamage}   ·   P2 ${g.p2.totalDamage}`;
    this.el.resSub.textContent = `P1: ${g.p1.def.name}  vs  P2: ${g.p2.def.name}  ·  The Eternal Arena`;
  }

  // Per-frame HUD refresh from the game state object.
  updateHUD(g) {
    if (!g.p1 || !g.p2) return;
    const setBar = (el, frac) => { el.style.width = Math.max(0, Math.min(100, frac * 100)) + '%'; };
    setBar(this.el.p1hp, g.p1.hp / g.p1.maxHp);
    setBar(this.el.p1ghost, g.p1.ghostHp / g.p1.maxHp);
    setBar(this.el.p2hp, g.p2.hp / g.p2.maxHp);
    setBar(this.el.p2ghost, g.p2.ghostHp / g.p2.maxHp);
    setBar(this.el.p1en, g.p1.energy / 100);
    setBar(this.el.p2en, g.p2.energy / 100);
    this.el.p1name.textContent = g.p1.def.name;
    this.el.p2name.textContent = g.p2.def.name;
    this.el.p1name.style.color = g.p1.def.colors.glow;
    this.el.p2name.style.color = g.p2.def.colors.glow;
    if (this.el.p1port.src !== (this.portraits[g.p1.def.id] || '')) this.el.p1port.src = this.portraits[g.p1.def.id] || '';
    if (this.el.p2port.src !== (this.portraits[g.p2.def.id] || '')) this.el.p2port.src = this.portraits[g.p2.def.id] || '';
    this.el.timer.textContent = String(Math.max(0, Math.ceil(g.timer)));
    this.el.timer.style.color = g.timer <= 10 ? '#ff4040' : '#ffe9a8';
    this.el.roundLabel.textContent = 'ROUND ' + g.round;
    this._pips(this.el.p1pips, g.p1.roundsWon);
    this._pips(this.el.p2pips, g.p2.roundsWon);
    this.el.p1ult.classList.toggle('on', g.p1.energy >= 100);
    this.el.p2ult.classList.toggle('on', g.p2.energy >= 100 && g.mode === '2p');

    // combo counter
    if (g.combo.count >= 2) {
      this.el.combo.classList.remove('hidden');
      this.el.combo.classList.toggle('left', g.combo.side === 1);
      this.el.combo.classList.toggle('right', g.combo.side === 2);
      this.el.combo.querySelector('.combo-n').textContent = g.combo.count + ' HIT';
    } else this.el.combo.classList.add('hidden');
    this.el.comboBreak.classList.toggle('hidden', !(g.comboBreak > 0));

    // centre announcement with pop-in scale + fade
    if (g.announce) {
      const at = g.announceT / g.announceDur;
      const scale = at < 0.15 ? 0.6 + (at / 0.15) * 0.5 : 1.1 - Math.min(0.1, (at - 0.15) * 0.2);
      const alpha = at > 0.8 ? 1 - (at - 0.8) / 0.2 : 1;
      this.el.announce.classList.remove('hidden');
      // r4: ultimate titles sit high (clear of both fighters' heads —
      // m7: the r3 title cut straight through their head silhouettes).
      this.el.announce.classList.toggle('ult', !!g.announce.ult);
      this.el.announce.style.opacity = String(Math.max(0, alpha));
      this.el.announce.style.transform = `translate(-50%,-50%) scale(${scale})`;
      this.el.announceText.textContent = g.announce.text;
      // long ultimate names shrink so they never overflow the screen
      const len = g.announce.text.length;
      this.el.announceText.style.fontSize = len > 20 ? '52px' : len > 12 ? '64px' : '84px';
      this.el.announceText.style.color = g.announce.color;
      this.el.announceSub.textContent = g.announce.sub || '';
    } else this.el.announce.classList.add('hidden');
  }

  _pips(container, won) {
    const dots = container.children;
    for (let i = 0; i < dots.length; i++) dots[i].classList.toggle('won', won > i);
  }

  floatText(px, py, text, color) {
    const s = document.createElement('span');
    s.className = 'float-text';
    s.textContent = text;
    s.style.left = (px / 1280 * 100) + '%';
    s.style.top = (py / 720 * 100) + '%';
    s.style.color = color || '#fff';
    this.el.floatLayer.appendChild(s);
    // Stash the removal timer so a staged still can hold the number:
    // a headless screenshot takes ~5 s, far past the 950 ms lifetime.
    s._rmTimer = setTimeout(() => s.remove(), 950);
  }

  flash(color, alpha) {
    this.el.flash.style.background = color;
    this.el.flash.style.opacity = String(alpha);
    setTimeout(() => { this.el.flash.style.opacity = '0'; }, 120);
  }
}
