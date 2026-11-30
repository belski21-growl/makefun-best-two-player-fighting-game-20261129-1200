// input.js — keyboard state + edge detection for P1 and P2.
// P1: A/D move, W jump, S crouch, J light, K heavy, L special,
//     U block, I dash, O ultimate.
// P2: Arrows move/jump/crouch, Comma light, Period heavy, Slash special,
//     Quote block, ShiftRight dash, Enter ultimate.
(function () {
  'use strict';

  var keysDown = Object.create(null);   // code -> true while held
  var keysPressed = Object.create(null); // code -> true on the frame it went down
  var mouse = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 };

  var P1 = {
    left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS',
    light: 'KeyJ', heavy: 'KeyK', special: 'KeyL',
    block: 'KeyU', dash: 'KeyI', ultimate: 'KeyO'
  };
  var P2 = {
    left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown',
    light: 'Comma', heavy: 'Period', special: 'Slash',
    block: 'Quote', dash: 'ShiftRight', ultimate: 'Enter'
  };

  function onKeyDown(e) {
    if (e.repeat) return;
    if (!keysDown[e.code]) keysPressed[e.code] = true;
    keysDown[e.code] = true;
    // Keep arrows/space from scrolling the page while fighting.
    if (e.code.indexOf('Arrow') === 0 || e.code === 'Space' || e.code === 'Slash') {
      e.preventDefault();
    }
  }
  function onKeyUp(e) { keysDown[e.code] = false; }
  function onMouseMove(e) {
    var r = e.target.getBoundingClientRect ? e.target.getBoundingClientRect() : null;
    mouse.x = e.clientX; mouse.y = e.clientY;
    if (r) { mouse.x -= r.left; mouse.y -= r.top; }
  }
  function onMouseDown(e) {
    mouse.clicked = true; mouse.clickX = mouse.x; mouse.clickY = mouse.y;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mousedown', onMouseDown);

  // Read one frame of input for a player map. Call once per frame per player.
  function readPlayer(map) {
    var out = {
      left: !!keysDown[map.left], right: !!keysDown[map.right],
      up: !!keysDown[map.up], down: !!keysDown[map.down],
      block: !!keysDown[map.block],
      light: !!keysPressed[map.light], heavy: !!keysPressed[map.heavy],
      special: !!keysPressed[map.special], dash: !!keysPressed[map.dash],
      ultimate: !!keysPressed[map.ultimate],
      jumpPressed: !!keysPressed[map.up],
      confirm: !!keysPressed[map.light] || !!keysPressed[map.ultimate]
    };
    return out;
  }

  function endFrame() {
    keysPressed = Object.create(null);
    mouse.clicked = false;
  }

  function anyPressed() {
    for (var k in keysPressed) return true;
    return mouse.clicked;
  }

  function anyKeyCode() {
    for (var k in keysPressed) return k;
    return null;
  }

  window.MWInput = {
    P1: P1, P2: P2,
    readPlayer: readPlayer,
    endFrame: endFrame,
    anyPressed: anyPressed,
    anyKeyCode: anyKeyCode,
    mouse: mouse,
    isDown: function (code) { return !!keysDown[code]; },
    wasPressed: function (code) { return !!keysPressed[code]; }
  };
})();
