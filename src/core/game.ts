import { baseMods, type CardDef, type CardRarity, type Mods } from './cards';
import { dist, Path } from './path';
import { makeRng } from './rng';
import { ROUTE_MODS, ROUTE_REWARDS, ROUTE_SQUADS, SQUAD_SHARE } from '../data/routes';
import { SYN, synergyOf, SYNERGY_RANGE } from '../data/synergies';
import type {
  AbilityDef, AbilityId, Enemy, EnemyDef, EnemyId, MapDef, SynergyDef, SynergyId, TargetMode, RouteReward, Unit, UnitDef, UnitId, UnitLevel, Vec, WaveModDef, WaveRoute,
} from './types';

export interface SpawnGroup {
  enemy: EnemyId;
  count: number;
  /** 같은 그룹 안에서 다음 적이 나오기까지 간격(초) */
  interval: number;
  /** 웨이브 시작 후 이 그룹이 시작되는 시점(초) */
  delay: number;
  /** 웨이브 선택의 지원군 */
  squad?: boolean;
}

export interface WaveDef {
  groups: SpawnGroup[];
  /** 이 웨이브 적들의 체력 배율 */
  hpMul: number;
}

export interface GameConfig {
  map: MapDef;
  enemies: Record<EnemyId, EnemyDef>;
  units: Record<UnitId, UnitDef>;
  abilities: Record<AbilityId, AbilityDef>;
  waves: WaveDef[];
  startHp: number;
  startMoney: number;
  /** 판매 시 투자금 환불 비율 */
  sellRate: number;
  /** 웨이브 사이 대기 시간(초). 끝나면 다음 웨이브가 자동으로 시작된다. */
  intermission: number;
  /** 대기 시간을 남기고 일찍 시작하면 남은 1초당 받는 돈 */
  earlyBonusPerSec: number;
  /** n번째 웨이브를 클리어하면 받는 보너스 */
  waveBonus: (wave: number) => number;
  /** 공격이 크리티컬로 터질 확률과 배율 */
  critChance: number;
  critMul: number;
  /** 난이도 배율 (적 체력, 적 속도, 처치 보상) */
  enemyHpMul: number;
  enemySpeedMul: number;
  rewardMul: number;
  seed?: number;
  /** 특수 웨이브 변칙 목록과 주기. 주기의 배수 웨이브 중 보스가 없는 웨이브에 무작위로 하나가 붙는다 */
  waveMods?: WaveModDef[];
  specialEvery?: number;
  /** 이 웨이브부터 변칙이 붙는다 (초반 웨이브는 제외) */
  specialFrom?: number;
  /** 보상 카드 목록. 비어 있으면 카드가 나오지 않는다 */
  cards?: CardDef[];
  /** 몇 웨이브마다 카드를 고르는지 */
  cardEvery?: number;
  /** 카드를 건너뛰면 받는 돈 */
  cardSkipMoney?: number;
  /** 한 번에 내미는 카드 장수 (기본 3) */
  cardChoices?: number;
  /** 카드 다시 뽑기 비용. 내민 카드마다 한 번만 된다. 없으면 다시 뽑을 수 없다 */
  cardRerollCost?: number;
  /** 이번 판에 들고 온 가전. 있으면 덱에 없는 가전 전용 카드는 나오지 않는다 */
  deck?: UnitId[];
  /** 가전별 숙련도 (영구 강화 레벨, 0~MASTERY.max) */
  mastery?: Partial<Record<UnitId, number>>;
  /** 콤보: window초 안에 이어서 처치하면 쌓인다. every마리마다 보너스 (money × 단계, 단계는 maxTier까지) */
  combo?: { window: number; every: number; money: number; maxTier: number };
  /** 완벽 방어(한 마리도 안 흘림)를 이어 가면 웨이브마다 perStreak × 연속 횟수 (max번까지 커진다) */
  perfect?: { perStreak: number; max: number };
  /** 직전에 상대를 고르는 웨이브들. 없으면 고르지 않는다 */
  routeWaves?: number[];
  /** 합동기 목록. 비어 있으면 옆에 놓아도 아무 일이 없다 */
  synergies?: SynergyDef[];
  /** 무한 모드: 정해진 웨이브가 끝나도 extraWave로 계속 만든다 */
  endless?: boolean;
  /** 정해진 웨이브 이후의 웨이브를 만드는 함수 (무한 모드용) */
  extraWave?: (n: number) => WaveDef;
}

/**
 * ready: 첫 웨이브 시작 전 (무제한 대기)
 * wave: 웨이브 진행 중
 * intermission: 웨이브 사이 카운트다운
 * over / won: 패배 / 승리
 */
export type Phase = 'ready' | 'wave' | 'intermission' | 'over' | 'won';

export type GameEvent =
  | { type: 'leak'; x: number; y: number; damage: number }
  | { type: 'shot'; unit: number; kind: UnitId; branch: string | null; from: Vec; to: Vec; color: number }
  | { type: 'blast'; x: number; y: number; r: number; color: number }
  | { type: 'pulse'; unit: number; x: number; y: number; r: number; color: number; branch: string | null }
  | { type: 'hit'; enemy: number; x: number; y: number; amount: number; crit: boolean }
  | { type: 'ability'; id: AbilityId; x: number; y: number; r: number }
  | { type: 'waveStart'; wave: number; boss: boolean; mod: WaveModDef | null }
  | { type: 'shieldHit'; enemy: number; x: number; y: number; left: number }
  | { type: 'heal'; x: number; y: number; r: number }
  /** 식스세븐이 6 또는 7을 골랐다 */
  | { type: 'weigh'; enemy: number; mode: 6 | 7; x: number; y: number }
  /** 한 판 처치 수가 67, 167, 267 …: 💰67 보너스 */
  | { type: 'sixtySeven'; x: number; y: number; kills: number }
  /** 「L을 가져가!」의 L 포즈: units는 약 오른 가전 uid */
  | { type: 'taunt'; enemy: number; x: number; y: number; r: number; units: number[] }
  | { type: 'bolt'; points: Vec[] }
  | { type: 'kill'; enemy: EnemyId; x: number; y: number; reward: number }
  | { type: 'income'; x: number; y: number; amount: number }
  /** bonus: 클리어 보너스, income: 세탁기 수입 합계 (개별 수입은 뒤따르는 income 이벤트) */
  | { type: 'waveCleared'; wave: number; bonus: number; income: number; perfect: number; perfectBonus: number }
  /** 콤보가 보너스 단계에 닿았다 (10, 20, 30 …) */
  | { type: 'combo'; count: number; reward: number; x: number; y: number }
  | { type: 'earlyBonus'; amount: number }
  | { type: 'gameOver' }
  | { type: 'cardOffer' }
  | { type: 'cardPicked'; id: string }
  | { type: 'routeOffer' }
  /** 고른 도전·위험 웨이브를 깨고 보상을 받았다. 부품은 화면 쪽에서 더한다 */
  | { type: 'routeReward'; reward: RouteReward }
  | { type: 'chain'; x: number; y: number; r: number }
  /** 새로 놓은 가전(a)이 옆 가전(b)과 합동기로 이어졌다 */
  | { type: 'synergy'; id: SynergyId; a: number; b: number; x: number; y: number }
  /** 합동기 효과가 터진 자리 (겉모습용) */
  | { type: 'synergyHit'; id: SynergyId; x: number; y: number; r: number }
  | { type: 'blocked'; x: number; y: number }
  | { type: 'victory' };

/** 유저 조작. 멀티플레이를 붙일 때는 이 명령을 서버로 보내면 된다. */
export type Command =
  | { type: 'place'; unit: UnitId; x: number; y: number }
  | { type: 'upgrade'; uid: number; branch?: 0 | 1 }
  | { type: 'sell'; uid: number }
  | { type: 'setTarget'; uid: number; mode: TargetMode }
  | { type: 'startWave' }
  | { type: 'continueEndless' }
  | { type: 'pickCard'; index: number }
  | { type: 'pickRoute'; index: number }
  | { type: 'skipCard' }
  | { type: 'rerollCards' }
  | { type: 'ability'; id: AbilityId; x?: number; y?: number };

export type PlaceError = 'money' | 'path' | 'overlap' | 'bounds' | 'limit';

export type CommandResult = { ok: true } | { ok: false; reason: PlaceError | 'maxLevel' | 'notFound' | 'phase' | 'cooldown' | 'branch' | 'used' };

/** 다음 업그레이드 선택지. 갈림길이면 두 개, 일반 업그레이드면 하나, 최대 레벨이면 없음 */
export interface UpgradeOption {
  branch: 0 | 1 | null;
  cost: number;
  /** 갈래 이후의 ★강화 */
  star?: boolean;
}

/**
 * ★강화: Lv4(갈래) 다음에도 돈을 넣어 계속 세진다. 후반에 가전을 끝없이 늘리지 않아도 되게 하고, 남는 돈의 쓸 곳을 만든다.
 * 별 하나당 공격력·지속 피해·수입 +25%(공격형), 버프·전체 감속·밀어내기·얼리기 같은 지원 효과 +10%(지원형). 비용은 갈래 비용 × 1.5^n.
 * 한도에 닿아 더 오르지 않는 가전은 거기서 강화가 멈춘다
 */
