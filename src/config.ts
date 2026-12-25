import type { GameConfig } from './core/game';
import type { DifficultyId } from './core/types';
import { ABILITIES } from './data/abilities';
import { CARDS } from './data/cards';
import { DIFFICULTIES } from './data/difficulty';
import { ENEMIES } from './data/enemies';
import { MAPS, type MapId } from './data/map';
import { SYNERGIES } from './data/synergies';
import { ROUTE_WAVES } from './data/routes';
import { UNITS } from './data/units';
import { endlessWave, WAVE_MODS, WAVES } from './data/waves';

export function defaultConfig(difficulty: DifficultyId = 'normal', endless = false, map: MapId = 'kitchen'): GameConfig {
  const d = DIFFICULTIES[difficulty];
  return {
    map: MAPS[map] ?? MAPS.kitchen,
    enemies: ENEMIES,
    units: UNITS,
    abilities: ABILITIES,
    waves: WAVES,
    startHp: d.startHp,
    startMoney: d.startMoney,
    sellRate: 0.6,
    intermission: 8,
    earlyBonusPerSec: 4,
    // 완벽 방어·콤보 보너스가 따로 붙는 만큼 기본 보너스는 낮다 (봇 평균 도달 웨이브가 보너스 없던 때와 비슷하게)
    waveBonus: (w) => 22 + w * 6,
    critChance: 0.1,
    critMul: 2.5,
    enemyHpMul: d.hpMul,
    enemySpeedMul: d.speedMul,
    rewardMul: d.rewardMul,
    endless,
    extraWave: endlessWave,
    waveMods: WAVE_MODS,
    specialEvery: 5,
    specialFrom: 10,
    cards: CARDS,
    synergies: SYNERGIES,
    routeWaves: ROUTE_WAVES,
    cardEvery: 3,
    cardSkipMoney: 50,
    // 콤보·완벽 방어 보너스는 재미용이라 웨이브 보너스에 비해 작게 둔다
    combo: { window: 2, every: 10, money: 2, maxTier: 5 },
    perfect: { perStreak: 2, max: 5 },
  };
}
