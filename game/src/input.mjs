// input.mjs — keyboard state + edge detection for P1 and P2, plus mouse.
// P1: A/D move, W jump, S crouch, J light, K heavy, L special,
//     U block, I dash, O ultimate.
// P2: Arrows move/jump/crouch, Comma light, Period heavy, Slash special,
//     Quote block, ShiftRight dash, Enter ultimate.
export const P1 = {
  left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS',
  light: 'KeyJ', heavy: 'KeyK', special: 'KeyL',
  block: 'KeyU', dash: 'KeyI', ultimate: 'KeyO',
};
export const P2 = {
  left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown',
  light: 'Comma', heavy: 'Period', special: 'Slash',
  block: 'Quote', dash: 'ShiftRight', ultimate: 'Enter',
};

export class Input {
  constructor() {
    this.down = Object.create(null);    // code -> held
    this.pressed = Object.create(null); // code -> went down this frame
    this.mouse = { x: 0, y: 0, clicked: false };
    this._onDown = (e) => {
      if (e.repeat) return;
      if (!this.down[e.code]) this.pressed[e.code] = true;
      this.down[e.code] = true;
      if (e.code.startsWith('Arrow') || e.code === 'Space' || e.code === 'Slash') e.preventDefault();
    };
    this._onUp = (e) => { this.down[e.code] = false; };
    this._onMove = (e) => {
      const r = e.target.getBoundingClientRect ? e.target.getBoundingClientRect() : null;
      this.mouse.x = e.clientX; this.mouse.y = e.clientY;
      if (r) { this.mouse.x -= r.left; this.mouse.y -= r.top; }
    };
    this._onClick = () => { this.mouse.clicked = true; };
    // m4: losing window focus must never leave a held key stuck down.
    this._onBlur = () => {
      this.down = Object.create(null);
      this.pressed = Object.create(null);
    };
    this._onVisibility = () => { if (document.hidden) this._onBlur(); };
  }
  attach() {
    window.addEventListener('keydown', this._onDown);
    window.addEventListener('keyup', this._onUp);
    window.addEventListener('mousemove', this._onMove);
    window.addEventListener('mousedown', this._onClick);
    window.addEventListener('blur', this._onBlur);
    document.addEventListener('visibilitychange', this._onVisibility);
  }
  wasPressed(code) { return !!this.pressed[code]; }
  isDown(code) { return !!this.down[code]; }
  // One frame of input for a player map. Call once per frame per player.
  readPlayer(map) {
    return {
      left: !!this.down[map.left], right: !!this.down[map.right],
      up: !!this.down[map.up], down: !!this.down[map.down],
      block: !!this.down[map.block],
      light: !!this.pressed[map.light], heavy: !!this.pressed[map.heavy],
      special: !!this.pressed[map.special], dash: !!this.pressed[map.dash],
      ultimate: !!this.pressed[map.ultimate],
      jumpPressed: !!this.pressed[map.up],
      confirm: !!this.pressed[map.light] || !!this.pressed[map.ultimate],
    };
  }
  endFrame() {
    this.pressed = Object.create(null);
    this.mouse.clicked = false;
  }
}
