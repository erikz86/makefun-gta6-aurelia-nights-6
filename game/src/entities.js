import { CONFIG } from './config.js';
import { rand, pick } from './random.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const turn = (a, b, amount) => a + clamp(Math.atan2(Math.sin(b - a), Math.cos(b - a)), -amount, amount);
const move = (car, dt) => {
  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;
};

export class Particles {
  constructor(rng = Math.random) { this.particles = []; this.rng = rng; }
  emit(x, y, n, kind, color, life, speed, size) {
    for (let i = 0; i < n; i++) {
      const angle = rand(this.rng, 0, Math.PI * 2);
      const velocity = rand(this.rng, speed * 0.3, speed);
      const duration = rand(this.rng, life * 0.6, life);
      this.particles.push({ x, y, vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity,
        life: duration, maxLife: duration, size: rand(this.rng, size * 0.5, size), color, kind });
    }
    if (this.particles.length > 1600) this.particles.splice(0, this.particles.length - 1600);
  }
  spawnSmoke(x, y, n = 5) { this.emit(x, y, n, 'smoke', '#8c929a', 1.3, 28, 10); }
  spawnSparks(x, y, n = 10) { this.emit(x, y, n, 'spark', CONFIG.COLORS.neonGold, 0.5, 150, 3); }
  spawnSkid(x, y, angle) {
    this.particles.push({ x, y, vx: 0, vy: 0, life: 3, maxLife: 3,
      size: 5, color: '#111722', kind: 'skid', angle });
  }
  spawnExplosion(x, y) {
    this.emit(x, y, 34, 'fire', '#ff873f', 0.8, 210, 13);
    this.spawnSparks(x, y, 28); this.spawnSmoke(x, y, 20);
  }
  spawnCash(x, y) { this.emit(x, y, 14, 'cash', CONFIG.COLORS.success, 1.2, 90, 5); }
  update(dt) {
    for (const p of this.particles) {
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
      const drag = Math.exp(-dt * 2);
      p.vx *= drag; p.vy *= drag;
      if (p.kind === 'smoke') { p.vy -= 15 * dt; p.size += 4 * dt; }
    }
    this.particles = this.particles.filter(p => p.life > 0);
  }
  draw(ctx, cam = { x: 0, y: 0 }) {
    ctx.save();
    for (const p of this.particles) {
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.fillStyle = p.color;
      const x = p.x - cam.x, y = p.y - cam.y;
      if (['smoke', 'fire'].includes(p.kind)) {
        ctx.beginPath(); ctx.arc(x, y, p.size, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.save(); ctx.translate(x, y); ctx.rotate(p.angle || 0);
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.kind === 'cash' ? p.size * 0.6 : p.size);
        ctx.restore();
      }
    }
    ctx.restore();
  }
}

export function makeCar(type, x, y, angle) {
  return { kind: 'car', type, x, y, angle, speed: 0,
    maxSpeed: CONFIG.CAR_SPEEDS[type] || 420, accel: 520, steer: 2.6, w: 46, h: 22,
    color: type === 'sport' ? pick(Math.random, [CONFIG.COLORS.sport, CONFIG.COLORS.neonPink, CONFIG.COLORS.neonGold])
      : CONFIG.COLORS[type] || CONFIG.COLORS.sedan,
    hp: 100, driver: type === 'police' ? 'police' : type === 'sport' ? 'player' : 'traffic', stuck: 0 };
}

export function createPlayer(x, y) {
  return { kind: 'player', x, y, angle: 0, speed: 0, hp: 100, onFoot: true, car: null, walkPhase: 0 };
}

function nearestNode(world, p) {
  return world.nodes.reduce((a, b) => distance(a, p) < distance(b, p) ? a : b);
}
function neighbors(world, node) {
  return world.nodes.filter(n => n !== node &&
    ((n.x === node.x && Math.abs(world.roadsH.indexOf(n.y) - world.roadsH.indexOf(node.y)) === 1) ||
     (n.y === node.y && Math.abs(world.roadsV.indexOf(n.x) - world.roadsV.indexOf(node.x)) === 1)));
}
function followRoad(car, world, goal, dt, rng) {
  if (!car.node) car.node = nearestNode(world, car);
  if (distance(car, car.node) < 18) {
    car.x = car.node.x; car.y = car.node.y;
    const options = neighbors(world, car.node);
    const forward = options.filter(n => {
      const a = Math.atan2(n.y - car.y, n.x - car.x);
      return Math.cos(a - car.angle) > -0.8;
    });
    const choices = forward.length ? forward : options;
    car.node = goal
      ? choices.reduce((a, b) => distance(a, goal) < distance(b, goal) ? a : b)
      : pick(rng, choices);
  }
  car.angle = turn(car.angle, Math.atan2(car.node.y - car.y, car.node.x - car.x), car.steer * dt);
  // Never overshoot an intersection during a long frame.
  const step = Math.min(Math.max(0, car.speed * dt), distance(car, car.node));
  car.x += Math.cos(car.angle) * step;
  car.y += Math.sin(car.angle) * step;
}