export const STAR = { max: 10, power: 0.25, support: 0.1, costMul: 1.5 };

/**
 * 가전 강화(숙련도): 판 밖에서 부품으로 올리는 가전별 영구 강화 (+1 ~ +10). ★강화와 같은 항목이 오른다.
 * 단계당 공격력·지속 피해·수입 +2%(공격형), 버프·감속 같은 지원 효과 +1%(지원형). 확률과 비용은 src/meta.ts
 */
export const MASTERY = { max: 10, power: 0.02, support: 0.01 };

/** 전자레인지 해동 폭탄이 남기는 불 장판 */
export interface Zone {
  x: number;
  y: number;
  r: number;
  dps: number;
  time: number;
  /** 장판을 남긴 가전 (피해 기록용) */
  by?: Unit;
}

interface DamageOpts {
  crit?: boolean;
  pierce?: boolean;
  silent?: boolean;
  dot?: boolean;
  /** 때린 가전 (피해·처치 기록) */
  by?: Unit;
}

/** 시뮬레이션 1스텝의 최대 길이. 배속이 높아도 결과가 크게 달라지지 않게 쪼개서 돌린다. */
const MAX_STEP = 1 / 60;
/** 밀려난 적이 다시 밀리지 않는 시간(초) */
const KNOCK_IMMUNE = 3;
/**
 * 감속 하한: 선풍기·에어컨 감속이 아무리 겹쳐도 원래 속도의 이만큼은 간다 (보스는 BOSS_SLOW_FLOOR).
 * 느린 적(기름때, 보스)이 감속 + 밀어내기에 갇혀 영원히 전진하지 못하는 것을 막는다
 */
const SLOW_FLOOR = 0.35;
const BOSS_SLOW_FLOOR = 0.5;
/** 연쇄 폭발 카드의 폭발 반경 */
const CHAIN_RADIUS = 70;
/** 멀티탭 번개가 튕길 수 있는 거리 */
const CHAIN_JUMP = 120;
/** 다리미로 깎을 수 있는 방어력 한도 */
const MAX_SHRED = 20;
/** 발화 카드: 크리티컬이 붙이는 화상의 지속 시간(초) */
const CRIT_BURN_TIME = 3;
/** 에어컨 전체 감속 한도 */
const MAX_GLOBAL_SLOW = 0.6;
/** 얼었다 풀린 적이 다시 얼지 않는 시간(초) */
const FREEZE_IMMUNE = 2.5;

/** 합동기로 이어진 가전 한 쌍 (uid) */
export interface SynergyLink {
  def: SynergyDef;
  a: Unit;
  b: Unit;
}

export class Game {
  readonly cfg: GameConfig;
  /** 맵의 길들. 첫 번째 길은 path로도 쓸 수 있다 */
  readonly paths: Path[];
  hp: number;
  money: number;
  /** 지금 진행 중이거나 마지막으로 시작한 웨이브 (1부터). 0이면 아직 시작 전. */
  wave = 0;
  phase: Phase = 'ready';
  /** intermission 남은 시간 */
  timer = 0;
  enemies: Enemy[] = [];
  units: Unit[] = [];
  events: GameEvent[] = [];
  /** 스킬별 남은 재사용 대기시간 */
  cooldowns: Record<AbilityId, number> = { plunger: 0, overload: 0 };
  /** 과부하 남은 시간 */
  overloadTime = 0;
  /** 무한 모드 여부. 20웨이브 승리 후 '계속 버티기'로 켤 수도 있다 */
  endless: boolean;
  zones: Zone[] = [];
  /** 지금 이어진 합동기 (화면의 연결선) */
  links: SynergyLink[] = [];
  /** 이번 판에 고른 카드 id (고른 순서대로, 겹친 카드는 여러 번 들어 있다) */
  cards: string[] = [];
  /** 고른 카드가 반영된 수치 */
  mods: Mods = baseMods();
  /** 지금 고르라고 내민 카드. 있는 동안 게임은 멈춘다 */
  offer: CardDef[] | null = null;
  /** 지금 고르라고 내민 다음 웨이브 선택지. 있는 동안 게임은 멈춘다 */
  routes: WaveRoute[] | null = null;
  /** 고른 웨이브 (그 웨이브를 깨면 null) */
  route: WaveRoute | null = null;
  /** 내민 카드의 최소 등급: 1이면 희귀 이상, 2면 전설 한 장 포함 (웨이브 선택 보상) */
  private offerGrade = 0;
  /** 지금 내민 카드를 이미 다시 뽑았는지 */
  rerolled = false;
  /** 보상 판매 카드: 가전을 팔아서 다음 설치가 할인되는 상태 */
  tradeInReady = false;
  /** 지금 진행 중인 웨이브에 걸린 변칙 (웨이브가 끝나면 null) */
  activeMod: WaveModDef | null = null;
  private seed: number;
  private modCache = new Map<number, WaveModDef | null>();
  /** 에어컨의 맵 전체 감속 배율 (1이면 없음) */
  globalSlow = 1;
  /** 에어컨(제습): 모든 적이 받는 피해 배율 */
  /** 이번 판 처치 수 (67 이스터에그) */
  kills = 0;
  globalVuln = 1;
  /** 지금 이어지는 콤보와 끊기기까지 남은 시간(초), 이번 판 최고 콤보 */
  combo = 0;
  comboTime = 0;
  bestCombo = 0;
  /** 연속 완벽 방어 횟수 */
  perfectStreak = 0;
  /** 가전 종류별로 준 피해 합계 (판 가전도 포함) */
  damageBy: Partial<Record<UnitId, number>> = {};
  private waveLeaked = false;
  private waveTotal = 0;
  private breakerUsed = false;
  private modVersion = 0;
  private statCache = new WeakMap<Unit, { key: number; stats: UnitLevel; useful?: boolean }>();
  private rng: () => number;

  private nextUid = 1;
  private nextLane = 0;
  private waveTime = 0;
  private spawnQueue: { t: number; id: EnemyId; squad?: boolean }[] = [];

  constructor(cfg: GameConfig) {
    this.cfg = cfg;
    this.paths = cfg.map.paths.map((p) => new Path(p));
    this.hp = cfg.startHp;
    this.money = cfg.startMoney;
    this.seed = cfg.seed ?? Date.now();
    this.rng = makeRng(this.seed);
    this.endless = !!cfg.endless && !!cfg.extraWave;
  }

  /** 정해진 웨이브 수 (무한 모드에서도 20) */
  get totalWaves(): number {
    return this.cfg.waves.length;
  }

  /** n번째 웨이브 정의. 무한 모드면 정해진 웨이브 이후도 만든다 */
  waveDef(n: number): WaveDef | undefined {
    if (n < 1) return undefined;
    if (n <= this.cfg.waves.length) return this.cfg.waves[n - 1];
    return this.endless ? this.cfg.extraWave?.(n) : undefined;
  }

  apply(cmd: Command): CommandResult {
    switch (cmd.type) {
      case 'place':
        return this.place(cmd.unit, cmd.x, cmd.y);
      case 'upgrade':
        return this.upgrade(cmd.uid, cmd.branch);
      case 'sell':
        return this.sell(cmd.uid);
      case 'setTarget': {
        const u = this.findUnit(cmd.uid);
        if (!u) return { ok: false, reason: 'notFound' };
        u.target = cmd.mode;
        return { ok: true };
      }
      case 'startWave':
        return this.startWave() ? { ok: true } : { ok: false, reason: 'phase' };
      case 'continueEndless':
        if (this.phase !== 'won' || !this.cfg.extraWave) return { ok: false, reason: 'phase' };
        this.endless = true;
        this.phase = 'intermission';
        this.timer = this.cfg.intermission;
        return { ok: true };
      case 'ability':
        return this.useAbility(cmd.id, cmd.x ?? 0, cmd.y ?? 0);
      case 'pickCard':
        return this.pickCard(cmd.index);
      case 'pickRoute': {
        const route = this.routes?.[cmd.index];
        if (!route) return { ok: false, reason: 'phase' };
        this.route = route;
        this.routes = null;
        return { ok: true };
      }
      case 'skipCard':
        if (!this.offer) return { ok: false, reason: 'phase' };
        this.money += this.cfg.cardSkipMoney ?? 0;
        this.offer = null;
        return { ok: true };
      case 'rerollCards':
        return this.rerollCards();
    }
  }

  findUnit(uid: number): Unit | undefined {
    return this.units.find((u) => u.uid === uid);
  }

  /** 설치 가능 여부 (돈 제외한 위치 검사도 포함) */
  canPlace(id: UnitId, x: number, y: number): PlaceError | null {
    const def = this.cfg.units[id];
    const { area, pathHalfWidth } = this.cfg.map;
    const r = def.radius;
    if (x < area.x + r || x > area.x + area.w - r || y < area.y + r || y > area.y + area.h - r) return 'bounds';
    if (this.distanceToPath({ x, y }) < pathHalfWidth + r) return 'path';
    if (this.cfg.map.blocked?.some((b) => circleHitsRect(x, y, r, b))) return 'bounds';
    if (this.units.some((u) => dist(u, { x, y }) < u.def.radius + r)) return 'overlap';
    if (this.units.filter((u) => u.def.id === id).length >= this.maxCount(id)) return 'limit';
    if (this.money < this.placeCost(id)) return 'money';
    return null;
  }

