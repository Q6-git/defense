// 가전과 적의 3D 모델. 게임의 3D 화면(src/view3d/board.ts)과 그림 렌더링(scripts/render3d.cjs)이 같이 쓴다.
// 모델은 원점(발바닥 가운데)에 서 있고 앞(+z)을 본다.
import * as THREE from 'three';
import { at, bolt, cone, cyl, face, glow, group, half, heart, limbs, metal, plastic, plugTail, rbox, sphere, torus, tube } from './kit';
import { part } from './rig';

type Model = () => THREE.Object3D;

/** 2등신 가전 공통 몸: 허리띠와 단추가 있는 짧은 몸통 + 팔다리 + 머리 + 플러그 꼬리 */
function appliance(head: THREE.Object3D, bodyColor: number, headY = 1.05, limbColor = bodyColor, trim = 0xffd35a): THREE.Group {
  const body = plastic(bodyColor);
  return group(
    at(rbox(0.74, 0.34, 0.52, 0.15, body), 0, 0.42, 0),
    at(rbox(0.76, 0.07, 0.54, 0.03, plastic(new THREE.Color(bodyColor).multiplyScalar(0.62).getHex())), 0, 0.35, 0),
    at(sphere(0.055, metal(trim), 1, 1, 0.5), 0, 0.35, 0.275),
    limbs(plastic(limbColor), { width: 0.22 }),
    at(head, 0, headY, 0),
    plugTail(),
  );
}
const DARK = 0x3a3440;

// ───────── 가전 (2등신: 큰 가전 머리 + 짧은 몸과 다리)

const toaster: Model = () => {
  // 토스터: 주황 몸 + 크롬 테, 쏠 때마다 버터 바른 식빵 두 장이 튀어 오른다
  const body = plastic(0xf08a3c, 0.25);
  const chrome = metal(0xe2e7ee);
  const bread = plastic(0xffd993, 0.7);
  const crust = plastic(0xb8702e, 0.7);
  const head = group(
    rbox(1.32, 0.98, 0.88, 0.26, body),
    at(rbox(1.34, 0.12, 0.9, 0.06, chrome), 0, -0.4, 0), // 아래 크롬 띠
    at(rbox(1.08, 0.1, 0.62, 0.05, chrome), 0, 0.47, 0), // 윗면 금속판
    at(rbox(0.05, 0.4, 0.1, 0.02, plastic(DARK)), 0.66, 0.08, 0), // 레버 홈
    at(part('pop', rbox(0.16, 0.14, 0.24, 0.06, chrome)), 0.72, -0.02, 0), // 레버
    at(cyl(0.09, 0.09, 0.06, chrome), 0.44, -0.22, 0.45, Math.PI / 2), at(rbox(0.025, 0.09, 0.03, 0.01, plastic(0xe5484d)), 0.44, -0.2, 0.49), // 굽기 다이얼
    at(face(1.15, { mouth: 'open' }), -0.03, 0.04, 0.445),
  );
  for (const x of [-0.25, 0.25]) {
    head.add(at(rbox(0.42, 0.03, 0.2, 0.01, plastic(DARK)), x, 0.515, 0));
    const slice = group(at(rbox(0.4, 0.44, 0.12, 0.1, crust), 0, 0, 0), at(rbox(0.32, 0.36, 0.14, 0.08, bread), 0, 0.0, 0));
    if (x > 0) slice.add(at(rbox(0.13, 0.12, 0.05, 0.03, plastic(0xffe14a, 0.25)), 0.02, 0.1, 0.075, 0, 0, 0.25)); // 버터
    head.add(at(part('pop', slice), x, 0.6, 0, 0, 0, x * -0.12));
  }
  return appliance(head, 0xfff1dc, 1.06, 0xfff1dc, 0xf08a3c);
};

const fan: Model = () => {
  // 선풍기: 민트색 망 안에서 분홍 꽃잎 날개가 돌고, 가운데 노란 얼굴 (파스텔 꽃 바람개비)
  const mint = plastic(0x6fd3bd, 0.25);
  const petals = part('spin', new THREE.Group());
  for (let i = 0; i < 6; i++) {
    const t = (i / 6) * Math.PI * 2 + Math.PI / 2;
    petals.add(at(sphere(0.21, plastic(i % 2 ? 0xffa8c0 : 0xffc2d3, 0.3), 1, 1.4, 0.3), Math.cos(t) * 0.42, Math.sin(t) * 0.42, 0, 0, 0.25, t - Math.PI / 2));
  }
  const head = group(at(torus(0.7, 0.07, mint), 0, 0, 0.06), at(torus(0.7, 0.05, plastic(0x4fb8a0)), 0, 0, -0.1), at(petals, 0, 0, 0.02));
  // 뒤쪽 안전망 살과 모터
  for (let i = 0; i < 4; i++) head.add(at(rbox(1.4, 0.025, 0.025, 0.01, mint), 0, 0, -0.13, 0, 0, (i * Math.PI) / 4));
  head.add(at(sphere(0.24, mint, 1, 1, 0.9), 0, 0, -0.18), at(sphere(0.34, plastic(0xffe27a, 0.3), 1, 1, 0.62), 0, 0, 0.12), at(face(0.98, { spread: 0.17, mouth: 'open', curve: 0.42 }), 0, 0.01, 0.33));
  // 줄기에 돋은 잎 두 장
  const leaf = plastic(0x58b86a, 0.35);
  return group(
    at(cyl(0.075, 0.075, 0.42, mint), 0, 0.74, 0),
    at(sphere(0.13, leaf, 1.5, 0.35, 0.8), 0.17, 0.72, 0.03, 0, 0, 0.5), at(sphere(0.13, leaf, 1.5, 0.35, 0.8), -0.17, 0.66, 0.03, 0, 0, -0.5),
    at(rbox(0.68, 0.32, 0.5, 0.15, mint), 0, 0.42, 0),
    ...[-0.15, 0, 0.15].map((x, i) => at(cyl(0.05, 0.05, 0.05, plastic([0xff8fb0, 0xffe27a, 0xffffff][i])), x, 0.42, 0.25, Math.PI / 2)), // 바람 세기 단추
    limbs(plastic(0xfff3dc), { width: 0.21, shoe: 0xff9ab5 }),
    at(head, 0, 1.4, 0),
    plugTail(),
  );
};

const microwave: Model = () => {
  // 전자레인지: 흰 몸 + 까만 유리문에 뜬 얼굴 + 초록 시계 + 손잡이
  const shell = plastic(0xf1f2f7, 0.22);
  const glass = new THREE.MeshStandardMaterial({ color: 0x2c3442, roughness: 0.08, metalness: 0.3 });
  const trim = metal(0xb9bfcc);
  const head = group(
    rbox(1.5, 0.98, 0.92, 0.2, shell),
    at(rbox(1.0, 0.8, 0.05, 0.12, trim), -0.2, 0, 0.45),
    at(rbox(0.93, 0.73, 0.06, 0.11, glass), -0.2, 0, 0.46),
    at(rbox(0.05, 0.5, 0.05, 0.02, trim), 0.32, 0, 0.52), // 문 손잡이
    at(face(1.08, { light: true }), -0.2, 0.02, 0.495),
    at(rbox(0.28, 0.76, 0.05, 0.06, plastic(0xd3d6e0)), 0.53, 0, 0.45),
    at(rbox(0.2, 0.12, 0.03, 0.02, plastic(0x223028)), 0.53, 0.26, 0.475),
    ...[-0.045, 0.045].map((x) => at(rbox(0.055, 0.07, 0.02, 0.01, glow(0x5cffa0)), 0.53 + x, 0.26, 0.49)),
    at(cyl(0.085, 0.085, 0.06, trim), 0.53, -0.22, 0.49, Math.PI / 2), at(rbox(0.02, 0.09, 0.03, 0.01, plastic(0xff6b5a)), 0.53, -0.19, 0.525),
  );
  for (const y of [0.1, 0]) for (const x of [-0.05, 0.05]) head.add(at(sphere(0.032, plastic(0x7a7f8f), 1, 1, 0.5), 0.53 + x, y, 0.48));
  // 옆면 환기구, 뚜껑 위 김 두 가닥
  for (const x of [-1, 1]) for (const y of [0.15, 0.03, -0.09]) head.add(at(rbox(0.03, 0.05, 0.4, 0.015, plastic(0xa9aebb)), x * 0.75, y, -0.05));
  return appliance(head, 0xd9dbe6, 1.07, 0xb9bccb, 0x5cffa0);
};

