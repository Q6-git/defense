// 캐릭터 모형의 부품 메시를 합쳐 그리기 횟수를 줄인다.
// 모형 하나가 부품 30~60개라 적이 수백 마리인 후반(무한 모드 80웨이브 이후)에는 한 화면에 그리기 호출이
// 수천 번이 되어 크게 끊긴다. 색·질감·움직임 정보를 꼭짓점에 옮겨 담으면 모형당 두세 번이면 된다 (rig.ts).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeRig, outlineMaterial, rigMaterial, type Rig } from './rig';

/** 합치지 않고 그대로 두는 부품 (Board3D가 이름으로 찾아 색을 바꾼다) */
const KEEP = new Set(['plugLed', 'plugBody']);

type Baked = { geos: { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial }[]; line: THREE.BufferGeometry | null };

/** 모형 이름(+움직이는 마디 번호)별로 한 번만 합치고, 기하는 같은 모형끼리 함께 쓴다 */
const RECIPES = new Map<string, Baked>();

/** 투명도 말고는 모두 꼭짓점에 담기므로, 이 값만 같으면 한 메시로 합칠 수 있다 */
const matKey = (m: THREE.MeshStandardMaterial) => [m.transparent, m.opacity, m.side, m.depthWrite].join('|');

/** 부품이 속한 움직임(눈·다리 등)과 그 회전축 */
function partOf(o: THREE.Object3D, stop: THREE.Object3D): THREE.Object3D | null {
  for (let p: THREE.Object3D | null = o; p && p !== stop; p = p.parent) if (p.userData.part) return p;
  return null;
}

/** 부품 기하를 복사해 node 기준 좌표로 옮기고 색·질감·움직임을 꼭짓점에 넣는다 */
function bake(mesh: THREE.Mesh, node: THREE.Object3D, toNode: THREE.Matrix4, toRoot: THREE.Matrix4): THREE.BufferGeometry {
  const src = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', src.getAttribute('position').clone());
  geo.setAttribute('normal', src.getAttribute('normal').clone());
  const m = new THREE.Matrix4().multiplyMatrices(toNode, mesh.matrixWorld);
  geo.applyMatrix4(m);
  // 거울상(음수 배율) 부품은 면 방향이 뒤집히므로 삼각형 꼭짓점 순서를 바꿔 되돌린다
  if (m.determinant() < 0) {
    for (const name of ['position', 'normal']) {
      const a = geo.getAttribute(name) as THREE.BufferAttribute;
      for (let i = 0; i < a.count; i += 3) {
        const x = a.getX(i + 1), y = a.getY(i + 1), z = a.getZ(i + 1);
        a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2));
        a.setXYZ(i + 2, x, y, z);
      }
    }
  }
  const mat = mesh.material as THREE.MeshStandardMaterial;
  const p = partOf(mesh, node);
  const pivot = p ? new THREE.Vector3().setFromMatrixPosition(p.matrixWorld).applyMatrix4(toNode) : new THREE.Vector3();
  const id = (p?.userData.part as number | undefined) ?? 0;
  const glow = mat.emissive.getHex() ? mat.emissiveIntensity * 0.7 : 0;
  const pos = geo.getAttribute('position');
  const n = pos.count;
  const color = new Float32Array(n * 3), surf = new Float32Array(n * 3), rig = new Float32Array(n * 4);
  // 발치는 조금 어둡고 따뜻하게, 머리는 밝게: 은은한 접지감
  const up = new THREE.Matrix4().multiplyMatrices(toRoot, node.matrixWorld);
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const y = v.fromBufferAttribute(pos, i).applyMatrix4(up).y;
    const k = id === 1 || glow ? 0 : 1 - THREE.MathUtils.smoothstep(y, -0.1, 1.0);
    color.set([mat.color.r * (1 - 0.3 * k), mat.color.g * (1 - 0.38 * k), mat.color.b * (1 - 0.32 * k)], i * 3);
    surf.set([mat.roughness, mat.metalness, glow], i * 3);
    rig.set([pivot.x, pivot.y, pivot.z, id], i * 4);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(color, 3));
  geo.setAttribute('aMat', new THREE.BufferAttribute(surf, 3));
  geo.setAttribute('aRig', new THREE.BufferAttribute(rig, 4));
  src.dispose();
  return geo;
}

/** 볼터치·단추처럼 작은 것은 외곽선을 두르지 않는다 (선이 부품을 덮어 버린다) */
function tiny(g: THREE.BufferGeometry): boolean {
  g.computeBoundingSphere();
  return g.boundingSphere!.radius < 0.12;
}

