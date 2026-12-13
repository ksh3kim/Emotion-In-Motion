// 12월 — 이륙 전 과속
// 알고리즘: 로렌츠 어트랙터 (σ=10, ρ=28, β=8/3) — 나비 날개 모양의 혼돈계(속이 간질간질한 '나비').
//          하늘을 가득 덮는 거대한 나비 아래, 끝없이 뻗은 넓은 활주로를 질주한다.
//          속도가 오를수록 시야가 넓어지고(화각 확장), 눈발은 빛줄기가 되고,
//          지평선 너머 거대한 붉은 해가 떠오른다. 아직 뜨지도 않았는데 마음은 이미 최고 속도(과속).
//          여섯 줄기(함께 가는 친구들)는 한 덩어리로 출발해 나비 효과로 두 날개 전체에 퍼진다.
import * as THREE from 'three';
import { AfterimagePass } from 'three/addons/postprocessing/AfterimagePass.js';
import { createStage } from '../stage.js';

const BASE_FOV = 56;
const stage = createStage({
  cameraPos: [0, 0.9, 9],
  fov: BASE_FOV,
  background: 0x07050f,
  bloom: { strength: 0.4, radius: 0.6, threshold: 0.8 },
  minDistance: 9,
  maxDistance: 17,
  shiftX: 0.1,
});
const { scene, camera, controls, composer, bloomPass, pointer } = stage;
camera.far = 3000;
camera.updateProjectionMatrix();
const after = new AfterimagePass(0.5);
composer.insertPass(after, 1);
const LOOK = new THREE.Vector3(0, 2.9, -4);
controls.target.copy(LOOK);
controls.minPolarAngle = Math.PI * 0.5;
controls.maxPolarAngle = Math.PI * 0.585;
controls.minAzimuthAngle = -0.45;
controls.maxAzimuthAngle = 0.45;
scene.fog = new THREE.Fog(0x07050f, 40, 420);

// ---------- 설정값 ----------
const PINK = new THREE.Color('#ff7fc8'), SKY = new THREE.Color('#6fd0ff'), WHITE = new THREE.Color('#fff4fb');
const RAMP = 18;                 // 최고 속도에 이르는 시간
const RUN_SPEED = 95;            // 최고 속도에서 땅이 지나가는 속도
const N = 960, TRAIL = 50, FRIENDS = 6;
const SIGMA = 10, BETA = 8 / 3;
const SCALE = 1.78, VY = 0.53, VZ = 0.35;         // 하늘을 덮는 나비 크기
const BUTTERFLY_AT = new THREE.Vector3(0, 26.5, -70);

function glowTexture(hard = 0) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  if (hard) { // 가장자리가 또렷한 원반
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.47, 'rgba(255,255,255,1)'); r.addColorStop(0.5, 'rgba(255,255,255,0)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  } else {
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  }
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
const GLOW = glowTexture(), DISC = glowTexture(1);
const dyn = (arr, n) => new THREE.BufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage);
const addLines = (pos, col) => {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', dyn(pos, 3));
  geo.setAttribute('color', dyn(col, 3));
  const m = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  m.frustumCulled = false;
  scene.add(m);
  return geo;
};
const addPoints = (pos, col, size) => {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', dyn(pos, 3));
  geo.setAttribute('color', dyn(col, 3));
  const m = new THREE.Points(geo, new THREE.PointsMaterial({ size, map: GLOW, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  m.frustumCulled = false;
  scene.add(m);
  return geo;
};

// ---------- 지평선 너머 떠오르는 거대한 붉은 해 ----------
const SUN_Z = -900, SUN_R = 270;
const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0xff4f78, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
sunGlow.scale.setScalar(SUN_R * 5);
const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: DISC, color: 0xff3d63, transparent: true, opacity: 0.85, depthWrite: false, fog: false }));
sun.scale.setScalar(SUN_R / 0.235); // 원반 반지름 = 텍스처 지름의 0.235
const horizon = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0x8a3a7a, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
horizon.position.set(0, 0, -860);
horizon.scale.set(5200, 170, 1);
scene.add(sunGlow, sun, horizon);
// 땅: 해의 아랫부분을 가려 지평선에 걸린 해로 보이게
const ground = new THREE.Mesh(new THREE.PlaneGeometry(8000, 3000), new THREE.MeshBasicMaterial({ color: 0x07050f }));
ground.rotation.x = -Math.PI / 2;
ground.position.set(0, -0.02, -1000);
scene.add(ground);