  /** 설치 비용 (카드 할인 반영) */
  placeCost(id: UnitId): number {
    const tradeIn = this.tradeInReady ? 1 - this.mods.tradeIn : 1;
    return Math.round(this.cfg.units[id].levels[0].cost * this.mods.placeCost * tradeIn);
  }

  /** 설치할 수 있는 최대 대수 (제한이 없으면 Infinity) */
  maxCount(id: UnitId): number {
    const max = this.cfg.units[id].maxCount;
    if (max === undefined) return Infinity;
    return max + (id === 'washer' ? this.mods.washerMax : 0);
  }

  /** 유닛의 현재 스탯. 갈림길을 골랐으면 그 갈래 스탯이고, 카드 효과가 반영돼 있다 */
  stats(u: Unit): UnitLevel {
    const key = this.modVersion * 10000 + u.stars * 100 + u.level * 10 + (u.branch ?? 9);
    const hit = this.statCache.get(u);
    if (hit && hit.key === key) return hit.stats;
    const stats = this.levelStats(u.def.id, u.level, u.branch, u.stars);
    this.statCache.set(u, { key, stats });
    return stats;
  }

  /** 가전 id의 레벨(0부터)·갈래 스탯에 카드 효과를 반영한 값. 설치 전이나 업그레이드 미리보기에도 쓴다 */
  levelStats(id: UnitId, level: number, branch: 0 | 1 | null = null, stars = 0): UnitLevel {
    const def = this.cfg.units[id];
    const base = branch !== null && def.branches ? def.branches[branch] : def.levels[level];
    const m = this.mods;
    const stats: UnitLevel = {
      ...base,
      damage: base.damage * m.damage[id] * m.allDamage,
      range: base.range * m.allRange * (id === 'fan' ? m.fanRange : 1) * (this.activeMod?.rangeMul ?? 1),
      cooldown: id === 'vacuum' ? base.cooldown / m.vacuumSpeed : base.cooldown,
    };
    if (base.splash) stats.splash = base.splash * m.splash;
    if (base.buff) stats.buff = base.buff + m.wifiBuff;
    if (base.dmgBuff) stats.dmgBuff = base.dmgBuff + m.batteryBuff;
    if (base.globalSlow) stats.globalSlow = Math.min(MAX_GLOBAL_SLOW, base.globalSlow + m.airconSlow);
    // ★강화(판 안)와 숙련도(판 밖)는 같은 항목을 올리고 서로 곱해진다
    const mastery = Math.min(MASTERY.max, Math.max(0, this.cfg.mastery?.[id] ?? 0));
    if (stars > 0 || mastery > 0) {
      const k = (1 + STAR.power * stars) * (1 + MASTERY.power * mastery);
      const sk = (1 + STAR.support * stars) * (1 + MASTERY.support * mastery);
      stats.damage *= k;
      if (stats.dot) stats.dot = { ...stats.dot, dps: stats.dot.dps * k };
      if (stats.burn) stats.burn = { ...stats.burn, dps: stats.burn.dps * k };
      if (stats.income) stats.income = Math.round(stats.income * k);
      if (stats.interest) stats.interest = { ...stats.interest, max: Math.round(stats.interest.max * k) };
      if (stats.buff) stats.buff *= sk;
      if (stats.dmgBuff) stats.dmgBuff *= sk;
      if (stats.globalSlow) stats.globalSlow = Math.min(MAX_GLOBAL_SLOW, stats.globalSlow * sk);
      if (stats.globalVuln) stats.globalVuln *= sk;
      if (stats.hackVuln) stats.hackVuln = 1 + (stats.hackVuln - 1) * sk;
      // 선풍기: 바람 피해는 작아서, 감속 지속·밀어내기·얼리기가 함께 세진다 (감속 세기는 하한이 있어 그대로)
      if (stats.slowDuration) stats.slowDuration *= sk;
      if (stats.knockback) stats.knockback *= sk;
      if (stats.freeze) stats.freeze *= sk;
      if (stats.frozenVuln) stats.frozenVuln = 1 + (stats.frozenVuln - 1) * sk;
      // 동전 분수: 주변 처치 보상 보너스
      if (stats.bounty) stats.bounty = { ...stats.bounty, mul: 1 + (stats.bounty.mul - 1) * sk };
    }
    return stats;
  }

  /**
   * 한 적에게 주는 초당 피해(방어력 0 기준, 크리티컬은 평균, 화상 포함).
   * u를 주면 지금 받고 있는 와이파이(공격 속도)·보조배터리(공격력) 버프도 반영한다. 과부하처럼 잠깐인 효과는 빼고.
   * max: 그릴처럼 계속 지지면 오르는 가전의 최대치
   */
  dps(id: UnitId, lv: UnitLevel, u?: Unit): { dps: number; max: number } {
    const def = this.cfg.units[id];
    if (def.kind === 'buff' || def.kind === 'income' || def.kind === 'aura') return { dps: 0, max: 0 };
    const m = this.mods;
    const speed = u?.buffMul ?? 1;
    // 선풍기 바람은 크리티컬과 공격력 버프를 받지 않는다
    const pulse = def.kind === 'slow';
    const dmgMul = pulse ? 1 : (u?.dmgMul ?? 1);
    const critChance = pulse ? 0 : this.critChance(id, u);
    const crit = 1 + critChance * (this.cfg.critMul + m.critDamage - 1);
    const hit = (lv.damage * crit * dmgMul * speed) / lv.cooldown;
    const burn = lv.dot ? lv.dot.dps * m.damage[id] * m.allDamage * dmgMul : 0;
    return { dps: hit + burn, max: hit * (lv.ramp?.max ?? 1) + burn };
  }

  /** 크리티컬 확률: 카드와 스마트 토스트 합동기 반영 */
  private critChance(id: UnitId, u?: Unit): number {
    const smart = id === 'toaster' && u?.synergies.includes('smart') ? SYN.smart.crit : 0;
    return Math.min(1, (this.cfg.critChance + this.mods.critChance + smart) * this.mods.critChanceMul);
  }

  /** 스킬의 현재 수치 (카드 효과 반영) */
  abilityStats(id: AbilityId): AbilityDef {
    const d = this.cfg.abilities[id];
    const m = this.mods;
    return {
      ...d,
      cooldown: d.cooldown * (id === 'plunger' ? m.plungerCooldown : m.overloadCooldown),
      radius: d.radius === undefined ? undefined : d.radius * m.plungerRadius,
      duration: d.duration === undefined ? undefined : d.duration + m.overloadDuration,
    };
  }

  /** 카드 id별로 이번 판에 고른 횟수 */
  cardCount(id: string): number {
    return this.cards.filter((c) => c === id).length;
  }

  private pickCard(index: number): CommandResult {
    const card = this.offer?.[index];
    if (!card) return { ok: false, reason: 'phase' };
    this.cards.push(card.id);
    this.money += card.money ?? 0;
    this.hp += card.hp ?? 0;
    // 수치는 고른 카드를 처음부터 다시 적용해서 만든다
    const all = this.cfg.cards ?? [];
    this.mods = baseMods();
    for (const id of this.cards) all.find((c) => c.id === id)?.apply?.(this.mods);
    this.modVersion++;
    this.offer = null;
    this.events.push({ type: 'cardPicked', id: card.id });
    return { ok: true };
  }

  /** 지금 내민 카드를 돈을 내고 다시 뽑는다 (내민 카드마다 한 번). 방금 본 카드는 다시 나오지 않는다 */
  private rerollCards(): CommandResult {
    const cost = this.cfg.cardRerollCost;
    if (!this.offer || cost === undefined) return { ok: false, reason: 'phase' };
    if (this.rerolled) return { ok: false, reason: 'used' };
    if (this.money < cost) return { ok: false, reason: 'money' };
    const fresh = this.drawCards(this.offer, this.offerGrade);
    if (!fresh.length) return { ok: false, reason: 'used' };
    this.money -= cost;
    this.offer = fresh;
    this.rerolled = true;
    this.events.push({ type: 'cardOffer' });
    return { ok: true };
  }

  /** 카드를 뽑는다 (기본 3장). 뒤 웨이브일수록 희귀·전설이 잘 나온다. exclude: 다시 뽑을 때 빼는 카드, grade: offerGrade */
  private drawCards(exclude: CardDef[] = [], grade = 0): CardDef[] {
    const deck = this.cfg.deck;
    const pool = (this.cfg.cards ?? []).filter(
      (c) => this.cardCount(c.id) < c.max && (c.hp === undefined || c.hp >= 0 || this.hp > -c.hp)
        && (!deck || !c.needs || c.needs.some((u) => deck.includes(u))) && !exclude.includes(c),
    );
    const choices = this.cfg.cardChoices ?? 3;
    const weight: Record<CardRarity, number> = { common: 60, rare: 30 + this.wave, legend: 10 + this.wave * 0.5 };
    const out: CardDef[] = [];
    while (out.length < choices && pool.length) {
      const left = (['common', 'rare', 'legend'] as CardRarity[]).filter((r) => pool.some((c) => c.rarity === r));
      // 등급을 보장하되, 그 등급이 다 떨어졌으면 남은 것에서 뽑는다
      const good = left.filter((r) => grade === 0 || (grade >= 2 && !out.length ? r === 'legend' : r !== 'common'));
      const rarities = good.length ? good : left;
      let roll = this.rng() * rarities.reduce((a, r) => a + weight[r], 0);
      let rarity = rarities[rarities.length - 1];
      for (const r of rarities) {
        roll -= weight[r];
        if (roll < 0) {
          rarity = r;
          break;
        }
      }
      const options = pool.filter((c) => c.rarity === rarity);
      const card = options[Math.floor(this.rng() * options.length)];
      out.push(card);
      pool.splice(pool.indexOf(card), 1);
    }
    return out;
  }

