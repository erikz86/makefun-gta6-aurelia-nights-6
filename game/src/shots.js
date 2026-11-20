import { makeCar } from './entities.js';

export function applyShot(game, params) {
  const shot = params.get('shot');
  function drive(type, x, y, angle = 0) {
    const state = game.getState(), car = makeCar(type, x, y, angle);
    car.driver = 'player'; state.parkedCars.push(car); state.playerCar = car;
    Object.assign(game.player, { x, y, angle, onFoot: false, car });
    Object.assign(state.camera, { x, y });
    return car;
  }
  try {
    if (shot === 'start') {
      try { game.getState().mode = 'title'; game.setTimeOfDay(0.15); } catch { /* Optional screenshot API. */ }
    } else if (shot === 'play') {
      try { game.startChapter(0); drive('sport', 1280, 1020); game.setTimeOfDay(0.35); } catch { /* Leave the playable default. */ }
    } else if (shot === 'chase') {
      try {
        game.startChapter(4); game.setWanted(4); drive('sport', 1800, 1420); game.setTimeOfDay(0.6);
        game.police.blockTimer = 12;
        [[1540, 1420], [1800, 1120], [2110, 1420], [1800, 1780]].forEach(([x, y], i) => {
          const car = game.police.cars[i]; if (car) Object.assign(car, { x, y, angle: i % 2 ? Math.PI / 2 : 0, state: 'chase', speed: 0, node: null });
        });
      } catch { /* Tolerate optional police APIs. */ }
    } else if (shot === 'night') {
      try { game.startChapter(2); game.setTimeOfDay(0.92); drive('taxi', 760, 620); } catch { /* Leave a safe initialized scene. */ }
    }
  } finally { window.__shotDone = true; }
}
