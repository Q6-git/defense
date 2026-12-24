// 배수관의 흐르는 물: 칸마다 한 장씩 인스턴싱으로 그리고, 물결·물거품은 셰이더로 만든다 (그림 파일 없음).
import * as THREE from 'three';

export interface WaterCell {
  x: number;
  z: number;
  /** 흐르는 방향 (단위 벡터) */
  fx: number;
  fz: number;
  /** 물가인 변이면 1: 위(-z), 오른쪽(+x), 아래(+z), 왼쪽(-x) */
  edge: [number, number, number, number];
}

export interface Water {
  mesh: THREE.InstancedMesh;
  tick(t: number): void;
}

const GLSL = /* glsl */ `
uniform float uTime;
varying vec2 vWorld;
varying vec2 vCell;
varying vec2 vFlow;
varying vec4 vEdge;
uniform sampler2D uNet;
float wHash(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
// 구워 둔 그물무늬 두 장을 엇갈려 흘려 겹치는 곳만 남긴다: 어른거리는 빛무늬
float caustic(vec2 p) {
  float a = texture2D(uNet, p + vec2(uTime * 0.013, uTime * 0.009)).r;
  float b = texture2D(uNet, p * 0.83 + vec2(0.37 - uTime * 0.011, uTime * 0.012)).r;
  return min(a, b) * 1.5 + max(a, b) * 0.22;
}
`;

const COLOR = /* glsl */ `
{
  float lines = caustic(vWorld / 230.0);
  // 흐름을 따라 미끄러지는 흰 물줄기
  float along = dot(vWorld, vFlow), across = dot(vWorld, vec2(-vFlow.y, vFlow.x));
  float lane = floor(across / 9.0);
  float r = wHash(lane);
  float s = fract((along - uTime * (46.0 + 26.0 * r)) / (120.0 + 60.0 * r) + r);
  float streak = smoothstep(0.0, 0.05, s) * (1.0 - smoothstep(0.05, 0.24, s)) * step(0.45, r)
    * (1.0 - smoothstep(0.12, 0.34, abs(fract(across / 9.0) - 0.5)));
  // 물가의 흰 거품: 가장자리에서 넘실거린다
  float wob = 0.05 * sin(vWorld.x * 0.09 + uTime * 1.7) + 0.05 * sin(vWorld.y * 0.11 - uTime * 1.3);
  float d = 9.0;
  if (vEdge.x > 0.5) d = min(d, vCell.y);
  if (vEdge.y > 0.5) d = min(d, 1.0 - vCell.x);
  if (vEdge.z > 0.5) d = min(d, 1.0 - vCell.y);
  if (vEdge.w > 0.5) d = min(d, vCell.x);
  float foam = 1.0 - smoothstep(0.07, 0.12, d + wob);
  float shallow = 1.0 - smoothstep(0.0, 0.5, d);
  vec3 c = mix(uDeep, uShallow, 0.25 + 0.55 * shallow);
  c += vec3(0.13, 0.2, 0.21) * lines;
  c = mix(c, vec3(0.92, 0.99, 1.0), clamp(streak * 0.55 + foam * 0.7, 0.0, 1.0));
  diffuseColor.rgb = c;
}
`;

export function buildWater(cells: WaterCell[], size: number, y: number, deep: number, shallow: number): Water {
  const geo = new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2);
  const flow = new Float32Array(cells.length * 2), edge = new Float32Array(cells.length * 4);
  cells.forEach((c, i) => {
    flow.set([c.fx, c.fz], i * 2);
    edge.set(c.edge, i * 4);
  });
  geo.setAttribute('aFlow', new THREE.InstancedBufferAttribute(flow, 2));
  geo.setAttribute('aEdge', new THREE.InstancedBufferAttribute(edge, 4));
  const uniforms = { uTime: { value: 0 }, uNet: { value: netTexture() }, uDeep: { value: new THREE.Color(deep) }, uShallow: { value: new THREE.Color(shallow) } };
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.16, metalness: 0.05 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aFlow;\nattribute vec4 aEdge;\nvarying vec2 vWorld;\nvarying vec2 vCell;\nvarying vec2 vFlow;\nvarying vec4 vEdge;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 wp = instanceMatrix * vec4(position, 1.0);
        vWorld = wp.xz; vFlow = aFlow; vEdge = aEdge;
        vCell = position.xz / ${size.toFixed(1)} + 0.5;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec3 uDeep;\nuniform vec3 uShallow;\n${GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${COLOR}`);
  };
  const mesh = new THREE.InstancedMesh(geo, mat, cells.length);
  const m = new THREE.Matrix4();
  cells.forEach((c, i) => mesh.setMatrixAt(i, m.makeTranslation(c.x, y, c.z)));
  mesh.receiveShadow = true;
  // 시간은 소수부 정밀도가 떨어지지 않게 되감는다 (휴대폰 GPU)
  return { mesh, tick: (t) => (uniforms.uTime.value = t % 600) };
}

/** 이어 붙여도 티 나지 않는 그물무늬 (보로노이 경계). 한 번만 구워서 두고두고 쓴다 */
let net: THREE.DataTexture | null = null;
function netTexture(): THREE.DataTexture {
  if (net) return net;
  const N = 256, C = 7;
  const rnd = (n: number) => {
    const v = Math.sin(n * 91.345 + 17.13) * 43758.5453;
    return v - Math.floor(v);
  };
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const px = (x / N) * C, py = (y / N) * C;
      const cx = Math.floor(px), cy = Math.floor(py);
      let a = 9, b = 9;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const id = ((cx + i + C) % C) + ((cy + j + C) % C) * C;
        const d = Math.hypot(cx + i + 0.1 + 0.8 * rnd(id) - px, cy + j + 0.1 + 0.8 * rnd(id + 500) - py);
        if (d < a) [a, b] = [d, a];
        else if (d < b) b = d;
      }
      const v = Math.max(0, 1 - (b - a) / 0.22);
      data.fill(Math.round(255 * v * v), (y * N + x) * 4, (y * N + x) * 4 + 4);
    }
  }
  net = new THREE.DataTexture(data, N, N);
  net.wrapS = net.wrapT = THREE.RepeatWrapping;
  net.magFilter = THREE.LinearFilter;
  net.minFilter = THREE.LinearMipmapLinearFilter;
  net.generateMipmaps = true;
  net.needsUpdate = true;
  return net;
}
