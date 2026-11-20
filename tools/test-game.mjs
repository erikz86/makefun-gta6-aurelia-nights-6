// Deterministic logic smoke tests. This canvas stub does not validate browser rendering.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

let frames = [], clock = 0;
const listeners = new Map(), storage = new Map();
const noop = () => {};
const gradient = { addColorStop: noop };
const context = new Proxy({}, { get(target, key) {
  if (key in target) return target[key];
  if (String(key).startsWith('create')) return () => gradient;
  return noop;
} });
const canvas = { getContext: () => context };
globalThis.window = globalThis;
window.innerWidth = 1280; window.innerHeight = 720; window.devicePixelRatio = 1;
window.addEventListener = (name, cb, options) => {
  if (!listeners.has(name)) listeners.set(name, []);
  listeners.get(name).push({ cb, once: options?.once });
};
window.removeEventListener = noop;
globalThis.document = { getElementById: () => canvas };
globalThis.localStorage = { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) };
globalThis.requestAnimationFrame = callback => frames.push(callback);
Object.defineProperty(globalThis, 'performance', { value: { now: () => clock }, configurable: true });
const tick = (count = 1, step = 16) => {
  for (let i = 0; i < count; i++) {
    clock += step; const callbacks = frames; frames = [];
    for (const cb of callbacks) cb(clock);
  }
};
function key(name, down = true) {
  const type = down ? 'keydown' : 'keyup';
  const entries = [...(listeners.get(type) || [])];
  for (const entry of entries) entry.cb({ key: name, preventDefault: noop });
  listeners.set(type, (listeners.get(type) || []).filter(entry => !entry.once));
}
function press(name) { key(name); tick(); key(name, false); }
const report = [];
for (const shot of ['start', 'play', 'chase', 'night']) {
  frames = []; clock = 0; listeners.clear();
  globalThis.location = { search: `?shot=${shot}&seed=1` };
  await import(pathToFileURL(resolve('game/src/main.js')).href + `?test=${shot}`);
  assert.equal(window.__shotDone, true);
  const game = window.__game, s = game.getState();
  if (shot === 'start') {
    assert.equal(s.mode, 'title'); press('Enter'); assert.equal(s.mode, 'playing');
    assert.equal(s.chapterSelected, 0);
    const oldX = game.player.x; key('d'); tick(10); key('d', false); assert.ok(game.player.x > oldX);
    press('p'); assert.equal(s.mode, 'paused');
    const time = s.timeOfDay; tick(10); assert.equal(s.timeOfDay, time);
    press('p'); assert.equal(s.mode, 'playing');
    press('m'); assert.equal(s.muted, true); assert.ok([...storage.values()].some(value => JSON.parse(value).muted));
    Object.assign(game.player, { x: s.parkedCars[0].x, y: s.parkedCars[0].y });
    press('e'); assert.ok(s.playerCar); assert.equal(s.wanted, 1);
    const car = s.playerCar; key('w'); tick(20); key('w', false); assert.ok(Math.abs(car.speed) > 0);
    press('e'); assert.equal(s.playerCar, null); assert.equal(game.player.onFoot, true);
    const cash = s.pickups.find(p => p.free && p.type === 'cash');
    Object.assign(game.player, { x: cash.x, y: cash.y }); tick(); assert.equal(s.cash, 50); assert.equal(s.combo, 1.5);
    game.player.hp = 40;
    const repair = s.pickups.find(p => p.free && p.type === 'repair');
    Object.assign(game.player, { x: repair.x, y: repair.y }); tick(); assert.equal(game.player.hp, 70);
    game.player.hp = 0; tick(); assert.equal(s.mode, 'gameover');
    press('r'); assert.equal(s.mode, 'title');
    game.startChapter(0); game.setWanted(5);
    assert.equal(game.police.cars.length, 5);
    game.police.update(0.01, { x: 1800, y: 1420, angle: 0, hp: 100, speed: 0 }, true);
    assert.equal(game.police.roadblocks.length, 2);
    game.police.setWanted(2); assert.equal(game.police.roadblocks.length, 0);
    game.setWanted(1); game.police.hiddenTime = 11.99;
    game.police.cars[0].x = 2760; game.police.cars[0].y = 220;
    game.police.update(0.02, { x: 240, y: 2120, angle: 0, hp: 100, speed: 0 }, false);
    assert.equal(game.police.wantedLevel, 0);
    game.setWanted(0);
    const car2 = s.parkedCars.find(c => c.type === 'sport');
    Object.assign(car2, { x: 1280, y: 1020, angle: 0, hp: 100 });
    Object.assign(game.player, { x: car2.x, y: car2.y }); press('e');
    game.setWanted(0); car2.speed = 280; const scoreBefore = s.score;
    key(' '); key('d'); tick(3); key(' ', false); key('d', false);
    assert.ok(s.score > scoreBefore); assert.ok(s.particles.particles.some(p => p.kind === 'skid'));
    car2.hp = 0; tick(); assert.equal(s.playerCar, null); assert.equal(game.player.hp, 70);
    assert.ok(s.particles.particles.some(p => p.kind === 'fire'));
    game.startChapter(0); game.setWanted(0); game.player.hp = 100;
    for (let chapter = 0; chapter < 6; chapter++) {
      assert.equal(game.missions.chapterIndex, chapter);
      for (let guard = 0; guard < 10 && game.missions.chapterIndex === chapter && !game.missions.won; guard++) {
        const m = game.missions, step = m.step;
        const ctx = { player: game.player, playerCar: null, wanted: s.wanted, pickups: s.pickups };
        if (Number.isFinite(step.x)) { game.player.x = step.x; game.player.y = step.y; m.update(0.01, ctx); }
        else if (step.type === 'collect') {
          const pickups = [...m.stepPickups];
          for (const p of pickups) { game.player.x = p.x; game.player.y = p.y; m.update(0.01, ctx); }
        } else m.update(step.duration + 0.01, ctx);
      }
    }
    assert.equal(s.mode, 'victory'); assert.equal(s.unlocked, 6); assert.ok(s.cash >= 7400);
    report.push('controls, pause, mute/save, enter/exit, acceleration, cash/combo, repair, gameover/restart, roadblocks, wanted decay, drift/skids, explosion/ejection, six-chapter progression/victory');
  } else {
    assert.equal(s.mode, 'playing'); assert.equal(s.playerCar.type, shot === 'night' ? 'taxi' : 'sport');
    if (shot === 'chase') { assert.equal(s.wanted, 4); assert.equal(game.police.cars.length, 4); }
    if (shot === 'night') assert.equal(s.timeOfDay, 0.92);
    tick(180);
    assert.ok(Number.isFinite(s.player.x) && Number.isFinite(s.camera.x));
    assert.ok(s.policeCars.every(c => Number.isFinite(c.x) && Number.isFinite(c.y)));
    report.push(`${shot}: 180 update/render frames; HP ${s.hp.toFixed(1)}, wanted ${s.wanted}`);
  }
}
console.log(JSON.stringify({ logicTests: 'passed', report, limitation: 'Canvas is stubbed; screenshots and real browser console require Chromium.' }, null, 2));