const vacuum: Model = () => {
  // 로봇청소기: 납작한 원반 머리 + 범퍼 + 레이저 탑 + 파란 표시 띠, 양옆 회전 솔
  const shell = plastic(0x4d5163, 0.2);
  const head = group(
    cyl(0.74, 0.79, 0.44, shell, 40),
    at(torus(0.7, 0.07, shell), 0, 0.2, 0, Math.PI / 2), // 둥글린 윗모서리
    at(torus(0.79, 0.07, plastic(0x2c2e38, 0.5)), 0, -0.15, 0, Math.PI / 2), // 고무 범퍼
    at(cyl(0.56, 0.56, 0.03, plastic(0x5e6378, 0.15), 36), 0, 0.27, 0),
    at(torus(0.45, 0.018, glow(0x5fd8ff, 1.5)), 0, 0.285, 0, Math.PI / 2),
    at(cyl(0.2, 0.22, 0.14, plastic(0x2c2e38, 0.2)), 0, 0.33, -0.1), at(cyl(0.21, 0.21, 0.03, metal(0xaab2c6)), 0, 0.41, -0.1),
    at(sphere(0.05, glow(0x6aff8a, 1.5)), 0.32, 0.29, 0.18),
    at(face(1.3, { light: true, curve: 0.8, mouth: 'smile' }), 0, 0.05, 0.775),
  );
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) head.add(at(rbox(0.26, 0.03, 0.05, 0.015, plastic(0xffc93a, 0.6)), s * 0.72, -0.24, 0.32, 0, (i * Math.PI) / 3, 0));
  return appliance(head, 0x9aa0b6, 0.98, 0x9aa0b6, 0x5fd8ff);
};

const wifi: Model = () => {
  // 공유기: 납작한 상자 + 끝이 빛나는 안테나 세 개 + 머리 위로 퍼지는 신호 물결
  const shell = plastic(0x3fbf8f, 0.22);
  const dark = plastic(0x2f3a44, 0.3);
  const sig = glow(0x9affd0, 1.3);
  const head = group(rbox(1.34, 0.6, 0.84, 0.2, shell), at(rbox(1.36, 0.08, 0.86, 0.04, plastic(0xe8f6ef)), 0, -0.2, 0), at(face(1.05, { mouth: 'open' }), 0, 0.05, 0.42));
  for (const [x, rz] of [[-0.48, 0.28], [0, 0], [0.48, -0.28]] as const) {
    const ant = group(at(cyl(0.075, 0.085, 0.12, dark), 0, 0.02, 0), at(cyl(0.045, 0.06, 0.66, dark), 0, 0.36, 0), at(sphere(0.085, sig), 0, 0.72, 0));
    head.add(at(ant, x, 0.3, -0.22, 0, 0, rz));
  }
  const wave = part('float', group(...[0.12, 0.22].map((r) => at(torus(r, 0.03, sig, Math.PI / 2), 0, 0, 0, 0, 0, Math.PI / 4))));
  head.add(at(wave, 0.24, 0.62, 0.1));
  for (const x of [-0.45, -0.33, 0.33, 0.45]) head.add(at(sphere(0.032, x > 0.4 ? glow(0xffd35a, 1.4) : sig), x, -0.2, 0.435));
  return appliance(head, 0xe8f6ef, 1.02, 0xe8f6ef, 0x3fbf8f);
};

const washer: Model = () => {
  // 동전 세탁기: 크림색 노란 몸 + 물이 찰랑이는 둥근 유리문 + 동전 투입구, 머리 위에 금화 더미 (흰 식기세척기와 헷갈리지 않게)
  const gold = metal(0xf5c542), rimGold = metal(0xd99a1f);
  const water = plastic(0x8fd8f8, 0.08);
  const head = group(
    rbox(1.24, 1.22, 0.98, 0.2, plastic(0xffe08a, 0.25)),
    at(rbox(1.12, 0.24, 0.05, 0.06, plastic(0xc9862a, 0.3)), 0, 0.43, 0.48),
    at(rbox(0.26, 0.15, 0.04, 0.03, metal(0xe6ebf2)), 0.34, 0.43, 0.505), at(rbox(0.15, 0.035, 0.03, 0.01, plastic(0x3a2a20)), 0.34, 0.43, 0.53),
    at(cyl(0.06, 0.06, 0.05, plastic(0xfff6dc)), -0.38, 0.43, 0.51, Math.PI / 2), at(sphere(0.035, glow(0x7affa0)), -0.2, 0.43, 0.51),
    at(torus(0.4, 0.075, metal(0xe2e7ee)), 0, -0.13, 0.49),
    at(cyl(0.38, 0.38, 0.05, plastic(0xd6f1fd, 0.06), 32), 0, -0.13, 0.485, Math.PI / 2),
    at(half(0.36, water, false, 1, 0.95, 0.16), 0, -0.13, 0.5, 0, 0, 0.08),
    at(face(0.84, { spread: 0.19, mouth: 'open' }), 0, -0.1, 0.545),
    ...([[-0.24, 0.02, 0.04], [0.26, 0.08, 0.03], [0.2, -0.33, 0.035]] as const).map(([x, y, r]) => at(sphere(r, plastic(0xffffff, 0.1), 1, 1, 0.5), x, y - 0.1, 0.54)),
  );
  const coin = () => group(cyl(0.18, 0.18, 0.065, rimGold, 28), cyl(0.145, 0.145, 0.08, gold, 28));
  for (let i = 0; i < 4; i++) head.add(at(coin(), -0.25 + (i % 2) * 0.05, 0.645 + i * 0.072, 0, 0, 0, i === 3 ? 0.12 : 0));
  head.add(at(coin(), 0.22, 0.645, 0.08), at(coin(), 0.27, 0.717, 0.05));
  head.add(at(part('pop', group(at(coin(), 0, 0, 0, Math.PI / 2))), 0.02, 0.8, 0.12, 0, 0.5, 0)); // 서 있는 금화
  return appliance(head, 0xc9862a, 1.13, 0xfff6dc);
};

const stove: Model = () => {
  // 가스레인지: 몸통 + 위에 화구 두 개(너울거리는 파란 불꽃) + 쇠 받침 + 손잡이
  const shell = plastic(0xe8603a, 0.22);
  const outer = glow(0x1f7dff, 0.7), inner = glow(0x9fe0ff, 0.7);
  const iron = metal(0x6a7084);
  const head = group(rbox(1.34, 0.88, 0.94, 0.22, shell), at(rbox(1.2, 0.09, 0.82, 0.04, plastic(DARK, 0.2)), 0, 0.45, 0), at(rbox(1.36, 0.07, 0.96, 0.03, metal(0xe2e7ee)), 0, 0.36, 0), at(face(1.1, { mouth: 'open' }), 0, 0.02, 0.475));
  for (const x of [-0.3, 0.3]) {
    head.add(at(cyl(0.13, 0.15, 0.07, iron), x, 0.52, 0));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      head.add(at(part('flame', group(at(sphere(0.07, outer), 0, 0.06, 0), at(cone(0.062, 0.17, outer, 12), 0, 0.15, 0), at(sphere(0.045, inner, 1, 1.4, 1), 0, 0.06, 0.04))), x + Math.cos(a) * 0.14, 0.54, Math.sin(a) * 0.14));
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      head.add(at(rbox(0.2, 0.035, 0.035, 0.01, iron), x + Math.cos(a) * 0.19, 0.6, Math.sin(a) * 0.19, 0, -a, 0), at(rbox(0.035, 0.12, 0.035, 0.01, iron), x + Math.cos(a) * 0.27, 0.55, Math.sin(a) * 0.27));
    }
  }
  for (const x of [-0.45, 0.45]) head.add(at(cyl(0.085, 0.085, 0.07, plastic(DARK, 0.25)), x, -0.29, 0.48, Math.PI / 2), at(rbox(0.025, 0.1, 0.03, 0.01, plastic(0xffffff)), x, -0.27, 0.52, 0, 0, x));
  return appliance(head, 0xfff1dc, 1.07, 0xfff1dc, 0xe8603a);
};