function bump(a, b, particles, damage = 0) {
  const d = distance(a, b), limit = b.kind === 'player' ? 28 : 42;
  if (d >= limit) return false;
  const nx = d > 0.001 ? (b.x - a.x) / d : Math.cos(a.angle);
  const ny = d > 0.001 ? (b.y - a.y) / d : Math.sin(a.angle);
  const push = (limit - d) * 0.5;
  a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
  a.speed *= 0.65; b.speed = (b.speed || 0) * 0.7;
  if ((a.hitCooldown || 0) <= 0) {
    if (Number.isFinite(b.hp)) b.hp = Math.max(0, b.hp - damage);
    particles?.spawnSparks((a.x + b.x) / 2, (a.y + b.y) / 2, 8);
    a.hitCooldown = 0.7;
  }
  return true;
}

export class TrafficSystem {
  constructor(world, rng = Math.random) {
    this.world = world; this.rng = rng;
    this.cars = Array.from({ length: 10 }, () => {
      const p = world.randomRoadPoint(rng);
      const vertical = world.roadsV.includes(p.x);
      const car = makeCar(pick(rng, ['sedan', 'taxi', 'van', 'truck']), p.x, p.y,
        (vertical ? Math.PI / 2 : 0) + (rng() < 0.5 ? 0 : Math.PI));
      car.cruise = rand(rng, 140, 220);
      car.node = nearestNode(world, car);
      car.angle = Math.atan2(car.node.y - car.y, car.node.x - car.x);
      return car;
    });
  }
  update(dt, playerCar) {
    for (const car of this.cars) {
      if (car === playerCar || car.driver !== 'traffic') continue;
      let desired = car.cruise;
      for (const other of [...this.cars, playerCar]) {
        if (!other || car === other) continue;
        const dx = other.x - car.x, dy = other.y - car.y;
        const ahead = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
        const side = Math.abs(-dx * Math.sin(car.angle) + dy * Math.cos(car.angle));
        if (ahead > 0 && ahead < 105 && side < 30) desired = Math.min(desired, Math.max(0, (ahead - 42) * 2));
      }
      car.speed += clamp(desired - car.speed, -450 * dt, 180 * dt);
      car.hitCooldown = Math.max(0, (car.hitCooldown || 0) - dt);
      followRoad(car, this.world, null, dt, this.rng);
      if (playerCar && playerCar !== car) bump(car, playerCar);
    }
  }
}

export class PedSystem {
  constructor(world, rng = Math.random) {
    this.world = world; this.rng = rng;
    this.peds = Array.from({ length: 26 }, () => ({
      ...world.randomSidewalkPoint(rng), angle: rand(rng, 0, 4) | 0,
      speed: rand(rng, 28, 52), color: pick(rng, ['#dfad8d', '#9d705c', '#f2cfab']),
      shirt: pick(rng, [CONFIG.COLORS.neonBlue, CONFIG.COLORS.neonPink, CONFIG.COLORS.success]),
      pants: CONFIG.COLORS.buildingDark, phase: rand(rng, 0, 6), state: 'walk', fleeTime: 0,
    }));
    for (const p of this.peds) p.angle *= Math.PI / 2;
  }
  update(dt, threats = []) {
    for (const p of this.peds) {
      const threat = threats.filter(Boolean).find(t => distance(t, p) < 90);
      if (threat) {
        p.state = 'flee'; p.fleeTime = 2;
        p.angle = Math.atan2(p.y - threat.y, p.x - threat.x);
      } else if (p.fleeTime > 0) {
        p.fleeTime -= dt;
        if (p.fleeTime <= 0) { p.state = 'walk'; p.angle = Math.round(p.angle / (Math.PI / 2)) * Math.PI / 2; }
      }
      const speed = p.state === 'flee' ? 155 : p.speed;
      const x = p.x + Math.cos(p.angle) * speed * dt, y = p.y + Math.sin(p.angle) * speed * dt;
      if (x < 8 || x > this.world.beach.x - 8 || y < 8 || y > CONFIG.WORLD.h - 8 ||
          this.world.isRoad(x, y) || this.world.pointInBuilding(x, y, 6)) {
        p.angle += pick(this.rng, [-1, 1]) * Math.PI / 2;
      } else { p.x = x; p.y = y; }
      p.phase += dt * speed * 0.12;
    }
  }
}