/** 외곽선용 기하: 위치·법선·움직임만 */
function lineGeo(geos: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (!geos.length) return null;
  const slim = geos.map((g) => {
    const s = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'aRig']) s.setAttribute(k, g.getAttribute(k));
    return s;
  });
  return mergeGeometries(slim);
}

function merged(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (geos.length === 1) return geos[0];
  const g = mergeGeometries(geos);
  for (const x of geos) x.dispose();
  return g;
}

/**
 * 모형을 합친다. 움직임이 코드로 정해진 모형(userData.animate: 춤, 저울질)은 이름 붙은 그룹이 움직이는 마디이므로
 * 마디마다 따로 합치고, 나머지는 통째로 하나가 된다.
 * 반환하는 모형의 재질은 이 인스턴스 전용이라 맞았을 때 붉게 물들이기·투명도를 따로 바꿀 수 있다.
 */
export function mergeModel(key: string, root: THREE.Object3D): THREE.Object3D {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const rig: Rig = makeRig((root.userData.jelly as number | undefined) ?? 0);
  root.userData.rig = rig;
  const nodes: THREE.Object3D[] = [root];
  if (root.userData.animate) root.traverse((o) => void (o !== root && o.name && !(o as THREE.Mesh).isMesh && nodes.push(o)));
  // 그룹을 비우기 전에 어느 메시가 어느 마디 것인지 먼저 정한다
  const own = new Map<THREE.Object3D, THREE.Mesh[]>(nodes.map((n) => [n, []]));
  root.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh) return;
    let n: THREE.Object3D = o;
    while (!own.has(n)) n = n.parent!;
    own.get(n)!.push(o as THREE.Mesh);
  });
  nodes.forEach((node, i) => {
    const meshes = own.get(node)!;
    const toNode = node.matrixWorld.clone().invert();
    const special = (m: THREE.Mesh) => KEEP.has(m.name) || !!(m.material as THREE.Material).userData.keepEmissive;
    let recipe = RECIPES.get(`${key}#${i}`);
    if (!recipe) {
      const groups = new Map<string, { mat: THREE.MeshStandardMaterial; geos: THREE.BufferGeometry[] }>();
      const solid: THREE.BufferGeometry[] = [];
      for (const m of meshes) {
        const mat = m.material as THREE.MeshStandardMaterial;
        const geo = bake(m, node, toNode, toRoot);
        // 눈은 외곽선 없이, 반투명한 것(비눗방울 등)도 속이 어두워지지 않게 뺀다
        if ((!mat.transparent || mat.opacity > 0.9) && partOf(m, node)?.userData.part !== 1 && !tiny(geo)) solid.push(geo);
        if (special(m)) continue;
        const k = matKey(mat);
        const g = groups.get(k) ?? groups.set(k, { mat, geos: [] }).get(k)!;
        g.geos.push(geo);
      }
      recipe = { line: lineGeo(solid), geos: [...groups.values()].map(({ mat, geos }) => ({ geo: merged(geos), mat })) };
      RECIPES.set(`${key}#${i}`, recipe);
    }
    const kept = meshes.filter(special);
    // 이름으로 찾는 부품은 원래 자리(마디 기준 좌표)에 따로 붙인다
    const place = kept.map((m) => new THREE.Matrix4().multiplyMatrices(toNode, m.matrixWorld));
    for (const m of meshes) m.removeFromParent();
    kept.forEach((m, j) => {
      place[j].decompose(m.position, m.quaternion, m.scale);
      node.add(m);
    });
    for (const { geo, mat } of recipe.geos) node.add(new THREE.Mesh(geo, rigMaterial(mat, rig)));
    if (recipe.line) {
      const line = new THREE.Mesh(recipe.line, outlineMaterial(rig));
      line.name = 'line';
      node.add(line);
    }
  });
  // 비어 버린 그룹을 걷어 낸다
  const empty: THREE.Object3D[] = [];
  root.traverse((o) => void (!nodes.includes(o) && !(o as THREE.Mesh).isMesh && !nodes.some((n) => n !== root && isInside(n, o)) && empty.push(o)));
  for (const o of empty) o.removeFromParent();
  return root;
}

function isInside(n: THREE.Object3D, of: THREE.Object3D): boolean {
  for (let p = n.parent; p; p = p.parent) if (p === of) return true;
  return false;
}
