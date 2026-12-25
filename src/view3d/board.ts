// 3D 화면: 격자 맵을 조리대 위 디오라마로 그리고, 가전과 적을 3D 모델로 움직인다.
// Phaser 캔버스(투명) 뒤에 three.js 캔버스를 깔고, 같은 카메라로 2D 이펙트·UI 위치를 맞춘다.
//
// 좌표: 3D의 X = 게임 x, Z = 게임 y, Y = 높이 (단위는 모두 게임 px)
// 카메라는 보드를 앞쪽 위에서 비스듬히 내려다보는 원근 카메라. 바닥 표시(사거리, 배치 칸, 후광)는
// 원근에 맞게 3D 안에서 그리고, 점 하나로 정해지는 것(체력바, 숫자, 이펙트)은 project()로 화면 좌표를 구해 Phaser가 그린다.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Game } from '../core/game';
import type { Enemy, Grid, MapDef, Unit } from '../core/types';
import { buildAmbient, type Ambient } from './ambient';
import { face, group, at, plastic, rbox, cyl, KIT } from './kit';
import type { Rig } from './rig';
import { mergeModel } from './merge';
import { MODELS } from './models';
import { DECOR, OUTER } from './props';
import { THEMES } from './themes';
import { buildWater, type Water, type WaterCell } from './water';

const W = 1280, H = 720;
/** 맵 영역(가로 0~1040) 가운데에 보드가 오도록 화면 중심을 왼쪽으로 옮기는 양 */
const SHIFT_X = 120;

/** 보드를 앞쪽 위에서 비스듬히 내려다보는 원근 카메라 (게임 화면 1280×720 기준) */
export function makeCamera(map: MapDef): THREE.PerspectiveCamera {
  const g = map.grid!;
  const cx = g.x + (g.cols * g.size) / 2, cz = g.y + (g.rows * g.size) / 2;
  // 위로 50° 기울여 내려다보고, 시야각을 좁혀(24°) 원근이 과하지 않게 (앞줄이 뒷줄보다 1.2배쯤 넓다)
  const cam = new THREE.PerspectiveCamera(24, W / H, 10, 8000);
  cam.setViewOffset(W, H, SHIFT_X, 0, W, H);
  cam.position.set(cx, 1600, cz + 1350);
  cam.lookAt(cx, -40, cz - 20);
  cam.updateMatrixWorld();
  return cam;
}

/** 확대·이동 상태: zoom 1(전체 보기)~ZOOM_MAX, x/z는 카메라가 바라보는 점을 옮긴 양(px) */
export interface View {
  zoom: number;
  x: number;
  z: number;
}
export const ZOOM_MAX = 2.6;
export const HOME: View = { zoom: 1, x: 0, z: 0 };

/** 시점(View)에 맞춘 카메라: 기본 카메라에서 바라보는 점을 옮기고, 그 점 쪽으로 다가간다 */
export function cameraFor(map: MapDef, view: View): THREE.PerspectiveCamera {
  const cam = makeCamera(map);
  const g = map.grid!;
  const target = new THREE.Vector3(g.x + (g.cols * g.size) / 2, -40, g.y + (g.rows * g.size) / 2 - 20);
  const offset = cam.position.clone().sub(target).divideScalar(view.zoom);
  target.x += view.x;
  target.z += view.z;
  cam.position.copy(target).add(offset);
  cam.lookAt(target);
  cam.updateMatrixWorld();
  return cam;
}

/** 확대할수록 넓게 움직일 수 있고, 전체 보기(zoom 1)에서는 가운데로 */
function clampView(map: MapDef, v: View): View {
  const g = map.grid!;
  const zoom = Math.min(ZOOM_MAX, Math.max(1, v.zoom));
  const k = 1 - 1 / zoom;
  const mx = ((g.cols * g.size) / 2) * k * 1.1, mz = ((g.rows * g.size) / 2) * k * 1.2;
  return { zoom, x: Math.max(-mx, Math.min(mx, v.x)), z: Math.max(-mz, Math.min(mz, v.z)) };
}

/** 화면의 (sx, sy) 아래 바닥 지점이 그대로 있도록 factor만큼 확대·축소 */
export function zoomView(map: MapDef, v: View, sx: number, sy: number, factor: number): View {
  const before = unproject(cameraFor(map, v), sx, sy);
  const z = clampView(map, { ...v, zoom: v.zoom * factor });
  const after = unproject(cameraFor(map, z), sx, sy);
  return clampView(map, { zoom: z.zoom, x: z.x + before.x - after.x, z: z.z + before.y - after.y });
}

/** 화면에서 from → to로 끈 만큼 바닥을 따라 옮긴다 */
export function panView(map: MapDef, v: View, from: { x: number; y: number }, to: { x: number; y: number }): View {
  const cam = cameraFor(map, v);
  const a = unproject(cam, from.x, from.y), b = unproject(cam, to.x, to.y);
  return clampView(map, { zoom: v.zoom, x: v.x + a.x - b.x, z: v.z + a.y - b.y });
}

/** 3D 점(바닥 x,y와 높이 h) → 화면 좌표 */
export function project(cam: THREE.Camera, x: number, y: number, h = 0): { x: number; y: number } {
  const v = new THREE.Vector3(x, h, y).project(cam);
  return { x: ((v.x + 1) / 2) * W, y: ((1 - v.y) / 2) * H };
}

/** 화면 좌표 → 높이 h 평면 위 바닥 좌표 */
export function unproject(cam: THREE.Camera, sx: number, sy: number, h = 0): { x: number; y: number } {
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2((sx / W) * 2 - 1, 1 - (sy / H) * 2), cam);
  const hit = new THREE.Vector3();
  if (!ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -h), hit)) return { x: -9999, y: -9999 };
  return { x: hit.x, y: hit.z };
}