export class PoliceSystem {
  constructor(world, rng = Math.random) {
    this.world = world; this.rng = rng; this.cars = []; this.roadblocks = [];
    this.wantedLevel = 0; this.hiddenTime = 0; this.blockTimer = 0;
    this.particles = new Particles(rng);
  }
  setWanted(level) {
    this.wantedLevel = clamp(Math.floor(Number(level) || 0), 0, CONFIG.WANTED_MAX);
    while (this.cars.length > this.wantedLevel) this.cars.pop();
    while (this.cars.length < this.wantedLevel) {
      const p = this.world.randomRoadPoint(this.rng); this.spawnPolice(p.x, p.y);
    }
    this.roadblocks = this.roadblocks.filter(c => this.cars.includes(c));
    if (this.wantedLevel < 3) {
      for (const c of this.roadblocks) { c.state = 'patrol'; c.node = null; }
      this.roadblocks = [];
    }
    if (!this.wantedLevel) this.hiddenTime = 0;
  }
  spawnPolice(x, y) {
    const p = this.world.nearestRoadPoint(x, y);
    const car = makeCar('police', p.x, p.y, 0);
    Object.assign(car, { state: 'patrol', lostTime: 0, hitCooldown: 0 });
    this.cars.push(car);
    return car;
  }
  update(dt, target, targetInCar, world = this.world) {
    this.particles.update(dt);
    if (!target) return this.wantedLevel;
    this.blockTimer -= dt;
    if (this.wantedLevel >= 3 && this.blockTimer <= 0) {
      this.blockTimer = 14;
      const ahead = world.nearestRoadPoint(target.x + Math.cos(target.angle || 0) * 550,
        target.y + Math.sin(target.angle || 0) * 550);
      const vertical = world.roadsV.includes(ahead.x);
      this.roadblocks = this.cars.slice(-2);
      this.roadblocks.forEach((car, i) => {
        car.x = ahead.x + (vertical ? (i ? 24 : -24) : 0);
        car.y = ahead.y + (vertical ? 0 : (i ? 24 : -24));
        car.angle = vertical ? 0 : Math.PI / 2;
        car.state = 'roadblock'; car.speed = 0; car.blockLife = 9; car.node = null;
      });
    }
    let seen = false;
    for (const car of this.cars) {
      const d = distance(car, target);
      car.hitCooldown = Math.max(0, car.hitCooldown - dt);
      const visible = d < (targetInCar ? 720 : 440) && !this.obstructed(car, target, world);
      if (visible) { car.lostTime = 0; seen = true; }
      else car.lostTime += dt;
      if (car.state === 'roadblock') {
        car.blockLife -= dt;
        if (car.blockLife <= 0) { car.state = 'chase'; car.node = null; }
      } else {
        if (visible && this.wantedLevel > 0) car.state = 'chase';
        else if (car.lostTime > 4) {
          if (car.state === 'chase') { car.state = 'search'; car.searchTime = 3; car.node = null; }
          else if (car.state === 'search' && (car.searchTime -= dt) <= 0) car.state = 'patrol';
        }
        const chasing = car.state === 'chase';
        const goal = chasing ? {
          x: target.x + Math.cos(target.angle || 0) * (target.speed || 0) * 0.5,
          y: target.y + Math.sin(target.angle || 0) * (target.speed || 0) * 0.5,
        } : null;
        const desired = chasing ? 300 + (this.wantedLevel - 1) * 42.5 : 200;
        car.speed += clamp(desired - car.speed, -500 * dt, car.accel * dt);
        if (chasing && d < 260) {
          car.node = null;
          car.angle = turn(car.angle, Math.atan2(goal.y - car.y, goal.x - car.x), car.steer * dt);
          const old = { x: car.x, y: car.y };
          move(car, dt);
          if (world.pointInBuilding(car.x, car.y, 18) || car.x > world.water.x ||
              car.x < 0 || car.y < 0 || car.y > CONFIG.WORLD.h) {
            car.x = old.x; car.y = old.y; car.speed *= 0.3;
            car.node = nearestNode(world, car);
            followRoad(car, world, goal, dt, this.rng);
          }
        } else followRoad(car, world, goal, dt, this.rng);
      }
      bump(car, target, this.particles, targetInCar ? 3 : 2);
    }
    this.roadblocks = this.roadblocks.filter(c => c.state === 'roadblock');
    this.hiddenTime = seen ? 0 : this.hiddenTime + dt;
    if (this.wantedLevel && this.hiddenTime >= 12) {
      this.hiddenTime -= 12; this.setWanted(this.wantedLevel - 1);
    }
    return this.wantedLevel;
  }
  obstructed(a, b, world) {
    const steps = Math.ceil(distance(a, b) / 24);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (world.pointInBuilding(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)) return true;
    }
    return false;
  }
  reset() {
    this.cars = []; this.roadblocks = []; this.wantedLevel = 0;
    this.hiddenTime = 0; this.blockTimer = 0; this.particles.particles = [];
  }
}
