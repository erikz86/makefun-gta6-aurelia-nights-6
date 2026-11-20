import { CONFIG } from './config.js';
import { mulberry32 } from './random.js';
import { Input } from './input.js';
import { AudioEngine } from './audio.js';
import { buildWorld } from './world.js';
import { Particles, makeCar, createPlayer, TrafficSystem, PedSystem, PoliceSystem } from './entities.js';
import { MISSIONS, MissionManager } from './missions.js';
import { Renderer, chapterName } from './render.js';
import { applyShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 1) >>> 0, rng = mulberry32(seed);
const world = buildWorld(seed), player = createPlayer(world.spawn.x, world.spawn.y);
const input = new Input(), audio = new AudioEngine();
const renderer = new Renderer(document.getElementById('game'));
const traffic = new TrafficSystem(world, rng), pedestrians = new PedSystem(world, rng);
const police = new PoliceSystem(world, rng), particles = new Particles(rng);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
let saved = { unlocked: 1, bestCash: 0, bestScore: 0, muted: false };
try {
  const data = JSON.parse(localStorage.getItem(CONFIG.SAVE_KEY) || 'null');
  if (data) saved = { unlocked: clamp(Math.floor(Number(data.unlocked) || 1), 1, 6), bestCash: Math.max(0, Number(data.bestCash) || 0), bestScore: Math.max(0, Number(data.bestScore) || 0), muted: Boolean(data.muted) };
} catch { /* Storage may be unavailable in private browsing. */ }
const parkedCars = ['sedan', 'taxi', 'van', 'sport', 'truck', 'sedan'].map((type, i) => {
  const positions = [[791, 760], [1020, 651], [1831, 930], [1280, 1051], [451, 2020], [2351, 1650]];
  const car = makeCar(type, ...positions[i], i % 2 ? 0 : Math.PI / 2); car.driver = 'parked'; return car;
});
const state = {
  mode: 'title', world, player, playerCar: null, parkedCars, trafficCars: traffic.cars,
  peds: pedestrians.peds, policeCars: police.cars, roadblocks: police.roadblocks,
  particles, policeParticles: police.particles, pickups: [], camera: { ...world.spawn },
  chapterSelected: 0, cash: 0, score: 0, combo: 1, comboTimer: 0, wanted: 0,
  timeOfDay: 0.15, hp: 100, chapterTitle: chapterName(0), objective: 'Mulai kisahmu di Teluk Aurelia',
  objectiveTarget: null, banner: null, muted: saved.muted, best: saved, unlocked: saved.unlocked,
};
audio.setMuted(state.muted);
window.addEventListener('keydown', () => audio.ensure(), { once: true });
function saveBest() {
  saved.bestCash = Math.max(saved.bestCash, Math.floor(state.cash));
  saved.bestScore = Math.max(saved.bestScore, Math.floor(state.score));
  saved.muted = state.muted; state.unlocked = saved.unlocked;
  try { localStorage.setItem(CONFIG.SAVE_KEY, JSON.stringify(saved)); } catch { /* Optional persistence. */ }
}
function setWanted(n) { police.setWanted(n); state.wanted = police.wantedLevel; state.policeCars = police.cars; }
function banner(text) { state.banner = { text, t: 3.5 }; }
const missions = new MissionManager((type, data) => {
  if (type === 'objective') {
    state.chapterSelected = data.chapterIndex; state.chapterTitle = chapterName(data.chapterIndex);
    state.objective = data.text;
    if (data.startWanted !== undefined) setWanted(data.startWanted);
  } else if (type === 'chapterComplete') {
    state.cash += data.reward; state.score += data.reward * 2;
    banner(`Chapter selesai! +$${data.reward}`); audio.success();
    saved.unlocked = Math.max(saved.unlocked, Math.min(6, data.chapterIndex + 2)); saveBest();
  } else if (type === 'victory') { state.mode = 'victory'; saveBest(); }
  else if (type === 'failed') banner('Waktu habis — coba lagi');
});
function populatePickups() {
  state.pickups.length = 0;
  for (let i = 0; i < 30; i++) state.pickups.push({ ...world.randomSidewalkPoint(rng), type: i < 24 ? 'cash' : 'repair', free: true });
}
populatePickups();
function startChapter(i) {
  if (!Number.isInteger(i) || !MISSIONS[i]) return false;
  missions.reset(); police.reset();
  if (state.playerCar) { state.playerCar.driver = 'parked'; state.playerCar.speed = 0; }
  Object.assign(player, createPlayer(world.spawn.x, world.spawn.y));
  Object.assign(state, { mode: 'playing', playerCar: null, cash: 0, score: 0, combo: 1, comboTimer: 0, hp: 100, banner: null });
  populatePickups(); missions.startChapter(i, world); setWanted(MISSIONS[i].startWanted);
  state.camera.x = player.x; state.camera.y = player.y;
  return true;
}
function exitCar(exploded = false) {
  const car = state.playerCar; if (!car) return;
  let place = null;
  for (const angle of [car.angle + Math.PI / 2, car.angle - Math.PI / 2, car.angle + Math.PI, car.angle]) {
    const p = { x: clamp(car.x + Math.cos(angle) * 40, 12, 2945), y: clamp(car.y + Math.sin(angle) * 40, 12, 2388) };
    if (!world.pointInBuilding(p.x, p.y, 11)) { place = p; break; }
  }
  if (!place && !exploded) { banner('Tidak ada ruang untuk turun'); return; }
  place ||= world.nearestRoadPoint(car.x, car.y);
  Object.assign(player, place, { onFoot: true, car: null, speed: 0 });
  car.driver = 'parked'; car.speed = 0; state.playerCar = null;
}
function interact() {
  if (state.playerCar) { exitCar(); return; }
  const cars = [...parkedCars, ...traffic.cars].filter(c => c.hp > 0 && c.driver !== 'player');
  const car = cars.sort((a, b) => distance(player, a) - distance(player, b))[0];
  if (!car || distance(car, player) >= 70) { banner('Dekati mobil lalu tekan E'); return; }
  state.playerCar = car; player.car = car; player.onFoot = false; car.driver = 'player';
  player.x = car.x; player.y = car.y; setWanted(state.wanted + 1); audio.blip(280);
}
let pedCooldown = 0, nearCooldown = 0, crashCooldown = 0, skidTimer = 0;
function movePlayer(dt) {
  const car = state.playerCar;
  if (!car) {
    const axis = input.axis(), speed = input.isDown('shift') ? CONFIG.PLAYER_SPRINT : CONFIG.PLAYER_SPEED;
    const x = clamp(player.x + axis.x * speed * dt, 12, 2945), y = clamp(player.y + axis.y * speed * dt, 12, 2388);
    if (!world.pointInBuilding(x, player.y, 10)) player.x = x;
    if (!world.pointInBuilding(player.x, y, 10)) player.y = y;
    player.speed = Math.hypot(axis.x, axis.y) * speed;
    if (player.speed) player.angle = Math.atan2(axis.y, axis.x);
    player.walkPhase += dt * player.speed * 0.09;
    return;
  }
  const gas = Number(input.isDown('w') || input.isDown('arrowup')) - Number(input.isDown('s') || input.isDown('arrowdown'));
  const turn = Number(input.isDown('d') || input.isDown('arrowright')) - Number(input.isDown('a') || input.isDown('arrowleft'));
  const handbrake = input.isDown(' '), offroad = !world.isRoad(car.x, car.y);
  const max = car.maxSpeed * (offroad ? 0.55 : 1) * (input.isDown('shift') ? 1.12 : 1);
  car.speed += gas * car.accel * dt;
  car.speed *= Math.exp(-dt * (handbrake ? 1.65 : gas ? 0.22 : 0.85));
  car.speed = clamp(car.speed, -max * 0.38, max);
  car.angle += turn * car.steer * clamp(car.speed / 180, -1, 1) * dt * (handbrake ? 1.65 : 1);
  const x = clamp(car.x + Math.cos(car.angle) * car.speed * dt, 25, 2930);
  const y = clamp(car.y + Math.sin(car.angle) * car.speed * dt, 25, 2375);
  if (world.pointInBuilding(x, y, 22)) {
    car.speed *= -0.35;
    if (crashCooldown <= 0) { car.hp -= 8; particles.spawnSparks(x, y); audio.crash(); crashCooldown = 0.35; }
  } else { car.x = x; car.y = y; }
  if (handbrake && Math.abs(car.speed) > 120 && turn) {
    state.score += 10 * dt; skidTimer -= dt;
    if (skidTimer <= 0) {
      particles.spawnSkid(car.x - Math.sin(car.angle) * 10, car.y + Math.cos(car.angle) * 10, car.angle);
      particles.spawnSkid(car.x + Math.sin(car.angle) * 10, car.y - Math.cos(car.angle) * 10, car.angle);
      particles.spawnSmoke(car.x, car.y, 1); skidTimer = 0.07;
    }
    state.combo = Math.min(5, state.combo + dt * 0.15); state.comboTimer = 4;
  }
  for (const other of [...traffic.cars, ...parkedCars, ...police.cars]) {
    if (other === car) continue;
    const d = distance(car, other);
    if (d < 40) {
      const nx = (car.x - other.x) / (d || 1), ny = (car.y - other.y) / (d || 1);
      car.x += nx * (40 - d) * 0.6; car.y += ny * (40 - d) * 0.6;
      other.x -= nx * (40 - d) * 0.4; other.y -= ny * (40 - d) * 0.4;
      car.speed *= 0.94;
      if (crashCooldown <= 0) { car.hp -= 4; particles.spawnSparks(car.x, car.y, 6); audio.crash(); crashCooldown = 0.5; }
    } else if (other.driver === 'traffic' && d > 40 && d < 70 && Math.abs(car.speed) > 300 && nearCooldown <= 0) {
      state.score += 25 * state.combo; nearCooldown = 1; state.combo = Math.min(5, state.combo + 0.5); state.comboTimer = 4; banner('Nyaris! +25 × kombo');
    }
  }
  for (const ped of pedestrians.peds) if (distance(car, ped) < 28 && Math.abs(car.speed) > 65 && pedCooldown <= 0) {
    ped.state = 'flee'; ped.fleeTime = 4; ped.downTime = 0.7;
    pedCooldown = 3; setWanted(state.wanted + 1); particles.spawnSparks(ped.x, ped.y, 4);
  }
  if (car.hp <= 0) {
    particles.spawnExplosion(car.x, car.y); audio.crash(); exitCar(true); player.hp -= 30;
  }
  if (state.playerCar) { player.x = car.x; player.y = car.y; player.angle = car.angle; }
}
function update(dt) {
  if (input.justPressed('m')) { state.muted = !state.muted; audio.setMuted(state.muted); saveBest(); }
  if (state.mode === 'title') {
    for (let i = 0; i < saved.unlocked; i++) if (input.justPressed(String(i + 1))) { state.chapterSelected = i; state.chapterTitle = chapterName(i); }
    if (input.justPressed('enter')) startChapter(state.chapterSelected);
  } else if (state.mode === 'gameover' && input.justPressed('r')) state.mode = 'title';
  else if (state.mode === 'victory' && input.justPressed('enter')) state.mode = 'title';
  if (input.justPressed('p') || input.justPressed('escape')) {
    if (state.mode === 'playing') state.mode = 'paused'; else if (state.mode === 'paused') state.mode = 'playing';
  }
  if (state.mode !== 'playing') { audio.engineHum(0); audio.siren(false); input.pressed.clear(); return; }
  if (input.justPressed('e') || input.pressed.has('interact') && input.justPressed('interact')) interact();
  pedCooldown -= dt; nearCooldown -= dt; crashCooldown -= dt;
  state.timeOfDay = (state.timeOfDay + dt / 360) % 1;
  if (state.banner) state.banner.t -= dt;
  state.comboTimer -= dt; if (state.comboTimer <= 0) state.combo = 1;
  movePlayer(dt);
  traffic.update(dt, state.playerCar);
  pedestrians.update(dt, state.playerCar ? [state.playerCar, ...police.cars] : police.cars);
  for (const p of pedestrians.peds) p.downTime = Math.max(0, (p.downTime || 0) - dt);
  const target = state.playerCar || player;
  if (police.cars.some(c => distance(c, target) < 48)) player.hp -= dt;
  const healthBeforePolice = player.hp;
  police.setWanted(state.wanted); police.update(dt, target, Boolean(state.playerCar));
  // PoliceSystem applies discrete bump damage; on foot this loop owns the 1 HP/s rate.
  if (!state.playerCar) player.hp = healthBeforePolice;
  state.wanted = police.wantedLevel; state.policeCars = police.cars; state.roadblocks = police.roadblocks;
  missions.update(dt, { player, playerCar: state.playerCar, wanted: state.wanted, pickups: state.pickups });
  for (const p of state.pickups) {
    if (!p.free || p.collected || distance(target, p) > (state.playerCar ? 40 : 26)) continue;
    p.collected = true; audio.pickup();
    if (p.type === 'cash') {
      const reward = 50 * state.combo; state.cash += reward; state.score += reward;
      state.combo = Math.min(5, state.combo + 0.5); state.comboTimer = 4; particles.spawnCash(p.x, p.y);
    } else { player.hp = Math.min(100, player.hp + 30); if (state.playerCar) state.playerCar.hp = 100; banner('Kondisi dipulihkan'); }
  }
  particles.update(dt); state.hp = clamp(player.hp, 0, 100);
  state.objective = missions.objectiveText();
  const step = missions.step;
  state.objectiveTarget = step && Number.isFinite(step.x) ? step : missions.stepPickups.find(p => !p.collected) || null;
  state.chapterTitle = chapterName(missions.chapterIndex);
  const follow = 1 - Math.exp(-dt * 7);
  state.camera.x = clamp(state.camera.x + (target.x - state.camera.x) * follow, Math.min(renderer.w / 2, 1600), Math.max(1600, 3200 - renderer.w / 2));
  state.camera.y = clamp(state.camera.y + (target.y - state.camera.y) * follow, Math.min(renderer.h / 2, 1200), Math.max(1200, 2400 - renderer.h / 2));
  audio.engineHum(state.playerCar ? 0.12 + Math.abs(state.playerCar.speed) / state.playerCar.maxSpeed * 0.88 : 0);
  audio.siren(state.wanted > 0);
  if (player.hp <= 0) { state.mode = 'gameover'; audio.crash(); saveBest(); }
  input.pressed.clear();
}
window.__game = { startChapter, setWanted, setTimeOfDay(t) { state.timeOfDay = clamp(Number(t) || 0, 0, 1); }, getState: () => state, missions, player, police, world };
if (params.has('shot')) applyShot(window.__game, params);
let previous = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - previous) / 1000)); previous = now;
  update(dt); renderer.render(state); requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
export { state, startChapter };
