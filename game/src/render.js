import { CONFIG } from './config.js';

const TAU = Math.PI * 2;
const titles = ['Cahaya Pertama', 'Lintasan Pelabuhan', 'Giliran Malam', 'Brankas', 'Gelombang Panas', 'Raja Teluk'];
export const chapterName = i => titles[i] || titles[0];

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }
  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = window.innerWidth; this.h = window.innerHeight;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
  }
  box(x, y, w, h, color, radius = 0) {
    const c = this.ctx; c.fillStyle = color;
    c.beginPath(); c.roundRect(x, y, w, h, radius); c.fill();
  }
  text(text, x, y, size = 14, color = '#f4f0e5', align = 'left', weight = 500) {
    const c = this.ctx; c.font = `${weight} ${size}px "Trebuchet MS", sans-serif`;
    c.textAlign = align; c.textBaseline = 'alphabetic'; c.fillStyle = color;
    c.fillText(String(text), x, y);
  }
  circle(x, y, r, color) {
    const c = this.ctx; c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  }
  glow(x, y, r, color) {
    const c = this.ctx, g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color); g.addColorStop(1, 'rgba(255,220,130,0)');
    this.circle(x, y, r, g);
  }
  car(car, night, t) {
    const c = this.ctx;
    c.save(); c.translate(car.x, car.y); c.rotate(car.angle);
    this.box(-22, -8, 48, 23, '#11182788', 6);
    for (const x of [-14, 12]) for (const y of [-14, 10]) this.box(x, y, 10, 4, '#0b1020', 1);
    this.box(-23, -11, 46, 22, car.type === 'police' ? '#dce5ed' : car.color, 6);
    this.box(-8, -10, 20, 20, car.type === 'police' ? '#254e82' : '#182d3a', 4);
    this.box(6, -8, 6, 16, '#88b5bd', 2); this.box(-12, -7, 5, 14, '#648b9b', 1);
    this.box(-22, -8, 3, 5, '#ef5b62'); this.box(-22, 3, 3, 5, '#ef5b62');
    for (const y of [-8, 5]) {
      this.box(20, y, 4, 3, '#ffedb4', 1);
      if (night > 0.1) {
        const g = c.createLinearGradient(22, 0, 155, 0);
        g.addColorStop(0, '#ffe7a64d'); g.addColorStop(1, '#ffe7a600');
        c.fillStyle = g; c.beginPath(); c.moveTo(22, y); c.lineTo(155, y - 35); c.lineTo(155, y + 35); c.closePath(); c.fill();
      }
    }
    if (car.type === 'police') {
      const flash = Math.floor(t * 7) % 2;
      this.box(-3, -9, 5, 9, flash ? '#ff5266' : '#712c45', 1);
      this.box(-3, 0, 5, 9, flash ? '#244c81' : '#65caff', 1);
      this.glow(0, flash ? -7 : 7, 38, flash ? '#ff405c66' : '#42afff66');
    }
    c.restore();
  }
  person(p, player = false) {
    const c = this.ctx; c.save(); c.translate(p.x, p.y); c.rotate(p.angle || 0);
    if (p.downTime > 0) c.rotate(Math.PI / 2);
    const phase = Math.sin(p.walkPhase ?? p.phase ?? 0) * 3;
    this.circle(2, 3, player ? 12 : 8, '#0b102066');
    this.box(-5, -7, 5, 5 + phase, '#182235', 2); this.box(-5, 3, 5, 5 - phase, '#182235', 2);
    this.circle(0, 0, player ? 10 : 7, player ? '#f2eee4' : p.shirt);
    this.circle(5, 0, player ? 6 : 4, p.color || '#dfad8d');
    if (player) this.box(-6, -8, 4, 16, '#e77854', 2);
    c.restore();
  }
  pickup(p, t) {
    if (p.collected) return;
    const { x, y } = p, kind = p.type || p.kind;
    this.glow(x, y, 28, kind === 'repair' ? '#b6ebef33' : '#ffca6333');
    if (kind === 'cash') {
      this.circle(x, y, 11 + Math.sin(t * 3) * 1.5, '#edbf62'); this.text('$', x, y + 5, 16, '#493b29', 'center', 800);
    } else if (kind === 'package') {
      this.box(x - 11, y - 10, 22, 20, '#b78856', 2); this.box(x - 2, y - 10, 4, 20, '#e9ce93');
    } else if (kind === 'passenger') {
      this.circle(x, y - 7, 6, '#93e7ac'); this.box(x - 7, y, 14, 15, '#74d89a', 4);
    } else {
      const c = this.ctx; c.save(); c.translate(x, y); c.rotate(-0.7);
      this.box(-3, -3, 6, 20, '#eff9fc', 2); this.circle(0, -6, 8, '#eff9fc');
      this.box(-4, -15, 8, 10, '#344956'); c.restore();
    }
  }
  render(s) {
    const c = this.ctx, w = this.w, h = this.h, t = performance.now() / 1000;
    const night = Math.max(0, Math.min(1, (s.timeOfDay - 0.6) / 0.25));
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    this.box(0, 0, w, h, '#182c35');
    c.save(); c.translate(w / 2 - s.camera.x, h / 2 - s.camera.y);
    const world = s.world, W = CONFIG.WORLD.w, H = CONFIG.WORLD.h;
    this.box(0, 0, W, H, '#46594e');
    this.box(2880, 0, 80, H, '#ceb383'); this.box(2960, 0, 240, H, '#20667b');
    c.lineWidth = 2; c.strokeStyle = '#83cccf44';
    for (let x = 2968; x < W; x += 30) {
      c.beginPath();
      for (let y = 0; y <= H; y += 15) c.lineTo(x + Math.sin(y / 55 + t * 1.3 + x) * 6, y);
      c.stroke();
    }
    const p = world.park, harbor = world.harbor;
    this.box(p.x, p.y, p.w, p.h, '#356d51', 16);
    this.box(p.x + 12, p.y + p.h / 2, p.w - 24, 14, '#b1a27b');
    this.box(harbor.x, harbor.y, harbor.w, harbor.h, '#687b7b');
    for (const d of harbor.docks) {
      this.box(d.x, d.y, d.w, d.h, '#b09b76');
      for (let y = d.y; y < d.y + d.h; y += 12) this.box(d.x, y, d.w, 1, '#786d59');
    }
    for (const r of harbor.containers) {
      this.box(r.x, r.y, r.w, r.h, r.color, 2);
      for (let x = r.x + 5; x < r.x + r.w; x += 7) this.box(x, r.y + 2, 2, r.h - 4, '#ffffff22');
    }
    for (const x of world.roadsV) this.box(x - 58, 0, 116, H, '#a4aaa0');
    for (const y of world.roadsH) this.box(0, y - 58, 2880, 116, '#a4aaa0');
    for (const x of world.roadsV) this.box(x - 48, 0, 96, H, '#303945');
    for (const y of world.roadsH) this.box(0, y - 48, 2880, 96, '#303945');
    c.strokeStyle = '#e1c67b'; c.lineWidth = 2; c.setLineDash([20, 20]);
    for (const x of world.roadsV) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    for (const y of world.roadsH) { c.beginPath(); c.moveTo(0, y); c.lineTo(2880, y); c.stroke(); }
    c.setLineDash([]);
    for (const b of world.buildings) {
      this.box(b.x + 9, b.y + 12, b.w, b.h, '#14233055', 3);
      this.box(b.x, b.y, b.w, b.h, b.color, 3);
      this.box(b.x + 5, b.y + 5, b.w - 10, b.h - 10, b.roof, 2);
      this.box(b.x + 12, b.y + 12, Math.max(9, b.w * 0.22), 9, '#687888');
      for (let x = b.x + 12; x < b.x + b.w - 10; x += 21) {
        for (let y = b.y + 30; y < b.y + b.h - 8; y += 23) {
          this.box(x, y, 7, 9, night > 0.2 && (Math.floor(x + y) % 3 !== 0) ? '#ffdb8c' : '#678493');
        }
      }
      this.box(b.x + 7, b.y + b.h - 4, b.w - 14, 2, '#79b6b755');
    }
    for (const tree of world.trees) {
      this.box(tree.x - 2, tree.y, 4, 17, '#81694e');
      this.circle(tree.x + 3, tree.y + 4, tree.r + 2, '#102c3544');
      this.circle(tree.x, tree.y, tree.r, '#265740'); this.circle(tree.x - 3, tree.y - 3, tree.r * 0.65, '#448264');
    }
    for (const prop of world.props) {
      this.box(prop.x - 4, prop.y - 5, 8, 10, prop.type === 'hydrant' ? '#de645b' : '#83908e', 2);
      if (prop.type === 'hydrant') this.box(prop.x - 7, prop.y - 2, 14, 3, '#f08068');
    }
    for (const lamp of world.lamps) { this.box(lamp.x, lamp.y, 3, 15, '#22323c'); this.circle(lamp.x, lamp.y, 4, '#eadfb5'); }
    // District lettering is painted into the world, beneath traffic and markers.
    this.text('AURELIA BAY', 1110, 671, 12, '#d5dcca88', 'center', 800);
    for (const pickup of s.pickups) this.pickup(pickup, t);
    for (const ped of s.peds) this.person(ped);
    for (const car of new Set([...s.parkedCars, ...s.trafficCars, ...s.policeCars, s.playerCar].filter(Boolean))) this.car(car, night, t);
    if (!s.playerCar) this.person(s.player, true);
    s.particles?.draw(c); s.policeParticles?.draw(c);
    c.restore();
    this.box(0, 0, w, h, `rgba(8,14,40,${night * 0.5})`);
    c.save(); c.translate(w / 2 - s.camera.x, h / 2 - s.camera.y);
    if (night > 0) for (const lamp of world.lamps) this.glow(lamp.x, lamp.y, 95, `rgba(255,216,130,${night * 0.27})`);
    const target = s.objectiveTarget;
    if (target) {
      c.strokeStyle = '#ffce72'; c.lineWidth = 3;
      c.beginPath(); c.arc(target.x, target.y, 26 + Math.sin(t * 3) * 5, 0, TAU); c.stroke();
      this.circle(target.x, target.y, 5, '#ffce72');
    }
    c.restore();
    if (target) {
      const dx = target.x - s.camera.x, dy = target.y - s.camera.y;
      const scale = Math.min((w / 2 - 35) / Math.max(1, Math.abs(dx)), (h / 2 - 105) / Math.max(1, Math.abs(dy)));
      if (scale < 1) {
        c.save(); c.translate(w / 2 + dx * scale, h / 2 + dy * scale); c.rotate(Math.atan2(dy, dx));
        c.fillStyle = '#ffce72'; c.beginPath(); c.moveTo(13, 0); c.lineTo(-8, -8); c.lineTo(-8, 8); c.fill(); c.restore();
      }
    }
    this.hud(s, t);
    if (s.mode === 'title') this.title(s);
    else if (s.mode !== 'playing') {
      this.box(0, 0, w, h, '#080e28cc');
      const label = s.mode === 'paused' ? 'JEDA' : s.mode === 'victory' ? 'RAJA TELUK AURELIA!' : 'TERTANGKAP!';
      this.text(label, w / 2, h / 2 - 25, Math.min(46, w / 22), '#ffcf80', 'center', 900);
      this.text(s.mode === 'paused' ? 'Tekan P untuk lanjut' : s.mode === 'victory' ? `Total uang $${Math.floor(s.cash)} · Tekan ENTER ke menu` : `Skor ${Math.floor(s.score)} · Tekan R untuk ulang`, w / 2, h / 2 + 26, 19, '#edf1ec', 'center');
    }
  }
  hud(s, t) {
    const w = this.w, h = this.h, c = this.ctx;
    const textWidth = (str, size) => {
      const m = typeof c.measureText === 'function' ? c.measureText(str) : null;
      return m && Number.isFinite(m.width) ? m.width : str.length * size * 0.62;
    };
    this.box(24, 24, 227, 122, '#101b2bea', 10); this.box(24, 24, 4, 122, '#e9b86b', 2);
    this.text('AURELIA / VI', 43, 47, 11, '#acbfc8', 'left', 800);
    this.text(`$ ${Math.floor(s.cash).toLocaleString('id-ID')}`, 43, 80, 28, '#ffcf80', 'left', 800);
    this.text(`Skor ${Math.floor(s.score)}${s.combo > 1 ? `   Kombo x${s.combo.toFixed(1)}` : ''}`, 43, 103, 13);
    this.box(43, 118, 185, 6, '#314052', 3); this.box(43, 118, 185 * Math.max(0, s.hp) / 100, 6, s.hp < 30 ? '#ef5b62' : '#78d6ac', 3);
    this.text('DICARI', w - 36, 36, 10, '#c6d0d5', 'right', 800);
    const emptyStars = '☆ ☆ ☆ ☆ ☆';
    this.text(emptyStars, w - 24, 65, 29, '#5a6a72', 'right', 700);
    const starLeft = w - 24 - textWidth(emptyStars, 29);
    const starCenter = textWidth('☆', 29) / 2;
    for (let i = 0; i < s.wanted; i++) {
      const x = starLeft + textWidth(emptyStars.slice(0, i * 2), 29) + starCenter;
      this.text('★', x, 65, 29, '#ffce72', 'center', 700);
    }
    this.minimap(s, t, w - 244, 81);
    const bw = Math.min(650, w - 48), bx = (w - bw) / 2;
    this.box(bx, h - 95, bw, 72, '#101b2bf0', 9); this.box(bx, h - 95, 4, 72, '#64cabc', 2);
    this.text(`CHAPTER ${s.chapterSelected + 1} / ${s.chapterTitle}`, bx + 20, h - 69, 12, '#ffcf80', 'left', 800);
    this.text(s.objective, bx + 20, h - 43, Math.min(16, bw / 37), '#eff2ed');
    const movementHint = 'WASD / Panah: gerak & mengemudi   E: masuk/keluar mobil';
    const actionHint = `Shift: lari/boost   Spasi: handbrake   P: jeda   M: ${s.muted ? 'suara mati' : 'suara aktif'}`;
    c.font = '500 11px "Trebuchet MS", sans-serif';
    const hintWidth = Math.max(textWidth(movementHint, 11), textWidth(actionHint, 11));
    this.box(15, h - 160, Math.ceil(hintWidth) + 20, 44, '#101b2bd9', 6);
    this.text(movementHint, 25, h - 146, 11, '#e1e7de');
    this.text(actionHint, 25, h - 128, 11, '#b8c8c9');
    if (s.banner?.t > 0 && s.mode === 'playing') {
      this.box(w / 2 - 260, 35, 520, 48, '#172b39ed', 8);
      this.text(s.banner.text, w / 2, 66, 19, '#ffcf80', 'center', 800);
    }
    const car = s.playerCar;
    if (car) this.text(`${Math.round(Math.abs(car.speed) * 0.23)} km/j   •   Mobil ${Math.ceil(car.hp)}%`, w - 26, h - 31, 14, '#dfebe7', 'right', 700);
  }
  minimap(s, t, x, y) {
    const c = this.ctx, mw = 220, mh = 150, sx = mw / 3200, sy = mh / 2400;
    this.box(x - 1, y - 1, mw + 2, mh + 2, '#a1b4b399', 5);
    c.save(); c.beginPath(); c.rect(x, y, mw, mh); c.clip();
    this.box(x, y, mw, mh, '#192f35'); this.box(x + 2960 * sx, y, 240 * sx, mh, '#287e94');
    for (const b of s.world.buildings) this.box(x + b.x * sx, y + b.y * sy, Math.max(2, b.w * sx), Math.max(2, b.h * sy), '#486069');
    for (const rx of s.world.roadsV) this.box(x + rx * sx - 1, y, 2, mh, '#8a999b');
    for (const ry of s.world.roadsH) this.box(x, y + ry * sy - 1, 2960 * sx, 2, '#8a999b');
    for (const car of s.trafficCars) this.circle(x + car.x * sx, y + car.y * sy, 1.7, '#bac4c2');
    for (const car of s.policeCars) this.circle(x + car.x * sx, y + car.y * sy, 2.7, '#ff6571');
    if (s.objectiveTarget) this.circle(x + s.objectiveTarget.x * sx, y + s.objectiveTarget.y * sy, 3 + Math.sin(t * 4), '#ffd17d');
    const p = s.playerCar || s.player; this.circle(x + p.x * sx, y + p.y * sy, 3.2, '#fffdf1');
    c.strokeStyle = '#e0eee477'; c.lineWidth = 1;
    c.strokeRect(x + (s.camera.x - this.w / 2) * sx, y + (s.camera.y - this.h / 2) * sy, this.w * sx, this.h * sy);
    c.restore(); this.text('TELUK AURELIA', x + 8, y + mh - 8, 9, '#edf2da', 'left', 800);
  }
  title(s) {
    const w = this.w, h = this.h, c = this.ctx;
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#071324f7'); g.addColorStop(0.6, '#102239e8'); g.addColorStop(1, '#1a384a96');
    this.box(0, 0, w, h, g);
    const left = Math.max(32, w * 0.075), top = Math.max(48, h * 0.13);
    this.box(left, top, 42, 3, '#eead6a');
    this.text('ENAM CHAPTER. SATU KOTA. NAMAMU.', left + 55, top + 5, 12, '#e4bc82', 'left', 800);
    this.text('AURELIA', left - 4, top + 99, Math.min(91, w * 0.09), '#f5efdb', 'left', 900);
    this.text('NIGHTS VI', left - 4, top + 177, Math.min(82, w * 0.081), '#f0b977', 'left', 900);
    this.text('Kota pesisir. Jalanan berbahaya. Takdir di tanganmu.', left, top + 218, Math.min(18, w / 38), '#b9cccf');
    this.box(left, top + 250, Math.min(370, w - left - 25), 52, '#eabd7e', 6);
    this.text('Tekan ENTER untuk main', left + 22, top + 283, 19, '#152438', 'left', 900);
    this.text(`Chapter terbuka ${s.unlocked}/6  ·  Pilih angka 1–${s.unlocked}`, left, top + 334, 14, '#b9cccf');
    this.text(`Pilihan: ${s.chapterSelected + 1}. ${chapterName(s.chapterSelected)}`, left, top + 360, 17, '#f4e8cc', 'left', 700);
    this.text(`Skor terbaik ${Math.floor(s.best.bestScore)}  /  Uang terbaik $${Math.floor(s.best.bestCash)}`, left, top + 391, 13, '#b9cccf');
    if (w > 950) {
      const rx = w * 0.64;
      const panelW = Math.min(430, w - rx - 36);
      this.box(rx - 24, top + 90, panelW, 128, '#0c1b2bdc', 10);
      this.text('KUASAI JALANAN', rx, top + 124, 13, '#e4bc82', 'left', 800);
      this.text('WASD / Panah: gerak & mengemudi   E: masuk/keluar mobil', rx, top + 163, 9, '#e9d6b4', 'left', 800);
      this.text('Shift: lari/boost   Spasi: handbrake   P: jeda   M: suara', rx, top + 187, 9, '#afc4ca');
    }
    this.text('AURELIA BAY  /  KEBEBASAN PUNYA HARGA', left, h - 32, 10, '#84a5b4', 'left', 800);
  }
}