const strip: Model = () => {
  // 멀티탭: 길쭉한 막대 머리 + 콘센트 구멍 + 켜진 스위치 + 머리 위로 튀는 번개
  const shell = plastic(0xfafafa, 0.2);
  const amber = glow(0xffc52a, 1.0);
  const head = group(rbox(1.56, 0.56, 0.64, 0.2, shell), at(rbox(1.58, 0.1, 0.66, 0.05, plastic(0xf2c230, 0.25)), 0, -0.17, 0), at(face(0.98, { spread: 0.22, mouth: 'open' }), -0.3, 0.04, 0.325));
  for (const x of [-0.45, -0.02, 0.4]) {
    head.add(at(cyl(0.16, 0.16, 0.04, plastic(0xd9dbe6), 24), x, 0.28, 0), at(cyl(0.125, 0.125, 0.05, plastic(0xf4f5fa), 24), x, 0.28, 0));
    for (const dx of [-0.05, 0.05]) head.add(at(cyl(0.024, 0.024, 0.03, plastic(0x2a2230), 8), x + dx, 0.3, 0));
  }
  head.add(at(rbox(0.22, 0.3, 0.06, 0.05, plastic(DARK, 0.3)), 0.5, 0.04, 0.32), at(rbox(0.15, 0.22, 0.07, 0.04, amber, ), 0.5, 0.04, 0.34, -0.12));
  head.add(at(part('float', bolt(0.42, amber)), 0.4, 0.66, 0, 0, 0, -0.15), at(part('float', bolt(0.28, amber)), -0.42, 0.56, 0.05, 0, 0, 0.2));
  return appliance(head, 0xf2c230, 1.02, 0xfafafa, 0xfafafa);
};

const battery: Model = () => {
  // 보조배터리: 둥근 직육면체 + 충전 막대 표시 + 번개 무늬 + 금속 단자
  const shell = plastic(0x7ac74f, 0.22);
  const bar = glow(0xb6ff5a, 1.1);
  const head = group(
    rbox(1.04, 1.28, 0.66, 0.24, shell),
    at(rbox(1.06, 0.1, 0.68, 0.05, plastic(0xf0f7e8)), 0, -0.45, 0),
    at(rbox(0.76, 0.34, 0.05, 0.08, plastic(0x26331f, 0.15)), 0, 0.36, 0.325),
    at(face(1.02, { spread: 0.24, mouth: 'open' }), 0, -0.1, 0.335),
    at(rbox(0.4, 0.13, 0.32, 0.05, metal(0xd5dbe4)), 0, 0.68, 0), at(rbox(0.26, 0.05, 0.05, 0.02, plastic(DARK)), 0, 0.68, 0.15),
  );
  for (let i = 0; i < 4; i++) head.add(at(rbox(0.12, 0.2, 0.03, 0.03, bar), -0.24 + i * 0.16, 0.36, 0.352));
  for (const s of [-1, 1]) head.add(at(bolt(0.4, plastic(0xffe14a, 0.25)), s * 0.52, 0.02, 0, 0, s * Math.PI / 2, 0));
  return appliance(head, 0x5aa83a, 1.17, 0xf0f7e8);
};

const swatter: Model = () => {
  // 전기 모기채: 빨간 타원 테 + 전기가 흐르는 그물 머리, 손잡이에 얼굴 (파란 선풍기와 헷갈리지 않게 빨강)
  const frame = plastic(0xe5484d, 0.22);
  const zap = glow(0xffe24a, 1.0);
  const net = new THREE.MeshStandardMaterial({ color: 0xfff6e6, emissive: 0xffe0a0, emissiveIntensity: 0.3, transparent: true, opacity: 0.45, roughness: 0.3 });
  const racket = group(at(torus(0.62, 0.08, frame), 0, 0, 0), at(torus(0.55, 0.02, metal(0xffffff)), 0, 0, 0.02), at(cyl(0.6, 0.6, 0.02, net, 32), 0, 0, 0, Math.PI / 2));
  racket.scale.set(1, 1.25, 1);
  for (const k of [-0.4, -0.2, 0, 0.2, 0.4]) {
    const len = 2 * Math.sqrt(0.58 * 0.58 - k * k);
    racket.add(at(rbox(0.024, len, 0.03, 0.01, zap), k, 0, 0.02), at(rbox(len, 0.024, 0.03, 0.01, zap), 0, k, 0.02));
  }
  racket.add(at(part('float', bolt(0.4, glow(0xffffff, 1.2))), 0.12, 0.12, 0.08, 0, 0, -0.2));
  const grip = group(rbox(0.84, 0.72, 0.56, 0.24, plastic(0xf4f7fb, 0.22)), at(rbox(0.5, 0.12, 0.4, 0.05, frame), 0, 0.36, 0), at(face(1.08, { spread: 0.2, mouth: 'open' }), 0, 0.04, 0.285));
  return appliance(group(at(racket, 0, 0.66, 0), at(grip, 0, -0.4, 0)), 0xe5484d, 1.27, 0xf4f7fb);
};

const iron: Model = () => {
  // 다리미: 앞코가 뾰족한 발바닥 모양을 위로 뽑은 몸 + 금속 바닥판 + 위쪽 손잡이. 얼굴은 옆면(앞쪽)
  const foot = (scale: number) => {
    const sh = new THREE.Shape();
    sh.moveTo(-0.7 * scale, -0.42 * scale);
    sh.lineTo(0.3 * scale, -0.42 * scale);
    sh.quadraticCurveTo(0.8 * scale, -0.2 * scale, 0.82 * scale, 0);
    sh.quadraticCurveTo(0.8 * scale, 0.2 * scale, 0.3 * scale, 0.42 * scale);
    sh.lineTo(-0.7 * scale, 0.42 * scale);
    sh.quadraticCurveTo(-0.8 * scale, 0, -0.7 * scale, -0.42 * scale);
    return sh;
  };
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(foot(1), { depth: 0.42, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 4 }).rotateX(-Math.PI / 2), plastic(0x9fb0c9, 0.22));
  const sole = new THREE.Mesh(new THREE.ExtrudeGeometry(foot(1.06), { depth: 0.08, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03 }).rotateX(-Math.PI / 2), metal(0xd8dde6));
  const blue = plastic(0x3a6fd0, 0.22);
  const steam = plastic(0xffffff, 0.6);
  const head = group(
    at(sole, 0, -0.42, 0),
    at(body, 0, -0.3, 0),
    at(rbox(1.2, 0.07, 1.02, 0.03, blue), -0.12, -0.24, 0), // 파란 띠
    at(tube([[-0.55, 0.12, 0], [-0.56, 0.42, 0], [-0.3, 0.56, 0], [0.12, 0.52, 0], [0.38, 0.14, 0]], 0.085, blue), 0, 0, 0), // 손잡이
    at(cyl(0.12, 0.13, 0.08, metal(0xe2e7ee)), -0.08, 0.24, 0), at(rbox(0.03, 0.05, 0.1, 0.01, plastic(0xff6b5a)), -0.08, 0.28, 0.03), // 온도 다이얼
    at(sphere(0.05, glow(0xff7a4a)), 0.42, 0.18, 0.16),
    at(face(1.05, { mouth: 'open' }), -0.1, 0.0, 0.515),
    // 앞코에서 뿜는 김
    ...([[0.78, 0.42, 0.12], [0.9, 0.62, 0.09], [0.82, 0.78, 0.06]] as const).map(([x, y, r]) => at(part('float', sphere(r, steam)), x, y, 0.05)),
  );
  return appliance(head, 0xdfe4ee, 1.07, 0xdfe4ee, 0x3a6fd0);
};

