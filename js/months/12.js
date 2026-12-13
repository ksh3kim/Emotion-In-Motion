// 12월
// 알고리즘: 로렌츠 어트랙터 (σ=10, ρ=28, β=8/3) — 나비 날개 모양의 혼돈계.
//          처음엔 거의 같은 자리에서 출발한 수백 개의 빛이 한 줄기로 함께 달리다가,
//          아주 작은 차이가 점점 커져(나비 효과) 두 날개 전체로 흩어져 퍼짐.
//          두 날개를 오갈 때마다 분홍빛 ↔ 하늘빛으로 바뀌고, 들뜰수록 빨라짐.
import * as THREE from 'three';
import { AfterimagePass } from 'three/addons/postprocessing/AfterimagePass.js';
import { createStage, addStarfield } from '../stage.js';

const stage = createStage({
  cameraPos: [0.6, 1.2, 12.5],
  background: 0x05040c,
  bloom: { strength: 0.35, radius: 0.5, threshold: 0.85 },
  minDistance: 5,
  maxDistance: 26,
});
const { scene, camera, controls, composer, bloomPass } = stage;
const after = new AfterimagePass(0.6);
composer.insertPass(after, 1);
addStarfield(scene, { count: 900, inner: 25, outer: 70, size: 0.1, opacity: 0.5 });

// ---------- 설정값 ----------
const N = 720;               // 빛의 개수
const TRAIL = 46;            // 꼬리 길이(점)
const SIGMA = 10, BETA = 8 / 3;
const SCALE = 0.15;          // 어트랙터 → 화면 크기
const SPEED_CALM = 0.32, SPEED_HIGH = 0.95; // 시뮬레이션 속도: 처음 → 들뜬 뒤
const RAMP = 16;             // 들뜸이 최고조에 이르는 시간
const PINK = new THREE.Color('#ff7fc8'), SKY = new THREE.Color('#6fd0ff'), WHITE = new THREE.Color('#fff4fb');

// ---------- 상태 ----------
const st = new Float64Array(N * 3);            // 로렌츠 상태 (x, y, z)
const hist = new Float32Array(N * TRAIL * 3);  // 화면 좌표 꼬리
const born = new Float32Array(N);
let rho = 28, rhoWant = 28;

const toWorld = (x, y, z, out, o) => { out[o] = x * SCALE; out[o + 1] = (z - 25) * SCALE + 0.3; out[o + 2] = y * SCALE; };

// 거의 같은 자리에서 출발 (아주 작은 차이 → 나중엔 완전히 다른 길)
function seed(i, cx, cy, cz, spread, t) {
  st[i * 3] = cx + (Math.random() - 0.5) * spread;
  st[i * 3 + 1] = cy + (Math.random() - 0.5) * spread;
  st[i * 3 + 2] = cz + (Math.random() - 0.5) * spread;
  const o = i * TRAIL * 3;
  for (let k = 0; k < TRAIL; k++) toWorld(st[i * 3], st[i * 3 + 1], st[i * 3 + 2], hist, o + k * 3);
  born[i] = t;
}

