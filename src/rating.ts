// 판의 ★ 평가: 이겼을 때 기지 체력을 얼마나 지켰는지로 매긴다.

export const STAR_HP = { three: 0.9, two: 0.5 };

export function starsFor(won: boolean, hp: number, startHp: number): 0 | 1 | 2 | 3 {
  if (!won) return 0;
  const left = startHp > 0 ? hp / startHp : 0;
  return left >= STAR_HP.three ? 3 : left >= STAR_HP.two ? 2 : 1;
}

/** '★★☆' */
export const starText = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);

/** 가전별 피해 기록을 큰 순서로 (비율 포함) */
export function damageRank(by: Partial<Record<string, number>>, top = 4): { id: string; damage: number; share: number }[] {
  const all = Object.entries(by).filter((e): e is [string, number] => (e[1] ?? 0) > 0).sort((a, b) => b[1] - a[1]);
  const total = all.reduce((a, [, v]) => a + v, 0);
  return all.slice(0, top).map(([id, damage]) => ({ id, damage, share: damage / total }));
}

/** 큰 수를 짧게: 950, 12.3k, 4.5M */
export function shortNum(n: number): string {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e4) return `${(n / 1e3).toFixed(1)}k`;
  return String(Math.round(n));
}