/** 눈꽃 무늬: 가는 막대 세 개를 60도씩, 끝에 작은 가지 */
function snowflake(size: number, mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI) / 3;
    g.add(at(rbox(size, size * 0.14, 0.03, size * 0.05, mat), 0, 0, 0, 0, 0, a));
    for (const s of [-1, 1]) {
      const x = Math.cos(a) * size * 0.32 * s, y = Math.sin(a) * size * 0.32 * s;
      for (const t of [-1, 1]) g.add(at(rbox(size * 0.28, size * 0.1, 0.03, size * 0.04, mat), x, y, 0.005, 0, 0, a + t * 0.8));
    }
  }
  return g;
}

const aircon: Model = () => {
  // 펭귄 에어컨: 남색 등 + 흰 배(앞면) + 주황 부리·발, 머리에 빛나는 눈꽃, 아래 바람 날개
  const navy = plastic(0x2c4a80, 0.22);
  const orange = plastic(0xff9f2a, 0.3);
  const ice = glow(0x9fe8ff, 0.9);
  const head = group(
    rbox(1.58, 0.84, 0.76, 0.28, navy),
    at(rbox(1.28, 0.64, 0.07, 0.24, plastic(0xffffff, 0.25)), 0, -0.02, 0.365),
    at(face(1.05, { spread: 0.25, mouth: 'smile' }), 0, 0.1, 0.405),
    at(cone(0.1, 0.17, orange, 14), 0, 0.0, 0.47, Math.PI / 2), // 부리
    at(rbox(1.2, 0.07, 0.2, 0.03, plastic(0xcfeaff, 0.2)), 0, -0.35, 0.36, -0.4), // 바람 날개
    at(rbox(0.9, 0.05, 0.16, 0.02, plastic(0x1a2c50)), 0, -0.37, 0.28),
    at(part('float', snowflake(0.3, ice)), 0.52, 0.58, 0.05), at(part('float', snowflake(0.18, ice)), 0.2, 0.62, -0.05),
  );
  // 목도리와 날개 팔
  const scarf = plastic(0xe5484d, 0.6);
  return group(
    at(rbox(0.74, 0.34, 0.52, 0.15, navy), 0, 0.42, 0), at(sphere(0.24, plastic(0xffffff, 0.3), 1, 0.65, 0.35), 0, 0.4, 0.22),
    at(torus(0.31, 0.085, scarf), 0, 0.62, 0, Math.PI / 2), at(rbox(0.15, 0.3, 0.07, 0.03, scarf), 0.2, 0.47, 0.32, -0.1, 0, 0.12),
    limbs(orange, { width: 0.21, arms: false, shoe: 0xff9f2a }),
    ...[-1, 1].map((d) => at(part(d < 0 ? 'armL' : 'armR', at(sphere(0.12, navy, 0.6, 1.7, 1), 0, 0, 0)), d * 0.44, 0.42, 0.05, 0, 0, d * 0.45)),
    at(head, 0, 1.12, 0),
    plugTail(),
  );
};

const dishwasher: Model = () => {
  // 식기세척기(전설): 흰 몸 + 남색 조작부 + 모든 모서리 금테, 금 손잡이, 빛나는 표시등과 비눗방울
  const shell = plastic(0xdfe9f2);
  const gold = metal(0xf5c542);
  const bubble = new THREE.MeshStandardMaterial({ color: 0xcfefff, emissive: 0x7fd8ff, emissiveIntensity: 0.35, roughness: 0.05, transparent: true, opacity: 0.7 });
  const head = group(
    rbox(1.25, 1.2, 0.95, 0.16, shell),
    at(rbox(1.15, 0.22, 0.05, 0.05, plastic(0x2f5fa8)), 0, 0.42, 0.47),
    at(rbox(0.6, 0.04, 0.03, 0.02, glow(0x7feaff, 1.4)), -0.1, 0.42, 0.5),
    at(sphere(0.05, glow(0xffd35a, 1.4)), 0.42, 0.42, 0.5),
    at(rbox(0.6, 0.07, 0.07, 0.03, gold), 0, 0.22, 0.5),
    at(face(1.15, { mouth: 'open' }), 0, -0.13, 0.48),
    ...([[0.35, 0.78, 0.1, 0.15], [0.1, 0.9, -0.1, 0.11], [0.52, 1.0, -0.05, 0.08]] as const).map(([x, y, z, r]) => at(part('float', group(sphere(r, bubble), at(sphere(r * 0.25, plastic(0xffffff, 0.1)), -r * 0.45, r * 0.45, r * 0.6))), x, y, z)),
    // 전설의 왕관: 금 접시 위에 보석
    at(cyl(0.3, 0.24, 0.07, gold, 28), -0.28, 0.65, 0), at(part('float', sphere(0.11, glow(0x7feaff, 0.9), 0.8, 1.2, 0.8)), -0.28, 0.85, 0),
  );
  // 모서리 열두 개에 금테 (둥근 모서리 안쪽으로 조금 들여서)
  const t = 0.05, gx = 0.59, gy = 0.565, gz = 0.44;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) head.add(at(rbox(t, 1.12, t, 0.02, gold), sx * gx, 0, sz * gz));
  for (const sy of [-1, 1]) {
    for (const sz of [-1, 1]) head.add(at(rbox(1.17, t, t, 0.02, gold), 0, sy * gy, sz * gz));
    for (const sx of [-1, 1]) head.add(at(rbox(t, t, 0.87, 0.02, gold), sx * gx, sy * gy, 0));
  }
  return appliance(head, 0x2f5fa8, 1.1, 0xdfe9f2);
};

// ───────── 하수구 군단

/** 말랑한 점액 몸 (슬라임 계열 공통) */
const slimeMat = (color: number, opacity = 1) => new THREE.MeshStandardMaterial({ color, roughness: 0.12, metalness: 0, transparent: opacity < 1, opacity });

/** 젖은 광택 점 */
const SHINE = plastic(0xffffff, 0.1);

/** 점액 덩어리: 바닥에 퍼진 치맛자락 + 몸 + 젖은 광택 + 비치는 기포. r: 몸 반지름 */
function blob(color: number, r: number, y: number, sx = 1.15, sy = 0.88): THREE.Group {
  const c = new THREE.Color(color);
  const body = slimeMat(color), skirt = slimeMat(c.clone().multiplyScalar(0.82).getHex()), lite = slimeMat(c.clone().lerp(new THREE.Color(0xffffff), 0.42).getHex());
  const g = group(at(sphere(r, body, sx, sy, 1), 0, y, 0), at(sphere(r, skirt, sx * 1.22, 0.3, 1.2), 0, r * 0.2, 0));
  // 자락 끝의 둥근 방울들
  for (const [a, k] of [[0.3, 0.3], [1.25, 0.24], [2.3, 0.28], [3.6, 0.26], [4.7, 0.22], [5.6, 0.27]] as const) g.add(at(sphere(r * k, skirt, 1.1, 0.6, 1.1), Math.sin(a) * r * sx * 1.12, r * 0.12, Math.cos(a) * r * 1.1));
  g.add(at(sphere(r * 0.15, SHINE, 1.7, 0.6, 0.3), -r * 0.42 * sx, y + r * sy * 0.82, r * 0.34, -1.0, -0.4, 0.45), at(sphere(r * 0.06, SHINE, 1, 0.8, 0.4), -r * 0.68 * sx, y + r * sy * 0.66, r * 0.3, -0.8, -0.8, 0.4)); // 광택
  for (const [x, h, k] of [[0.8, 0.4, 0.1], [0.9, 0.12, 0.07], [-0.88, 0.1, 0.08]] as const) g.add(at(sphere(r * k, lite), x * r * sx, y + h * r * sy, Math.sqrt(Math.max(0, 1 - x * x - h * h)) * r * 0.97));
  return g;
}
/** 출렁이는 정도를 적어 둔다 (rig.ts의 uJelly) */
function jelly<T extends THREE.Object3D>(k: number, o: T): T {
  o.userData.jelly = k;
  return o;
}