// ---------- 넓은 활주로 ----------
const GAP = 4, COUNT = 110, RUN_LEN = GAP * COUNT;
const LANE = 5, TDZ = 1.9;                     // 가장자리 줄, 안쪽 접지구역 줄
const ROWS = [-LANE, LANE, -TDZ, TDZ, 0];      // 0 = 가운데 줄
const rPos = new Float32Array(ROWS.length * COUNT * 6), rCol = new Float32Array(ROWS.length * COUNT * 6);
const runGeo = addLines(rPos, rCol);
const bPos = new Float32Array(2 * COUNT * 3), bCol = new Float32Array(2 * COUNT * 3);
const bulbGeo = addPoints(bPos, bCol, 0.45);
const GRID_GAP = 8, GRID_N = 55, GRID_LEN = GRID_GAP * GRID_N;
const gPos = new Float32Array(GRID_N * 6), gCol = new Float32Array(GRID_N * 6);
const gridGeo = addLines(gPos, gCol);

// ---------- 12월의 눈발 → 속도가 붙으면 빛줄기 ----------
const SNOW = 1000, SNOW_LEN = 280;
const snow = new Float32Array(SNOW * 3), sPos = new Float32Array(SNOW * 6), sCol = new Float32Array(SNOW * 6), sTone = new Float32Array(SNOW);
for (let i = 0; i < SNOW; i++) {
  snow.set([(Math.random() - 0.5) * 140, 0.3 + Math.random() * 40, 10 - Math.random() * SNOW_LEN], i * 3);
  sTone[i] = 0.15 + Math.random() * 0.22;
}
const snowGeo = addLines(sPos, sCol);

// ---------- 나비 (로렌츠 어트랙터) ----------
const st = new Float64Array(N * 3);
const hist = new Float32Array(N * TRAIL * 3);
const born = new Float32Array(N);
let rho = 28;
const toWorld = (x, y, z, out, o) => { // 날개가 좌우로 펼쳐지고 정면을 향하도록
  out[o] = BUTTERFLY_AT.x + x * SCALE;
  out[o + 1] = BUTTERFLY_AT.y + (z - 25) * SCALE * VY;
  out[o + 2] = BUTTERFLY_AT.z + y * SCALE * VZ;
};
function seed(i, cx, cy, cz, spread, t) {
  st[i * 3] = cx + (Math.random() - 0.5) * spread;
  st[i * 3 + 1] = cy + (Math.random() - 0.5) * spread;
  st[i * 3 + 2] = cz + (Math.random() - 0.5) * spread;
  const o = i * TRAIL * 3;
  for (let k = 0; k < TRAIL; k++) toWorld(st[i * 3], st[i * 3 + 1], st[i * 3 + 2], hist, o + k * 3);
  born[i] = t;
}
const lp = new Float32Array(N * (TRAIL - 1) * 6), lc = new Float32Array(N * (TRAIL - 1) * 6);
const lineGeo = addLines(lp, lc);
const hp = new Float32Array(N * 3), hc = new Float32Array(N * 3);
const headGeo = addPoints(hp, hc, 0.65);

// ---------- 상태 ----------
let t = 0, dist = 0, boostAt = -99;
function reset() {
  t = 0; dist = 0; boostAt = -99; rho = 28;
  for (let i = 0; i < N; i++) { // 여섯 친구: 서로 조금씩 다른 자리에서 출발하는 여섯 줄기
    const f = i % FRIENDS;
    seed(i, -6 + f * 0.55, -8 + f * 0.4, 22 + f * 0.3, 0.002, 0);
  }
}
reset();

