import { describe, expect, it } from 'vitest';
import { defaultConfig } from '../src/config';
import { Game } from '../src/core/game';
import type { WaveRoute } from '../src/core/types';
import { ROUTE_WAVES } from '../src/data/routes';

function game(seed = 5, over: Partial<ReturnType<typeof defaultConfig>> = {}) {
  return new Game({ ...defaultConfig(), seed, startMoney: 1000, critChance: 0, ...over });
}
/** 지금 웨이브를 바로 깬다 */
function clear(g: Game) {
  g.apply({ type: 'startWave' });
  g.update(0.05);
  g.enemies = [];
  (g as unknown as { spawnQueue: unknown[] }).spawnQueue = [];
  g.update(0.05);
}
/** n번째 웨이브 선택 화면까지 간다 */
function until(g: Game, n: number) {
  while (g.wave < n - 1) {
    if (g.offer) g.apply({ type: 'skipCard' });
    if (g.routes) g.apply({ type: 'pickRoute', index: 0 });
    clear(g);
  }
  return g.routes!;
}
/** 만든 선택지를 골라 다음 웨이브를 깬다 */
function win(route: Partial<WaveRoute>, over = {}) {
  const g = game(5, over);
  until(g, 5);
  g.routes = [{ wave: 5, tier: 1, mod: null, squad: null, reward: null, ...route }];
  g.apply({ type: 'pickRoute', index: 0 });
  const before = { hp: g.hp, money: g.money };
  g.drainEvents();
  clear(g);
  return { g, before, events: g.drainEvents() };
}

