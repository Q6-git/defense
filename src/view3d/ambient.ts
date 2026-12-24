// 맵 분위기를 살리는 떠다니는 입자: 먼지, 비눗방울, 꽃잎. 한 번의 그리기로 모두 그린다.
import * as THREE from 'three';

export type AmbientKind = 'dust' | 'bubbles' | 'petals';

export interface Ambient {
  points: THREE.Points;
  tick(t: number): void;
}

const COUNT: Record<AmbientKind, number> = { dust: 46, bubbles: 30, petals: 26 };
const SIZE: Record<AmbientKind, number> = { dust: 9, bubbles: 22, petals: 15 };

function sprite(kind: AmbientKind): THREE.Texture {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const c = cv.getContext('2d')!;
  if (kind === 'dust') {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(255,250,225,0.5)');
    g.addColorStop(1, 'rgba(255,245,210,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  } else if (kind === 'bubbles') {
    const g = c.createRadialGradient(32, 32, 14, 32, 32, 28);
    g.addColorStop(0, 'rgba(255,255,255,0.05)');
    g.addColorStop(0.75, 'rgba(190,230,255,0.3)');
    g.addColorStop(0.92, 'rgba(255,220,250,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(32, 32, 28, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.95)';
    c.beginPath();
    c.ellipse(23, 21, 6, 4, -0.7, 0, Math.PI * 2);
    c.fill();
  } else {
    c.fillStyle = '#ffc4d6';
    c.beginPath();
    c.moveTo(32, 6);
    c.bezierCurveTo(58, 18, 52, 50, 32, 58);
    c.bezierCurveTo(12, 50, 6, 18, 32, 6);
    c.fill();
    c.fillStyle = '#ffe3ec';
    c.beginPath();
    c.ellipse(28, 26, 7, 13, 0.3, 0, Math.PI * 2);
    c.fill();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** area: 입자가 떠다니는 범위 (게임 좌표) */
export function buildAmbient(kind: AmbientKind, area: { x: number; z: number; w: number; h: number }): Ambient {
  const n = COUNT[kind];
  const pos = new Float32Array(n * 3);
  const seed = Array.from({ length: n }, () => ({ x: Math.random(), y: Math.random(), z: Math.random(), v: 0.5 + Math.random() * 0.5, p: Math.random() * 6.28 }));
  const geo = new THREE.BufferGeometry();
  const attr = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', attr);
  const mat = new THREE.PointsMaterial({
    map: sprite(kind), size: SIZE[kind], transparent: true, depthWrite: false, opacity: kind === 'dust' ? 0.75 : 0.9,
    blending: kind === 'dust' ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  const TOP = 260;
  const wrap = (v: number) => v - Math.floor(v);
  return {
    points,
    tick(t) {
      seed.forEach((s, i) => {
        // 방울·먼지는 떠오르고, 꽃잎은 바람을 타고 비스듬히 내린다
        const rise = kind === 'petals' ? -0.05 : kind === 'bubbles' ? 0.05 : 0.012;
        const wind = kind === 'petals' ? 0.035 : 0.006;
        const y = wrap(s.y + t * rise * s.v);
        const sway = Math.sin(t * 0.7 * s.v + s.p) * (kind === 'dust' ? 14 : 24);
        attr.setXYZ(i, area.x + wrap(s.x + t * wind * s.v) * area.w + sway, 12 + y * TOP, area.z + s.z * area.h + sway * 0.4);
      });
      attr.needsUpdate = true;
    },
  };
}