  get path(): Path {
    return this.paths[0];
  }

  /** 가장 가까운 길까지의 거리 */
  distanceToPath(p: Vec): number {
    return Math.min(...this.paths.map((path) => path.distanceTo(p)));
  }

  upgradeOptions(u: Unit): UpgradeOption[] {
    const next = u.def.levels[u.level + 1];
    const m = this.mods;
    if (next) return [{ branch: null, cost: Math.round(next.cost * m.upgradeCost) }];
    if (u.branch === null && u.def.branches) {
      return u.def.branches.map((b, i) => ({ branch: i as 0 | 1, cost: Math.round(b.cost * m.upgradeCost * m.branchCost) }));
    }
    if (u.branch !== null && u.stars < STAR.max && this.starUseful(u)) return [{ branch: null, cost: this.starCost(u), star: true }];
    return [];
  }

  /** ★을 하나 더 올리면 수치가 달라지는지. 한도에 닿아 더 오르지 않으면(급냉 에어컨의 전체 감속 등) 강화를 막는다 */
  private starUseful(u: Unit): boolean {
    // 정보 창과 '모두' 버튼이 매 프레임 부르므로, 스탯 캐시와 같은 키로 결과를 기억한다
    this.stats(u);
    const entry = this.statCache.get(u)!;
    if (entry.useful === undefined) {
      entry.useful = JSON.stringify(entry.stats) !== JSON.stringify(this.levelStats(u.def.id, u.level, u.branch, u.stars + 1));
    }
    return entry.useful;
  }

  /** 다음 ★강화 비용 (10 단위로 반올림) */
  starCost(u: Unit): number {
    const base = u.def.branches![u.branch!].cost * Math.pow(STAR.costMul, u.stars + 1) * this.mods.upgradeCost;
    return Math.round(base / 10) * 10;
  }

  sellValue(u: Unit): number {
    return Math.floor(u.invested * (u.def.refund ?? Math.max(this.cfg.sellRate, this.mods.sellRate)));
  }

  private place(id: UnitId, x: number, y: number): CommandResult {
    const err = this.canPlace(id, x, y);
    if (err) return { ok: false, reason: err };
    const def = this.cfg.units[id];
    const cost = this.placeCost(id);
    this.money -= cost;
    this.tradeInReady = false;
    this.units.push({
      uid: this.nextUid++, def, level: 0, branch: null, stars: 0, x, y, cooldown: 0, target: 'first', invested: cost, buffMul: 1, tauntTime: 0, tauntSlow: 0,
      rampTarget: 0, rampMul: 1, dmgMul: 1, synergies: [], shots: 0, dealt: 0, kills: 0,
    });
    this.linkUnits();
    const uid = this.units[this.units.length - 1].uid;
    for (const l of this.links) if (l.b.uid === uid) this.events.push({ type: 'synergy', id: l.def.id, a: l.b.uid, b: l.a.uid, x: (l.a.x + l.b.x) / 2, y: (l.a.y + l.b.y) / 2 });
    return { ok: true };
  }

  private upgrade(uid: number, branch?: 0 | 1): CommandResult {
    const u = this.findUnit(uid);
    if (!u) return { ok: false, reason: 'notFound' };
    const opts = this.upgradeOptions(u);
    if (!opts.length) return { ok: false, reason: 'maxLevel' };
    const opt = opts.length === 1 ? opts[0] : opts.find((o) => o.branch === branch);
    if (!opt) return { ok: false, reason: 'branch' };
    if (this.money < opt.cost) return { ok: false, reason: 'money' };
    this.money -= opt.cost;
    u.invested += opt.cost;
    if (opt.star) {
      u.stars++;
      return { ok: true };
    }
    u.level++;
    if (opt.branch !== null) {
      u.branch = opt.branch;
      const t = u.def.branches![opt.branch].defaultTarget;
      if (t) u.target = t;
    }
    return { ok: true };
  }

  private sell(uid: number): CommandResult {
    const u = this.findUnit(uid);
    if (!u) return { ok: false, reason: 'notFound' };
    this.money += this.sellValue(u);
    if (this.mods.tradeIn > 0) this.tradeInReady = true;
    this.units = this.units.filter((x) => x !== u);
    this.linkUnits();
    return { ok: true };
  }

  /** (x, y)에 id를 놓으면 이어질 합동기와 그 짝 (설치 미리보기용) */
  synergiesAt(id: UnitId, x: number, y: number): { def: SynergyDef; unit: Unit }[] {
    const list = this.cfg.synergies ?? [];
    return this.units.flatMap((unit) => {
      const def = dist(unit, { x, y }) <= SYNERGY_RANGE ? synergyOf(list, id, unit.def.id) : undefined;
      return def ? [{ def, unit }] : [];
    });
  }

  /** 옆 칸끼리 합동기를 잇는다. 가전을 놓거나 팔 때만 부른다. 나중에 놓은 가전이 항상 b */
  private linkUnits(): void {
    this.links = [];
    const list = this.cfg.synergies ?? [];
    for (const u of this.units) u.synergies = [];
    if (!list.length) return;
    this.units.forEach((b, i) => {
      for (const a of this.units.slice(0, i)) {
        if (dist(a, b) > SYNERGY_RANGE) continue;
        const def = synergyOf(list, a.def.id, b.def.id);
        if (!def) continue;
        this.links.push({ def, a, b });
        for (const u of [a, b]) if (!u.synergies.includes(def.id)) u.synergies.push(def.id);
      }
    });
  }

  /** 합동기로 적을 잠깐 멈춘다 (보스는 짧게, 풀린 뒤 한동안은 다시 안 멈춘다) */
  private synStun(e: Enemy, sec: number): void {
    if (e.synImmune > 0 || e.hp <= 0) return;
    const t = sec * (e.def.boss ? 0.3 : 1);
    e.stunTime = Math.max(e.stunTime, t);
    e.synImmune = t + SYN.immune;
  }

  /** 이번 웨이브에서 처리한 비율 (0~1). 웨이브 중이 아니면 0 */
  get waveProgress(): number {
    if (this.phase !== 'wave' || !this.waveTotal) return 0;
    // 보스가 불러낸 적까지 세면 뒤로 가기도 하므로 0~1로 자른다
    return Math.min(1, Math.max(0, 1 - (this.spawnQueue.length + this.enemies.length) / this.waveTotal));
  }

  get finished(): boolean {
    return this.phase === 'over' || this.phase === 'won';
  }

  /** 지금 다음 웨이브를 부르면 받는 조기 호출 보너스 */
  get earlyBonus(): number {
    return this.phase === 'intermission' ? Math.floor(this.timer * this.cfg.earlyBonusPerSec) : 0;
  }

  /**
   * n번째 웨이브의 변칙. 판(시드)마다 다르지만 한 판 안에서는 언제 물어도 같다.
   * 웨이브 번호별로 따로 굴려서, 미리보기를 먼저 보든 나중에 보든 결과가 같다.
   */
  waveMod(n: number): WaveModDef | null {
    if (this.route?.wave === n && this.route.tier > 0) return this.route.mod;
    const mods = this.cfg.waveMods ?? [];
    const every = this.cfg.specialEvery ?? 0;
    if (!mods.length || every <= 0 || n % every !== 0 || n < (this.cfg.specialFrom ?? 0)) return null;
    if (!this.modCache.has(n)) {
      const def = this.waveDef(n);
      const boss = !def || def.groups.some((g) => this.cfg.enemies[g.enemy].boss);
      this.modCache.set(n, boss ? null : mods[Math.floor(makeRng(this.seed * 7919 + n)() * mods.length)]);
    }
    return this.modCache.get(n) ?? null;
  }

  /** n번째 웨이브를 깨면 받는 클리어 보너스 (카드 효과 포함) */
  clearBonus(n: number): number {
    return Math.round(this.cfg.waveBonus(n) * this.mods.waveBonus);
  }

  /** 가전 하나가 웨이브 끝에 버는 돈. 이자는 그 시점 보유금(money) 기준 */
  private unitIncome(u: Unit, money: number): number {
    const lv = this.stats(u);
    let income = lv.income ?? 0;
    if (lv.interest) income += Math.min(lv.interest.max, Math.floor(money * lv.interest.rate));
    return income;
  }

  /**
   * 다음에 깰 웨이브의 코인 보상 미리보기 (진행 중이면 지금 웨이브, 아니면 다음 웨이브).
   * 세탁기 이자는 지금 보유금 + 클리어 보너스 기준 추정치라 웨이브 중 처치 보상에 따라 달라질 수 있다.
   */
  clearRewardPreview(): { wave: number; bonus: number; income: number } | null {
    const wave = this.phase === 'wave' ? this.wave : this.wave + 1;
    if (this.finished || !this.waveDef(wave)) return null;
    const bonus = this.clearBonus(wave);
    let money = this.money + bonus;
    let income = 0;
    for (const u of this.units) {
      const v = this.unitIncome(u, money);
      money += v;
      income += v;
    }
    return { wave, bonus, income };
  }