/** 바닥에 눕혀 그리는 표시 (사거리 원, 배치 칸, 후광, 불 장판) */
export interface Mark {
  shape: 'disc' | 'ring' | 'square';
  x: number;
  y: number;
  /** 원은 반지름, 사각형은 한 변의 절반 */
  r: number;
  color: number;
  alpha: number;
  /** 고리 두께(px) */
  width?: number;
}

const STEP = 26; // 고지대 한 단 높이(px)
const TILE_T = 24; // 타일 두께
const BLOB_MAX = 700; // 발밑 그림자 최대 개수

/** 칸(c, r)의 고지대 단수 */
function levelAt(map: MapDef, c: number, r: number): number {
  let lv = 0;
  for (const h of map.hills ?? []) if (c >= h.c && c < h.c + h.w && r >= h.r && r < h.r + h.h) lv = Math.max(lv, h.level);
  return lv;
}

/** base: 모델 배율(모델 1 = base px), 빌보드면 그림 한 변(px) */
type Actor = {
  obj: THREE.Object3D;
  mats: THREE.MeshStandardMaterial[];
  sprite: boolean;
  base: number;
  yaw: number;
  lastX: number;
  lastY: number;
  /** 플러그 레벨 불빛 재질과 플러그 몸통 재질 (가전만) */
  led?: THREE.MeshStandardMaterial;
  plug?: THREE.MeshStandardMaterial;
  /** 마지막으로 레벨이 오른 시각 */
  levelUpAt?: number;
  /** 움직임 값과 외곽선(그림자도 겸한다) */
  rig?: Rig;
  lines: THREE.Mesh[];
  /** 날개 회전 각도, 마지막으로 쏜 시각 */
  spin: number;
  shotAt: number;
  /** 다 쓴 모형을 다시 쓰려고 모아 두는 곳의 이름 */
  poolKey: string;
};

/**
 * 화면 품질 단계. 느려지면 자동으로 한 단계씩 낮춘다 (기기마다 한 번 정해지면 다음 판에도 유지).
 *  0: 최고  1: 적 그림자 끔, 해상도 1.5배까지  2: 적을 그림 판(빌보드)으로, 해상도 1배
 */
export const QUALITY = {
  level: typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 1 : 0,
};
const DPR_CAP = [2, 1.5, 1];

/** 플러그 불빛: Lv1 꺼짐, Lv2 초록, Lv3 금색, Lv4(갈림길) 보라 */
const LED_COLORS = [0x55525e, 0x5cff7a, 0xffc93a, 0xc58aff];

/** 모델 배율: 반지름(px) × 이 값. 가전은 한 칸을 거의 채우게 */
const UNIT_SCALE = 1.9;
const ENEMY_SCALE = 1.85;

