// 12월 — 이륙 전 과속
// 알고리즘: 로렌츠 어트랙터 (σ=10, ρ=28, β=8/3) — 나비 날개 모양의 혼돈계(속이 간질간질한 '나비').
//          끝없이 뻗은 활주로 위, 여섯 줄기의 빛(함께 가는 친구들)이 나란히 달리다
//          아주 작은 차이가 커지며(나비 효과) 두 날개 전체로 퍼짐. 활주로의 불빛·눈발은 점점 빨라져
//          아직 뜨지도 않았는데 마음은 이미 최고 속도(과속). 저 끝 지평선엔 붉은 해.
import * as THREE from 'three';
import { AfterimagePass } from 'three/addons/postprocessing/AfterimagePass.js';
import { createStage } from '../stage.js';
import { useSound, hz } from '../sound.js';

// 소리: 점점 높아지는 엔진과 바람, 그 위로 분홍·하늘빛 나비처럼 반짝이는 설렘의 음
const SPARK = ['E5', 'F#5', 'G#5', 'B5', 'C#6', 'E6'].map(hz);
const snd = useSound((A) => {
  const engine = A.pad({ freqs: [42, 63], type: 'sawtooth', gain: 0.02, cutoff: 160, detune: 12, rev: 0.2 });
  const wind = A.bed({ type: 'bandpass', freq: 400, Q: 0.8, gain: 0.005 });
  const glow = A.pad({ freqs: [hz('E3'), hz('B3'), hz('G#4'), hz('D#5')], gain: 0.012, cutoff: 900, rev: 0.7 });
  let clock = 0, next = 0;
  return {
    tick(dt, s) {
      clock += dt;
      engine.freqs([42 + s.speed * 48, 63 + s.speed * 72], 0.3);
      engine.cutoff(160 + s.speed * 700, 0.3);
      engine.gain(0.02 + s.speed * 0.025, 0.3);
      wind.freq(400 + s.speed * 2600, 0.3);
      wind.gain(0.005 + s.speed * 0.03, 0.3);
      glow.gain(0.012 + s.ramp * 0.025, 1);
      if (clock > next) {
        next = clock + (0.9 - s.ramp * 0.6) * (0.6 + Math.random() * 0.8);
        const right = Math.random() < 0.5;
        A.tone(SPARK[(Math.random() * SPARK.length) | 0], { type: right ? 'sine' : 'triangle', gain: 0.012 + s.ramp * 0.012, decay: 1.1, pan: right ? 0.5 : -0.5, rev: 0.8 });
      }
    },
    boost() {
      A.noise({ type: 'bandpass', freq: 300, sweepTo: 5000, Q: 0.9, gain: 0.12, attack: 0.25, decay: 0.9, rev: 0.4 });
      A.tone(hz('E3'), { type: 'triangle', gain: 0.05, attack: 0.2, decay: 1, glideTo: hz('E5'), glide: 0.7, rev: 0.5 });
    },
  };
});

const stage = createStage({
  cameraPos: [0, 1.7, 7.5],
  background: 0x07050f,
  bloom: { strength: 0.4, radius: 0.55, threshold: 0.8 },
  minDistance: 6,
  maxDistance: 14,
  shiftX: 0.1,
});
const { scene, camera, controls, composer, bloomPass } = stage;
const after = new AfterimagePass(0.5);
composer.insertPass(after, 1);
const LOOK = new THREE.Vector3(0, 2.4, -6);
controls.target.copy(LOOK);
controls.minPolarAngle = Math.PI * 0.4;
controls.maxPolarAngle = Math.PI * 0.53;
controls.minAzimuthAngle = -0.55;
controls.maxAzimuthAngle = 0.55;
scene.fog = new THREE.Fog(0x07050f, 30, 150);

// ---------- 설정값 ----------
const PINK = new THREE.Color('#ff7fc8'), SKY = new THREE.Color('#6fd0ff'), WHITE = new THREE.Color('#fff4fb');
const RAMP = 18;                 // 최고 속도에 이르는 시간
const RUN_SPEED = 48;            // 최고 속도에서 활주로가 지나가는 속도
const N = 720, TRAIL = 46, FRIENDS = 6;
const SIGMA = 10, BETA = 8 / 3, SCALE = 0.11;
const BUTTERFLY_AT = new THREE.Vector3(0, 3.7, -6);