// 클릭: 한 번 더 밟는 가속(과속), 나비도 한층 빨라짐
stage.onClick(() => { boostAt = t; });
stage.onRestart(() => {
  reset();
  camera.position.set(0, 0.9, 9);
  controls.target.copy(LOOK);
});

const c = new THREE.Color();
const wrap = (v, L) => ((v % L) + L) % L;

stage.run((dt) => {
  t += dt;
  const ramp = THREE.MathUtils.smoothstep(t, 1, RAMP);
  const ba = t - boostAt;
  const boost = ba >= 0 ? Math.exp(-ba * 0.9) * Math.min(ba * 6, 1) : 0;
  const over = ramp > 0.98 ? 0.06 * Math.sin(t * 2.3) : 0; // 최고 속도에서도 들썩들썩
  const speed = ramp * (1 + over) + boost * 0.7;
  dist += speed * RUN_SPEED * dt;

  // 활주로: 불빛이 다가와 지나가고, 빠를수록 빛이 길게 늘어남
  const stretch = 0.12 + speed * 4.5;
  let s = 0;
  for (let r = 0; r < ROWS.length; r++) {
    const x = ROWS[r], edge = r < 2, center = r === 4;
    const off = center ? GAP / 2 : 0;
    for (let i = 0; i < COUNT; i++) {
      const z = 9 - wrap(i * GAP + off - dist, RUN_LEN);
      const near = THREE.MathUtils.smoothstep(z, -RUN_LEN, -30);
      const len = center ? 1.2 + stretch * 0.6 : edge ? stretch : 0.5 + stretch * 0.5;
      rPos.set([x, 0.05, z, x, 0.05, z + len], s * 6);
      if (edge) c.copy(x < 0 ? PINK : SKY).lerp(WHITE, 0.35).multiplyScalar(0.25 + near * 0.6);
      else c.setRGB(1, 1, 1.1).multiplyScalar((center ? 0.14 : 0.08) + near * (center ? 0.2 : 0.14));
      rCol.set([c.r, c.g, c.b, c.r * 0.1, c.g * 0.1, c.b * 0.1], s * 6);
      if (edge) {
        const b = r * COUNT + i;
        bPos.set([x, 0.06, z], b * 3);
        bCol.set([c.r * 0.7, c.g * 0.7, c.b * 0.7], b * 3);
      }
      s++;
    }
  }
  runGeo.attributes.position.needsUpdate = runGeo.attributes.color.needsUpdate = true;
  bulbGeo.attributes.position.needsUpdate = bulbGeo.attributes.color.needsUpdate = true;
  for (let i = 0; i < GRID_N; i++) {
    const z = 9 - wrap(i * GRID_GAP - dist, GRID_LEN);
    gPos.set([-500, 0, z, 500, 0, z], i * 6);
    const v = 0.05 * THREE.MathUtils.smoothstep(z, -GRID_LEN, -15);
    gCol.set([v * 0.8, v * 0.7, v * 1.2, v * 0.8, v * 0.7, v * 1.2], i * 6);
  }
  gridGeo.attributes.position.needsUpdate = gridGeo.attributes.color.needsUpdate = true;

  // 눈발: 내려오다가, 빨라질수록 빛줄기가 되어 스쳐 지나감
  const tail = 0.25 + speed * 5.5;
  for (let i = 0; i < SNOW; i++) {
    const o = i * 3;
    snow[o + 2] += speed * RUN_SPEED * 0.85 * dt;
    snow[o + 1] -= (0.5 + (i % 7) * 0.06) * dt;
    if (snow[o + 2] > 10) snow[o + 2] -= SNOW_LEN;
    if (snow[o + 1] < 0) snow[o + 1] += 40;
    sPos.set([snow[o], snow[o + 1], snow[o + 2], snow[o], snow[o + 1] + 0.08, snow[o + 2] - tail], i * 6);
    const k = sTone[i];
    sCol.set([k, k, k * 1.1, k * 0.15, k * 0.15, k * 0.2], i * 6);
  }
  snowGeo.attributes.position.needsUpdate = snowGeo.attributes.color.needsUpdate = true;

  // 해: 속도가 오를수록 지평선 위로 떠오름
  const sunY = -290 + ramp * 250;
  sun.position.set(0, sunY, SUN_Z);
  sunGlow.position.set(0, sunY, SUN_Z - 10);
  sun.material.opacity = 0.65 + ramp * 0.25;

  // 나비: 들뜰수록 빨라짐, 마우스로 모양이 살짝 바뀜
  rho += (28 + pointer.x * 2.5 - rho) * (1 - Math.exp(-1.5 * dt));
  const lspeed = (0.32 + ramp * 0.6) * (1 + boost * 1.4);
  const steps = 4, h = (dt * lspeed) / steps;
  for (let i = 0; i < N; i++) {
    let x = st[i * 3], y = st[i * 3 + 1], z = st[i * 3 + 2];
    for (let k = 0; k < steps; k++) { // 2차 룽게-쿠타
      const dx1 = SIGMA * (y - x), dy1 = x * (rho - z) - y, dz1 = x * y - BETA * z;
      const xm = x + dx1 * h * 0.5, ym = y + dy1 * h * 0.5, zm = z + dz1 * h * 0.5;
      x += SIGMA * (ym - xm) * h; y += (xm * (rho - zm) - ym) * h; z += (xm * ym - BETA * zm) * h;
    }
    st[i * 3] = x; st[i * 3 + 1] = y; st[i * 3 + 2] = z;
    const o = i * TRAIL * 3;
    hist.copyWithin(o + 3, o, o + (TRAIL - 1) * 3);
    toWorld(x, y, z, hist, o);
  }
  let q = 0;
  const bright = 0.07 + ramp * 0.07;
  const half = 6 * SCALE;
  for (let i = 0; i < N; i++) {
    const o = i * TRAIL * 3;
    const age = Math.min((t - born[i]) / 1.5, 1);
    for (let k = 0; k < TRAIL - 1; k++) {
      const a = o + k * 3, b = a + 3;
      lp.set([hist[a], hist[a + 1], hist[a + 2], hist[b], hist[b + 1], hist[b + 2]], q * 6);
      c.lerpColors(PINK, SKY, THREE.MathUtils.smoothstep(hist[a] - BUTTERFLY_AT.x, -half, half));
      const fa = Math.pow(1 - k / TRAIL, 1.5) * bright * age, fb = Math.pow(1 - (k + 1) / TRAIL, 1.5) * bright * age;
      lc[q * 6] = c.r * fa; lc[q * 6 + 1] = c.g * fa; lc[q * 6 + 2] = c.b * fa;
      lc[q * 6 + 3] = c.r * fb; lc[q * 6 + 4] = c.g * fb; lc[q * 6 + 5] = c.b * fb;
      q++;
    }
    hp.set([hist[o], hist[o + 1], hist[o + 2]], i * 3);
    c.lerpColors(PINK, SKY, THREE.MathUtils.smoothstep(hist[o] - BUTTERFLY_AT.x, -half, half)).lerp(WHITE, 0.4).multiplyScalar((0.12 + ramp * 0.08 + boost * 0.03) * age);
    hc.set([c.r, c.g, c.b], i * 3);
  }
  lineGeo.attributes.position.needsUpdate = lineGeo.attributes.color.needsUpdate = true;
  headGeo.attributes.position.needsUpdate = headGeo.attributes.color.needsUpdate = true;

  // 속도감: 빨라질수록 시야가 넓어지고, 이륙 직전처럼 시선이 살짝 들림
  camera.fov = BASE_FOV + ramp * 14 + boost * 8;
  camera.updateProjectionMatrix();
  controls.target.y = LOOK.y + ramp * 0.35 + Math.sin(t * 1.7) * 0.05 * ramp + boost * 0.2;
  after.uniforms.damp.value = Math.min(0.45 + speed * 0.3, 0.72) - boost * 0.12;
  if (bloomPass) bloomPass.strength = 0.35 + ramp * 0.1 + boost * 0.05;
});