const goo: Model = () => {
  // 초록 점액: 정수리가 삐죽 솟고 한쪽으로 흘러내리는 덩어리
  const slime = slimeMat(0x7ad04a);
  return jelly(1, group(
    blob(0x7ad04a, 0.64, 0.56),
    at(sphere(0.24, slime, 1, 1.1, 1), 0.08, 1.08, 0), at(sphere(0.13, slime, 1, 1.3, 1), 0.17, 1.3, 0, 0, 0, -0.5),
    at(face(1.65, { mouth: 'open', spread: 0.2, iris: 0x3f7a1e, curve: 0.72 }), 0, 0.62, 0.6),
  ));
};

const rat: Model = () => {
  // 시궁쥐: 앞니와 수염, 찢어진 귀, 밝은 배
  const fur = plastic(0x9a8f86, 0.65), light = plastic(0xd8cdc0, 0.7);
  const pink = plastic(0xf5a3b3, 0.45);
  const head = group(
    sphere(0.55, fur, 1.12, 1, 1), at(sphere(0.3, light, 1.25, 0.75, 0.8), 0, -0.17, 0.36),
    at(face(1.1, { iris: 0xc83a3a, lid: 0x857a72, spread: 0.23, mouth: 'smile', curve: 0.62 }), 0, 0.12, 0.52),
    at(sphere(0.1, pink, 1.15, 0.85, 1), 0, -0.05, 0.63),
    at(rbox(0.09, 0.15, 0.05, 0.02, plastic(0xfffdf0, 0.2)), -0.05, -0.27, 0.58), at(rbox(0.09, 0.15, 0.05, 0.02, plastic(0xfffdf0, 0.2)), 0.05, -0.27, 0.58),
  );
  for (const side of [-1, 1]) {
    head.add(at(sphere(0.32, fur, 1, 1, 0.35), side * 0.47, 0.44, -0.05, 0, side * 0.25, 0), at(sphere(0.22, pink, 1, 1, 0.3), side * 0.48, 0.44, 0.035, 0, side * 0.25, 0));
    for (const k of [-0.12, 0.08]) head.add(at(rbox(0.36, 0.02, 0.02, 0.008, plastic(0x4a4048)), side * 0.42, -0.13 + k * 0.7, 0.5, 0, -side * 0.35, side * k * 1.6));
  }
  head.add(at(cone(0.09, 0.2, fur, 8), -0.05, 0.56, 0.08, 0.3, 0, 0.3), at(cone(0.08, 0.17, fur, 8), 0.07, 0.56, 0.08, 0.3, 0, -0.3)); // 앞머리
  return group(
    at(sphere(0.4, fur, 1, 0.95, 1.1), 0, 0.5, -0.05), at(sphere(0.29, light, 1, 1, 0.6), 0, 0.47, 0.22),
    limbs(fur, { width: 0.2, shoe: 0xf5a3b3, hand: 0xf5a3b3 }),
    tube([[0, 0.35, -0.4], [-0.15, 0.2, -0.8], [-0.45, 0.3, -1.0], [-0.6, 0.6, -0.95]], 0.055, pink),
    at(head, 0, 1.17, 0.05),
  );
};

const roach: Model = () => {
  // 바퀴벌레: 번들거리는 등딱지 두 장 + 마디 배 + 바삐 움직이는 다리 여섯
  const shell = plastic(0x8f4f22, 0.1), belly = plastic(0xc98a4a, 0.4);
  const dark = plastic(0x4a2c14, 0.3);
  const head = group(sphere(0.56, dark, 1.12, 1, 1), at(sphere(0.42, shell, 1.2, 0.7, 1), 0, 0.26, -0.1), at(face(1.25, { mouth: 'grr', light: true, iris: 0xffb01f, spread: 0.23, curve: 0.62 }), 0, 0.0, 0.53));
  for (const side of [-1, 1]) {
    head.add(tube([[side * 0.2, 0.45, 0.1], [side * 0.35, 0.85, 0.05], [side * 0.7, 1.02, -0.2]], 0.032, dark), at(sphere(0.06, shell), side * 0.7, 1.02, -0.2));
  }
  const g = group(at(sphere(0.56, belly, 1, 0.55, 1.25), 0, 0.42, -0.28), at(head, 0, 1.03, 0.42));
  for (const side of [-1, 1]) {
    g.add(at(sphere(0.6, shell, 0.62, 0.62, 1.25), side * 0.23, 0.56, -0.32, 0, side * 0.08, -side * 0.18)); // 등딱지
    g.add(at(sphere(0.13, plastic(0xffd9a8, 0.1), 0.5, 0.3, 2.2), side * 0.3, 0.9, -0.3, 0, side * 0.1, 0)); // 광택 줄
    [-0.65, -0.25, 0.15].forEach((z, i) => {
      const leg = group(tube([[0, 0, 0], [side * 0.32, 0.06, 0.02], [side * 0.46, -0.36, 0.08]], 0.05, dark), at(sphere(0.07, dark, 1, 0.7, 1.4), side * 0.46, -0.37, 0.12));
      g.add(at(part((i + (side > 0 ? 1 : 0)) % 2 ? 'legL' : 'legR', leg), side * 0.4, 0.4, z));
    });
  }
  return g;
};

const grease: Model = () => {
  // 기름때: 거무튀튀한 올리브색으로 번들거리는 넓고 납작한 덩어리 + 위에 노란 식용유 방울 + 바닥에 번진 기름
  const gloss = (color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.05, metalness: 0.25, ...opts });
  const body = gloss(0x57573a), low = gloss(0x3d3d28);
  const drop = gloss(0xffc93a, { emissive: 0xffc93a, emissiveIntensity: 0.22, metalness: 0 });
  const g = group(
    at(sphere(1.0, gloss(0x2f2f1e), 1.3, 0.07, 1.1), 0, 0.03, 0.05),
    at(sphere(0.78, body, 1.25, 0.66, 1.05), 0, 0.44, 0), at(sphere(0.78, low, 1.36, 0.3, 1.18), 0, 0.17, 0),
    at(sphere(0.13, plastic(0xf4f0c8, 0.1), 1.9, 0.6, 0.3), -0.55, 0.86, 0.2, -1.0, -0.3, 0.3),
    at(face(1.85, { mouth: 'grr', light: true, iris: 0xd8a01f, lid: 0x45452c, spread: 0.25, curve: 1.0 }), 0, 0.52, 0.8),
  );
  for (const [x, y, z, r] of [[-0.25, 0.94, -0.12, 0.24], [0.32, 0.9, 0.05, 0.18], [0.08, 0.94, -0.42, 0.13]] as const) g.add(at(sphere(r, drop, 1.25, 0.6, 1), x, y, z), at(sphere(r * 0.25, plastic(0xffffff, 0.1), 1, 0.6, 1), x - r * 0.4, y + r * 0.42, z + r * 0.4));
  for (const [x, z, r] of [[-0.95, 0.35, 0.2], [0.95, 0.42, 0.17], [0.7, 0.85, 0.13], [-0.6, 0.9, 0.12]] as const) g.add(at(sphere(r, low, 1.3, 0.55, 1.1), x, 0.1, z));
  g.add(at(sphere(0.12, drop, 0.8, 1.5, 0.6), 0.93, 0.5, 0.22)); // 흘러내리는 기름
  return jelly(0.6, g);
};