export class Board3D {
  readonly canvas: HTMLCanvasElement;
  camera: THREE.PerspectiveCamera;
  /** 지금 확대·이동 상태 */
  view: View = { ...HOME };
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  /** 바닥 표시 메시 풀 */
  private marks: THREE.Mesh[] = [];
  private markGeo = {
    disc: new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2),
    square: new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
  };
  private grid: Grid;
  private units = new Map<number, Actor>();
  private enemies = new Map<number, Actor>();
  private pathCell: (c: number, r: number) => boolean;
  /** 가전이 마지막으로 쏜 방향 (uid → 목표 좌표) */
  private aim = new Map<number, { x: number; y: number }>();

  constructor(
    private map: MapDef,
    sim: Game,
    /** 3D 모델이 없는 가전·적은 이 그림을 세워서(빌보드) 그린다 */
    private image: (key: string) => CanvasImageSource | null,
  ) {
    this.grid = map.grid!;
    const g = this.grid;
    this.pathCell = (c, r) => sim.distanceToPath({ x: g.x + (c + 0.5) * g.size, y: g.y + (r + 0.5) * g.size }) < map.pathHalfWidth;

    this.renderer = sharedRenderer();
    this.canvas = this.renderer.domElement;

    this.camera = makeCamera(map);

    this.buildScene(sim);
  }

  /** 칸 윗면 높이(px). 배수관은 0보다 낮은 물길 */
  heightAt(x: number, y: number): number {
    const g = this.grid;
    const c = Math.floor((x - g.x) / g.size), r = Math.floor((y - g.y) / g.size);
    if (c < 0 || r < 0 || c >= g.cols || r >= g.rows || this.pathCell(c, r)) return 0;
    return levelAt(this.map, c, r) * STEP;
  }

  private buildScene(sim: Game): void {
    const sc = this.scene;
    const g = this.grid;
    const S = g.size;
    const th = THEMES[this.map.id] ?? THEMES.kitchen;
    sc.background = new THREE.Color(th.bg);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    sc.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    sc.environmentIntensity = 0.35;
    sc.add(new THREE.HemisphereLight(th.light.sky, th.light.ground, 0.8));
    const cx = g.x + (g.cols * S) / 2, cz = g.y + (g.rows * S) / 2;
    const sun = new THREE.DirectionalLight(th.light.sun, th.light.power);
    sun.position.set(cx - 520, 720, cz + 300);
    sun.target.position.set(cx, 0, cz);
    sun.castShadow = true;
    const ms = QUALITY.level === 0 ? 2048 : 1024;
    sun.shadow.mapSize.set(ms, ms);
    this.sun = sun;
    Object.assign(sun.shadow.camera, { left: -900, right: 900, top: 700, bottom: -700, near: 10, far: 2500 });
    sun.shadow.bias = -0.0004;
    sc.add(sun, sun.target);

    const shadowed = <T extends THREE.Object3D>(o: T): T => {
      o.traverse((m) => {
        if ((m as THREE.Mesh).isMesh) m.castShadow = m.receiveShadow = true;
      });
      return o;
    };
    const W = g.cols * S, H = g.rows * S;
    const mid = (n: number, start: number) => start + n / 2;

    // 보드 받침: 윗면 테두리 + 옆면 (주방은 문짝 달린 하부장) + 바닥
    const baseTop = -TILE_T;
    sc.add(shadowed(at(rbox(W + 3.6 * S, 26, H + 3.6 * S, 10, plastic(th.base.top, 0.6)), mid(W, g.x), baseTop - 13, mid(H, g.y))));
    sc.add(at(new THREE.Mesh(new THREE.BoxGeometry(W, 4, H), plastic(0xa88a6a, 0.8)), mid(W, g.x), baseTop + 2, mid(H, g.y)));
    sc.add(shadowed(at(rbox(W + 3.2 * S, 170, H + 3.2 * S, 6, plastic(th.base.side, 0.5)), mid(W, g.x), baseTop - 26 - 85, mid(H, g.y))));
    const frontZ = g.y + H + 1.6 * S;
    if (th.base.cabinets) {
      for (let i = 0; i < 6; i++) {
        const x = g.x - 1.4 * S + ((W + 2.8 * S) * (i + 0.5)) / 6;
        sc.add(at(rbox((W + 2.6 * S) / 6 - 8, 140, 6, 6, plastic(0xe9d7bd, 0.45)), x, baseTop - 110, frontZ + 2));
        sc.add(at(rbox(40, 7, 7, 3, plastic(0xb08a5a, 0.3)), x, baseTop - 52, frontZ + 6));
      }
    }
    const floor = at(new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), plastic(th.floor, 0.9)), mid(W, g.x), baseTop - 200, mid(H, g.y), -Math.PI / 2);
    floor.receiveShadow = true;
    sc.add(floor);

    // 뒤 배경
    const backZ = g.y - 2.6 * S;
    const wall = at(new THREE.Mesh(new THREE.PlaneGeometry(3000, 900), new THREE.MeshStandardMaterial({ color: th.wall.kind === 'sky' ? 0xffffff : 0xd9ccb8, map: wallTexture(th.wall), roughness: 0.8, emissive: th.wall.kind === 'sky' ? 0x6fa8d0 : 0x000000, emissiveIntensity: 0.4 })), mid(W, g.x), 300, backZ);
    wall.receiveShadow = true;
    sc.add(wall);
    if (th.wall.kind === 'sky') {
      // 베란다 난간: 흰 기둥과 손잡이
      const rail = plastic(0xffffff, 0.4);
      sc.add(shadowed(at(rbox(W + 3.4 * S, 14, 14, 6, rail), mid(W, g.x), 120, backZ + 30)));
      for (let x = g.x - 1.6 * S; x <= g.x + W + 1.6 * S; x += 60) sc.add(at(cyl(4, 4, 140, rail), x, 50, backZ + 30));
    }
    if (th.window) {
      sc.add(at(rbox(380, 170, 14, 6, plastic(0xffffff, 0.4)), g.x + W * 0.3, 150, backZ + 6));
      sc.add(at(new THREE.Mesh(new THREE.PlaneGeometry(350, 140), new THREE.MeshStandardMaterial({ color: 0xbfe6ff, emissive: 0x9fd8ff, emissiveIntensity: 0.6 })), g.x + W * 0.3, 150, backZ + 14));
    }

    // 타일
    const tileGeo = new RoundedBoxGeometry(S * 0.92, TILE_T, S * 0.92, 3, 5);
    const light = plastic(th.tileA, 0.5), dark = plastic(th.tileB, 0.5);
    const side = plastic(th.hillSide, 0.6), hillA = plastic(th.hillA, 0.55), hillB = plastic(th.hillB, 0.55);
    const trough = plastic(0xb5c7d3, 0.5);
    const cells: WaterCell[] = [];
    const flowAt = this.flowField(sim);
    const isPath = (c: number, r: number) => c >= 0 && r >= 0 && c < g.cols && r < g.rows && this.pathCell(c, r);
    const troughGeo = new THREE.BoxGeometry(S, 4, S);
    // 같은 모양·재질끼리 모아 인스턴싱으로 한 번에 그린다 (칸이 수백 개라 휴대폰에서도 가볍게)
    const batches = new Map<THREE.Material, { geo: THREE.BufferGeometry; at: THREE.Vector3[]; shadow: boolean }>();
    const put = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, shadow = true) => {
      let b = batches.get(mat);
      if (!b) batches.set(mat, (b = { geo, at: [], shadow }));
      b.at.push(new THREE.Vector3(x, y, z));
    };
    for (let r = 0; r < g.rows; r++) {
      for (let c = 0; c < g.cols; c++) {
        const x = g.x + (c + 0.5) * S, z = g.y + (r + 0.5) * S;
        if (this.pathCell(c, r)) {
          put(troughGeo, trough, x, -16, z, false);
          const f = flowAt(x, z);
          cells.push({ x, z, fx: f.x, fz: f.y, edge: [+!isPath(c, r - 1), +!isPath(c + 1, r), +!isPath(c, r + 1), +!isPath(c - 1, r)] as WaterCell['edge'] });
          continue;
        }
        const lv = levelAt(this.map, c, r);
        for (let i = 0; i < lv; i++) put(tileGeo, side, x, -TILE_T / 2 + i * STEP, z);
        const topMat = lv > 0 ? ((r + c) % 2 ? hillB : hillA) : (r + c) % 2 ? dark : light;
        put(tileGeo, topMat, x, -TILE_T / 2 + lv * STEP, z);
      }
    }
    const m4 = new THREE.Matrix4(), tint = new THREE.Color();
    for (const [mat, b] of batches) {
      const inst = new THREE.InstancedMesh(b.geo, mat, b.at.length);
      b.at.forEach((v, i) => {
        inst.setMatrixAt(i, m4.makeTranslation(v.x, v.y, v.z));
        // 칸마다 밝기를 조금씩 달리해 찍어 낸 느낌을 던다 (자리로 정해져서 늘 같다)
        const n = Math.sin(v.x * 12.9898 + v.z * 78.233) * 43758.5453;
        inst.setColorAt(i, tint.setScalar(0.93 + 0.09 * (n - Math.floor(n))));
      });
      inst.receiveShadow = true;
      inst.castShadow = b.shadow;
      sc.add(inst);
    }

    this.water = buildWater(cells, S, -10.5, th.water[0], th.water[1]);
    sc.add(this.water.mesh);
    this.ambient = buildAmbient(th.ambient, { x: g.x - S, z: g.y - S, w: W + 2 * S, h: H + 2 * S });
    sc.add(this.ambient.points);

    // 캐릭터 발밑 그림자 (적 그림자를 끈 품질에서도 바닥에 붙어 보이게)
    this.blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false }), BLOB_MAX);
    this.blobs.frustumCulled = false;
    this.blobs.renderOrder = 1;
    this.blobs.count = 0;
    sc.add(this.blobs);

    // 배수구(길마다)와 콘센트
    for (const path of sim.paths) {
      const start = path.pointAt(0);
      sc.add(shadowed(group(at(cyl(30, 32, 16, plastic(0x4a4458, 0.3)), g.x - 20, -8, start.y), at(cyl(21, 21, 17, plastic(0x1e1a26, 0.6)), g.x - 20, -7, start.y))));
    }
    const end = sim.paths[0].pointAt(sim.paths[0].length);
    const outlet = group(rbox(66, 66, 26, 13, plastic(0xffffff, 0.3)), at(face(78), 0, 0, 14));
    outlet.rotation.x = -0.25;
    // 콘센트는 끝 칸 옆(길이 끝나는 방향)에 세운다
    const before = sim.paths[0].pointAt(sim.paths[0].length - 10);
    const dx = Math.sign(end.x - before.x), dz = Math.sign(end.y - before.y);
    this.outletRest.set(end.x + dx * 56, 34, end.y + dz * 56);
    outlet.position.copy(this.outletRest);
    this.outlet = shadowed(outlet);
    this.outletMat = (outlet.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial;
    sc.add(outlet);

    // 칸 위 소품 (여러 칸짜리는 차지하는 칸 가운데에)
    for (const d of this.map.decor ?? []) {
      const w = d.w ?? 1, h = d.h ?? 1;
      const o = DECOR[d.kind](w, h);
      o.scale.multiplyScalar(S);
      sc.add(shadowed(at(o, g.x + (d.c + w / 2) * S, levelAt(this.map, d.c, d.r) * STEP, g.y + (d.r + h / 2) * S, 0, d.rot ?? 0, 0)));
    }
    // 보드 둘레 장식
    for (const [kind, c, r, ry] of th.outer) {
      const o = OUTER[kind]();
      o.scale.multiplyScalar(S);
      sc.add(shadowed(at(o, g.x + c * S, -TILE_T, g.y + r * S, 0, ry, 0)));
    }
  }

  /** 칸 가운데에서 가장 가까운 길이 흐르는 방향. 모퉁이는 앞뒤를 섞어 비스듬히 */
  private flowField(sim: Game): (x: number, z: number) => { x: number; y: number } {
    const pts = sim.paths.flatMap((p) => Array.from({ length: Math.floor(p.length / 13) + 1 }, (_, i) => {
      const d = i * 13;
      const a = p.pointAt(Math.max(0, d - 16)), b = p.pointAt(Math.min(p.length, d + 16)), c = p.pointAt(d);
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      return { x: c.x, y: c.y, fx: (b.x - a.x) / len, fy: (b.y - a.y) / len };
    }));
    return (x, z) => {
      let best = pts[0], bd = Infinity;
      for (const p of pts) {
        const d = (p.x - x) ** 2 + (p.y - z) ** 2;
        if (d < bd) [best, bd] = [p, d];
      }
      return { x: best.fx, y: best.fy };
    };
  }

  private water?: Water;
  private ambient?: Ambient;
  private blobs?: THREE.InstancedMesh;
  private outlet?: THREE.Object3D;
  private outletMat?: THREE.MeshStandardMaterial;
  private outletRest = new THREE.Vector3();
  private hurtAt = -99;

  /** 기지(콘센트)가 맞았다: 덜컹 흔들리고 붉어진다 */
  hurt(t: number): void {
    this.hurtAt = t;
  }

  /** 콘센트: 평소엔 숨쉬듯 까딱이고, 맞으면 흔들리고, 위험하면 붉게 깜빡인다 */
  private animateOutlet(t: number, danger: boolean): void {
    if (!this.outlet || !this.outletMat) return;
    const k = Math.max(0, 1 - (t - this.hurtAt) / 0.5);
    this.outlet.position.set(this.outletRest.x + Math.sin(t * 70) * 7 * k, this.outletRest.y + Math.sin(t * 2.2) * 1.5, this.outletRest.z);
    this.outlet.rotation.z = Math.sin(t * 1.6) * 0.03 + Math.sin(t * 55) * 0.16 * k;
    this.outlet.scale.setScalar(1 - 0.12 * k);
    this.outletMat.emissive.set(0xff2a2a);
    this.outletMat.emissiveIntensity = Math.max(k * 0.7, danger ? 0.18 + 0.18 * Math.sin(t * 6) : 0);
  }

  private setBlobs(sim: Game): void {
    const b = this.blobs;
    if (!b) return;
    const m = new THREE.Matrix4();
    let n = 0;
    const put = (x: number, y: number, z: number, r: number) => {
      if (n >= BLOB_MAX) return;
      m.makeScale(r, 1, r * 0.8).setPosition(x, y, z);
      b.setMatrixAt(n++, m);
    };
    for (const u of sim.units) put(u.x, this.heightAt(u.x, u.y) + 1, u.y, u.def.radius * 1.55);
    for (const e of sim.enemies) if (!e.hidden) put(e.x, -9.5, e.y, e.def.radius * 1.5);
    b.count = n;
    b.instanceMatrix.needsUpdate = true;
  }

  // ───────── 캐릭터

  /** radius: 게임 속 반지름(px), scale: 모델 배율 계수 */
  private pool = new Map<string, Actor[]>();
  private sun?: THREE.DirectionalLight;

  /** 같은 모형이 남아 있으면 다시 쓰고, 없으면 새로 만든다 (적이 끝없이 나와도 메모리가 늘지 않게) */
  private makeActor(key: string, radius: number, scale: number, lite = false): Actor {
    const poolKey = `${key}:${radius}:${scale}:${lite ? 1 : 0}`;
    const reuse = this.pool.get(poolKey)?.pop();
    if (reuse) {
      reuse.obj.visible = true;
      reuse.yaw = 0;
      reuse.lastX = reuse.lastY = NaN;
      reuse.levelUpAt = undefined;
      reuse.shotAt = -99;
      delete reuse.obj.userData.tauntAt;
      return reuse;
    }
    return this.buildActor(key, radius, scale, lite, poolKey);
  }

  private buildActor(key: string, radius: number, scale: number, lite: boolean, poolKey: string): Actor {
    let obj: THREE.Object3D;
    const mats: THREE.MeshStandardMaterial[] = [];
    const lines: THREE.Mesh[] = [];
    let sprite = false;
    const build = lite ? undefined : MODELS[key];
    let base: number;
    if (build) {
      // 부품을 재질별로 합쳐 그리기 횟수를 줄인다 (적이 수백 마리인 후반 렉)
      // 크게 보이는 보스는 곡면을 더 곱게
      const normal = KIT.detail;
      if (radius >= 30) KIT.detail = 0.85;
      obj = mergeModel(key, build());
      KIT.detail = normal;
      base = radius * scale;
      obj.scale.setScalar(base);
      obj.traverse((m) => {
        if ((m as THREE.Mesh).isMesh) {
          // 그림자는 온몸을 하나로 합친 외곽선 메시만 드리운다
          m.castShadow = m.name === 'line';
          if (m.name === 'line') lines.push(m as THREE.Mesh);
          const mat = (m as THREE.Mesh).material as THREE.MeshStandardMaterial;
          if (mat.isMeshStandardMaterial && !mats.includes(mat)) mats.push(mat);
        }
      });
    } else {
      // 3D 모델이 아직 없는 캐릭터: 그림을 세운 판
      const img = this.image(key);
      const tex = img ? new THREE.Texture(img as HTMLImageElement) : null;
      if (tex) {
        tex.needsUpdate = true;
        tex.colorSpace = THREE.SRGBColorSpace;
      }
      const mat = new THREE.SpriteMaterial({ map: tex, color: tex ? 0xffffff : 0x999999, transparent: true });
      const sp = new THREE.Sprite(mat);
      sp.center.set(0.5, 0.18);
      base = radius * scale * 2.2;
      sp.scale.set(base, base, 1);
      obj = sp;
      sprite = true;
    }
    this.scene.add(obj);
    // 인스턴스마다 따로 색을 바꾸도록 플러그 재질을 복제
    const own = (name: string) => {
      const m = obj.getObjectByName(name) as THREE.Mesh | undefined;
      if (!m) return undefined;
      const mat = (m.material as THREE.MeshStandardMaterial).clone();
      m.material = mat;
      return mat;
    };
    return { obj, mats, sprite, base, yaw: 0, lastX: NaN, lastY: NaN, led: own('plugLed'), plug: own('plugBody'), poolKey, rig: obj.userData.rig as Rig | undefined, lines, spin: 0, shotAt: -99 };
  }

  /** 화면 좌표 (h: 칸 높이 위로 더 올릴 양) */
  project(x: number, y: number, lift = 0): { x: number; y: number } {
    return project(this.camera, x, y, this.heightAt(x, y) + lift);
  }

  /** 화면 좌표 → 바닥 좌표 (높은 칸을 누르면 그 칸으로) */
  unproject(sx: number, sy: number): { x: number; y: number } {
    let p = unproject(this.camera, sx, sy);
    for (let i = 0; i < 3; i++) p = unproject(this.camera, sx, sy, this.heightAt(p.x, p.y));
    return p;
  }

  /** 이번 프레임의 바닥 표시들. 칸 높이 위에 살짝 띄워 그린다 */
  setMarks(list: Mark[]): void {
    while (this.marks.length < list.length) {
      const m = new THREE.Mesh(this.markGeo.disc, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false }));
      m.renderOrder = 10;
      this.scene.add(m);
      this.marks.push(m);
    }
    this.marks.forEach((m, i) => {
      const d = list[i];
      m.visible = !!d;
      if (!d) return;
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.color.set(d.color);
      mat.opacity = d.alpha;
      // 고리는 테두리만: 매번 새로 만들지 않도록 반지름·두께별로 캐시
      if (d.shape === 'ring') {
        const key = `ring:${Math.round(d.r)}:${d.width ?? 3}`;
        m.geometry = (this.ringCache.get(key) ?? this.ringCache.set(key, new THREE.RingGeometry(d.r - (d.width ?? 3), d.r, 64).rotateX(-Math.PI / 2)).get(key))!;
        m.scale.set(1, 1, 1);
      } else {
        m.geometry = this.markGeo[d.shape];
        m.scale.set(d.r, 1, d.r);
      }
      m.position.set(d.x, this.heightAt(d.x, d.y) + 2, d.y);
    });
  }
  private ringCache = new Map<string, THREE.BufferGeometry>();

  /** 확대·이동 상태를 바꾸고 카메라에 반영한다 */
  setView(v: View): void {
    this.view = v;
    this.camera = cameraFor(this.map, v);
  }

  /** 「L을 가져가!」가 L 포즈를 취했다: 모델 애니메이션을 크게 */
  taunt(enemyUid: number, t: number): void {
    const a = this.enemies.get(enemyUid);
    if (a) a.obj.userData.tauntAt = t;
  }

  /** 레벨이 올랐다: 통 튀어 오르고 플러그 불빛이 번쩍인다 */
  levelUp(uid: number, t: number): void {
    const a = this.units.get(uid);
    if (a) a.levelUpAt = t;
  }

  /** 가전이 쐈다: 그쪽으로 몸을 돌린다 */
  onShot(uid: number, to: { x: number; y: number }): void {
    this.aim.set(uid, to);
    this.shots.add(uid);
  }
  private shots = new Set<number>();
  private cheerAt = -99;

  /** 웨이브를 막아 냈다: 가전들이 팔을 들고 폴짝폴짝 뛴다 */
  cheer(t: number): void {
    this.cheerAt = t;
  }

  /** 눈 깜빡임: 캐릭터마다 다른 때에 3~5초마다 한 번 (가끔 두 번 연달아) */
  private blink(t: number, seed: number): number {
    const period = 3 + (seed % 7) * 0.33;
    const p = (t + seed * 1.37) % period;
    const shut = (at: number) => Math.max(0, 1 - Math.abs(p - at) / 0.08);
    return 1 - Math.min(1, Math.max(shut(0.1), seed % 3 === 0 ? shut(0.36) : 0));
  }

  /**
   * 게임 상태에 맞춰 3D 캐릭터를 옮기고 그린다.
   * punch: 반동/움찔 배율, flash: 방금 맞은 적, born: 설치된 시각
   */
  render(sim: Game, t: number, dt: number, fx: { punch: Map<number, number>; flash: Set<number>; born: Map<number, number>; levelScale: (u: Unit) => number }): void {
    this.adapt();
    // 가전
    const alive = new Set<number>();
    for (const u of sim.units) {
      alive.add(u.uid);
      let a = this.units.get(u.uid);
      if (!a) {
        a = this.makeActor(u.def.id, u.def.radius, UNIT_SCALE);
        this.units.set(u.uid, a);
      }
      const h = this.heightAt(u.x, u.y);
      // 레벨업 직후 0.6초: 위로 튀어 오른다
      const since = a.levelUpAt === undefined ? 9 : t - a.levelUpAt;
      const jump = since < 0.6 ? Math.sin((since / 0.6) * Math.PI) * 16 : 0;
      // 환호: 저마다 조금씩 엇갈려 1.4초 동안 뛴다
      const joy = t - this.cheerAt - (u.uid % 5) * 0.06;
      const cheering = joy > 0 && joy < 1.4;
      a.obj.position.set(u.x, h + jump + (cheering ? Math.abs(Math.sin(joy * 6.7)) * 9 : 0), u.y);
      if (this.shots.has(u.uid)) a.shotAt = t;
      if (a.rig) {
        const act = Math.max(0, 1 - (t - a.shotAt) / 0.28);
        a.rig.uTime.value = t % 600;
        a.rig.uEye.value = cheering ? 0.25 : this.blink(t, u.uid);
        a.rig.uAct.value = Math.max(act * act, cheering || since < 0.6 ? 1 : 0);
        // 가만히 있을 때도 팔을 살랑살랑
        a.rig.uWalk.value = t * 2.2 + u.uid;
        a.rig.uStride.value = 0.16;
        a.spin = (a.spin + dt * (t - a.shotAt < 1.2 ? 15 : 3.5)) % (Math.PI * 2);
        a.rig.uSpin.value = a.spin;
      }
      if (a.led) {
        const lv = u.branch !== null ? 3 : Math.min(u.level, 2);
        a.led.color.set(LED_COLORS[lv]);
        a.led.emissive.set(lv === 0 ? 0x000000 : LED_COLORS[lv]);
        const pulse = lv === 3 ? 0.9 + 0.6 * Math.sin(t * 8 + u.uid) : 1;
        a.led.emissiveIntensity = since < 0.6 ? 4 : pulse;
        // 플러그 몸통도 레벨 색으로 은은하게 (멀리서도 레벨이 보이게)
        if (a.plug) {
          a.plug.emissive.set(lv === 0 ? 0x000000 : LED_COLORS[lv]);
          a.plug.emissiveIntensity = since < 0.6 ? 2 : 0.9 * pulse;
        }
      }
      const age = t - (fx.born.get(u.uid) ?? -1);
      const appear = age < 0.3 ? 0.2 + 0.8 * easeOutBack(age / 0.3) : 1;
      const breathe = 0.03 * Math.sin(t * 3 + u.uid);
      const k = fx.levelScale(u) * appear * (fx.punch.get(u.uid) ?? 1);
      this.scaleActor(a, k * (1 - breathe), k * (1 + breathe));
      // 각도를 줄여 몸을 화면 쪽으로 조금 튼다: 방향은 읽히면서 얼굴이 늘 보인다 (적도 마찬가지)
      const aim = this.aim.get(u.uid);
      if (aim && !a.sprite) a.yaw = turn(a.yaw, Math.atan2(aim.x - u.x, aim.y - u.y) * 0.5, dt * 10);
      a.obj.rotation.y = a.yaw;
    }
    this.prune(this.units, alive);
    this.shots.clear();

    // 적: 통통 튀며 가는 방향을 보고, 맞으면 붉게
    const seen = new Set<number>();
    for (const e of sim.enemies) {
      seen.add(e.uid);
      let a = this.enemies.get(e.uid);
      if (!a) {
        // 가장 낮은 품질에서는 보스가 아닌 적을 그림 판으로 (그리기 횟수가 수십 분의 1)
        const lite = QUALITY.level >= 2 && !e.def.boss;
        a = this.makeActor(e.def.id, e.def.radius, ENEMY_SCALE * (e.def.radius < 13 ? 1.25 : 1), lite);
        this.setShadow(a, QUALITY.level === 0);
        this.enemies.set(e.uid, a);
      }
      const hop = e.stunTime <= 0 ? Math.abs(Math.sin(t * 9 + e.uid)) : 0;
      a.obj.position.set(e.x, -10 + hop * 6, e.y);
      const squash = e.stunTime > 0 ? 0 : (hop - 0.5) * 0.16;
      const k = fx.punch.get(e.uid) ?? 1;
      if (a.rig) {
        a.rig.uTime.value = (t + e.uid * 0.61) % 600;
        // 맞으면 질끈, 멈췄을 땐 반쯤 감긴 눈
        a.rig.uEye.value = fx.flash.has(e.uid) ? 0.2 : e.stunTime > 0 ? 0.45 : this.blink(t, e.uid);
        a.rig.uWalk.value = t * 9 + e.uid;
        a.rig.uStride.value = e.stunTime > 0 ? 0 : 0.7;
      }
      this.scaleActor(a, k * (1 - squash), k * (1 + squash));
      if (!Number.isNaN(a.lastX) && Math.hypot(e.x - a.lastX, e.y - a.lastY) > 0.3) {
        if (a.sprite) (a.obj as THREE.Sprite).material.rotation = 0;
        else a.yaw = turn(a.yaw, Math.atan2(e.x - a.lastX, e.y - a.lastY) * 0.6, dt * 12);
      }
      a.lastX = e.x;
      a.lastY = e.y;
      // 춤 같은 모델 자체 애니메이션 (「L을 가져가!」)
      const anim = a.obj.userData.animate as ((t: number, sinceTaunt: number, e: Enemy) => void) | undefined;
      anim?.(t + e.uid * 0.37, t - ((a.obj.userData.tauntAt as number | undefined) ?? -99), e);
      a.obj.rotation.y = a.yaw;
      this.tintEnemy(a, e, fx.flash.has(e.uid));
    }
    this.prune(this.enemies, seen);
    this.water?.tick(t);
    if (this.ambient) {
      this.ambient.points.visible = QUALITY.level < 2;
      if (QUALITY.level < 2) this.ambient.tick(t);
    }
    this.setBlobs(sim);
    this.animateOutlet(t, sim.hp > 0 && sim.hp < sim.cfg.startHp * 0.3);
    this.renderer.render(this.scene, this.camera);
  }

  private setShadow(a: Actor, on: boolean): void {
    if (a.sprite || a.obj.userData.shadow === on) return;
    a.obj.userData.shadow = on;
    for (const m of a.lines) m.castShadow = on;
  }

  /** 최근 프레임 간격(ms)을 보고, 3초 동안 평균 40fps가 안 되면 품질을 한 단계 낮춘다 */
  private perf = { last: 0, sum: 0, n: 0, warm: 0 };
  private adapt(): void {
    const now = performance.now();
    const p = this.perf;
    const gap = p.last ? now - p.last : 0;
    p.last = now;
    // 탭을 벗어났다 오거나 일시정지했다 풀린 큰 틈은 세지 않는다
    if (gap <= 0 || gap > 500 || (typeof document !== 'undefined' && document.hidden)) return;
    // 판이 열린 직후(모형 준비) 2초는 건너뛴다
    if ((p.warm += gap) < 2000) return;
    p.sum += gap;
    p.n++;
    if (p.sum < 3000) return;
    const fps = (1000 * p.n) / p.sum;
    p.sum = p.n = 0;
    if (fps >= 40 || QUALITY.level >= 2) return;
    QUALITY.level++;
    p.warm = 0;
    for (const a of this.enemies.values()) this.setShadow(a, QUALITY.level === 0);
    // 가장 낮은 단계: 이미 나와 있는 적도 다음 프레임에 그림 판으로 바꾼다 (후반엔 적이 오래 살아 있어서 새로 나오는 적만 바꾸면 늦다)
    if (QUALITY.level >= 2) this.prune(this.enemies, new Set());
    if (this.sun && this.sun.shadow.mapSize.x > 1024) {
      this.sun.shadow.mapSize.set(1024, 1024);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
  }

  private scaleActor(a: Actor, sx: number, sy: number): void {
    if (a.sprite) a.obj.scale.set(a.base * sx, a.base * sy, 1);
    else a.obj.scale.set(a.base * sx, a.base * sy, a.base * sx);
  }

  private tintEnemy(a: Actor, e: Enemy, flash: boolean): void {
    const enraged = !!e.def.enrage && e.hp <= e.maxHp * e.def.enrage.below;
    const color = flash ? 0xff3030 : enraged ? 0xff7050 : 0x000000;
    const strength = flash ? 0.55 : enraged ? 0.3 : 0;
    const alpha = e.hidden ? 0.3 : 1;
    if (a.sprite) {
      const m = (a.obj as THREE.Sprite).material;
      m.color.set(flash ? 0xff8080 : enraged ? 0xffb0a0 : 0xffffff);
      m.opacity = alpha;
      return;
    }
    for (const m of a.lines) m.visible = alpha === 1;
    for (const m of a.mats) {
      if (!m.userData.keepEmissive) {
        m.emissive.set(color);
        m.emissiveIntensity = strength;
      }
      if (alpha < 1 || m.userData.fade) {
        m.userData.fade = true;
        m.transparent = true;
        m.opacity = alpha * (m.userData.baseOpacity ??= m.opacity);
      }
    }
  }

  private prune(pool: Map<number, Actor>, alive: Set<number>): void {
    for (const [uid, a] of pool) {
      if (alive.has(uid)) continue;
      a.obj.visible = false;
      const free = this.pool.get(a.poolKey) ?? this.pool.set(a.poolKey, []).get(a.poolKey)!;
      free.push(a);
      pool.delete(uid);
      this.aim.delete(uid);
    }
  }

  /** Phaser 캔버스와 같은 크기·위치로 맞춘다 */
  fit(target: HTMLCanvasElement): void {
    const r = target.getBoundingClientRect();
    const parent = this.canvas.parentElement?.getBoundingClientRect();
    if (!parent) return;
    const st = this.canvas.style;
    st.position = 'absolute';
    st.left = `${r.left - parent.left}px`;
    st.top = `${r.top - parent.top}px`;
    st.width = `${r.width}px`;
    st.height = `${r.height}px`;
    const dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP[QUALITY.level]);
    const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) this.renderer.setSize(w, h, false);
  }

  /**
   * 화면을 떠날 때: 렌더러(WebGL 컨텍스트)는 다음 판에 다시 쓰고, 이 판의 모형·재질·그림만 비운다.
   * 판마다 새 컨텍스트를 만들면 브라우저 한도(약 16개)를 넘는 순간 가장 오래된 Phaser 컨텍스트가 끊겨
   * 3D 맵만 보이고 UI가 사라진다.
   */
  dispose(): void {
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      for (const mat of mats) {
        for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.dispose();
        mat.dispose();
      }
    });
    this.scene.environment?.dispose();
    this.renderer.renderLists.dispose();
    this.canvas.remove();
  }
}

