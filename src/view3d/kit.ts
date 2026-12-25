// 장난감 같은 2등신 캐릭터를 만드는 공용 부품.
// 단위: 캐릭터 키가 대략 2 (머리 ≈ 1.2, 몸+다리 ≈ 0.8). 앞쪽이 +z, 위쪽이 +y.
import * as THREE from 'three';
import { part } from './rig';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export type Part = THREE.Object3D;

/** 반짝이는 플라스틱 재질 */
export function plastic(color: number | string, roughness = 0.38): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.02 });
}
/** 금속 느낌 (토스터 몸통 등) */
export function metal(color: number | string): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.25, metalness: 0.55 });
}

/**
 * 곡면을 몇 조각으로 나눌지 (1 = 그림 렌더링용 최고 품질).
 * 게임 화면에서는 캐릭터가 작아서 절반 정도면 충분하고, 적이 많을 때 휴대폰이 훨씬 가볍다.
 */
export const KIT = { detail: 0.5 };
const seg = (n: number, min: number) => Math.max(min, Math.round(n * KIT.detail));

/**
 * 같은 모양은 한 번만 만들어 함께 쓴다 (적 수십 마리가 같은 구·상자를 공유).
 * 공유하므로 기하 자체는 절대 고치지 않는다 — 크기·위치는 메시에서 바꾼다.
 */
const GEO = new Map<string, THREE.BufferGeometry>();
function shared<T extends THREE.BufferGeometry>(key: string, make: () => T): T {
  const k = `${key}@${KIT.detail}`;
  let g = GEO.get(k);
  if (!g) GEO.set(k, (g = make()));
  return g as T;
}

export function rbox(w: number, h: number, d: number, r: number, mat: THREE.Material): THREE.Mesh {
  const rr = Math.min(r, w / 2, h / 2, d / 2);
  return new THREE.Mesh(shared(`b${w},${h},${d},${rr}`, () => new RoundedBoxGeometry(w, h, d, rr < 0.07 ? seg(2, 1) : seg(4, 2), rr)), mat);
}
export function sphere(r: number, mat: THREE.Material, sx = 1, sy = 1, sz = 1): THREE.Mesh {
  const m = new THREE.Mesh(shared(`s${r}`, () => r < 0.16 ? new THREE.SphereGeometry(r, seg(18, 8), seg(12, 5)) : new THREE.SphereGeometry(r, seg(32, 12), seg(24, 8))), mat);
  m.scale.set(sx, sy, sz);
  return m;
}
export function cyl(rt: number, rb: number, h: number, mat: THREE.Material, n = 24): THREE.Mesh {
  return new THREE.Mesh(shared(`c${rt},${rb},${h},${n}`, () => new THREE.CylinderGeometry(rt, rb, h, seg(n, Math.min(n, 8)))), mat);
}
export function torus(r: number, tube: number, mat: THREE.Material, arc = Math.PI * 2): THREE.Mesh {
  return new THREE.Mesh(shared(`t${r},${tube},${arc}`, () => new THREE.TorusGeometry(r, tube, tube < 0.045 ? seg(8, 4) : seg(16, 6), Math.max(6, Math.round((seg(r < 0.2 ? 28 : 48, 14) * arc) / (Math.PI * 2))), arc)), mat);
}
/** 점들을 잇는 둥근 관 (더듬이, 꼬리 등) */
export function tube(points: [number, number, number][], r: number, mat: THREE.Material): THREE.Mesh {
  return new THREE.Mesh(shared(`u${r}:${points.join(';')}`, () => {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    return new THREE.TubeGeometry(curve, seg(20, 8), r, seg(12, r < 0.07 ? 5 : 6), false);
  }), mat);
}

export function at<T extends THREE.Object3D>(o: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): T {
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  return o;
}
export function group(...parts: THREE.Object3D[]): THREE.Group {
  const g = new THREE.Group();
  for (const p of parts) g.add(p);
  return g;
}

