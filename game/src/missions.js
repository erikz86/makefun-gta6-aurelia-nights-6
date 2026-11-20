import { CONFIG } from './config.js';

export const MISSIONS = [
  { id: 1, title: 'First Light', brief: 'Ambil mobil dari tempat parkir dan bawa ke pelabuhan.', reward: 300, startWanted: 0, steps: [
    { type: 'reach', label: 'Curi mobil di tempat parkir', x: 760, y: 760 },
    { type: 'reach', label: 'Antar ke penanda kuning di pelabuhan', x: 420, y: 2000 },
  ] },
  { id: 2, title: 'Harbor Run', brief: 'Kumpulkan paket di dermaga, lalu antar semuanya ke taman.', reward: 600, startWanted: 0, steps: [
    { type: 'collect', label: 'Ambil 3 paket di dermaga', count: 3, spots: [[300, 1980], [480, 2060], [380, 2140]] },
    { type: 'deliver', label: 'Antar paket ke taman', x: 1080, y: 840, timeLimit: 90 },
  ] },
  { id: 3, title: 'Night Shift', brief: 'Jemput empat penumpang malam ini dan bawa mereka ke markas.', reward: 800, startWanted: 1, steps: [
    { type: 'collect', label: 'Jemput 4 penumpang (penanda hijau)', count: 4 },
    { type: 'reach', label: 'Kembali ke markas', x: 760, y: 620, timeLimit: 120 },
  ] },
  { id: 4, title: 'The Vault', brief: 'Masuki bank, ambil lima tas uang, lalu lepaskan diri dari kejaran polisi.', reward: 1500, startWanted: 3, steps: [
    { type: 'reach', label: 'Masuk ke bank (penanda merah)', x: 1500, y: 1200 },
    { type: 'collect', label: 'Ambil 5 tas uang', count: 5 },
    { type: 'escape', label: 'Kabur dari polisi selama 20 detik', duration: 20 },
  ] },
  { id: 5, title: 'Heat Wave', brief: 'Bertahan dari kejaran polisi sebelum berlindung di terowongan pantai.', reward: 1200, startWanted: 4, steps: [
    { type: 'survive', label: 'Bertahan dari kejaran 45 detik', duration: 45 },
    { type: 'reach', label: 'Sembunyi di terowongan pantai', x: 2900, y: 1800 },
  ] },
  { id: 6, title: 'King of the Bay', brief: 'Berkumpul di mercusuar dan hadapi kejaran terakhir di Aurelia Bay.', reward: 3000, startWanted: 5, steps: [
    { type: 'reach', label: 'Ke titik kumpul di mercusuar pantai', x: 2920, y: 400 },
    { type: 'survive', label: 'Final: bertahan 60 detik di wanted 5', duration: 60 },
  ] },
];

const PASSENGERS = [[698, 1050], [1218, 1440], [1862, 1850], [2258, 650]];
const BAGS = [[929, 1120], [1120, 1218], [1380, 1250], [1577, 1144], [1700, 1280]];
const closeTo = (a, b, radius) => Math.hypot(a.x - b.x, a.y - b.y) < radius;

export class MissionManager {
  constructor(onEvent = () => {}) {
    this.onEvent = onEvent;
    this.reset();
  }

  get chapter() { return MISSIONS[this.chapterIndex]; }
  get step() { return this.chapter?.steps[this.stepIndex]; }

  startChapter(i, world = this.world) {
    if (!Number.isInteger(i) || !MISSIONS[i]) return false;
    this.world = world;
    this.chapterIndex = i;
    this.stepIndex = 0;
    this.won = false;
    this.startStep();
    return true;
  }

  clearPickups() {
    if (this.pickupList && this.stepPickups) {
      for (const pickup of this.stepPickups) {
        const index = this.pickupList.indexOf(pickup);
        if (index !== -1) this.pickupList.splice(index, 1);
      }
    }
    this.pickupList = null;
    this.stepPickups = [];
  }

