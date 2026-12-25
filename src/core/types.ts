// 게임 로직 전반에서 쓰는 타입. 이 디렉터리(src/core)는 Phaser에 의존하지 않는다.

export interface Vec {
  x: number;
  y: number;
}

export type TargetMode = 'first' | 'last' | 'strong' | 'close';
export const TARGET_MODES: readonly TargetMode[] = ['first', 'last', 'strong', 'close'];

export type EnemyId =
  | 'goo' | 'rat' | 'grease' | 'roach' | 'splitter' | 'splitling' | 'boss'
  | 'shield' | 'ghost' | 'healer' | 'charger' | 'dancer' | 'sixseven';

export interface EnemyDef {
  id: EnemyId;
  hp: number;
  /** px/초 */
  speed: number;
  /** 고정 방어력: 받는 피해에서 빼지만 최소 25%는 들어간다. */
  armor: number;
  reward: number;
  radius: number;
  emoji: string;
  color: number;
  boss?: boolean;
  splitInto?: { id: EnemyId; count: number };
  summon?: { id: EnemyId; count: number; interval: number };
  /** 방패 겹 수. 피해량과 상관없이 한 번 맞을 때마다 한 겹 벗겨지고, 다 벗겨져야 피해를 받는다 */
  shield?: number;
  /** 유령: every초 보이다가 duration초 동안 투명해져 조준되지 않는다 (범위 공격은 맞는다) */
  phase?: { every: number; duration: number };
  /** 치유사: interval초마다 반경 안 다른 적(보스 제외)의 체력을 최대 체력의 pct만큼 회복 */
  heal?: { interval: number; pct: number; radius: number };
  /** 돌격병: 체력 비율이 below 이하가 되면 속도가 speedMul배 */
  enrage?: { below: number; speedMul: number };
  /** 춤추며 걷기: beat초 박자로 속도가 1±swing배로 오르내린다 (평균 속도는 그대로) */
  dance?: { beat: number; swing: number };
  /**
   * 식스세븐(저울질): every초마다 6 또는 7을 고른다 (어느 쪽일지 모른다).
   * 6이면 방어력 +six.armor·속도 ×six.speed (단단), 7이면 방어력 0·속도 ×seven.speed (빠름)
   */
  weigh?: { every: number; six: { armor: number; speed: number }; seven: { speed: number } };
  /** 약 올리기(L 포즈): every초마다 반경 안 가전의 공격 속도를 duration초 동안 slow만큼 늦춘다 */
  taunt?: { every: number; radius: number; slow: number; duration: number };
}

export type WaveModId = 'rush' | 'fog' | 'haste' | 'steel' | 'gold';

/** 특수 웨이브의 변칙. 없는 값은 영향 없음 */
export interface WaveModDef {
  id: WaveModId;
  emoji: string;
  /** 적 마릿수 배율 (보스 제외) */
  countMul?: number;
  hpMul?: number;
  /** 모든 가전 사거리 배율 */
  rangeMul?: number;
  speedMul?: number;
  armorAdd?: number;
  rewardMul?: number;
}

/** 웨이브 선택 보상. card의 amount는 1이면 희귀 이상 카드, 2면 전설 한 장 포함 */
export interface RouteReward {
  kind: 'money' | 'card' | 'parts' | 'hp';
  amount: number;
}