/** 반쪽 공: 아래 반(입)이나 위 반(눈꺼풀). 자른 면이 평평하다 */
export function half(r: number, mat: THREE.Material, top = false, sx = 1, sy = 1, sz = 1): THREE.Mesh {
  const m = new THREE.Mesh(shared(`h${r}${top}`, () => new THREE.SphereGeometry(r, seg(28, 14), seg(14, 6), 0, Math.PI * 2, top ? 0 : Math.PI / 2, Math.PI / 2)), mat);
  m.scale.set(sx, sy, sz);
  return m;
}
export function cone(r: number, h: number, mat: THREE.Material, n = 16): THREE.Mesh {
  return new THREE.Mesh(shared(`k${r},${h},${n}`, () => new THREE.ConeGeometry(r, h, seg(n, Math.min(n, 8)))), mat);
}
/** 스스로 빛나는 재질 (표시등, 불꽃) */
export function glow(color: number, power = 1.2): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: power, roughness: 0.3 });
}
/** 납작하고 둥근 하트 (너비 ≈ 2r) */
export function heart(r: number, mat: THREE.Material): THREE.Mesh {
  return new THREE.Mesh(shared(`v${r}`, () => {
    const h = new THREE.Shape();
    h.moveTo(0, -r);
    h.bezierCurveTo(-r * 1.5, r * 0.05, -r * 0.95, r * 1.15, 0, r * 0.45);
    h.bezierCurveTo(r * 0.95, r * 1.15, r * 1.5, r * 0.05, 0, -r);
    return new THREE.ExtrudeGeometry(h, { depth: r * 0.35, bevelEnabled: true, bevelSize: r * 0.15, bevelThickness: r * 0.15, bevelSegments: 2, curveSegments: 8 }).translate(0, 0, -r * 0.17);
  }), mat);
}
/** 번개 무늬 */
export function bolt(size: number, mat: THREE.Material): THREE.Mesh {
  return new THREE.Mesh(shared(`z${size}`, () => {
    const b = new THREE.Shape(([[0.12, 0.5], [-0.3, -0.06], [-0.03, -0.06], [-0.12, -0.5], [0.3, 0.08], [0.03, 0.08]] as const).map(([x, y]) => new THREE.Vector2(x * size, y * size)));
    return new THREE.ExtrudeGeometry(b, { depth: size * 0.12, bevelEnabled: false });
  }), mat);
}

const INK = plastic(0x2a2230, 0.12);
const WHITE = plastic(0xffffff, 0.15);
const CHEEK = plastic(0xff9aac, 0.6);
const TONGUE = plastic(0xff7f93, 0.4);

export type FaceOpts = {
  /** 눈 사이 간격 */
  spread?: number;
  /** 어두운 바탕 위라 흰자를 둔다 */
  light?: boolean;
  mouth?: 'smile' | 'open' | 'o' | 'grr';
  /** 눈동자 색. 적은 흰자 + 색 눈동자라 까만 눈의 가전과 한눈에 구별된다 */
  iris?: number;
  /** 눈꺼풀 색: 반쯤 덮어 심술궂은 눈매가 된다 */
  lid?: number;
  /** 둥근 몸에 붙일 때 몸의 반지름: 눈·볼이 곡면을 따라 돌아간다 */
  curve?: number;
};

/**
 * 얼굴: 반짝이는 큰 눈 두 개 + 볼터치 + 입. 앞(+z)을 본다.
 * s: 크기. 눈은 깜빡일 수 있게 part('eye')로 묶는다
 */