  /** n번째 웨이브에 나오는 적 종류별 마릿수 (미리보기용) */
  wavePreview(n: number, route = this.route): { id: EnemyId; count: number }[] {
    const counts = new Map<EnemyId, number>();
    const mod = route?.wave === n && route.tier > 0 ? route.mod : this.waveMod(n);
    for (const g of this.waveGroups(n, route)) counts.set(g.enemy, (counts.get(g.enemy) ?? 0) + this.groupCount(g, mod));
    return [...counts].map(([id, count]) => ({ id, count }));
  }

  /** n번째 웨이브의 적 그룹. 고른 선택지에 지원군이 있으면 뒤에 붙인다 */
  private waveGroups(n: number, route = this.route): SpawnGroup[] {
    const groups = this.waveDef(n)?.groups ?? [];
    const s = route?.wave === n ? route.squad : null;
    return s ? [...groups, { enemy: s.enemy, count: s.count, interval: Math.min(1.5, 9 / s.count), delay: 3, squad: true }] : groups;
  }

  /** n번째 웨이브의 선택지 3개 (평범, 도전, 위험). 판(시드)과 웨이브가 같으면 늘 같고, 카드·크리티컬 난수에는 영향을 주지 않는다 */
  makeRoutes(n: number): WaveRoute[] {
    const rng = makeRng(this.seed * 6007 + n * 131);
    /** 목록에서 하나를 뽑아 뺀다: 도전과 위험이 겹치지 않게 */
    const take = <T>(list: T[]): T | undefined => list.splice(Math.floor(rng() * list.length), 1)[0];
    const hp = (id: EnemyId): number => {
      const d = this.cfg.enemies[id];
      return d.hp + (d.splitInto ? d.splitInto.count * hp(d.splitInto.id) : 0);
    };
    const total = this.waveGroups(n, null).reduce((a, g) => a + hp(g.enemy) * g.count, 0);
    const met = (id: EnemyId) => this.cfg.waves.slice(0, n).some((w) => w.groups.some((g) => g.enemy === id));
    const mods = (this.cfg.waveMods ?? []).filter((m) => ROUTE_MODS.includes(m.id));
    const squads = ROUTE_SQUADS.filter(([id]) => met(id));
    const squad = (tier: 1 | 2) => {
      const s = take(squads);
      return s ? { enemy: s[0], count: Math.min(s[1], Math.max(2, Math.round((total * SQUAD_SHARE[tier]) / hp(s[0])))) } : null;
    };
    const kinds = (Object.keys(ROUTE_REWARDS) as RouteReward['kind'][]).filter((k) => k !== 'card' || this.cfg.cards?.length);
    const make = (tier: 1 | 2): WaveRoute => {
      const withMod = tier === 2 || rng() < 0.5;
      const kind = take(kinds)!;
      return {
        wave: n, tier,
        mod: withMod ? (take(mods) ?? null) : null,
        squad: tier === 2 || !withMod ? squad(tier) : null,
        reward: { kind, amount: ROUTE_REWARDS[kind](tier, n, this.cfg.startHp) },
      };
    };
    return [{ wave: n, tier: 0, mod: null, squad: null, reward: null }, make(1), make(2)];
  }

  /** 카드나 다음 웨이브를 고르는 중인지 (게임이 멈춘다) */
  get choosing(): boolean {
    return !!this.offer || !!this.routes;
  }

  /** 변칙(러시)이 반영된 그룹 마릿수. 보스는 늘지 않는다 */
  private groupCount(g: SpawnGroup, mod: WaveModDef | null): number {
    if (!mod?.countMul || this.cfg.enemies[g.enemy].boss) return g.count;
    return Math.round(g.count * mod.countMul);
  }

  private useAbility(id: AbilityId, x: number, y: number): CommandResult {
    if (this.finished || this.phase === 'ready' || this.choosing) return { ok: false, reason: 'phase' };
    if (this.cooldowns[id] > 0) return { ok: false, reason: 'cooldown' };
    const def = this.abilityStats(id);
    this.cooldowns[id] = def.cooldown;
    if (def.radius) {
      const dmg = ((def.damage ?? 0) + (def.damagePerWave ?? 0) * this.wave) * this.mods.plungerDamage;
      for (const e of this.enemies) {
        if (dist(e, { x, y }) > def.radius + e.def.radius) continue;
        // 보스는 기절 시간이 짧다
        e.stunTime = Math.max(e.stunTime, (def.stun ?? 0) * (e.def.boss ? 0.3 : 1));
        this.damage(e, dmg);
      }
      this.removeDead();
      this.events.push({ type: 'ability', id, x, y, r: def.radius });
    } else {
      this.overloadTime = def.duration ?? 0;
      this.events.push({ type: 'ability', id, x: 0, y: 0, r: 0 });
    }
    return { ok: true };
  }

  private startWave(): boolean {
    if ((this.phase !== 'ready' && this.phase !== 'intermission') || this.choosing || !this.waveDef(this.wave + 1)) return false;
    this.breakerUsed = false;
    const bonus = this.earlyBonus;
    if (bonus > 0) {
      this.money += bonus;
      this.events.push({ type: 'earlyBonus', amount: bonus });
    }
    this.wave++;
    this.phase = 'wave';
    this.waveTime = 0;
    const def = this.waveDef(this.wave)!;
    this.activeMod = this.waveMod(this.wave);
    this.modVersion++; // 안개(사거리) 변칙이 스탯 캐시에 반영되도록
    this.events.push({
      type: 'waveStart', wave: this.wave, boss: def.groups.some((g) => this.cfg.enemies[g.enemy].boss), mod: this.activeMod,
    });
    this.spawnQueue = [];
    for (const g of this.waveGroups(this.wave)) {
      // 마릿수가 늘어도 그룹이 나오는 데 걸리는 시간은 같게 간격을 줄인다
      const count = this.groupCount(g, this.activeMod);
      const interval = (g.interval * g.count) / count;
      for (let i = 0; i < count; i++) this.spawnQueue.push({ t: g.delay + i * interval, id: g.enemy, squad: g.squad });
    }
    this.spawnQueue.sort((a, b) => a.t - b.t);
    this.waveTotal = this.spawnQueue.length;
    this.waveLeaked = false;
    return true;
  }

  update(dt: number): void {
    // 카드를 고르는 동안에는 게임이 멈춘다
    while (dt > 0 && !this.finished && !this.choosing) {
      const step = Math.min(dt, MAX_STEP);
      this.step(step);
      dt -= step;
    }
  }

  /** 렌더러가 매 프레임 가져가는 이벤트 */
  drainEvents(): GameEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  /** lane을 안 주면 길을 번갈아 고른다 */
  spawnEnemy(id: EnemyId, dist = 0, lane?: number): Enemy {
    const def = this.cfg.enemies[id];
    if (lane === undefined) lane = this.nextLane++ % this.paths.length;
    const hpMul = this.waveDef(this.wave)?.hpMul ?? 1;
    const hp = Math.round(def.hp * hpMul * this.cfg.enemyHpMul * (this.cfg.map.enemyHpMul ?? 1) * (this.activeMod?.hpMul ?? 1));
    const path = this.paths[lane];
    const p = path.pointAt(dist);
    const e: Enemy = {
      uid: this.nextUid++, def, hp, maxHp: hp, dist, lane, left: path.length - dist, x: p.x, y: p.y,
      slowMul: 1, slowTime: 0, stunTime: 0, frozenVuln: 1, hackMul: 1, knockImmune: 0, knocks: 0, freezeImmune: 0, summonTimer: def.summon?.interval ?? 0,
      shield: def.shield ?? 0, hidden: false, phaseTimer: def.phase?.every ?? 0, healTimer: def.heal?.interval ?? 0, healCd: 0, tauntTimer: def.taunt?.every ?? 0, weighMode: 0, weighTimer: def.weigh ? def.weigh.every * 0.5 : 0,
      burnDps: 0, burnTime: 0, squad: false, wetTime: 0, synImmune: 0, shred: 0, burnBy: null, lastHit: null,
    };
    this.enemies.push(e);
    return e;
  }

