import { describe, expect, it } from 'vitest';
import { defaultConfig } from '../src/config';
import { Game } from '../src/core/game';
import { damageRank, shortNum, starsFor, starText } from '../src/rating';

function game() {
  const g = new Game({ ...defaultConfig(), seed: 1, startMoney: 1e5, critChance: 0 });
  g.apply({ type: 'startWave' });
  g.enemies = [];
  (g as unknown as { spawnQueue: unknown[] }).spawnQueue = [];
  return g;
}

/** 적 하나를 토스터 바로 앞에 두고 한 방에 잡게 한다 */
function killOne(g: Game) {
  const e = g.spawnEnemy('goo', 560);
  e.hp = 1;
  for (let i = 0; i < 300 && g.enemies.includes(e); i++) g.update(1 / 60);
}

function withToaster() {
  const g = game();
  expect(g.apply({ type: 'place', unit: 'toaster', x: 560, y: 240 }).ok).toBe(true);
  g.spawnEnemy('grease', 0).hp = 1e9; // 웨이브가 끝나지 않게
  g.units[0].target = 'first';
  return g;
}

describe('콤보', () => {
  it('이어서 처치하면 쌓이고, 10마리마다 보너스를 준다', () => {
    const g = withToaster();
    for (let i = 0; i < 9; i++) killOne(g);
    expect(g.combo).toBe(9);
    g.drainEvents();
    const money = g.money;
    killOne(g);
    const evs = g.drainEvents();
    const combo = evs.find((e) => e.type === 'combo');
    const kill = evs.find((e) => e.type === 'kill');
    expect(combo).toMatchObject({ count: 10, reward: g.cfg.combo!.money });
    expect(g.money).toBe(money + g.cfg.combo!.money + (kill as { reward: number }).reward);
    expect(g.bestCombo).toBe(10);
  });

  it('시간 안에 못 이으면 끊기고, 최고 기록은 남는다', () => {
    const g = withToaster();
    killOne(g);
    killOne(g);
    g.update(g.cfg.combo!.window + 0.1);
    expect(g.combo).toBe(0);
    expect(g.bestCombo).toBe(2);
  });
});

describe('완벽 방어', () => {
  const clear = (g: Game) => {
    g.enemies = [];
    (g as unknown as { spawnQueue: unknown[] }).spawnQueue = [];
    g.drainEvents();
    g.update(1 / 60);
    return g.drainEvents().find((e) => e.type === 'waveCleared') as { perfect: number; perfectBonus: number };
  };

  it('한 마리도 안 흘리면 연속 횟수만큼 보너스가 커지고, 흘리면 끊긴다', () => {
    const g = game();
    const per = g.cfg.perfect!.perStreak;
    expect(clear(g)).toMatchObject({ perfect: 1, perfectBonus: per });
    g.apply({ type: 'startWave' });
    expect(clear(g)).toMatchObject({ perfect: 2, perfectBonus: per * 2 });
    g.apply({ type: 'startWave' });
    g.enemies = [];
    g.spawnEnemy('goo', g.path.length - 0.1);
    g.update(0.1);
    expect(g.hp).toBeLessThan(g.cfg.startHp);
    expect(clear(g)).toMatchObject({ perfect: 0, perfectBonus: 0 });
  });
});

describe('피해 기록', () => {
  it('가전이 준 피해와 처치가 남고, 남은 체력을 넘는 몫은 세지 않는다', () => {
    const g = withToaster();
    killOne(g);
    const u = g.units[0];
    expect(u.kills).toBe(1);
    expect(u.dealt).toBeGreaterThanOrEqual(1);
    expect(u.dealt).toBeCloseTo(g.damageBy.toaster!);
    // 팔아도 종류별 합계는 남는다
    const before = g.damageBy.toaster;
    g.apply({ type: 'sell', uid: u.uid });
    expect(g.damageBy.toaster).toBe(before);
  });

  it('큰 순서로 비율과 함께 정리한다', () => {
    expect(damageRank({ fan: 25, toaster: 75, wifi: 0 })).toEqual([
      { id: 'toaster', damage: 75, share: 0.75 }, { id: 'fan', damage: 25, share: 0.25 },
    ]);
    expect(damageRank({})).toEqual([]);
    expect([shortNum(950.4), shortNum(12345), shortNum(4.5e6)]).toEqual(['950', '12.3k', '4.5M']);
  });
});

describe('★ 평가', () => {
  it('남긴 기지 체력으로 매기고, 지면 0이다', () => {
    expect([starsFor(true, 500, 500), starsFor(true, 450, 500), starsFor(true, 250, 500), starsFor(true, 1, 500), starsFor(false, 0, 500)]).toEqual([3, 3, 2, 1, 0]);
    expect(starText(2)).toBe('★★☆');
  });
});