// ---------- 그리기 ----------
const SEG = N * (TRAIL - 1);
const lp = new Float32Array(SEG * 6), lc = new Float32Array(SEG * 6);
const lineGeo = new THREE.BufferGeometry();
lineGeo.setAttribute('position', new THREE.BufferAttribute(lp, 3).setUsage(THREE.DynamicDrawUsage));
lineGeo.setAttribute('color', new THREE.BufferAttribute(lc, 3).setUsage(THREE.DynamicDrawUsage));
const lines = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
lines.frustumCulled = false;
scene.add(lines);

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const hp = new Float32Array(N * 3), hc = new Float32Array(N * 3);
const headGeo = new THREE.BufferGeometry();
headGeo.setAttribute('position', new THREE.BufferAttribute(hp, 3).setUsage(THREE.DynamicDrawUsage));
headGeo.setAttribute('color', new THREE.BufferAttribute(hc, 3).setUsage(THREE.DynamicDrawUsage));
const heads = new THREE.Points(headGeo, new THREE.PointsMaterial({ size: 0.13, map: glowTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
heads.frustumCulled = false;
scene.add(heads);

// ---------- 흐름 ----------
let t = 0, boostAt = -99;
function reset() {
  t = 0; boostAt = -99; rho = rhoWant = 28;
  for (let i = 0; i < N; i++) seed(i, -6, -8, 22, 0.002, 0);
}
reset();

// 클릭: 들뜸이 한 번 치솟고, 클릭한 쪽 날개에서 새 한 줄기가 갈라져 나옴
const clickP = new THREE.Vector3();
stage.onClick(() => {
  boostAt = t;
  if (stage.pointerOnPlane(clickP)) {
    const side = clickP.x < 0 ? -1 : 1;
    const start = (Math.random() * N) | 0;
    for (let n = 0; n < 120; n++) seed((start + n) % N, side * 6, side * 8, 22, 0.002, t);
  }
});
stage.onRestart(() => {
  reset();
  camera.position.set(0.6, 1.2, 12.5);
  controls.target.set(0, 0, 0);
});

const mouse = new THREE.Vector3();
const c = new THREE.Color();

stage.run((dt) => {
  t += dt;
  const excite = THREE.MathUtils.smoothstep(t, 2, RAMP);
  const boost = Math.exp(-Math.max(t - boostAt, 0) * 1.4) * (t >= boostAt ? 1 : 0);
  const speed = THREE.MathUtils.lerp(SPEED_CALM, SPEED_HIGH, excite) * (1 + boost * 1.6);

  // 마우스로 나비의 모양이 살짝 바뀜 (ρ: 26~31)
  if (stage.pointerOnPlane(mouse)) rhoWant = 28 + THREE.MathUtils.clamp(mouse.x / 4, -1, 1) * 2.5;
  rho += (rhoWant - rho) * (1 - Math.exp(-1.5 * dt));

  const steps = 4, h = (dt * speed) / steps;
  for (let i = 0; i < N; i++) {
    let x = st[i * 3], y = st[i * 3 + 1], z = st[i * 3 + 2];
    for (let s = 0; s < steps; s++) { // 2차 룽게-쿠타
      const dx1 = SIGMA * (y - x), dy1 = x * (rho - z) - y, dz1 = x * y - BETA * z;
      const xm = x + dx1 * h * 0.5, ym = y + dy1 * h * 0.5, zm = z + dz1 * h * 0.5;
      x += SIGMA * (ym - xm) * h; y += (xm * (rho - zm) - ym) * h; z += (xm * ym - BETA * zm) * h;
    }
    st[i * 3] = x; st[i * 3 + 1] = y; st[i * 3 + 2] = z;
    const o = i * TRAIL * 3;
    hist.copyWithin(o + 3, o, o + (TRAIL - 1) * 3);
    toWorld(x, y, z, hist, o);
  }

  // 꼬리 색: 날개에 따라 분홍 ↔ 하늘빛, 머리는 하얗게 빛남
  let s = 0;
  // 겹치는 빛이 많아 한 줄 한 줄은 아주 옅게 (모이면 밝고, 흩어지면 비단결처럼)
  const bright = 0.05 + excite * 0.06 + boost * 0.05;
  for (let i = 0; i < N; i++) {
    const o = i * TRAIL * 3;
    const age = Math.min((t - born[i]) / 1.5, 1);
    for (let k = 0; k < TRAIL - 1; k++) {
      const a = o + k * 3, b = a + 3;
      lp.set([hist[a], hist[a + 1], hist[a + 2], hist[b], hist[b + 1], hist[b + 2]], s * 6);
      const side = THREE.MathUtils.smoothstep(hist[a], -0.6, 0.6);
      c.lerpColors(PINK, SKY, side);
      const fa = Math.pow(1 - k / TRAIL, 1.5) * bright * age;
      const fb = Math.pow(1 - (k + 1) / TRAIL, 1.5) * bright * age;
      lc[s * 6] = c.r * fa; lc[s * 6 + 1] = c.g * fa; lc[s * 6 + 2] = c.b * fa;
      lc[s * 6 + 3] = c.r * fb; lc[s * 6 + 4] = c.g * fb; lc[s * 6 + 5] = c.b * fb;
      s++;
    }
    hp.set([hist[o], hist[o + 1], hist[o + 2]], i * 3);
    c.lerpColors(PINK, SKY, THREE.MathUtils.smoothstep(hist[o], -0.6, 0.6)).lerp(WHITE, 0.4).multiplyScalar((0.12 + excite * 0.08 + boost * 0.12) * age);
    hc.set([c.r, c.g, c.b], i * 3);
  }
  lineGeo.attributes.position.needsUpdate = true;
  lineGeo.attributes.color.needsUpdate = true;
  headGeo.attributes.position.needsUpdate = true;
  headGeo.attributes.color.needsUpdate = true;

  after.uniforms.damp.value = 0.45 + excite * 0.15 + boost * 0.15;
  if (bloomPass) bloomPass.strength = 0.35 + excite * 0.1 + boost * 0.2;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.25 + excite * 0.5 + boost * 1.5;
});