const splitter: Model = () => {
  // 분열 슬라임: 두 머리로 갈라지려는 하늘색 몸 안에 눈 달린 새끼 둘이 비친다
  const outer = slimeMat(0x55c2d6, 0.68);
  const g = group(
    at(sphere(0.62, slimeMat(0x3aa6bd), 1.45, 0.28, 1.2), 0, 0.13, 0),
    at(sphere(0.52, outer, 1, 1.02, 1), -0.32, 0.58, 0, 0, 0, 0.2), at(sphere(0.52, outer, 1, 1.02, 1), 0.32, 0.58, 0, 0, 0, -0.2),
    at(face(1.5, { mouth: 'o', spread: 0.24, iris: 0x1a6a86, curve: 1.0 }), 0, 0.66, 0.5),
    at(sphere(0.08, SHINE, 1.6, 0.7, 0.4), -0.5, 1.04, 0.16, -0.9, -0.5, 0.5),
  );
  for (const s of [-1, 1]) g.add(at(sphere(0.23, slimeMat(0x2a8aa6), 1, 0.9, 1), s * 0.36, 0.42, -0.05), at(sphere(0.12, outer, 1, 1.2, 1), s * 0.44, 1.12, 0, 0, 0, -s * 0.3));
  return jelly(1, g);
};

const splitling: Model = () => {
  // 작은 분열 방울: 물방울 모양 + 큰 눈
  const m = slimeMat(0x7fd8e6);
  return jelly(1.2, group(
    at(sphere(0.5, m, 1.05, 0.88, 1), 0, 0.44, 0), at(sphere(0.24, m, 1, 1.4, 1), 0.02, 0.88, 0), at(sphere(0.11, m, 1, 1.4, 1), 0.08, 1.14, 0, 0, 0, -0.4),
    at(sphere(0.06, SHINE, 1.6, 0.7, 0.4), -0.2, 0.86, 0.14, -1.0, -0.4, 0.4),
    at(face(1.55, { spread: 0.17, mouth: 'open', iris: 0x1f7f9a, curve: 0.55 }), 0, 0.46, 0.48),
  ));
};

const boss: Model = () => {
  // 하수구 대왕: 커다란 보라 점액 + 뿔과 녹슨 배수구 왕관 + 노란 눈 + 이빨 가득한 입 + 점액 팔
  const body = slimeMat(0x6d3c92), dark = slimeMat(0x4a2668);
  const horn = plastic(0xf3e6d3, 0.3), tip = plastic(0xb58a6a, 0.4);
  const rust = metal(0xd9a03a);
  const toxic = glow(0x9aff4a, 0.7);
  const g = group(
    at(sphere(0.92, body, 1.12, 0.98, 1), 0, 0.92, 0),
    at(sphere(0.92, dark, 1.4, 0.3, 1.25), 0, 0.2, 0),
    at(sphere(0.15, SHINE, 1.7, 0.6, 0.3), -0.6, 1.6, 0.32, -0.9, -0.6, 0.6),
    at(face(2.0, { spread: 0.22, iris: 0xffc21f, lid: 0x5a2f7a, mouth: 'smile', curve: 1.05 }), 0, 1.12, 0.87),
    // 큰 입과 위아래 이빨
    at(half(0.42, plastic(0x2a0f38, 0.4), false, 1.15, 0.85, 0.35), 0, 0.83, 0.86, 0.12), at(sphere(0.2, plastic(0xff6f8f, 0.35), 1.2, 0.6, 0.5), 0, 0.57, 0.93),
    ...[-0.33, -0.11, 0.11, 0.33].map((x) => at(cone(0.08, 0.17, horn, 10), x, 0.75, 1.0 - x * x * 0.7, Math.PI + 0.1)),
    ...[-0.2, 0.2].map((x) => at(cone(0.065, 0.14, horn, 10), x, 0.56, 0.98, 0.1)),
  );
  // 왕관: 배수구 뚜껑 살을 세운 테
  const crown = group(cyl(0.42, 0.38, 0.17, rust, 24), at(torus(0.42, 0.04, rust), 0, 0.08, 0, Math.PI / 2));
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    crown.add(at(cone(0.08, 0.28, rust, 8), Math.sin(a) * 0.38, 0.2, Math.cos(a) * 0.38), at(sphere(0.045, toxic), Math.sin(a) * 0.38, 0.37, Math.cos(a) * 0.38));
  }
  g.add(at(crown, 0, 1.86, -0.05, -0.05, 0, 0.08));
  for (const s of [-1, 1]) {
    g.add(tube([[s * 0.6, 1.5, 0], [s * 0.95, 1.7, 0.05], [s * 1.0, 2.05, 0.12]], 0.13, horn), at(cone(0.13, 0.3, tip, 12), s * 0.985, 2.16, 0.14, 0.2, 0, s * 0.1));
    const arm = group(tube([[0, 0, 0], [s * 0.35, -0.1, 0.15], [s * 0.45, -0.45, 0.35]], 0.17, body), at(sphere(0.24, dark), s * 0.45, -0.52, 0.4), ...[-1, 0, 1].map((k) => at(cone(0.05, 0.14, horn, 8), s * 0.45 + k * 0.12, -0.62, 0.58, Math.PI / 2 + 0.6)));
    g.add(at(part(s < 0 ? 'armL' : 'armR', arm), s * 0.88, 0.95, 0.15));
  }
  for (const [x, z, r] of [[-1.05, 0.55, 0.24], [1.1, 0.4, 0.2], [0.45, 1.05, 0.2], [-0.35, 1.1, 0.16]] as const) g.add(at(sphere(r, dark, 1.2, 0.6, 1.2), x, 0.13, z));
  for (const [x, y, z, r] of [[0.72, 1.25, 0.55, 0.1], [0.85, 1.0, 0.5, 0.06], [-0.9, 0.75, 0.45, 0.09]] as const) g.add(at(sphere(r, toxic, 1, 1, 0.6), x, y, z));
  return jelly(0.45, g);
};

const shield: Model = () => {
  // 방패병: 냄비를 투구로 쓰고, 찌그러진 냄비 뚜껑 방패를 앞에 든 파란 점액
  const body = slimeMat(0x7aa0c8);
  const lid = metal(0xd5dde9), edge = metal(0x97a4b8);
  const plate = group(
    at(cyl(0.5, 0.52, 0.08, lid, 36), 0, 0, 0, Math.PI / 2), at(sphere(0.44, lid, 1, 1, 0.22), 0, 0, 0.04), at(torus(0.5, 0.05, edge), 0, 0, 0.03),
    at(cyl(0.06, 0.06, 0.1, edge), 0, 0, 0.16, Math.PI / 2), at(sphere(0.1, plastic(0xd8433f, 0.25), 1, 1, 0.7), 0, 0, 0.23), // 손잡이
    ...[0, 1, 2, 3, 4, 5].map((i) => at(sphere(0.035, edge, 1, 1, 0.6), Math.cos(i * 1.047 + 0.5) * 0.39, Math.sin(i * 1.047 + 0.5) * 0.39, 0.09)),
  );
  return jelly(0.35, group(
    at(sphere(0.56, body, 1.06, 0.98, 1), 0, 0.68, 0),
    at(face(1.3, { mouth: 'smile', iris: 0x2f5fa8, lid: 0x6388b0, spread: 0.2, curve: 0.6 }), 0, 0.92, 0.5),
    at(half(0.54, edge, true, 1.05, 0.72, 1.05), 0, 1.02, -0.03, -0.1), at(torus(0.56, 0.045, lid), 0, 1.03, -0.03, Math.PI / 2 - 0.1), // 냄비 투구
    at(rbox(0.3, 0.06, 0.12, 0.03, plastic(DARK)), 0.7, 1.06, -0.03), at(rbox(0.3, 0.06, 0.12, 0.03, plastic(DARK)), -0.7, 1.06, -0.03),
    at(sphere(0.13, body), -0.42, 0.5, 0.48), at(sphere(0.13, body), 0.62, 0.45, 0.5),
    at(plate, 0.12, 0.44, 0.66, -0.12),
    limbs(body, { width: 0.22, arms: false }),
  ));
};

