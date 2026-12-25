import type { SynergyDef, SynergyId, UnitId } from '../core/types';

/** 옆 칸(대각선 포함)까지 닿는 거리. 한 칸이 52px이라 대각선 옆은 약 74px, 한 칸 건너뛴 자리는 104px */
export const SYNERGY_RANGE = 80;

/**
 * 합동기: 짝이 맞는 가전을 옆 칸에 놓으면 켜진다. 같은 합동기는 짝이 여럿이어도 한 가전에 한 번만 적용된다.
 * 앞의 4개는 처음부터 가진 가전 6종만으로 낼 수 있다. 이름과 설명은 src/strings.<언어>.ts
 */
export const SYNERGIES: SynergyDef[] = [
  { id: 'blast', emoji: '🧈', color: 0xffa63a, units: ['toaster', 'microwave'] },
  { id: 'smart', emoji: '🎯', color: 0x4fd39a, units: ['toaster', 'wifi'] },
  { id: 'whirl', emoji: '🌪️', color: 0x7fe0e8, units: ['fan', 'vacuum'] },
  { id: 'coins', emoji: '🧦', color: 0xffd93a, units: ['vacuum', 'washer'] },
  { id: 'firestorm', emoji: '🔥', color: 0xff6a2a, units: ['stove', 'fan'] },
  { id: 'shatter', emoji: '🔨', color: 0xbfefff, units: ['iron', 'fan'] },
  { id: 'shock', emoji: '💦', color: 0x5ab8ff, units: ['strip', 'dishwasher'] },
  { id: 'icewater', emoji: '🧊', color: 0x9fe4ff, units: ['dishwasher', 'aircon'] },
  { id: 'wireless', emoji: '🔋', color: 0xa6f06a, units: ['battery', 'wifi'] },
  { id: 'paralyze', emoji: '🏸', color: 0xfff06a, units: ['swatter', 'battery'] },
];

/** 합동기 수치 */
export const SYN = {
  /** 폭발 토스트: every발마다 반경 r 안의 다른 적에게도 피해의 pct만큼 */
  blast: { every: 5, r: 60, pct: 0.5 },
  /** 스마트 토스트: 토스터 크리티컬 확률 */
  smart: { crit: 0.1 },
  /** 회오리 청소: 느려진 적에게 청소기 피해 배율 */
  whirl: { mul: 1.3 },
  /** 동전 줍기: 청소기가 처치할 때마다 받는 돈 */
  coins: { money: 2 },
  /** 불바람: 가스레인지가 붙인 화상이 반경 r 안으로 번진다 (세기 pct) */
  firestorm: { r: 75, pct: 0.5 },
  /** 얼음 깨기: 느려진 적을 다리미로 치면 주변에 피해의 slowed(언 적이면 frozen)만큼 */
  shatter: { r: 75, slowed: 0.3, frozen: 0.6 },
  /** 감전: 식기세척기에 젖은 적은 멀티탭 번개를 더 아프게 맞는다 */
  shock: { wet: 3, mul: 1.5 },
  /** 살얼음: 식기세척기 물줄기가 잠깐 얼린다 */
  icewater: { freeze: 0.6 },
  /** 무선 충전: 스킬 대기시간이 흐르는 속도 */
  wireless: { rate: 1.25 },
  /** 찌릿 모기채: 맞은 적이 잠깐 멈춘다 */
  paralyze: { stun: 0.3 },
  /** 살얼음·찌릿 모기채로 멈춘 적이 다시 멈추지 않는 시간(초) */
  immune: 2.5,
};

/** 두 가전의 합동기 (없으면 undefined) */
export function synergyOf(list: SynergyDef[], a: UnitId, b: UnitId): SynergyDef | undefined {
  return list.find((s) => (s.units[0] === a && s.units[1] === b) || (s.units[0] === b && s.units[1] === a));
}

/** 이 덱으로 낼 수 있는 합동기 */
export function deckSynergies(deck: UnitId[]): SynergyId[] {
  return SYNERGIES.filter((s) => s.units.every((u) => deck.includes(u))).map((s) => s.id);
}