describe('웨이브 선택', () => {
  it('정해진 웨이브 직전에만 나오고, 보상 카드·보스 웨이브와 겹치지 않는다', () => {
    const g = game(3, { endless: true });
    const seen: number[] = [];
    while (g.wave < 32) {
      expect(!!g.offer && !!g.routes).toBe(false);
      if (g.offer) g.apply({ type: 'skipCard' });
      if (g.routes) {
        seen.push(g.wave + 1);
        g.apply({ type: 'pickRoute', index: 0 });
      }
      clear(g);
    }
    expect(seen).toEqual(ROUTE_WAVES);
    for (const n of ROUTE_WAVES) expect(g.waveDef(n)!.groups.some((x) => g.cfg.enemies[x.enemy].boss)).toBe(false);
  });

  it('고를 때까지 게임이 멈추고 스킬도 못 쓴다', () => {
    const g = game();
    until(g, 5);
    const t = g.timer;
    g.update(30);
    expect([g.timer, g.wave]).toEqual([t, 4]);
    expect(g.apply({ type: 'startWave' }).ok).toBe(false);
    expect(g.apply({ type: 'ability', id: 'overload' }).ok).toBe(false);
    expect(g.apply({ type: 'pickRoute', index: 9 }).ok).toBe(false);
    expect(g.apply({ type: 'pickRoute', index: 0 }).ok).toBe(true);
    expect(g.apply({ type: 'startWave' }).ok).toBe(true);
  });

  it('도전은 조건 하나, 위험은 둘 다. 서로 다른 조건과 보상이고 처음 보는 적은 안 나온다', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const g = game(seed);
      for (const n of ROUTE_WAVES) {
        const [calm, a, b] = g.makeRoutes(n);
        expect([calm.mod, calm.squad, calm.reward]).toEqual([null, null, null]);
        expect(+!!a.mod + +!!a.squad).toBe(1);
        expect(!!b.mod && !!b.squad).toBe(true);
        expect(a.mod?.id).not.toBe(b.mod!.id);
        expect(a.squad?.enemy).not.toBe(b.squad!.enemy);
        expect(a.reward!.kind).not.toBe(b.reward!.kind);
        for (const r of [a, b]) {
          expect(r.reward!.amount).toBeGreaterThan(0);
          if (r.squad) expect(g.cfg.waves.slice(0, n).some((w) => w.groups.some((x) => x.enemy === r.squad!.enemy))).toBe(true);
        }
        expect(g.makeRoutes(n)).toEqual([calm, a, b]);
      }
    }
  });

  it('평범을 고르면 원래 웨이브와 똑같다', () => {
    const g = game();
    const plain = g.wavePreview(5);
    until(g, 5);
    g.apply({ type: 'pickRoute', index: 0 });
    expect(g.wavePreview(5)).toEqual(plain);
  });

  it('지원군과 변칙이 미리보기와 실제 웨이브에 똑같이 반영되고, 다음 웨이브에는 남지 않는다', () => {
    const g = game();
    until(g, 5);
    const mod = g.cfg.waveMods!.find((m) => m.id === 'rush')!;
    g.routes = [{ wave: 5, tier: 2, mod, squad: { enemy: 'rat', count: 10 }, reward: null }];
    g.apply({ type: 'pickRoute', index: 0 });
    expect(g.wavePreview(5).find((e) => e.id === 'rat')?.count).toBe(15);
    const after = g.wavePreview(6);
    g.apply({ type: 'startWave' });
    expect(g.activeMod?.id).toBe('rush');
    const q = (g as unknown as { spawnQueue: { squad?: boolean }[] }).spawnQueue;
    expect(q.length).toBe(g.wavePreview(5).reduce((a, e) => a + e.count, 0));
    expect(q.filter((s) => s.squad).length).toBe(15);
    clear(g);
    expect(g.route).toBeNull();
    expect(g.wavePreview(6)).toEqual(after);
  });

  it('지원군은 잡아도 돈을 안 주고, 갈라져 나온 적도 마찬가지다', () => {
    const g = game(5, { combo: undefined });
    g.apply({ type: 'startWave' });
    (g as unknown as { spawnQueue: unknown[] }).spawnQueue = [];
    const kill = (squad: boolean) => {
      const e = g.spawnEnemy('splitter', 300);
      e.squad = squad;
      const m = g.money;
      e.hp = 0;
      (g as unknown as { removeDead(): void }).removeDead();
      const kids = g.enemies.slice(-2);
      expect(kids.map((k) => k.squad)).toEqual([squad, squad]);
      return g.money - m;
    };
    expect(kill(true)).toBe(0);
    expect(kill(false)).toBeGreaterThan(0);
  });

  it('보상은 깼을 때 받는다: 돈, HP, 부품(이벤트)', () => {
    const none = win({});
    const base = none.g.money - none.before.money;
    const money = win({ reward: { kind: 'money', amount: 100 } });
    expect(money.g.money - money.before.money).toBe(base + 100);
    const hp = win({ reward: { kind: 'hp', amount: 50 } });
    expect(hp.g.hp - hp.before.hp).toBe(50);
    const parts = win({ reward: { kind: 'parts', amount: 15 } });
    expect(parts.events.filter((e) => e.type === 'routeReward')).toEqual([{ type: 'routeReward', reward: { kind: 'parts', amount: 15 } }]);
    expect(none.events.some((e) => e.type === 'routeReward')).toBe(false);
  });

  it('카드 보상: 희귀 이상만, 위험은 전설 포함. 다시 뽑아도 지켜지고 다음 카드부터는 원래대로', () => {
    for (const amount of [1, 2]) {
      const { g } = win({ reward: { kind: 'card', amount } }, { cardRerollCost: 1 });
      const check = () => {
        expect(g.offer!.length).toBe(3);
        expect(g.offer!.every((c) => c.rarity !== 'common')).toBe(true);
        if (amount === 2) expect(g.offer!.some((c) => c.rarity === 'legend')).toBe(true);
      };
      check();
      expect(g.apply({ type: 'rerollCards' }).ok).toBe(true);
      check();
      g.apply({ type: 'skipCard' });
      clear(g);
      expect((g as unknown as { offerGrade: number }).offerGrade).toBe(0);
      expect(g.offer).not.toBeNull();
    }
  });
});
