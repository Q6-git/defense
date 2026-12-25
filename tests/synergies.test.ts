import { describe, expect, it } from 'vitest';
import { discover, emptyProgress, evaluate, SYNERGY_PARTS } from '../src/achievements';
import { defaultConfig } from '../src/config';
import { Game } from '../src/core/game';
import type { EnemyId, SynergyId, UnitId } from '../src/core/types';
import { GRID, tile } from '../src/data/map';
import { deckSynergies, SYN, SYNERGIES, SYNERGY_RANGE } from '../src/data/synergies';
import { UNIT_ORDER, UNITS } from '../src/data/units';
import { STRINGS } from '../src/i18n';

const AT = { x: 560, y: 210 };
const NEXT = { x: 612, y: 210 };

function game(opts: Partial<ReturnType<typeof defaultConfig>> = {}) {
  const g = new Game({ ...defaultConfig(), startMoney: 1e6, critChance: 0, seed: 1, cards: [], ...opts });
  g.apply({ type: 'startWave' });
  (g as unknown as { spawnQueue: unknown[] }).spawnQueue = [];
  return g;
}
const put = (g: Game, unit: UnitId, p = AT) => {
  expect(g.apply({ type: 'place', unit, ...p })).toEqual({ ok: true });
  return g.units[g.units.length - 1];
};
/** 움직이지 않는 적 */
function dummy(g: Game, d: number, id: EnemyId = 'goo') {
  const e = g.spawnEnemy(id, d);
  e.def = { ...e.def, speed: 0, armor: 0 };
  e.hp = e.maxHp = 1e9;
  return e;
}
/** AT에서 가장 가까운 길 위 지점 */
function near(g: Game): number {
  let best = 0;
  for (let d = 0; d < g.path.length; d += 5) {
    const a = g.path.pointAt(d), b = g.path.pointAt(best);
    if (Math.hypot(a.x - AT.x, a.y - AT.y) < Math.hypot(b.x - AT.x, b.y - AT.y)) best = d;
  }
  return best;
}
const run = (g: Game, sec: number) => { for (let t = 0; t < sec; t += 1 / 60) g.update(1 / 60); };
/** 같은 상황에서 합동기를 켠 판과 끈 판의 적 피해 (첫 번째 적, 두 번째 적) */
function compare(units: UnitId[], sec: number, prep?: (g: Game) => void) {
  const one = (on: boolean) => {
    const g = game(on ? {} : { synergies: [] });
    put(g, units[0]);
    if (units[1]) put(g, units[1], NEXT);
    prep?.(g);
    const d = near(g);
    const a = dummy(g, d), b = dummy(g, d - 45);
    run(g, sec);
    return [1e9 - a.hp, 1e9 - b.hp];
  };
  return { on: one(true), off: one(false) };
}

describe('합동기 잇기', () => {
  it('옆 칸과 대각선은 닿고, 한 칸 건너뛰면 안 닿는다', () => {
    const o = tile(5, 5), side = tile(6, 5), diag = tile(6, 6), far = tile(7, 5);
    const d = (p: { x: number; y: number }) => Math.hypot(p.x - o.x, p.y - o.y);
    expect(GRID.size).toBe(52);
    expect(d(side)).toBeLessThan(SYNERGY_RANGE);
    expect(d(diag)).toBeLessThan(SYNERGY_RANGE);
    expect(d(far)).toBeGreaterThan(SYNERGY_RANGE);
  });

  it('놓는 순서와 상관없이 이어지고, 팔면 끊긴다. 짝이 아니면 이어지지 않는다', () => {
    for (const s of SYNERGIES) {
      for (const [p, q] of [s.units, [...s.units].reverse()] as [UnitId, UnitId][]) {
        const g = game();
        const a = put(g, p);
        expect(g.synergiesAt(q, NEXT.x, NEXT.y).map((x) => x.def.id)).toEqual([s.id]);
        const b = put(g, q, NEXT);
        expect([a.synergies, b.synergies], s.id).toEqual([[s.id], [s.id]]);
        expect(g.drainEvents().filter((e) => e.type === 'synergy').length).toBe(1);
        g.apply({ type: 'sell', uid: b.uid });
        expect(a.synergies).toEqual([]);
        expect(g.links).toEqual([]);
      }
    }
    const g = game();
    put(g, 'toaster');
    expect(put(g, 'fan', NEXT).synergies).toEqual([]);
  });

  it('짝은 겹치지 않고, 모든 가전에 합동기가 있으며, 기본 덱으로 4개를 낼 수 있다', () => {
    const key = SYNERGIES.map((s) => [...s.units].sort().join());
    expect(new Set(key).size).toBe(SYNERGIES.length);
    for (const id of Object.keys(UNITS) as UnitId[]) expect(SYNERGIES.some((s) => s.units.includes(id)), id).toBe(true);
    expect(deckSynergies(UNIT_ORDER)).toEqual(['blast', 'smart', 'whirl', 'coins']);
    for (const [lang, str] of Object.entries(STRINGS)) expect(Object.keys(str.synergy.list), lang).toEqual(SYNERGIES.map((s) => s.id as SynergyId));
  });
});

