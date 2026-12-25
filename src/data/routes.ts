import type { EnemyId, RouteReward, WaveModId } from '../core/types';

/**
 * 웨이브 선택: 정해진 웨이브 직전에 평범 / 도전 / 위험 중 하나를 고른다.
 * 보상 카드는 3의 배수 웨이브를 깬 뒤에 나오므로 서로 겹치지 않는다.
 * 무한 구간(21웨이브부터)에는 없다: 랭킹이 고른 보상 운에 흔들리지 않게
 */
export const ROUTE_WAVES = [5, 8, 11, 14, 17];

/** 고를 수 있는 변칙 (황금은 그 자체가 보상이라 뺀다) */
export const ROUTE_MODS: WaveModId[] = ['rush', 'fog', 'haste', 'steel'];

/** 지원군으로 오는 적과 최대 마릿수. 원래 웨이브에 한 번이라도 나온 적만 고른다 */
export const ROUTE_SQUADS: [EnemyId, number][] = [
  ['rat', 26], ['grease', 12], ['roach', 18], ['splitter', 12], ['shield', 12], ['ghost', 18], ['healer', 4], ['charger', 18], ['sixseven', 10],
];

/** 지원군 체력 합 = 원래 웨이브 체력 합의 이만큼. 도전은 지원군만 오므로 변칙까지 붙는 위험보다 많다 */
export const SQUAD_SHARE = { 1: 0.55, 2: 0.4 };

/** 단계(1 도전, 2 위험)와 웨이브에 따른 보상 크기 */
export const ROUTE_REWARDS: Record<RouteReward['kind'], (tier: 1 | 2, wave: number, startHp: number) => number> = {
  money: (tier, wave) => tier * (25 + wave * 7),
  /** 1이면 희귀 이상만, 2면 전설 한 장 포함 */
  card: (tier) => tier,
  parts: (tier) => (tier === 1 ? 15 : 35),
  hp: (tier, _wave, startHp) => Math.round(startHp * (tier === 1 ? 0.08 : 0.2)),
};