function glowTexture(hard = 0) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  if (hard) { // 가장자리가 또렷한 원반
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.46, 'rgba(255,255,255,1)'); r.addColorStop(0.5, 'rgba(255,255,255,0)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  } else {
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  }
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
const GLOW = glowTexture(), DISC = glowTexture(1);

// ---------- 지평선의 붉은 해 ----------
const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0xff4f78, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
sunGlow.position.set(0, 4, -160);
sunGlow.scale.setScalar(95);
const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: DISC, color: 0xff3d63, transparent: true, opacity: 0.85, depthWrite: false, fog: false }));
sun.position.set(0, 4, -158);
sun.scale.setScalar(30);
const horizon = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0x8a3a7a, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
horizon.position.set(0, 0, -150);
horizon.scale.set(520, 30, 1);
scene.add(sunGlow, sun, horizon);
// 땅: 해의 아랫부분을 가려 지평선에 걸린 해로 보이게
const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 400), new THREE.MeshBasicMaterial({ color: 0x07050f }));
ground.rotation.x = -Math.PI / 2;
ground.position.set(0, -0.02, -150);
scene.add(ground);

// ---------- 활주로 ----------
const LIGHT_GAP = 3, LIGHT_COUNT = 60, LANE = 2.2;
const RUN_LEN = LIGHT_GAP * LIGHT_COUNT;
const runSeg = LIGHT_COUNT * 3; // 양옆 불빛 + 가운데 점선
const rPos = new Float32Array(runSeg * 6), rCol = new Float32Array(runSeg * 6);
const runGeo = new THREE.BufferGeometry();
runGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3).setUsage(THREE.DynamicDrawUsage));
runGeo.setAttribute('color', new THREE.BufferAttribute(rCol, 3).setUsage(THREE.DynamicDrawUsage));
const runway = new THREE.LineSegments(runGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
runway.frustumCulled = false;
scene.add(runway);
const bPos = new Float32Array(LIGHT_COUNT * 2 * 3), bCol = new Float32Array(LIGHT_COUNT * 2 * 3);
const bulbGeo = new THREE.BufferGeometry();
bulbGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3).setUsage(THREE.DynamicDrawUsage));
bulbGeo.setAttribute('color', new THREE.BufferAttribute(bCol, 3).setUsage(THREE.DynamicDrawUsage));
const bulbs = new THREE.Points(bulbGeo, new THREE.PointsMaterial({ size: 0.35, map: GLOW, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
bulbs.frustumCulled = false;
scene.add(bulbs);
const GRID_GAP = 6, GRID_N = 30;
const gPos = new Float32Array(GRID_N * 6), gCol = new Float32Array(GRID_N * 6);
const gridGeo = new THREE.BufferGeometry();
gridGeo.setAttribute('position', new THREE.BufferAttribute(gPos, 3).setUsage(THREE.DynamicDrawUsage));
gridGeo.setAttribute('color', new THREE.BufferAttribute(gCol, 3).setUsage(THREE.DynamicDrawUsage));
const grid = new THREE.LineSegments(gridGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
grid.frustumCulled = false;
scene.add(grid);

// ---------- 12월의 눈발 ----------
const SNOW = 1600;
const snow = new Float32Array(SNOW * 3), snowC = new Float32Array(SNOW * 3);
for (let i = 0; i < SNOW; i++) {
  snow.set([(Math.random() - 0.5) * 40, Math.random() * 14, 8 - Math.random() * 90], i * 3);
  const k = 0.25 + Math.random() * 0.35;
  snowC.set([k, k, k * 1.1], i * 3);
}
const snowGeo = new THREE.BufferGeometry();
snowGeo.setAttribute('position', new THREE.BufferAttribute(snow, 3).setUsage(THREE.DynamicDrawUsage));
snowGeo.setAttribute('color', new THREE.BufferAttribute(snowC, 3));
const flakes = new THREE.Points(snowGeo, new THREE.PointsMaterial({ size: 0.09, map: GLOW, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
flakes.frustumCulled = false;
scene.add(flakes);

// ---------- 나비 (로렌츠 어트랙터) ----------
const st = new Float64Array(N * 3);
const hist = new Float32Array(N * TRAIL * 3);
const born = new Float32Array(N);
let rho = 28, rhoWant = 28;
const toWorld = (x, y, z, out, o) => { // 날개가 좌우로 펼쳐지고 정면을 향하도록
  out[o] = BUTTERFLY_AT.x + x * SCALE;
  out[o + 1] = BUTTERFLY_AT.y + (z - 25) * SCALE * 0.9;
  out[o + 2] = BUTTERFLY_AT.z + y * SCALE * 0.6;
};
function seed(i, cx, cy, cz, spread, t) {
  st[i * 3] = cx + (Math.random() - 0.5) * spread;
  st[i * 3 + 1] = cy + (Math.random() - 0.5) * spread;
  st[i * 3 + 2] = cz + (Math.random() - 0.5) * spread;
  const o = i * TRAIL * 3;
  for (let k = 0; k < TRAIL; k++) toWorld(st[i * 3], st[i * 3 + 1], st[i * 3 + 2], hist, o + k * 3);
  born[i] = t;
}
const SEG = N * (TRAIL - 1);
const lp = new Float32Array(SEG * 6), lc = new Float32Array(SEG * 6);
const lineGeo = new THREE.BufferGeometry();
lineGeo.setAttribute('position', new THREE.BufferAttribute(lp, 3).setUsage(THREE.DynamicDrawUsage));
lineGeo.setAttribute('color', new THREE.BufferAttribute(lc, 3).setUsage(THREE.DynamicDrawUsage));
const lines = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
lines.frustumCulled = false;
scene.add(lines);
const hp = new Float32Array(N * 3), hc = new Float32Array(N * 3);
const headGeo = new THREE.BufferGeometry();
headGeo.setAttribute('position', new THREE.BufferAttribute(hp, 3).setUsage(THREE.DynamicDrawUsage));
headGeo.setAttribute('color', new THREE.BufferAttribute(hc, 3).setUsage(THREE.DynamicDrawUsage));
const heads = new THREE.Points(headGeo, new THREE.PointsMaterial({ size: 0.11, map: GLOW, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
heads.frustumCulled = false;
scene.add(heads);

// ---------- 상태 ----------
let t = 0, dist = 0, boostAt = -99;
function reset() {
  t = 0; dist = 0; boostAt = -99; rho = rhoWant = 28;
  for (let i = 0; i < N; i++) { // 여섯 친구: 서로 조금씩 다른 자리에서 출발하는 여섯 줄기
    const f = i % FRIENDS;
    seed(i, -6 + f * 0.55, -8 + f * 0.4, 22 + f * 0.3, 0.002, 0);
  }
}
reset();

// 클릭: 한 번 더 밟는 가속(과속), 나비도 한층 빨라짐
stage.onClick(() => { boostAt = t; snd.emit('boost'); });
stage.onRestart(() => {
  reset();
  camera.position.set(0, 1.7, 7.5);
  controls.target.copy(LOOK);
});

const mouse = new THREE.Vector3();
const c = new THREE.Color();

stage.run((dt) => {
  t += dt;
  const ramp = THREE.MathUtils.smoothstep(t, 1, RAMP);
  const ba = t - boostAt;
  const boost = ba >= 0 ? Math.exp(-ba * 0.9) * Math.min(ba * 6, 1) : 0;
  const over = ramp > 0.98 ? 0.08 * Math.sin(t * 2.3) : 0; // 최고 속도에서도 들썩들썩
  const speed = ramp * (1 + over) + boost * 0.7;
  dist += speed * RUN_SPEED * dt;
  snd.tick(dt, { ramp, speed });

  // 활주로: 불빛이 다가와 지나가고, 빠를수록 빛이 길게 늘어남
  const stretch = 0.08 + speed * 2.4;
  let s = 0;
  for (let i = 0; i < LIGHT_COUNT; i++) {
    const z = 8 - (((i * LIGHT_GAP - dist) % RUN_LEN) + RUN_LEN) % RUN_LEN;
    const near = THREE.MathUtils.smoothstep(z, -RUN_LEN, -20);
    for (const side of [-1, 1]) {
      const x = side * LANE;
      rPos.set([x, 0.05, z, x, 0.05, z + stretch], s * 6);
      c.copy(side < 0 ? PINK : SKY).lerp(WHITE, 0.35).multiplyScalar(0.25 + near * 0.55);
      rCol.set([c.r, c.g, c.b, c.r * 0.1, c.g * 0.1, c.b * 0.1], s * 6);
      bPos.set([x, 0.06, z], s * 3);
      bCol.set([c.r * 0.7, c.g * 0.7, c.b * 0.7], s * 3);
      s++;
    }
  }
  for (let i = 0; i < LIGHT_COUNT; i++) { // 가운데 점선
    const z = 8 - (((i * LIGHT_GAP + LIGHT_GAP / 2 - dist) % RUN_LEN) + RUN_LEN) % RUN_LEN;
    const v = 0.12 + THREE.MathUtils.smoothstep(z, -RUN_LEN, -20) * 0.2;
    rPos.set([0, 0.03, z, 0, 0.03, z + 0.9 + stretch * 0.6], s * 6);
    rCol.set([v, v, v * 1.1, v, v, v * 1.1], s * 6);
    s++;
  }
  runGeo.attributes.position.needsUpdate = true;
  runGeo.attributes.color.needsUpdate = true;
  bulbGeo.attributes.position.needsUpdate = true;
  bulbGeo.attributes.color.needsUpdate = true;
  for (let i = 0; i < GRID_N; i++) {
    const L = GRID_GAP * GRID_N;
    const z = 8 - (((i * GRID_GAP - dist * 0.98) % L) + L) % L;
    gPos.set([-40, 0, z, 40, 0, z], i * 6);
    const v = 0.05 * THREE.MathUtils.smoothstep(z, -L, -10);
    gCol.set([v * 0.8, v * 0.7, v * 1.2, v * 0.8, v * 0.7, v * 1.2], i * 6);
  }
  gridGeo.attributes.position.needsUpdate = true;
  gridGeo.attributes.color.needsUpdate = true;

  // 눈발: 내려오다가, 빨라질수록 옆으로 스쳐 지나감
  for (let i = 0; i < SNOW; i++) {
    snow[i * 3 + 2] += speed * RUN_SPEED * 0.9 * dt;
    snow[i * 3 + 1] -= (0.4 + (i % 7) * 0.05) * dt;
    if (snow[i * 3 + 2] > 9) snow[i * 3 + 2] -= 95;
    if (snow[i * 3 + 1] < 0) snow[i * 3 + 1] += 14;
  }
  snowGeo.attributes.position.needsUpdate = true;

  // 나비: 들뜰수록 빨라짐, 마우스로 모양이 살짝 바뀜
  if (stage.pointerOnPlane(mouse)) rhoWant = 28 + THREE.MathUtils.clamp(mouse.x / 4, -1, 1) * 2.5;
  rho += (rhoWant - rho) * (1 - Math.exp(-1.5 * dt));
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
  const bright = 0.05 + ramp * 0.06 + boost * 0.03;
  for (let i = 0; i < N; i++) {
    const o = i * TRAIL * 3;
    const age = Math.min((t - born[i]) / 1.5, 1);
    for (let k = 0; k < TRAIL - 1; k++) {
      const a = o + k * 3, b = a + 3;
      lp.set([hist[a], hist[a + 1], hist[a + 2], hist[b], hist[b + 1], hist[b + 2]], q * 6);
      c.lerpColors(PINK, SKY, THREE.MathUtils.smoothstep(hist[a] - BUTTERFLY_AT.x, -0.5, 0.5));
      const fa = Math.pow(1 - k / TRAIL, 1.5) * bright * age, fb = Math.pow(1 - (k + 1) / TRAIL, 1.5) * bright * age;
      lc[q * 6] = c.r * fa; lc[q * 6 + 1] = c.g * fa; lc[q * 6 + 2] = c.b * fa;
      lc[q * 6 + 3] = c.r * fb; lc[q * 6 + 4] = c.g * fb; lc[q * 6 + 5] = c.b * fb;
      q++;
    }
    hp.set([hist[o], hist[o + 1], hist[o + 2]], i * 3);
    c.lerpColors(PINK, SKY, THREE.MathUtils.smoothstep(hist[o] - BUTTERFLY_AT.x, -0.5, 0.5)).lerp(WHITE, 0.4).multiplyScalar((0.12 + ramp * 0.08 + boost * 0.06) * age);
    hc.set([c.r, c.g, c.b], i * 3);
  }
  lineGeo.attributes.position.needsUpdate = true;
  lineGeo.attributes.color.needsUpdate = true;
  headGeo.attributes.position.needsUpdate = true;
  headGeo.attributes.color.needsUpdate = true;

  // 이륙 직전: 최고 속도에선 앞이 살짝 들리는 듯 시선이 올라감
  controls.target.y = LOOK.y + ramp * 0.35 + Math.sin(t * 1.7) * 0.06 * ramp + boost * 0.25;
  sun.material.opacity = 0.6 + ramp * 0.3;
  after.uniforms.damp.value = 0.45 + speed * 0.3;
  if (bloomPass) bloomPass.strength = 0.35 + ramp * 0.1 + boost * 0.1;
});
