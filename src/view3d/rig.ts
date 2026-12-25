// 캐릭터 전용 재질: 부품마다 다른 질감(거칠기·금속·빛)을 꼭짓점에 담아 한 번에 그리고,
// 눈 깜빡임·걸음·팔짓·날개 회전·점액 출렁임을 꼭짓점 셰이더로 움직인다 (부품을 따로 그리지 않아 가볍다).
import * as THREE from 'three';

/** 셰이더가 움직이는 부품 종류. 물체에 part()로 표시하면 그 물체의 원점이 회전축이 된다 */
export const PART = { eye: 1, legL: 2, legR: 3, armL: 4, armR: 5, spin: 6, pop: 7, flame: 8, float: 9 } as const;
export type PartName = keyof typeof PART;

export function part<T extends THREE.Object3D>(name: PartName, o: T): T {
  o.userData.part = PART[name];
  return o;
}

/** 캐릭터 하나의 움직임 값. Board3D가 매 프레임 채운다 */
export type Rig = {
  uTime: { value: number };
  /** 눈 뜬 정도 (1: 뜸, 0: 감음) */
  uEye: { value: number };
  /** 걸음 위상(라디안)과 보폭(라디안) */
  uWalk: { value: number };
  uStride: { value: number };
  /** 행동 (0~1): 팔을 들고, 식빵이 튀어나온다 */
  uAct: { value: number };
  uSpin: { value: number };
  /** 점액 출렁임 세기 */
  uJelly: { value: number };
};
export const makeRig = (jelly = 0): Rig => ({
  uTime: { value: 0 }, uEye: { value: 1 }, uWalk: { value: 0 }, uStride: { value: 0 }, uAct: { value: 0 }, uSpin: { value: 0 }, uJelly: { value: jelly },
});

const HEAD = /* glsl */ `
#include <common>
attribute vec4 aRig;
uniform float uTime, uEye, uWalk, uStride, uAct, uSpin, uJelly;
vec2 rot2(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
vec3 rigMove(vec3 p) {
  vec3 d = p - aRig.xyz;
  float k = aRig.w;
  if (k > 8.5) d.y += sin(uTime * 2.2 + aRig.x * 5.0) * 0.06;
  else if (k > 7.5) d.y *= 1.0 + 0.3 * sin(uTime * 17.0 + aRig.x * 40.0 + aRig.z * 23.0) + 0.7 * uAct;
  else if (k > 6.5) d.y += uAct * 0.34;
  else if (k > 5.5) d.xy = rot2(d.xy, uSpin);
  else if (k > 3.5) {
    float s = k < 4.5 ? 1.0 : -1.0;
    d.yz = rot2(d.yz, s * sin(uWalk) * uStride * 0.8 - uAct * 1.9);
  } else if (k > 1.5) d.yz = rot2(d.yz, (k < 2.5 ? -1.0 : 1.0) * sin(uWalk) * uStride);
  else if (k > 0.5) d.y *= mix(0.1, 1.0, uEye);
  p = aRig.xyz + d;
  // 점액: 위로 갈수록 크게 좌우로 휘고, 옆으로 물결친다
  float h = max(p.y, 0.0);
  p.x += uJelly * h * h * 0.05 * sin(uTime * 5.0 - h * 1.8);
  p.xz *= 1.0 + uJelly * 0.03 * sin(uTime * 7.0 + h * 4.5);
  return p;
}
`;

function addRig(sh: { vertexShader: string; uniforms: object }, rig: Rig): void {
  Object.assign(sh.uniforms, rig);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', HEAD);
}

/** 여러 질감을 한 번에 그리는 캐릭터 재질. aMat = (거칠기, 금속, 스스로 내는 빛) */
export function rigMaterial(from: THREE.MeshStandardMaterial, rig: Rig): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: from.transparent, opacity: from.opacity, side: from.side, depthWrite: from.depthWrite });
  m.onBeforeCompile = (sh) => {
    addRig(sh, rig);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n')
      .replace('attribute vec4 aRig;', 'attribute vec4 aRig;\nattribute vec3 aMat;\nvarying vec3 vMat;')
      .replace('#include <begin_vertex>', 'vMat = aMat;\nvec3 transformed = rigMove(position);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMat;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMat.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vMat.z;')
      // 가장자리 빛: 위쪽 윤곽이 밝게 살아나 배경에서 떠 보인다
      .replace('#include <opaque_fragment>', `
        float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.6);
        outgoingLight += (diffuseColor.rgb * 0.7 + 0.06) * rim * (0.35 + 0.65 * clamp(normal.y * 0.7 + 0.5, 0.0, 1.0));
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'rig';
  return m;
}

const LINE = 0.034; // 외곽선 두께 (모형 단위, 키 ≈ 2)

/** 외곽선: 몸을 살짝 부풀려 뒷면만 어둡게 그린다. 그림자도 이 메시 하나가 대신 드리운다 */
export function outlineMaterial(rig: Rig): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color: 0x3a2438, side: THREE.BackSide });
  m.onBeforeCompile = (sh) => {
    addRig(sh, rig);
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = rigMove(position) + normal * ${LINE};`);
  };
  m.customProgramCacheKey = () => 'rig-line';
  return m;
}