/** 웨이브 선택지: tier 0 평범, 1 도전(변칙이나 지원군 하나), 2 위험(둘 다) */
export interface WaveRoute {
  wave: number;
  tier: 0 | 1 | 2;
  mod: WaveModDef | null;
  squad: { enemy: EnemyId; count: number } | null;
  reward: RouteReward | null;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MapDef {
  id: string;
  width: number;
  height: number;
  /** 배치 가능한 맵 영역 (상단 바·우측 패널 제외) */
  area: Rect;
  /** 적이 지나가는 길. 여러 개면 적이 번갈아 나눠 탄다 (끝은 모두 같은 기지) */
  paths: Vec[][];
  pathHalfWidth: number;
  /** 설치할 수 없는 장애물 */
  blocked?: (Rect & { emoji: string })[];
  /** 맵별 적 체력 배율 (길 길이와 설치 공간 차이를 보정) */
  enemyHpMul?: number;
  /** 타일 격자. 있으면 바닥을 칸으로 그리고 가전은 칸 가운데에 놓인다 (길은 칸 가운데를 지나야 한다) */
  grid?: Grid;
  /** 3D 화면의 고지대: c,r 칸부터 w×h 칸을 level 단 높인다 (보기만 다르고 규칙은 같다) */
  hills?: { c: number; r: number; w: number; h: number; level: number }[];
  /** 칸 위의 소품 (화분, 책 더미 등). c,r 칸부터 w×h 칸(기본 1×1)을 차지하고, 그 칸에는 설치할 수 없다 */
  decor?: { kind: DecorKind; c: number; r: number; w?: number; h?: number; rot?: number }[];
}

export type DecorKind =
  | 'herb' | 'herbTall' | 'books' | 'cereal' | 'shakers' | 'fruit' // 주방
  | 'bathtub' | 'duck' | 'shampoo' | 'toothCup' | 'soap' // 욕실
  | 'plantPot' | 'basket' | 'shirts' // 베란다
  | 'detergent' | 'clothesPile' // 세탁실
  | 'lamp' | 'toyBlocks' | 'remote'; // 거실

export interface Grid {
  /** 한 칸의 크기(px) */
  size: number;
  /** 왼쪽 위 칸의 왼쪽 위 모서리 */
  x: number;
  y: number;
  cols: number;
  rows: number;
}

export interface Enemy {
  uid: number;
  def: EnemyDef;
  hp: number;
  maxHp: number;
  /** 경로 시작점부터 이동한 거리 */
  dist: number;
  /** 타고 있는 길 번호 (MapDef.paths 인덱스) */
  lane: number;
  /** 기지까지 남은 거리. 길이 여러 개일 때 '맨 앞' 판단에 쓴다 */
  left: number;
  x: number;
  y: number;
  slowMul: number;
  slowTime: number;
  /** 기절 남은 시간 (0보다 크면 멈춤) */
  stunTime: number;
  /** 냉풍으로 얼어 있는 동안 받는 피해 배율 */
  frozenVuln: number;
  /** 이번 스텝 해킹 배율 (1이면 해킹 안 됨) */
  hackMul: number;
  /** 밀려난 뒤 다시 밀리지 않는 남은 시간. 태풍 여러 대로 적을 영원히 붙잡지 못하게 한다 */
  knockImmune: number;
  /** 밀려난 횟수: 밀 때마다 거리가 절반으로 줄어든다 */
  knocks: number;
  /** 얼었다 풀린 뒤 다시 얼지 않는 남은 시간 (얼어 있는 시간 포함). 냉풍 여러 대로 영원히 얼려 두지 못하게 한다 */
  freezeImmune: number;
  /** 웨이브 선택으로 온 지원군: 잡아도 돈을 주지 않는다 (대가는 고른 보상) */
  squad: boolean;
  /** 식기세척기에 젖어 있는 남은 시간 (합동기 감전) */
  wetTime: number;
  /** 합동기로 멈췄던 적이 다시 멈추지 않는 남은 시간 (멈춘 시간 포함) */
  synImmune: number;
  /** 불붙은 상태: 초당 피해와 남은 시간 */
  burnDps: number;
  burnTime: number;
  /** 깎인 방어력 */
  shred: number;
  summonTimer: number;
  /** 남은 방패 겹 수 */
  shield: number;
  /** 유령이 지금 투명한지, 그리고 상태가 바뀔 때까지 남은 시간 */
  hidden: boolean;
  phaseTimer: number;
  healTimer: number;
  /** 다음 약 올리기까지 남은 시간 */
  tauntTimer: number;
  /** 식스세븐: 지금 고른 숫자 (6 단단 / 7 빠름, 처음엔 0) 와 다음 저울질까지 남은 시간 */
  weighMode: 0 | 6 | 7;
  weighTimer: number;
  /** 치유사에게 회복을 받은 뒤 다시 받을 수 있을 때까지 남은 시간 (여러 치유사의 회복이 겹치지 않게) */
  healCd: number;
  /** 화상을 건 가전, 마지막으로 때린 가전 (피해·처치 기록용) */
  burnBy: Unit | null;
  lastHit: Unit | null;
}

export type AbilityId = 'plunger' | 'overload';

/** 플레이어가 웨이브 중에 직접 쓰는 스킬 */
export interface AbilityDef {
  id: AbilityId;
  emoji: string;
  cooldown: number;
  /** 대상 지점이 필요한 스킬의 범위 */
  radius?: number;
  damage?: number;
  /** 웨이브마다 늘어나는 피해량 */
  damagePerWave?: number;
  stun?: number;
  duration?: number;
  speedMul?: number;
}

export type UnitId =
  | 'toaster' | 'fan' | 'microwave' | 'vacuum' | 'wifi' | 'washer'
  | 'stove' | 'strip' | 'battery' | 'iron' | 'aircon' | 'dishwasher' | 'swatter';

/**
 * 유닛 행동 방식
 * - single: 타겟 하나에 피해
 * - splash: 타겟 주변 범위 피해
 * - slow: 사거리 안 모든 적에게 피해 + 감속
 * - buff: 사거리 안 아군 유닛의 공격 속도 증가
 * - income: 공격하지 않고 웨이브가 끝날 때 돈을 번다
 */
export type UnitKind = 'single' | 'splash' | 'slow' | 'buff' | 'income' | 'aura';

export interface UnitLevel {
  /** Lv1은 설치 비용, 그 위는 해당 레벨로 올리는 업그레이드 비용 */
  cost: number;
  damage: number;
  range: number;
  /** 공격 간격(초) */
  cooldown: number;
  splash?: number;
  /** 감속 중 이동 속도 배율 (0.5 = 절반) */
  slow?: number;
  slowDuration?: number;
  /** 공격 속도 증가율 (0.25 = 25% 빠르게) */
  buff?: number;
  income?: number;