  startStep() {
    this.clearPickups();
    const step = this.step;
    this.timer = step.timeLimit ?? step.duration ?? 0;
    this.collected = 0;
    this.escapedTime = 0;
    if (step.type === 'collect') {
      const kind = this.chapter.id === 2 ? 'package' : this.chapter.id === 3 ? 'passenger' : 'cash';
      const spots = step.spots ?? (kind === 'passenger' ? PASSENGERS : BAGS);
      this.stepPickups = spots.map(([x, y]) => ({
        x, y, type: kind, kind, collected: false,
        color: kind === 'passenger' ? CONFIG.COLORS.success : CONFIG.COLORS.neonGold,
      }));
    }
    this.onEvent('objective', { chapter: this.chapter, step, chapterIndex: this.chapterIndex,
      stepIndex: this.stepIndex, text: this.objectiveText(), pickups: this.stepPickups,
      startWanted: this.stepIndex === 0 ? this.chapter.startWanted : undefined });
  }

  objectiveText() {
    if (this.won) return 'Semua chapter selesai';
    const step = this.step;
    if (!step) return '';
    if (step.type === 'collect') return step.label + ' (' + this.collected + '/' + step.count + ')';
    if (step.timeLimit || step.duration) return step.label + ' (' + Math.ceil(this.timer) + ' dtk)';
    return step.label;
  }

  update(dt, ctx) {
    const step = this.step;
    const target = ctx.playerCar || ctx.player;
    if (!step || !target || this.won || !Number.isFinite(dt) || dt < 0) return;
    let done = false;
    switch (step.type) {
      case 'reach':
      case 'deliver':
        done = closeTo(target, step, ctx.playerCar ? 90 : 70);
        if (!done && step.timeLimit) {
          this.timer = Math.max(0, this.timer - dt);
          if (this.timer === 0) {
            this.onEvent('failed', { chapter: this.chapter, step, reason: 'Waktu habis' });
            this.startStep();
          }
        }
        break;
      case 'collect':
        if (Array.isArray(ctx.pickups) && this.pickupList !== ctx.pickups) {
          this.pickupList = ctx.pickups;
          for (const pickup of this.stepPickups) {
            if (!pickup.collected && !ctx.pickups.includes(pickup)) ctx.pickups.push(pickup);
          }
        }
        for (const pickup of this.stepPickups) {
          if (!pickup.collected && closeTo(target, pickup, ctx.playerCar ? 52 : 34)) {
            pickup.collected = true;
            if (Array.isArray(ctx.pickups)) {
              const index = ctx.pickups.indexOf(pickup);
              if (index !== -1) ctx.pickups.splice(index, 1);
            }
          }
        }
        this.collected = this.stepPickups.filter(p => p.collected).length;
        done = this.collected >= step.count;
        break;
      case 'escape':
        if (ctx.wanted <= 0) done = true;
        else if (ctx.wanted > 0) {
          this.escapedTime = Math.min(step.duration, this.escapedTime + dt);
          this.timer = step.duration - this.escapedTime;
          done = this.timer <= 0;
        }
        break;
      case 'survive':
        this.timer = Math.max(0, this.timer - dt);
        done = this.timer <= 0;
        break;
    }
    if (!done) return;
    if (this.stepIndex < this.chapter.steps.length - 1) {
      this.stepIndex++;
      this.startStep();
      return;
    }
    const chapter = this.chapter;
    const payload = { chapter, chapterIndex: this.chapterIndex, reward: chapter.reward };
    this.clearPickups();
    if (this.chapterIndex === MISSIONS.length - 1) {
      this.won = true;
      this.onEvent('chapterComplete', payload);
      this.onEvent('victory', payload);
    } else {
      this.onEvent('chapterComplete', payload);
      this.startChapter(this.chapterIndex + 1);
    }
  }

  reset() {
    this.clearPickups();
    this.world = null;
    this.chapterIndex = 0;
    this.stepIndex = 0;
    this.timer = 0;
    this.collected = 0;
    this.escapedTime = 0;
    this.won = false;
  }
}