describe('합동기 효과', () => {
  it('폭발 토스트: 5발째마다 옆 적에게 절반 피해', () => {
    // 전자레인지의 폭발 피해가 섞이지 않게 토스터 피해만 본다
    const one = (on: boolean) => {
      const g = game(on ? {} : { synergies: [] });
      const t = put(g, 'toaster');
      put(g, 'microwave', NEXT);
      dummy(g, near(g));
      dummy(g, near(g) - 45);
      run(g, 7.2);
      return t.dealt;
    };
    // 11발 → 폭발 2번
    expect(one(true) - one(false)).toBeCloseTo(2 * 12 * SYN.blast.pct);
  });

  it('스마트 토스트: 크리티컬 확률이 오르고 정보 창 DPS에도 나온다', () => {
    const g = game();
    const t = put(g, 'toaster');
    const before = g.dps('toaster', g.stats(t), t).dps;
    put(g, 'wifi', NEXT);
    expect(g.dps('toaster', g.stats(t), t).dps).toBeCloseTo(before * (1 + SYN.smart.crit * 1.5));
  });

  it('회오리 청소: 느려진 적에게만 청소기 피해가 오른다', () => {
    const one = (slow: boolean) => {
      const g = game();
      const v = put(g, 'vacuum');
      const f = put(g, 'fan', NEXT);
      const e = dummy(g, near(g));
      f.cooldown = 1e9;
      if (slow) { e.slowTime = 1e9; e.slowMul = 0.5; }
      run(g, 3);
      return v.dealt;
    };
    expect(one(true) / one(false)).toBeCloseTo(SYN.whirl.mul);
  });

  it('동전 줍기: 청소기가 잡으면 2원 더', () => {
    const one = (on: boolean) => {
      const g = game(on ? {} : { synergies: [] });
      put(g, 'vacuum');
      put(g, 'washer', NEXT);
      dummy(g, 0);
      const e = dummy(g, near(g));
      e.hp = 1;
      const m = g.money;
      run(g, 1);
      return g.money - m;
    };
    expect(one(true) - one(false)).toBe(SYN.coins.money);
  });

  it('불바람: 옆 적에게 화상이 절반 세기로 번진다', () => {
    const g = game();
    put(g, 'stove');
    put(g, 'fan', NEXT);
    const d = near(g);
    const [a, b] = [dummy(g, d), dummy(g, d - 45)];
    run(g, 0.3);
    expect([a.burnDps, b.burnDps].sort((x, y) => x - y)).toEqual([9, 18]);
  });

  it('얼음 깨기: 느려진 적을 치면 옆 적도 다친다', () => {
    const r = compare(['iron', 'fan'], 3);
    expect(r.on[0] + r.on[1]).toBeGreaterThan(r.off[0] + r.off[1] + 20);
  });

  it('감전: 젖은 적에게 멀티탭 피해가 1.5배, 마르면 원래대로', () => {
    const one = (wet: number) => {
      const g = game();
      const s = put(g, 'strip');
      put(g, 'dishwasher', NEXT).cooldown = 1e9;
      dummy(g, near(g)).wetTime = wet;
      run(g, 0.5);
      return s.dealt;
    };
    expect(one(5) / one(0)).toBeCloseTo(SYN.shock.mul);
    const g = game();
    put(g, 'strip').cooldown = 1e9;
    put(g, 'dishwasher', NEXT);
    const e = dummy(g, near(g));
    run(g, 0.1);
    expect(e.wetTime).toBeGreaterThan(2);
  });

  it('살얼음·찌릿 모기채: 여러 대여도 계속 멈춰 두지 못하고, 보스는 짧게 멈춘다', () => {
    for (const [hit, pal] of [['dishwasher', 'aircon'], ['swatter', 'battery']] as [UnitId, UnitId][]) {
      const g = game();
      put(g, hit);
      put(g, pal, NEXT);
      const e = dummy(g, near(g));
      let stopped = 0;
      for (let t = 0; t < 1200; t++) {
        g.update(1 / 60);
        if (e.stunTime > 0) stopped++;
      }
      expect(stopped / 1200, hit).toBeGreaterThan(0.03);
      expect(stopped / 1200, hit).toBeLessThan(0.25);
      const g2 = game();
      put(g2, hit);
      put(g2, pal, NEXT);
      const boss = dummy(g2, near(g2), 'boss');
      g2.update(1 / 60);
      expect(boss.stunTime).toBeGreaterThan(0);
      expect(boss.stunTime).toBeLessThan(0.2);
    }
  });

  it('무선 충전: 스킬 대기시간이 빨리 흐른다', () => {
    const g = game();
    put(g, 'wifi');
    put(g, 'battery', NEXT);
    dummy(g, 0);
    g.cooldowns.plunger = 20;
    run(g, 4);
    expect(20 - g.cooldowns.plunger).toBeCloseTo(4 * SYN.wireless.rate, 1);
  });
});

describe('합동기 발견 기록', () => {
  it('처음 한 번만 부품을 주고, 모두 찾으면 업적', () => {
    const p = emptyProgress();
    expect(discover(p, 'blast')).toBe(true);
    expect(discover(p, 'blast')).toBe(false);
    expect(p.parts).toBe(SYNERGY_PARTS);
    const r = { map: 'kitchen', difficulty: 'normal', endless: false, cleared: 0, placed: [], usedSkill: true, leaked: true, cards: 1 };
    expect(evaluate(r, p)).toEqual([]);
    for (const s of SYNERGIES) discover(p, s.id);
    expect(evaluate(r, p).map((a) => a.id)).toEqual(['synergies_all']);
  });
});