const ghost: Model = () => {
  // 유령: 둥둥 뜬 머리 + 아래로 휘어 사라지는 꼬리, 푸른빛이 은은하다. 혀를 살짝 내밀고 양팔을 든다
  const sheet = new THREE.MeshStandardMaterial({ color: 0xcfeeff, emissive: 0x7fcfff, emissiveIntensity: 0.4, roughness: 0.3, transparent: true, opacity: 0.92 });
  const wisp = glow(0x8fdcff, 0.8);
  const g = group(
    at(sphere(0.62, sheet, 1, 0.97, 1), 0, 1.15, 0),
    at(face(1.45, { spread: 0.19, curve: 0.62 }), 0, 1.17, 0.58),
    at(sphere(0.075, plastic(0xff8fb0), 1, 1.1, 0.5), 0.02, 0.94, 0.62), // 혀
    tube([[0, 0.78, 0], [0.18, 0.5, -0.05], [-0.1, 0.25, -0.12], [0.2, 0.05, -0.2]], 0.27, sheet),
    at(sphere(0.18, sheet, 1.3, 1, 1), 0.24, 0.05, -0.2),
    at(sphere(0.13, sheet, 1, 1.6, 1), 0.06, 1.78, -0.05, 0, 0, -0.4), // 머리 끝 삐침
  );
  for (const s of [-1, 1]) {
    g.add(at(part(s < 0 ? 'armL' : 'armR', group(at(sphere(0.15, sheet, 1, 1.5, 1), 0, -0.08, 0.08, -0.5, 0, 0))), s * 0.64, 1.05, 0.12, 0, 0, -s * 0.5));
    g.add(at(part('float', sphere(0.075, wisp, 1, 1.35, 1)), s * 0.85, 0.55 + s * 0.12, 0.1)); // 도깨비불
  }
  return jelly(0.7, g);
};

const healer: Model = () => {
  // 치유사: 분홍 점액 + 간호모(빨간 십자) + 떠다니는 하트 + 구급 가방
  const red = plastic(0xff4a5a, 0.25), white = plastic(0xffffff, 0.3);
  const love = glow(0xff5a7a, 0.6);
  const cross = (k: number) => group(rbox(0.2 * k, 0.07 * k, 0.03, 0.02, red), rbox(0.07 * k, 0.2 * k, 0.032, 0.02, red));
  const bag = group(rbox(0.36, 0.26, 0.18, 0.06, white), at(cross(0.8), 0, 0, 0.095), at(torus(0.09, 0.022, red, Math.PI), 0, 0.13, 0));
  return jelly(0.8, group(
    blob(0xf08fb0, 0.6, 0.57, 1.12, 0.92),
    at(face(1.55, { spread: 0.19, mouth: 'open', iris: 0xb03a68, curve: 0.66 }), 0, 0.62, 0.57),
    at(rbox(0.66, 0.24, 0.4, 0.1, white), 0, 1.13, -0.02, -0.08), at(rbox(0.7, 0.07, 0.42, 0.03, red), 0, 1.04, -0.02, -0.08), at(cross(1), 0, 1.17, 0.19, -0.08),
    at(part('float', heart(0.14, love)), 0.76, 1.12, 0.15, 0, -0.2, -0.15), at(part('float', heart(0.1, love)), -0.74, 1.25, 0.05, 0, 0.2, 0.2),
    at(bag, 0.66, 0.38, 0.42, 0, 0.35, 0), at(sphere(0.12, slimeMat(0xf08fb0)), 0.6, 0.55, 0.4),
  ));
};

const charger: Model = () => {
  // 돌격병: 주황 점액 + 소뿔 + 콧김 + 앞으로 숙인 자세 + 뒤로 날리는 먼지
  const body = slimeMat(0xe0703a), low = slimeMat(0xb8521f);
  const horn = plastic(0xfff1dc, 0.25), dust = plastic(0xe6d6bd, 0.9);
  const g = group(
    at(sphere(0.56, body, 1.05, 0.92, 1.2), 0, 0.62, 0, 0.25), at(sphere(0.4, low, 1.1, 0.5, 1.2), 0, 0.36, -0.05),
    at(face(1.35, { mouth: 'grr', iris: 0xffc21f, light: true, lid: 0xc45a28, spread: 0.21, curve: 0.64 }), 0, 0.68, 0.64),
    limbs(low, { width: 0.24, arms: false, shoe: 0x5a3020 }),
    // 이마의 갈기
    ...[0, 1, 2].map((i) => at(cone(0.11 - i * 0.015, 0.28, low, 10), 0, 1.12 - i * 0.05, 0.12 - i * 0.24, -0.5 - i * 0.3)),
  );
  for (const [x, y, z, r] of [[-0.25, 0.18, -0.75, 0.19], [0.2, 0.13, -0.9, 0.14], [0.0, 0.34, -1.0, 0.1]] as const) g.add(at(part('float', sphere(r, dust)), x, y, z));
  for (const s of [-1, 1]) {
    g.add(tube([[s * 0.35, 1.0, 0.15], [s * 0.68, 1.08, 0.25], [s * 0.72, 1.32, 0.42]], 0.09, horn), at(cone(0.09, 0.2, horn, 10), s * 0.725, 1.38, 0.47, 0.7, 0, 0));
  }
  return jelly(0.4, g);
};

