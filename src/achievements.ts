// 업적. 게임 엔진과 화면에 의존하지 않는 순수 로직이라 테스트할 수 있다.

import { SYNERGIES } from './data/synergies';

/** 한 판의 기록 */
export interface RunStats {
  map: string;
  difficulty: string;
  endless: boolean;
  /** 클리어한 웨이브 수 */
  cleared: number;
  /** 이번 판에 설치한 가전 종류 */
  placed: string[];
  usedSkill: boolean;
  /** 적이 기지에 닿아 피해를 준 적이 있는지 */
  leaked: boolean;
  /** 고른 카드 장수 */
  cards: number;
}

/** 판을 넘어 쌓이는 진행 상황 (브라우저에 저장) */
export interface Progress {
  kills: number;
  /** 한 번이라도 고른 전설 카드 */
  legends: string[];
  /** 한 번이라도 고른 Lv4 갈래 */
  branches: string[];
  /** 달성한 업적 id */
  done: string[];
  /** 부품 (뽑기 재화). 업적과 판 보상으로 모은다 */
  parts: number;
  /** 뽑기로 얻은 가전 */
  owned: string[];
  /** 마지막 전설 이후 뽑은 횟수 (확정 뽑기 계산용) */
  pity: number;
  /** 처치한 식스세븐 수 (누적) */
  sixseven: number;
  /** 소개 카드를 본(만난) 몬스터 */
  seen: string[];
  /** 몬스터별 누적 처치 수 (도감) */
  killsBy: Record<string, number>;
  /** 가전별 누적 설치 수 (가전 도감) */
  placedBy: Record<string, number>;
  /** 발견한 합동기 */
  synergies: string[];
  /** 가전별 강화 단계 (+0 ~ +10) */
  mastery: Record<string, number>;
  /** 가전별로 지금 단계에서 연달아 실패한 횟수 (다음 성공 확률을 올린다) */
  masteryFail: Record<string, number>;
  /** 연구 레벨 (id는 src/meta.ts의 RESEARCH) */
  research: Record<string, number>;
}

export function emptyProgress(): Progress {
  return { kills: 0, legends: [], branches: [], done: [], parts: 0, owned: [], pity: 0, sixseven: 0, seen: [], killsBy: {}, placedBy: {}, synergies: [], mastery: {}, masteryFail: {}, research: {} };
}

export interface AchievementDef {
  id: string;
  emoji: string;
  /** 보상 부품 */
  reward: number;
  check: (run: RunStats, p: Progress) => boolean;
  /** 누적형 업적의 진행도 (목록 화면에 표시) */
  progress?: (p: Progress) => [number, number];
}

/** 합동기 수와, 하나를 처음 발견할 때 받는 부품 */
export const SYNERGY_COUNT = SYNERGIES.length;
export const SYNERGY_PARTS = 10;

/** 합동기를 기록한다. 처음 발견했으면 부품을 주고 true */
export function discover(p: Progress, id: string): boolean {
  if (p.synergies.includes(id)) return false;
  p.synergies.push(id);
  p.parts += SYNERGY_PARTS;
  return true;
}

/** 정해진 20웨이브를 모두 깼는지 (무한 모드에서 20웨이브를 넘긴 것도 포함) */
const FULL = 20;
const won = (r: RunStats) => r.cleared >= FULL;
/** 쉬움은 제한형 업적에서 제외한다 */
const notEasy = (r: RunStats) => r.difficulty !== 'easy';

export const ACHIEVEMENTS: AchievementDef[] = [
  // 클리어형
  { id: 'clear_kitchen', emoji: '🍳', reward: 50, check: (r) => won(r) && r.map === 'kitchen' },
  { id: 'clear_bathroom', emoji: '🛁', reward: 50, check: (r) => won(r) && r.map === 'bathroom' },
  { id: 'clear_balcony', emoji: '🪴', reward: 50, check: (r) => won(r) && r.map === 'balcony' },
  { id: 'clear_laundry', emoji: '🌀', reward: 50, check: (r) => won(r) && r.map === 'laundry' },
  { id: 'clear_living', emoji: '🛋️', reward: 50, check: (r) => won(r) && r.map === 'living' },
  { id: 'clear_hard', emoji: '🔥', reward: 100, check: (r) => won(r) && (r.difficulty === 'hard' || r.difficulty === 'hell') },
  { id: 'clear_hell', emoji: '💀', reward: 200, check: (r) => won(r) && r.difficulty === 'hell' },
  { id: 'endless_30', emoji: '♾️', reward: 150, check: (r) => r.endless && r.cleared >= 30 },
  // 제한형 (보통 이상)
  { id: 'no_washer', emoji: '🪙', reward: 100, check: (r) => won(r) && notEasy(r) && !r.placed.includes('washer') },
  { id: 'toaster_only', emoji: '🍞', reward: 100, check: (r) => r.cleared >= 10 && notEasy(r) && r.placed.every((u) => u === 'toaster') },
  { id: 'flawless', emoji: '🛡️', reward: 150, check: (r) => won(r) && notEasy(r) && !r.leaked },
  { id: 'no_skill', emoji: '🪠', reward: 100, check: (r) => won(r) && notEasy(r) && !r.usedSkill },
  { id: 'no_cards', emoji: '🃏', reward: 100, check: (r) => won(r) && notEasy(r) && r.cards === 0 },
  // 누적형
  { id: 'kills_1000', emoji: '⚔️', reward: 100, check: (_r, p) => p.kills >= 1000, progress: (p) => [Math.min(p.kills, 1000), 1000] },
  { id: 'legends_5', emoji: '🌟', reward: 100, check: (_r, p) => p.legends.length >= 5, progress: (p) => [Math.min(p.legends.length, 5), 5] },
  { id: 'sixseven', emoji: '🤷', reward: 67, check: (_r, p) => p.sixseven >= 67, progress: (p) => [Math.min(p.sixseven, 67), 67] },
  { id: 'branches_12', emoji: '🛤️', reward: 150, check: (_r, p) => p.branches.length >= 12, progress: (p) => [Math.min(p.branches.length, 12), 12] },
  { id: 'synergies_all', emoji: '🤝', reward: 150, check: (_r, p) => p.synergies.length >= SYNERGY_COUNT, progress: (p) => [p.synergies.length, SYNERGY_COUNT] },
];

/** 새로 달성한 업적을 찾아 기록하고(보상 포함) 그 목록을 돌려준다 */
export function evaluate(run: RunStats, p: Progress): AchievementDef[] {
  const fresh = ACHIEVEMENTS.filter((a) => !p.done.includes(a.id) && a.check(run, p));
  for (const a of fresh) {
    p.done.push(a.id);
    p.parts += a.reward;
  }
  return fresh;
}