export function face(s = 1, opts: FaceOpts = {}): THREE.Group {
  const spread = (opts.spread ?? 0.26) * s;
  const mouth = opts.mouth ?? 'smile';
  const sclera = opts.light || opts.iris !== undefined;
  const line = opts.light ? WHITE : INK;
  const g = new THREE.Group();
  /** x만큼 옆에 붙은 것을 곡면을 따라 뒤로 물리고 돌린다 */
  const bend = <T extends THREE.Object3D>(o: T, x: number, y: number, z = 0, rz = 0): T => {
    const a = opts.curve ? Math.asin(Math.min(0.95, Math.abs(x) / opts.curve)) * Math.sign(x) : 0;
    return at(o, x, y, z - (opts.curve ? opts.curve * (1 - Math.cos(a)) : 0), 0, a, rz);
  };
  for (const side of [-1, 1]) {
    const eye = new THREE.Group();
    if (sclera) {
      // 곡면에 붙은 눈은 바깥을 향하므로 눈동자를 안쪽으로 모아 앞을 보게 한다
      const inward = (opts.curve ? 0.034 : 0.016) * s;
      const iris = plastic(opts.iris ?? 0x3fb6d8, 0.2);
      eye.add(
        sphere(0.128 * s, WHITE, 1, 1.22, 0.42),
        at(sphere(0.086 * s, iris, 1, 1.15, 0.35), -side * inward, -0.008 * s, 0.032 * s),
        at(sphere(0.056 * s, INK, 1, 1.2, 0.35), -side * inward * 1.15, -0.004 * s, 0.047 * s),
        at(sphere(0.028 * s, WHITE, 1, 1, 0.5), -side * inward - 0.028 * s, 0.04 * s, 0.062 * s),
      );
      if (opts.lid !== undefined) eye.add(at(half(0.14 * s, plastic(opts.lid, 0.35), true, 1, 1.2, 0.52), 0, 0.03 * s, 0, 0, 0, side * 0.36));
    } else {
      eye.add(
        sphere(0.122 * s, INK, 1, 1.28, 0.42),
        at(sphere(0.066 * s, plastic(0x6a4a80, 0.2), 1, 0.62, 0.3), 0, -0.078 * s, 0.03 * s), // 아래쪽에 비친 빛
        at(sphere(0.046 * s, WHITE, 1, 1.1, 0.5), -0.036 * s, 0.062 * s, 0.043 * s),
        at(sphere(0.02 * s, WHITE, 1, 1, 0.5), 0.042 * s, -0.03 * s, 0.05 * s),
      );
    }
    g.add(bend(part('eye', eye), side * spread, 0.03 * s));
    g.add(bend(sphere(0.07 * s, CHEEK, 1.35, 0.75, 0.25), side * (spread + 0.13 * s), -0.13 * s));
  }
  if (mouth === 'smile') g.add(at(torus(0.07 * s, 0.019 * s, line, Math.PI), 0, -0.09 * s, 0.012 * s, 0, 0, Math.PI));
  if (mouth === 'open') g.add(at(half(0.095 * s, plastic(0x7a2a3c, 0.4), false, 1, 1.15, 0.3), 0, -0.075 * s, 0.008 * s), at(sphere(0.05 * s, TONGUE, 1.1, 0.7, 0.35), 0, -0.145 * s, 0.022 * s));
  if (mouth === 'o') g.add(at(sphere(0.052 * s, plastic(0x7a2a3c, 0.4), 1, 1.25, 0.35), 0, -0.13 * s, 0.01 * s));
  if (mouth === 'grr') {
    g.add(at(torus(0.085 * s, 0.021 * s, line, Math.PI), 0, -0.18 * s, 0.014 * s));
    // 삐죽 나온 송곳니와 화난 눈썹
    for (const side of [-1, 1]) {
      g.add(at(cone(0.026 * s, 0.07 * s, WHITE, 8), side * 0.05 * s, -0.095 * s, 0.03 * s));
      g.add(bend(rbox(0.2 * s, 0.045 * s, 0.045 * s, 0.02 * s, line), side * spread, 0.205 * s, 0.03 * s, side * 0.38));
    }
  }
  return g;
}

/**
 * 짧은 팔다리: 무릎까지 오는 다리와 둥근 신발, 어깨에서 내려온 팔과 벙어리장갑 손.
 * 다리·팔은 part()로 표시해 걷고 흔들 수 있다
 */
export function limbs(mat: THREE.Material, opts: { width?: number; arms?: boolean; y?: number; shoe?: number; hand?: number } = {}): THREE.Group {
  const w = opts.width ?? 0.28;
  const y = opts.y ?? 0;
  const base = (mat as THREE.MeshStandardMaterial).color;
  const shoe = opts.shoe !== undefined ? plastic(opts.shoe, 0.35) : plastic(base.clone().multiplyScalar(0.62).getHex(), 0.35);
  const hand = opts.hand !== undefined ? plastic(opts.hand, 0.35) : mat;
  const g = new THREE.Group();
  for (const side of [-1, 1]) {
    const leg = group(at(cyl(0.085, 0.1, 0.24, mat), 0, -0.13, 0), at(sphere(0.145, shoe, 1, 0.68, 1.35), 0, -0.23, 0.055), at(rbox(0.25, 0.05, 0.36, 0.025, WHITE), 0, -0.29, 0.055));
    g.add(at(part(side < 0 ? 'legL' : 'legR', leg), side * w, y + 0.31, 0));
    if (opts.arms !== false) {
      const arm = group(tube([[0, 0, 0], [side * 0.11, -0.05, 0.03], [side * 0.17, -0.17, 0.08]], 0.065, mat), at(sphere(0.115, hand), side * 0.18, -0.22, 0.1), at(sphere(0.05, hand), side * 0.09, -0.19, 0.16));
      g.add(at(part(side < 0 ? 'armL' : 'armR', arm), side * (w + 0.13), y + 0.52, 0.04));
    }
  }
  return g;
}

/**
 * 가전 수비대 표식: 몸 뒤에서 나와 바닥에 늘어진 전선 꼬리 + 콘센트 플러그.
 * 3/4 시점(오른쪽 앞에서 봄)에서 보이도록 오른쪽 뒤로 휘어진다. 플러그 위 작은 불(plugLed)이 레벨을 보여 준다
 */