const dancer: Model = () => {
  // 「L을 가져가!」: 팔다리 달린 청록 점액 왕자. 한 손을 이마에 대고 L자를 만든 채 몸을 흔들며 걷는다
  const slime = slimeMat(0x5fd0b0);
  const dark = slimeMat(0x3aa88a);
  const cape = plastic(0x8a4fd0, 0.6);
  const glove = plastic(0xffffff, 0.4);
  const finger = plastic(0xff4f8b, 0.35);
  const gold = metal(0xffc93a);

  // 몸과 머리 (body 그룹을 흔든다)
  const head = group(
    at(sphere(0.55, slime, 1.05, 0.95, 1), 0, 0, 0),
    at(sphere(0.14, slime, 1, 1.6, 1), 0.3, -0.42, 0.25), // 흘러내리는 방울
    at(sphere(0.07, SHINE, 1.6, 0.7, 0.4), -0.33, 0.37, 0.2, -0.9, -0.5, 0.5), // 광택
    at(face(1.45, { mouth: 'open', spread: 0.19, iris: 0x1f8a6a, lid: 0x4bb898, curve: 0.6 }), 0, -0.04, 0.51),
  );
  // 삐딱한 왕관
  const crown = group(at(cyl(0.26, 0.28, 0.16, gold, 6), 0, 0, 0));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    crown.add(at(new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 6), gold), Math.cos(a) * 0.22, 0.14, Math.sin(a) * 0.22));
  }
  head.add(at(crown, -0.1, 0.55, 0, 0, 0, 0.25));

  // L 손: 이마 앞에 댄 장갑 + 노란 손가락 두 개(세로 검지 + 가로 엄지) → 보는 쪽에서 L자로 읽힌다
  const lHand = group(
    at(sphere(0.13, glove), 0.02, -0.02, -0.04),
    at(rbox(0.11, 0.46, 0.09, 0.045, finger), -0.07, 0.24, 0.02), // 검지 (세로)
    at(rbox(0.34, 0.11, 0.09, 0.045, finger), 0.08, 0.0, 0.03), // 엄지 (가로)
  );
  lHand.name = 'lHand';
  head.add(at(lHand, 0.16, 0.36, 0.6, 0, 0.35, 0));
  // 이마로 올린 팔 (어깨 → L 손)
  const armUp = group(tube([[0.42, -0.55, 0.05], [0.56, -0.1, 0.35], [0.26, 0.3, 0.58]], 0.07, slime));
  head.add(armUp);

  // 반대 팔: 흔든다
  const armSwing = group(tube([[0, 0, 0], [-0.2, -0.25, 0.05], [-0.3, -0.5, 0.1]], 0.07, slime), at(sphere(0.11, glove), -0.3, -0.52, 0.1));
  armSwing.name = 'armSwing';

  const body = group(
    at(sphere(0.42, slime, 1, 1.05, 0.9), 0, 0, 0),
    at(rbox(0.5, 0.08, 0.5, 0.04, dark), 0, -0.05, 0), // 허리띠
    at(sphere(0.07, gold), 0, -0.05, 0.27),
    // 왕자 망토와 목깃
    at(sphere(0.5, cape, 0.95, 1.25, 0.3), 0, -0.12, -0.36, 0.15), at(torus(0.27, 0.07, plastic(0xffffff, 0.7)), 0, 0.33, 0.02, Math.PI / 2),
    at(head, 0, 0.8, 0.02),
    at(armSwing, -0.38, 0.2, 0),
  );
  body.name = 'body';

  // 다리: 엉덩이에서 축을 잡고 번갈아 찬다
  const leg = (side: number) => {
    const g = group(at(cyl(0.09, 0.1, 0.4, slime), 0, -0.2, 0), at(sphere(0.15, dark, 1, 0.6, 1.4), 0, -0.42, 0.06));
    g.name = side < 0 ? 'legL' : 'legR';
    return at(g, side * 0.2, 0.5, 0);
  };
  // rig: 춤으로 움직이는 부분. root의 위치·회전은 게임이 정하므로 건드리지 않는다
  const rig = group(at(body, 0, 0.9, 0), leg(-1), leg(1));
  rig.name = 'rig';
  const root = group(rig);
  const legL = root.getObjectByName('legL')!, legR = root.getObjectByName('legR')!;
  const baseY = body.position.y;

  // 매 프레임 춤: 다리를 양옆으로 높이 번갈아 차고(최대 약 70°), 찬 반대쪽으로 몸을 기울이며 통통 뛴다.
  // L 포즈 직후 1.2초는 크게 뛰며 L을 내민다
  root.userData.animate = (t: number, sinceTaunt: number) => {
    const beat = t * Math.PI * 2 / 0.8;
    const s = Math.sin(beat);
    const big = sinceTaunt >= 0 && sinceTaunt < 1.2 ? Math.sin((sinceTaunt / 1.2) * Math.PI) : 0;
    const kick = 1.5; // 옆차기 높이(라디안, 약 85°)
    legR.rotation.z = Math.max(0, s) * kick; // 오른다리를 오른쪽(+x)으로
    legL.rotation.z = -Math.max(0, -s) * kick; // 왼다리를 왼쪽(-x)으로
    rig.position.x = -s * 0.12; // 찬 반대쪽으로 무게 중심 이동
    body.rotation.z = s * 0.25; // 찬 반대쪽으로 몸을 기울임
    body.position.y = baseY + Math.abs(s) * 0.12 + big * 0.35;
    armSwing.rotation.z = Math.sin(beat + 1) * 0.6;
    lHand.scale.setScalar(1 + big * 0.6);
    lHand.position.z = 0.6 + big * 0.25;
  };
  return root;
};

/** 관으로 그린 숫자 6과 7 (높이 약 0.5, 앞(+z)에서 읽힌다) */
function digit(n: 6 | 7, mat: THREE.Material): THREE.Group {
  const r = 0.05;
  if (n === 7) return group(tube([[-0.16, 0.25, 0], [0.16, 0.25, 0]], r, mat), tube([[0.16, 0.25, 0], [0.02, 0.0, 0], [-0.06, -0.25, 0]], r, mat));
  return group(
    tube([[0.14, 0.24, 0], [0.0, 0.2, 0], [-0.12, 0.02, 0], [-0.12, -0.12, 0]], r, mat), // 위쪽 갈고리
    at(torus(0.12, r, mat), 0, -0.13, 0), // 아래 동그라미
  );
}

const sixseven: Model = () => {
  // 식스세븐: 통통한 살구색 점액이 양손 바닥을 위로 펴고 저울질한다. 왼손 위엔 6(파랑), 오른손 위엔 7(빨강)
  const slime = slimeMat(0xff9a4a);
  const palm = plastic(0xffe0c0, 0.5);
  const sixMat = glow(0x4f8fd0, 0.35), sevenMat = glow(0xff4a4a, 0.35);
  // 맞았을 때 붉게 물드는 처리(Board3D.tintEnemy)가 숫자의 빛을 끄지 않도록
  sixMat.userData.keepEmissive = sevenMat.userData.keepEmissive = true;
  const body = group(
    at(sphere(0.55, slime, 1.1, 0.95, 1), 0, 0, 0),
    at(sphere(0.08, SHINE, 1.6, 0.7, 0.4), -0.33, 0.4, 0.17, -0.9, -0.5, 0.5), // 광택
    at(sphere(0.18, slime, 1, 1.2, 1), 0.05, 0.52, 0), at(sphere(0.09, slime, 1, 1.3, 1), 0.12, 0.7, 0, 0, 0, -0.5), // 삐친 머리
    at(face(1.55, { mouth: 'o', spread: 0.19, iris: 0x8a4a1e, curve: 0.62 }), 0, 0.05, 0.53), // 멍한 표정
  );
  // 한쪽 팔: 어깨에서 옆으로 뻗어 손바닥을 위로, 그 위에 숫자
  const arm = (side: -1 | 1, n: 6 | 7, mat: THREE.Material) => {
    const num = digit(n, mat);
    num.name = `num${n}`;
    const g = group(
      tube([[0, 0, 0], [side * 0.3, -0.05, 0.1], [side * 0.5, 0.0, 0.2]], 0.07, slime),
      at(cyl(0.16, 0.14, 0.05, palm, 20), side * 0.52, 0.02, 0.22), // 위로 편 손바닥
      at(num, side * 0.52, 0.42, 0.22),
    );
    g.name = side < 0 ? 'armL' : 'armR';
    return at(g, side * 0.42, 0.02, 0);
  };
  body.add(arm(-1, 6, sixMat), arm(1, 7, sevenMat));
  body.name = 'body';
  const rig = group(at(body, 0, 0.75, 0), limbs(slime, { width: 0.2, arms: false }));
  const root = group(rig);
  const armL = rig.getObjectByName('armL')!, armR = rig.getObjectByName('armR')!;
  const num6 = rig.getObjectByName('num6')!, num7 = rig.getObjectByName('num7')!;
  const bodyY = body.position.y;
  // 매 프레임: 걷는 동안은 두 손을 번갈아 위아래로 저울질, 6이나 7을 고르면 그쪽 손이 올라가고 숫자가 커지며 빛난다
  root.userData.animate = (t: number, _since: number, e?: { weighMode: number }) => {
    const mode = e?.weighMode ?? 0;
    const w = Math.sin(t * Math.PI * 2 / 0.6) * 0.22;
    const lift = (m: number) => (mode === m ? 0.25 : mode ? -0.12 : 0);
    armL.position.y = 0.02 + (mode ? lift(6) : w);
    armR.position.y = 0.02 + (mode ? lift(7) : -w);
    num6.scale.setScalar(mode === 6 ? 1.6 : mode ? 0.8 : 1);
    num7.scale.setScalar(mode === 7 ? 1.6 : mode ? 0.8 : 1);
    sixMat.emissiveIntensity = mode === 6 ? 1.2 + 0.4 * Math.sin(t * 10) : 0.35;
    sevenMat.emissiveIntensity = mode === 7 ? 1.2 + 0.4 * Math.sin(t * 10) : 0.35;
    body.position.y = bodyY + Math.abs(Math.sin(t * Math.PI * 2 / 0.6)) * 0.05;
  };
  return root;
};

export const MODELS: Record<string, Model> = {
  toaster, fan, microwave, vacuum, wifi, washer, stove, strip, battery, swatter, iron, aircon, dishwasher,
  goo, rat, roach, grease, splitter, splitling, boss, shield, ghost, healer, charger, dancer, sixseven,
};