let shared: THREE.WebGLRenderer | null = null;

/** 모든 3D 맵이 함께 쓰는 렌더러 하나 */
function sharedRenderer(): THREE.WebGLRenderer {
  if (shared && !shared.getContext().isContextLost()) return shared;
  const r = new THREE.WebGLRenderer({ antialias: true });
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 0.9;
  r.outputColorSpace = THREE.SRGBColorSpace;
  shared = r;
  return r;
}

/** 가운데가 진하고 가장자리로 사라지는 둥근 그림자 */
function blobTexture(): THREE.Texture {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const c = cv.getContext('2d')!;
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(40,22,46,0.5)');
  g.addColorStop(0.55, 'rgba(40,22,46,0.3)');
  g.addColorStop(1, 'rgba(40,22,46,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}

/** 뒤 배경 무늬: 벽돌 타일 / 정사각 타일 / 줄무늬 벽지 / 하늘과 구름 */
function wallTexture(w: { kind: 'brick' | 'square' | 'wallpaper' | 'sky'; fill: string; line: string }): THREE.Texture {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 256;
  const x = cv.getContext('2d')!;
  x.fillStyle = w.fill;
  x.fillRect(0, 0, 512, 256);
  x.strokeStyle = w.line;
  x.fillStyle = w.line;
  x.lineWidth = 6;
  if (w.kind === 'brick') for (let r = 0; r < 8; r++) for (let c = 0; c < 9; c++) x.strokeRect(c * 64 - (r % 2) * 32, r * 32, 64, 32);
  if (w.kind === 'square') for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) x.strokeRect(c * 64, r * 64, 64, 64);
  if (w.kind === 'wallpaper') for (let c = 0; c < 16; c += 2) x.fillRect(c * 32, 0, 32, 256);
  if (w.kind === 'sky') {
    const sky = x.createLinearGradient(0, 0, 0, 256);
    sky.addColorStop(0, '#6fbcf0');
    sky.addColorStop(1, '#e8f7ff');
    x.fillStyle = sky;
    x.fillRect(0, 0, 512, 256);
    x.fillStyle = w.line;
    // 뭉게구름 몇 개
    for (const [cx, cy, r] of [[80, 70, 26], [110, 60, 32], [140, 72, 24], [330, 110, 22], [360, 98, 30], [392, 112, 22]]) {
      x.beginPath();
      x.arc(cx, cy, r, 0, Math.PI * 2);
      x.fill();
    }
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(w.kind === 'sky' ? 3 : 8, w.kind === 'sky' ? 1 : 3);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function easeOutBack(x: number): number {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

/** 각도를 목표 쪽으로 부드럽게 돌린다 */
function turn(from: number, to: number, k: number): number {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return from + d * Math.min(1, k);
}