export function plugTail(opts: { y?: number; z?: number; lit?: boolean } = {}): THREE.Group {
  const y = opts.y ?? 0.42, z = opts.z ?? -0.22;
  const cord = plastic(0x3a3440, 0.35);
  const g = group(tube([[0, y, z], [0.12, y - 0.18, z - 0.25], [0.38, 0.07, z - 0.38], [0.62, 0.06, z - 0.22]], 0.045, cord));
  const body = rbox(0.24, 0.17, 0.2, 0.06, plastic(0xffffff, 0.3));
  body.name = 'plugBody';
  const plug = group(
    body,
    at(rbox(0.04, 0.035, 0.12, 0.01, new THREE.MeshStandardMaterial({ color: 0xd8b04a, roughness: 0.25, metalness: 0.8 })), -0.05, 0, 0.14),
    at(rbox(0.04, 0.035, 0.12, 0.01, new THREE.MeshStandardMaterial({ color: 0xd8b04a, roughness: 0.25, metalness: 0.8 })), 0.05, 0, 0.14),
  );
  // 레벨 불빛: 게임에서는 Board3D가 이름(plugLed)으로 찾아 레벨에 맞게 색을 바꾼다
  const led = at(sphere(0.06, new THREE.MeshStandardMaterial({ color: opts.lit ? 0x6aff8a : 0x55525e, emissive: opts.lit ? 0x3aff6a : 0x000000, emissiveIntensity: 1.2, roughness: 0.3 })), 0, 0.1, 0);
  led.name = 'plugLed';
  plug.add(led);
  plug.scale.setScalar(1.35);
  g.add(at(plug, 0.74, 0.11, z - 0.12, 0, 1.2, 0));
  return g;
}

export type Expression = 'normal' | 'happy' | 'angry' | 'surprised';

/**
 * 디지털 얼굴: 어두운 화면 위에 빛나는 픽셀 눈. 표정을 바꿔 끼울 수 있다.
 * (가전 몸에 화면이 달린 느낌. face()와 같은 크기 기준으로 앞(+z)을 본다)
 */
export function screenFace(s = 1, expr: Expression = 'normal', color = 0x6ff2ff): THREE.Group {
  const glow = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.1, roughness: 0.3 });
  const panel = new THREE.MeshStandardMaterial({ color: 0x1f2633, roughness: 0.15, metalness: 0.3 });
  const g = group(at(rbox(0.78 * s, 0.46 * s, 0.05 * s, 0.1 * s, panel), 0, 0, 0));
  const z = 0.035 * s;
  for (const side of [-1, 1]) {
    const x = side * 0.19 * s;
    if (expr === 'normal') g.add(at(rbox(0.11 * s, 0.17 * s, 0.03 * s, 0.04 * s, glow), x, 0.03 * s, z));
    if (expr === 'surprised') g.add(at(torus(0.07 * s, 0.022 * s, glow), x, 0.03 * s, z));
    if (expr === 'happy') g.add(at(torus(0.075 * s, 0.024 * s, glow, Math.PI), x, 0, z)); // ^ ^
    if (expr === 'angry') g.add(at(rbox(0.16 * s, 0.05 * s, 0.03 * s, 0.02 * s, glow), x, 0.03 * s, z, 0, 0, side * 0.45)); // > <
  }
  // 입: 작은 픽셀 줄
  if (expr === 'happy' || expr === 'normal') g.add(at(torus(0.06 * s, 0.018 * s, glow, Math.PI), 0, -0.1 * s, z, 0, 0, Math.PI));
  if (expr === 'angry') g.add(at(rbox(0.14 * s, 0.03 * s, 0.03 * s, 0.01 * s, glow), 0, -0.13 * s, z));
  if (expr === 'surprised') g.add(at(sphere(0.035 * s, glow, 1, 1, 0.4), 0, -0.13 * s, z));
  return g;
}

/** 머리 위 안테나: 휘청한 줄기 + 빛나는 공. 레벨에 따라 색을 바꿀 수 있다 */
export function antenna(color = 0xff5a7a, height = 0.45): THREE.Group {
  const tip = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, roughness: 0.3 });
  return group(
    tube([[0, 0, 0], [0.03, height * 0.5, 0], [0.1, height, 0.02]], 0.025, plastic(0x3a3440, 0.35)),
    at(sphere(0.09, tip), 0.1, height + 0.06, 0.02),
    at(cyl(0.07, 0.09, 0.05, plastic(0x3a3440, 0.35)), 0, 0.02, 0),
  );
}