  // ── Lv4 갈림길 전용 효과 ──
  /** 방어력을 무시한다 */
  pierceArmor?: boolean;
  /** 사거리 안 모든 적을 동시에 때린다 */
  hitAll?: boolean;
  /** 선풍기 펄스가 적을 경로 뒤로 밀어내는 거리(px). 보스는 30%만, 한 번 밀리면 3초간 면역 */
  knockback?: number;
  /** 선풍기 펄스가 적을 얼리는 시간(초). 풀린 뒤 2.5초간은 다시 얼지 않는다 */
  freeze?: number;
  /** 얼어 있는 적이 받는 피해 배율 */
  frozenVuln?: number;
  /** 폭발 자리에 남는 불 장판 */
  burn?: { dps: number; duration: number };
  /** 같은 적을 계속 맞출수록 피해가 오른다: 한 번 맞출 때마다 +step, 최대 max배 */
  ramp?: { step: number; max: number };
  /** 와이파이 해킹: 사거리 안 적의 방어력을 없애고 받는 피해를 늘린다 */
  hackVuln?: number;
  /** 세탁기 이자: 웨이브가 끝날 때 보유 돈의 rate만큼, 최대 max */
  interest?: { rate: number; max: number };

  // ── 뽑기로 얻는 가전 전용 효과 ──
  /** 맞은 적에게 불을 붙인다 (초당 피해, 지속 시간) */
  dot?: { dps: number; duration: number };
  /** 번개가 맞히는 적의 수 (첫 대상 포함). 튕길 때마다 피해가 30%씩 줄어든다 */
  chainHits?: number;
  /** 사거리 안 가전의 공격력 증가율 (0.2 = +20%) */
  dmgBuff?: number;
  /** 맞힐 때마다 깎는 방어력 (적마다 최대 20까지 누적) */
  shred?: number;
  /** 맵 전체 적 이동 속도 감소율 (0.1 = -10%) */
  globalSlow?: number;
  /** 맵 전체 적이 받는 피해 증가율 (0.15 = +15%) */
  globalVuln?: number;
  /** 대상 방향 일직선 위의 적을 모두 맞힌다 (선의 반폭) */
  line?: number;
  /** 세탁기 동전 분수: 반경 안에서 처치된 적 보상 배율 */
  bounty?: { radius: number; mul: number };
}

/** Lv4 갈림길 한 갈래. 스탯은 Lv4의 최종 수치(UnitLevel)를 그대로 쓴다. */
export interface UnitBranch extends UnitLevel {
  id: string;
  emoji: string;
  /** 고르는 순간 바꿔 줄 기본 타겟 모드 */
  defaultTarget?: TargetMode;
}

export interface UnitDef {
  id: UnitId;
  kind: UnitKind;
  emoji: string;
  color: number;
  radius: number;
  maxCount?: number;
  /** 판매 환불 비율. 정하면 기본 비율·카드·연구 대신 이 값을 쓴다 (모기채는 1 = 전액) */
  refund?: number;
  levels: UnitLevel[];
  /** Lv3 다음에 고르는 두 갈래 */
  branches?: [UnitBranch, UnitBranch];
}

export type SynergyId =
  | 'blast' | 'smart' | 'whirl' | 'coins' | 'firestorm' | 'shatter' | 'shock' | 'icewater' | 'wireless' | 'paralyze';

/** 합동기: 두 가전이 옆 칸에 있으면 켜지는 효과. 수치는 src/data/synergies.ts의 SYN */
export interface SynergyDef {
  id: SynergyId;
  emoji: string;
  color: number;
  units: [UnitId, UnitId];
}

export interface Unit {
  uid: number;
  def: UnitDef;
  /** 0부터 시작하는 레벨 인덱스 (갈림길을 고르면 levels.length) */
  level: number;
  /** 고른 갈래 (0 또는 1), 아직이면 null */
  branch: 0 | 1 | null;
  /** 갈래를 고른 뒤 ★강화한 횟수 */
  stars: number;
  /** 그릴 모드: 지금 지지고 있는 적과 쌓인 배율 */
  rampTarget: number;
  rampMul: number;
  x: number;
  y: number;
  cooldown: number;
  target: TargetMode;
  invested: number;
  /** 이번 스텝에 받은 버프 배율 (렌더링용) */
  buffMul: number;
  /** 이번 스텝에 받은 공격력 버프 배율 */
  dmgMul: number;
  /** 약이 올라(「L을 가져가!」의 L 포즈) 공격이 느려지는 남은 시간과 느려지는 정도 */
  tauntTime: number;
  tauntSlow: number;
  /** 지금 켜진 합동기 (옆 칸의 짝이 바뀔 때만 다시 계산한다) */
  synergies: SynergyId[];
  /** 폭발 토스트: 지금까지 쏜 횟수 */
  shots: number;
  /** 이번 판에 준 피해와 처치 수 (정보 창 표시용) */
  dealt: number;
  kills: number;
}

export type DifficultyId = 'easy' | 'normal' | 'hard' | 'hell';