  private step(dt: number): void {
    // 무선 충전 합동기: 스킬 대기시간이 빨리 흐른다
    const rate = this.links.some((l) => l.def.id === 'wireless') ? SYN.wireless.rate : 1;
    for (const k of Object.keys(this.cooldowns) as AbilityId[]) this.cooldowns[k] = Math.max(0, this.cooldowns[k] - dt * rate);
    this.overloadTime = Math.max(0, this.overloadTime - dt);
    if (this.phase === 'intermission') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.timer = 0;
        this.startWave();
      }
    }
    if (this.comboTime > 0) {
      this.comboTime -= dt;
      if (this.comboTime <= 0) this.combo = 0;
    }
    if (this.phase === 'wave') {
      this.waveTime += dt;
      while (this.spawnQueue.length && this.spawnQueue[0].t <= this.waveTime) {
        const s = this.spawnQueue.shift()!;
        this.spawnEnemy(s.id).squad = !!s.squad;
      }
    }
    this.summon(dt);
    this.moveEnemies(dt);
    this.burnZones(dt);
    this.unitsAct(dt);
    if (this.phase === 'wave' && this.spawnQueue.length === 0 && this.enemies.length === 0) this.clearWave();
  }

  private clearWave(): void {
    this.activeMod = null;
    this.modVersion++;
    const bonus = this.clearBonus(this.wave);
    // 완벽 방어: 한 마리도 안 흘렸으면 연속 횟수만큼 보너스
    this.perfectStreak = this.waveLeaked ? 0 : this.perfectStreak + 1;
    const pf = this.cfg.perfect;
    const perfectBonus = pf ? pf.perStreak * Math.min(pf.max, this.perfectStreak) : 0;
    this.money += bonus + perfectBonus;
    const incomes: GameEvent[] = [];
    let total = 0;
    for (const u of this.units) {
      const income = this.unitIncome(u, this.money);
      if (!income) continue;
      this.money += income;
      total += income;
      incomes.push({ type: 'income', x: u.x, y: u.y, amount: income });
    }
    this.events.push({ type: 'waveCleared', wave: this.wave, bonus, income: total, perfect: this.perfectStreak, perfectBonus }, ...incomes);
    // 고른 도전·위험 웨이브의 보상
    const won = this.route?.wave === this.wave ? this.route.reward : null;
    this.route = null;
    if (won) {
      if (won.kind === 'money') this.money += won.amount;
      if (won.kind === 'hp') this.hp += won.amount;
      this.events.push({ type: 'routeReward', reward: won });
    }
    if (!this.waveDef(this.wave + 1)) {
      this.phase = 'won';
      this.events.push({ type: 'victory' });
    } else {
      this.phase = 'intermission';
      this.timer = this.cfg.intermission;
      const every = this.cfg.cardEvery ?? 0;
      this.offerGrade = won?.kind === 'card' ? won.amount : 0;
      if (this.offerGrade > 0 || (every > 0 && this.wave % every === 0)) {
        const offer = this.drawCards([], this.offerGrade);
        if (offer.length) {
          this.offer = offer;
          this.rerolled = false;
          this.events.push({ type: 'cardOffer' });
        }
      }
      // 카드와 겹치면 카드만 (기본 설정에서는 겹치지 않는다)
      if (!this.offer && this.cfg.routeWaves?.includes(this.wave + 1)) {
        this.routes = this.makeRoutes(this.wave + 1);
        this.events.push({ type: 'routeOffer' });
      }
    }
  }

  private summon(dt: number): void {
    for (const e of [...this.enemies]) {
      // 유령: 보였다 안 보였다 한다
      const ph = e.def.phase;
      if (ph) {
        e.phaseTimer -= dt;
        if (e.phaseTimer <= 0) {
          e.hidden = !e.hidden;
          e.phaseTimer = e.hidden ? ph.duration : ph.every;
        }
      }
      // 치유사: 주변 적을 회복시킨다 (자기 자신과 보스는 제외)
      if (e.healCd > 0) e.healCd -= dt;
      // 식스세븐: 6.7초마다 6 또는 7을 고른다 (처음 고르는 건 반 주기 뒤)
      const wg = e.def.weigh;
      if (wg) {
        e.weighTimer -= dt;
        if (e.weighTimer <= 0) {
          e.weighTimer = wg.every;
          e.weighMode = this.rng() < 0.5 ? 6 : 7;
          this.events.push({ type: 'weigh', enemy: e.uid, mode: e.weighMode, x: e.x, y: e.y });
        }
      }
      // 「L을 가져가!」: L 포즈로 주변 가전을 약 올린다
      const tt = e.def.taunt;
      if (tt) {
        e.tauntTimer -= dt;
        if (e.tauntTimer <= 0) {
          e.tauntTimer = tt.every;
          const hit = this.units.filter((u) => dist(u, e) <= tt.radius + u.def.radius && u.def.kind !== 'income' && u.def.kind !== 'aura');
          for (const u of hit) {
            u.tauntTime = Math.max(u.tauntTime, tt.duration);
            u.tauntSlow = tt.slow;
          }
          this.events.push({ type: 'taunt', enemy: e.uid, x: e.x, y: e.y, r: tt.radius, units: hit.map((u) => u.uid) });
        }
      }
      const h = e.def.heal;
      if (h) {
        e.healTimer -= dt;
        if (e.healTimer <= 0) {
          e.healTimer = h.interval;
          let healed = false;
          for (const o of this.enemies) {
            // 보스와 다른 치유사는 고치지 않고, 방금 회복받은 적은 건너뛴다 (치유사가 여럿이어도 회복은 한 번)
            if (o === e || o.def.boss || o.def.heal || o.healCd > 0 || o.hp >= o.maxHp || dist(o, e) > h.radius) continue;
            o.hp = Math.min(o.maxHp, o.hp + o.maxHp * h.pct);
            o.healCd = h.interval * 0.95;
            healed = true;
          }
          if (healed) this.events.push({ type: 'heal', x: e.x, y: e.y, r: h.radius });
        }
      }
      const s = e.def.summon;
      if (!s) continue;
      e.summonTimer -= dt;
      if (e.summonTimer <= 0) {
        e.summonTimer = s.interval;
        for (let i = 0; i < s.count; i++) this.spawnEnemy(s.id, Math.max(0, e.dist - 20 - i * 18), e.lane);
      }
    }
  }

  private burnZones(dt: number): void {
    if (!this.zones.length) return;
    const opts: DamageOpts = { silent: true, dot: true };
    for (const z of this.zones) {
      opts.by = z.by;
      z.time -= dt;
      // 장판 수 × 적 수만큼 돌아서 후반에 무겁다: 제곱 거리로 비교하고 옵션 객체를 재사용한다
      const amount = z.dps * dt;
      for (const e of this.enemies) {
        const dx = e.x - z.x;
        const dy = e.y - z.y;
        const r = z.r + e.def.radius;
        if (dx * dx + dy * dy <= r * r) this.damage(e, amount, opts);
      }
    }
    this.zones = this.zones.filter((z) => z.time > 0);
    this.removeDead();
  }

  private unitsAct(dt: number): void {
    // 1) 와이파이 버프와 해킹 계산 (겹치면 가장 센 것 하나만)
    for (const u of this.units) u.buffMul = 1;
    for (const e of this.enemies) e.hackMul = 1;
    for (const u of this.units) u.dmgMul = 1;
    // 에어컨: 맵 전체 감속 (가장 센 것 하나)
    this.globalSlow = 1;
    this.globalVuln = 1;
    for (const u of this.units) {
      const { globalSlow: gs, globalVuln: gv } = this.stats(u);
      if (gs) this.globalSlow = Math.min(this.globalSlow, 1 - gs);
      if (gv) this.globalVuln = Math.max(this.globalVuln, 1 + gv);
    }
    for (const b of this.units) {
      if (b.def.kind !== 'buff') continue;
      const lv = this.stats(b);
      for (const u of this.units) {
        if (u === b || dist(u, b) > lv.range) continue;
        u.buffMul = Math.max(u.buffMul, 1 + (lv.buff ?? 0));
        u.dmgMul = Math.max(u.dmgMul, 1 + (lv.dmgBuff ?? 0));
      }
      if (lv.hackVuln) {
        for (const e of this.enemies) if (dist(e, b) <= lv.range + e.def.radius) e.hackMul = Math.max(e.hackMul, lv.hackVuln);
      }
    }
    // 2) 공격
    for (const u of this.units) {
      const lv = this.stats(u);
      const branch = u.branch !== null ? u.def.branches![u.branch].id : null;
      if (u.def.kind === 'buff' || u.def.kind === 'income' || u.def.kind === 'aura') continue;
      // 약 오른 가전은 공격이 느려진다 (「L을 가져가!」의 L 포즈)
      const taunted = u.tauntTime > 0 ? 1 - u.tauntSlow : 1;
      if (u.tauntTime > 0) u.tauntTime -= dt;
      u.cooldown -= dt * u.buffMul * taunted * (this.overloadTime > 0 ? (this.cfg.abilities.overload.speedMul ?? 1) : 1);
      if (u.cooldown > 0) continue;
      const inRange = this.inRange(u, lv.range);
      // 투명한 유령은 조준할 수 없다. 범위형(선풍기, 흡입)은 조준이 필요 없어서 그대로 맞힌다
      const area = u.def.kind === 'slow' || !!lv.hitAll;
      const targets = area ? inRange : inRange.filter((e) => !e.hidden);
      if (targets.length === 0) {
        u.cooldown = 0;
        continue;
      }
      u.cooldown = lv.cooldown;
      if (u.def.kind === 'slow') {
        this.events.push({ type: 'pulse', unit: u.uid, x: u.x, y: u.y, r: lv.range, color: u.def.color, branch });
        for (const e of inRange) {
          const resist = e.def.boss ? 0.3 : 1;
          e.slowMul = Math.min(e.slowMul, lv.slow ?? 1);
          e.slowTime = Math.max(e.slowTime, lv.slowDuration ?? 0);
          if (lv.knockback && e.knockImmune <= 0) {
            e.knockImmune = KNOCK_IMMUNE;
            // 같은 적을 밀 때마다 절반씩 (45 → 22 → 11 …): 한 적이 밀리는 총거리는 처음의 2배를 넘지 않는다
            e.dist = Math.max(0, e.dist - lv.knockback * resist * Math.pow(0.5, e.knocks));
            e.knocks++;
            const p = this.paths[e.lane].pointAt(e.dist);
            e.left = this.paths[e.lane].length - e.dist;
            e.x = p.x;
            e.y = p.y;
          }
          if (lv.freeze && e.freezeImmune <= 0) {
            const t = lv.freeze * resist;
            e.stunTime = Math.max(e.stunTime, t);
            e.frozenVuln = lv.frozenVuln ?? 1;
            e.freezeImmune = t + FREEZE_IMMUNE;
          }
          this.damage(e, lv.damage, { by: u });
        }
      } else {
        const t = pickTarget(targets, u.target, u);
        this.events.push({ type: 'shot', unit: u.uid, kind: u.def.id, branch, from: { x: u.x, y: u.y }, to: { x: t.x, y: t.y }, color: u.def.color });
        // 크리티컬은 한 번의 공격 단위로 굴린다 (범위 공격이면 맞은 적 모두에게 적용)
        const has = (id: SynergyId) => u.synergies.includes(id);
        const crit = this.rng() < this.critChance(u.def.id, u);
        let dmg = (crit ? lv.damage * (this.cfg.critMul + this.mods.critDamage) : lv.damage) * u.dmgMul;
        if (lv.ramp) {
          // 같은 적을 계속 지지면 배율이 쌓이고, 대상이 바뀌면 처음부터
          if (u.rampTarget === t.uid) u.rampMul = Math.min(lv.ramp.max, u.rampMul + lv.ramp.step);
          else {
            u.rampTarget = t.uid;
            u.rampMul = 1;
          }
          dmg *= u.rampMul;
        }
        const opts: DamageOpts = { crit, pierce: lv.pierceArmor, by: u };
        if (u.def.kind === 'splash' && lv.splash) {
          const r = lv.splash;
          this.events.push({ type: 'blast', x: t.x, y: t.y, r, color: u.def.color });
          for (const e of this.enemies) {
            if (e.hp <= 0 || dist(e, t) > r + e.def.radius) continue;
            this.damage(e, dmg, opts);
            if (crit) this.ignite(e, dmg, u);
          }
          if (lv.burn) this.zones.push({ x: t.x, y: t.y, r: r * 0.8, dps: lv.burn.dps, time: lv.burn.duration, by: u });
        } else {
          // 맞힌 적 모두에게 방어력 깎기와 화상이 들어간다
          const hits: Enemy[] = [];
          if (lv.hitAll) {
            this.events.push({ type: 'pulse', unit: u.uid, x: u.x, y: u.y, r: lv.range, color: u.def.color, branch });
            hits.push(...inRange);
          } else if (lv.line) {
            // 식기세척기: 대상 방향으로 사거리 끝까지 뻗는 물줄기 위의 적을 모두 맞힌다
            const d = Math.max(1, dist(u, t));
            const end = { x: u.x + ((t.x - u.x) / d) * lv.range, y: u.y + ((t.y - u.y) / d) * lv.range };
            this.events[this.events.length - 1] = { type: 'shot', unit: u.uid, kind: u.def.id, branch, from: { x: u.x, y: u.y }, to: end, color: u.def.color };
            for (const e of this.enemies) if (e.hp > 0 && distToSegment(e, u, end) <= lv.line + e.def.radius) hits.push(e);
          } else {
            hits.push(t);
          }
          const whirl = has('whirl') && u.def.id === 'vacuum';
          const shatter = has('shatter') && u.def.id === 'iron';
          const shock = has('shock') && u.def.id === 'strip';
          for (const e of hits) {
            const slowed = e.slowTime > 0 || e.stunTime > 0;
            const frozen = e.stunTime > 0 && e.frozenVuln > 1;
            const mul = whirl && slowed ? SYN.whirl.mul : shock && e.wetTime > 0 ? SYN.shock.mul : 1;
            this.damage(e, dmg * mul, opts, lv.shred);
            if (shock && e.wetTime > 0) this.events.push({ type: 'synergyHit', id: 'shock', x: e.x, y: e.y, r: 40 });
            if (shatter && slowed) this.splashFrom(e, SYN.shatter.r, dmg * (frozen ? SYN.shatter.frozen : SYN.shatter.slowed), 'shatter', opts);
            if (u.def.id === 'dishwasher') {
              if (has('shock')) e.wetTime = SYN.shock.wet;
              if (has('icewater')) this.synStun(e, SYN.icewater.freeze);
            }
            if (u.def.id === 'swatter' && has('paralyze')) this.synStun(e, SYN.paralyze.stun);
            if (crit) this.ignite(e, dmg, u);
            if (lv.dot && e.hp > 0 && e.shield <= 0) {
              const dps = lv.dot.dps * this.mods.damage[u.def.id] * this.mods.allDamage * u.dmgMul;
              if (dps > e.burnDps) e.burnBy = u;
              e.burnDps = Math.max(e.burnDps, dps);
              e.burnTime = lv.dot.duration;
            }
          }
          if (lv.dot && has('firestorm')) this.spreadFire(t, lv.dot, u);
          if (u.def.id === 'toaster' && has('blast') && ++u.shots % SYN.blast.every === 0) this.splashFrom(t, SYN.blast.r, dmg * SYN.blast.pct, 'blast', opts);
          if (lv.chainHits && lv.chainHits > 1) {
            // 멀티탭: 가까운 적으로 번개가 튕긴다
            const points: Vec[] = [{ x: u.x, y: u.y }, { x: t.x, y: t.y }];
            const hit = new Set([t.uid]);
            let from: Vec = t;
            let power = dmg;
            for (let i = 1; i < lv.chainHits; i++) {
              let next: Enemy | null = null;
              for (const e of this.enemies) {
                if (e.hp <= 0 || hit.has(e.uid) || dist(e, from) > CHAIN_JUMP) continue;
                if (!next || dist(e, from) < dist(next, from)) next = e;
              }
              if (!next) break;
              power *= 0.7;
              this.damage(next, power * (shock && next.wetTime > 0 ? SYN.shock.mul : 1), opts);
              hit.add(next.uid);
              points.push({ x: next.x, y: next.y });
              from = next;
            }
            this.events.push({ type: 'bolt', points });
          }
        }
      }
    }
    this.removeDead();
  }

  /** 사거리 안의 살아 있는 적 (제곱 거리로 비교: 가전 수 × 적 수만큼 불려서 후반에 무겁다) */
  private inRange(from: Vec, range: number): Enemy[] {
    const out: Enemy[] = [];
    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      const dx = e.x - from.x;
      const dy = e.y - from.y;
      const r = range + e.def.radius;
      if (dx * dx + dy * dy <= r * r) out.push(e);
    }
    return out;
  }

  /** 합동기: 맞은 적 주변의 다른 적에게 피해 */
  private splashFrom(center: Enemy, r: number, amount: number, id: SynergyId, opts: DamageOpts): void {
    this.events.push({ type: 'synergyHit', id, x: center.x, y: center.y, r });
    for (const o of this.inRange(center, r)) if (o !== center) this.damage(o, amount, opts);
  }

  /** 불바람 합동기: 가스레인지의 화상이 대상 주변으로 약하게 번진다 (더 센 화상이 있으면 그대로) */
  private spreadFire(center: Enemy, dot: { dps: number; duration: number }, by: Unit): void {
    const dps = dot.dps * SYN.firestorm.pct * this.mods.damage[by.def.id] * this.mods.allDamage * by.dmgMul;
    let spread = false;
    for (const o of this.inRange(center, SYN.firestorm.r)) {
      if (o === center || o.shield > 0) continue;
      spread = true;
      if (dps >= o.burnDps) {
        o.burnBy = by;
        o.burnDps = dps;
        o.burnTime = dot.duration;
      }
    }
    if (spread) this.events.push({ type: 'synergyHit', id: 'firestorm', x: center.x, y: center.y, r: SYN.firestorm.r });
  }

  /** 발화 카드: 크리티컬로 맞은 적에게 화상을 붙인다 (더 센 화상이 있으면 그대로 둔다) */
  private ignite(e: Enemy, hit: number, by: Unit): void {
    if (this.mods.critBurn <= 0 || e.hp <= 0 || e.shield > 0) return;
    if (hit * this.mods.critBurn > e.burnDps) e.burnBy = by;
    e.burnDps = Math.max(e.burnDps, hit * this.mods.critBurn);
    e.burnTime = Math.max(e.burnTime, CRIT_BURN_TIME);
  }

  private damage(e: Enemy, amount: number, opts: DamageOpts = {}, shred = 0): void {
    if (e.hp <= 0 || amount <= 0) return;
    if (e.shield > 0) {
      // 방패는 한 번 맞을 때마다 한 겹씩만 벗겨진다. 지속 피해(불 장판)는 막기만 하고 벗기지 못한다
      if (!opts.dot) {
        e.shield--;
        this.events.push({ type: 'shieldHit', enemy: e.uid, x: e.x, y: e.y, left: e.shield });
      }
      return;
    }
    const frozen = e.stunTime > 0 ? e.frozenVuln : 1;
    // 선제 공격 카드: 아직 한 대도 안 맞은 적에게 더 세게 (지속 피해는 제외)
    const first = !opts.dot && e.hp >= e.maxHp ? 1 + this.mods.firstHit : 1;
    const amp = amount * e.hackMul * frozen * this.globalVuln * first;
    // 방어력 무시 공격이거나 해킹당한 적은 방어력이 0
    // 식스세븐: 6이면 방어 +6, 7이면 방어 0
    const weighArmor = e.weighMode === 6 ? (e.def.weigh?.six.armor ?? 0) : e.weighMode === 7 ? -e.def.armor : 0;
    const armor = opts.pierce || e.hackMul > 1 ? 0 : Math.max(0, e.def.armor + weighArmor + (this.activeMod?.armorAdd ?? 0) - e.shred);
    // 다리미: 맞힌 뒤 방어력을 깎는다 (다음 공격부터 적용)
    if (shred) e.shred = Math.min(MAX_SHRED, e.shred + shred);
    const dealt = Math.max(amp * 0.25, amp - armor);
    // 피해 기록: 남은 체력을 넘는 몫은 세지 않는다
    if (opts.by) {
      const real = Math.min(dealt, e.hp);
      opts.by.dealt += real;
      this.damageBy[opts.by.def.id] = (this.damageBy[opts.by.def.id] ?? 0) + real;
    }
    e.lastHit = opts.by ?? null;
    e.hp -= dealt;
    // 마무리 일격 카드: 체력이 얼마 안 남은 적(보스 제외)은 바로 처치
    if (this.mods.execute > 0 && !e.def.boss && e.hp > 0 && e.hp <= e.maxHp * this.mods.execute) e.hp = 0;
    if (!opts.silent) this.events.push({ type: 'hit', enemy: e.uid, x: e.x, y: e.y, amount: Math.round(dealt), crit: !!opts.crit });
  }

  /** 처치 보상 배율: 근처 동전 분수 중 가장 센 것 */
  private bountyMul(e: Enemy): number {
    let mul = 1;
    for (const u of this.units) {
      const b = this.stats(u).bounty;
      if (b && dist(u, e) <= b.radius) mul = Math.max(mul, b.mul);
    }
    return mul;
  }

  /** 이어서 처치하면 콤보가 쌓이고, 정해진 수마다 보너스를 준다 */
  private addCombo(e: Enemy): void {
    const c = this.cfg.combo;
    if (!c) return;
    this.combo++;
    this.comboTime = c.window;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    if (this.combo % c.every !== 0) return;
    const reward = c.money * Math.min(c.maxTier, this.combo / c.every);
    this.money += reward;
    this.events.push({ type: 'combo', count: this.combo, reward, x: e.x, y: e.y });
  }

  private removeDead(): void {
    // 연쇄 폭발로 또 죽는 적이 생길 수 있어서 더 죽는 적이 없을 때까지 반복한다
    for (let pass = 0; pass < 50; pass++) {
      const dead = this.enemies.filter((e) => e.hp <= 0);
      if (!dead.length) return;
      this.enemies = this.enemies.filter((e) => e.hp > 0);
      for (const e of dead) {
        // 끈끈이 보상 카드: 감속·기절 중에 죽은 적은 돈을 더 준다
        const sticky = e.slowTime > 0 || e.stunTime > 0 ? this.mods.slowBounty : 0;
        // 동전 줍기 합동기: 세탁기 옆 청소기가 처치하면 돈을 더 준다
        const picked = e.lastHit?.def.id === 'vacuum' && e.lastHit.synergies.includes('coins') ? SYN.coins.money : 0;
        const reward = e.squad ? 0 : sticky + picked + Math.max(1, Math.round(
          e.def.reward * this.cfg.rewardMul * this.mods.reward * this.bountyMul(e) * (this.activeMod?.rewardMul ?? 1),
        ));
        this.money += reward;
        this.events.push({ type: 'kill', enemy: e.def.id, x: e.x, y: e.y, reward });
        // 67 이스터에그: 이번 판 처치 수가 67, 167, 267 … 이면 💰67
        this.kills++;
        if (e.lastHit) e.lastHit.kills++;
        this.addCombo(e);
        if (this.kills % 100 === 67) {
          this.money += 67;
          this.events.push({ type: 'sixtySeven', x: e.x, y: e.y, kills: this.kills });
        }
        const sp = e.def.splitInto;
        if (sp) for (let i = 0; i < sp.count; i++) this.spawnEnemy(sp.id, Math.max(0, e.dist - i * 14), e.lane).squad = e.squad;
        if (this.mods.chain > 0) {
          const dmg = e.maxHp * this.mods.chain;
          for (const o of this.enemies) {
            if (o.hp > 0 && dist(o, e) <= CHAIN_RADIUS + o.def.radius) this.damage(o, dmg, { silent: true });
          }
          this.events.push({ type: 'chain', x: e.x, y: e.y, r: CHAIN_RADIUS });
        }
      }
    }
  }

  private moveEnemies(dt: number): void {
    const survivors: Enemy[] = [];
    let burned = false;
    for (const e of this.enemies) {
      if (e.knockImmune > 0) e.knockImmune -= dt;
      if (e.freezeImmune > 0) e.freezeImmune -= dt;
      if (e.synImmune > 0) e.synImmune -= dt;
      if (e.wetTime > 0) e.wetTime -= dt;
      if (e.burnTime > 0) {
        e.burnTime -= dt;
        // 화상은 방어력을 무시한다 (틱마다 방어력에 깎이면 피해가 거의 안 들어간다)
        this.damage(e, e.burnDps * dt, { silent: true, dot: true, pierce: true, by: e.burnBy ?? undefined });
        if (e.burnTime <= 0) e.burnDps = 0;
        if (e.hp <= 0) burned = true;
      }
      if (e.slowTime > 0) {
        e.slowTime -= dt;
        if (e.slowTime <= 0) e.slowMul = 1;
      }
      if (e.stunTime > 0) {
        e.stunTime -= dt;
        if (e.stunTime <= 0) e.frozenVuln = 1;
        survivors.push(e);
        continue;
      }
      const enrage = e.def.enrage && e.hp <= e.maxHp * e.def.enrage.below ? e.def.enrage.speedMul : 1;
      const slowed = Math.max(e.def.boss ? BOSS_SLOW_FLOOR : SLOW_FLOOR, e.slowMul * this.globalSlow);
      // 춤추며 걷기: 박자에 맞춰 빨라졌다 느려졌다 (평균 속도는 그대로)
      const weigh = e.weighMode === 6 ? (e.def.weigh?.six.speed ?? 1) : e.weighMode === 7 ? (e.def.weigh?.seven.speed ?? 1) : 1;
      const dance = e.def.dance ? 1 + e.def.dance.swing * Math.sin(((this.waveTime + e.uid * 0.37) / e.def.dance.beat) * Math.PI * 2) : 1;
      e.dist += e.def.speed * this.cfg.enemySpeedMul * this.mods.enemySpeed * (this.activeMod?.speedMul ?? 1) * enrage * slowed * dance * weigh * dt;
      const path = this.paths[e.lane];
      e.left = path.length - e.dist;
      if (e.dist >= path.length) {
        // 차단기 카드: 웨이브마다 처음 닿는 적(보스 제외) 하나는 막아 낸다
        if (this.mods.breaker && !this.breakerUsed && !e.def.boss) {
          this.breakerUsed = true;
          this.events.push({ type: 'blocked', x: e.x, y: e.y });
          continue;
        }
        // 기지에 도착한 적은 남은 체력만큼 피해를 준다.
        const damage = Math.ceil(e.hp);
        this.hp = Math.max(0, this.hp - damage);
        this.waveLeaked = true;
        this.events.push({ type: 'leak', x: e.x, y: e.y, damage });
        continue;
      }
      const p = path.pointAt(e.dist);
      e.x = p.x;
      e.y = p.y;
      survivors.push(e);
    }
    this.enemies = survivors;
    if (burned) this.removeDead();
    if (this.hp <= 0) {
      this.phase = 'over';
      this.events.push({ type: 'gameOver' });
    }
  }
}

export function pickTarget(list: Enemy[], mode: TargetMode, from: Vec): Enemy {
  let best = list[0];
  for (const e of list) {
    switch (mode) {
      case 'first':
        if (e.left < best.left) best = e;
        break;
      case 'last':
        if (e.left > best.left) best = e;
        break;
      case 'strong':
        if (e.hp > best.hp) best = e;
        break;
      case 'close':
        if (dist(e, from) < dist(best, from)) best = e;
        break;
    }
  }
  return best;
}

function circleHitsRect(x: number, y: number, r: number, b: { x: number; y: number; w: number; h: number }): boolean {
  const cx = Math.max(b.x, Math.min(x, b.x + b.w));
  const cy = Math.max(b.y, Math.min(y, b.y + b.h));
  return Math.hypot(x - cx, y - cy) < r;
}

function distToSegment(p: Vec, a: Vec, b: Vec): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  const ex = p.x - (a.x + dx * t);
  const ey = p.y - (a.y + dy * t);
  return Math.sqrt(ex * ex + ey * ey);
}
