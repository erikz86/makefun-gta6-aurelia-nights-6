import { CONFIG } from './config.js';
import { mulberry32, rand, pick } from './random.js';

export function buildWorld(seed) {
  const rng = mulberry32(seed);
  const { w, h } = CONFIG.WORLD;
  const c = CONFIG.COLORS;
  const roadsV = [240, 760, 1280, 1800, 2320, 2760];
  const roadsH = [220, 620, 1020, 1420, 1820, 2120];
  const roadW = 96;
  const half = roadW / 2;
  const water = { x: 2960, y: 0, w: w - 2960, h, color: c.water };
  const beach = { x: 2880, y: 0, w: 80, h, color: c.sand };
  const park = { x: 900, y: 700, w: 350, h: 280, color: c.park };
  const harbor = {
    x: 0, y: 1900, w: 500, h: h - 1900, color: c.concrete,
    docks: [{ x: 24, y: 1950, w: 136, h: 140 }, { x: 24, y: 2190, w: 136, h: 164 }],
    containers: [],
  };
  const buildings = [], trees = [], props = [];
  const nodes = roadsH.flatMap(y => roadsV.map(x => ({ x, y })));
  const lamps = nodes.map(({ x, y }) => ({ x: x + 54, y: y + 54 }));
  const inside = (x, y, r, pad = 0) =>
    x >= r.x - pad && x <= r.x + r.w + pad &&
    y >= r.y - pad && y <= r.y + r.h + pad;
  const overlaps = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x &&
    a.y < b.y + b.h && a.y + a.h > b.y;
  const isRoad = (x, y) => x >= 0 && x <= water.x && y >= 0 && y <= h &&
    (roadsV.some(v => Math.abs(x - v) <= half) ||
     roadsH.some(v => Math.abs(y - v) <= half));
  const pointInBuilding = (x, y, pad = 0) => buildings.some(b => inside(x, y, b, pad));
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const nearestRoadPoint = (x, y) => {
    const candidates = [
      ...roadsV.map(v => ({ x: v, y: clamp(y, 0, h) })),
      ...roadsH.map(v => ({ x: clamp(x, 0, water.x), y: v })),
    ];
    return candidates.reduce((a, b) =>
      Math.hypot(b.x - x, b.y - y) < Math.hypot(a.x - x, a.y - y) ? b : a);
  };
  const randomRoadPoint = (r = rng) => r() < 0.5
    ? { x: pick(r, roadsV), y: rand(r, 55, h - 55) }
    : { x: rand(r, 55, beach.x - 25), y: pick(r, roadsH) };
  const randomSidewalkPoint = (r = rng) => {
    for (let i = 0; i < 80; i++) {
      const p = randomRoadPoint(r);
      const offset = (r() < 0.5 ? -1 : 1) * rand(r, 55, 70);
      if (roadsV.includes(p.x)) p.x += offset;
      else p.y += offset;
      if (p.x > 8 && p.x < beach.x && p.y > 8 && p.y < h - 8 &&
          !isRoad(p.x, p.y) && !pointInBuilding(p.x, p.y, 5)) return p;
    }
    return { x: 820, y: 680 };
  };

  const gaps = (lines, end) => [0, ...lines.map(v => v + half), end]
    .slice(0, -1).map((start, i) => [start, i < lines.length ? lines[i] - half : end]);
  const clearings = [
    { x: 1462, y: 1162, w: 76, h: 76 },
    { x: 914, y: 1104, w: 30, h: 32 },
    { x: 1104, y: 1203, w: 32, h: 30 },
    { x: 1364, y: 1234, w: 32, h: 32 },
    { x: 1562, y: 1128, w: 30, h: 32 },
    { x: 1684, y: 1264, w: 32, h: 32 },
  ];
  for (const [left, right] of gaps(roadsV, beach.x)) {
    for (const [top, bottom] of gaps(roadsH, h)) {
      const lots = [];
      const cols = right - left >= 190 ? 2 : 1;
      const rows = bottom - top >= 190 ? 2 : 1;
      const dx = (right - left) / cols, dy = (bottom - top) / rows;
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
          const lot = { x: left + i * dx + 25, y: top + j * dy + 25, w: dx - 50, h: dy - 50 };
          if (lot.w < 18 || lot.h < 18) continue;
          const b = { x: lot.x, y: lot.y, w: rand(rng, lot.w * 0.65, lot.w), h: rand(rng, lot.h * 0.65, lot.h) };
          if ([park, harbor, ...clearings].some(r => overlaps(b, r))) continue;
          lots.push({ ...b, color: pick(rng, [c.building, c.road, c.sidewalk]),
            roof: pick(rng, [c.buildingDark, c.night, c.sky]), height: rand(rng, 22, 75) });
        }
      }
      const count = Math.floor(rand(rng, 1, lots.length + 1));
      while (lots.length > count) {
        lots.splice(Math.floor(rng() * lots.length), 1);
      }
      buildings.push(...lots);
    }
  }
  for (let i = 0; i < 64; i++) {
    trees.push({ x: rand(rng, 916, 1220), y: rand(rng, 716, 964), r: rand(rng, 7, 18) });
  }
  for (let i = 0; i < 85; i++) {
    const p = randomSidewalkPoint();
    if (inside(p.x, p.y, harbor)) continue;
    if (i % 3 === 0) trees.push({ ...p, r: rand(rng, 6, 11) });
    else props.push({ ...p, type: i % 2 ? 'hydrant' : 'trash' });
  }
  for (const y of [1958, 2006, 2054, 2204, 2252, 2300]) {
    for (const x of [52, 118]) {
      harbor.containers.push({ x, y, w: 44, h: 22, color: pick(rng, [c.sedan, c.truck, c.van]) });
    }
  }
  return { seed, roadsV, roadsH, roadW, buildings, trees, lamps, props, water, beach,
    park, harbor, spawn: { x: 760, y: 620 }, nodes, isRoad, pointInBuilding,
    nearestRoadPoint, randomRoadPoint, randomSidewalkPoint };
}
