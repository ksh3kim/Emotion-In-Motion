// 10월 — 초면에서 구면으로
// 알고리즘: 군집의 끌림·밀어냄 규칙을 인물 단위로 옮긴 다가섬-물러섬 움직임(스프링 추종) →
//          연결되면 실이 팽팽해지고 그 위로 빛 신호가 오감 →
//          모두 이어지면 원자 모형처럼 핵(나) 둘레의 기울어진 타원 궤도를 생기 있게 휘돌며(양 끝에서 빨라짐),
//          궤도면이 저마다 천천히 세차운동해 자취가 하나의 구면을 엮음.
import * as THREE from 'three';
import { useSound, hz } from '../sound.js';

// 소리: 저마다의 음을 가진 다섯 사람. 이어질 때마다 그 음이 화음에 더해지고, 다 이어지면 함께 도는 아르페지오
const FRIEND_NOTES = ['C5', 'E5', 'G5', 'A5', 'D5'].map(hz);
const snd = useSound((A) => {
  const base = A.pad({ freqs: [hz('C3'), hz('G3')], gain: 0.02, cutoff: 600, rev: 0.6 });
  const holds = FRIEND_NOTES.map((f) => A.pad({ freqs: [f / 2], gain: 0, cutoff: 1800, rev: 0.7, fadeIn: 0.1 }));
  let step = 0, nextArp = 0, clock = 0, shy = 0;
  return {
    tick(dt, s) {
      clock += dt;
      base.cutoff(500 + s.n * 180 + s.together * 800, 0.6);
      // 아직 낯설 땐 멀리서 가끔 어긋난 음
      if (s.together === 0 && s.n < 5 && clock > shy) {
        shy = clock + 1.4 + Math.random() * 2.2;
        const f = FRIEND_NOTES[(Math.random() * 5) | 0] * (Math.random() < 0.5 ? 1.03 : 0.97);
        A.tone(f, { gain: 0.008, attack: 0.2, decay: 1.2, pan: Math.random() * 1.6 - 0.8, rev: 0.9 });
      }
      if (s.together > 0.3 && clock > nextArp) {
        nextArp = clock + 0.32 - s.woven * 0.08;
        const i = step++ % 5;
        A.tone(FRIEND_NOTES[i], { type: 'triangle', gain: 0.02 + s.woven * 0.012, decay: 0.9, pan: s.pans[i], rev: 0.6 });
      }
    },
    ripple() { A.noise({ type: 'bandpass', freq: 600, sweepTo: 2400, Q: 2, gain: 0.04, attack: 0.05, decay: 0.5, rev: 0.6 }); },
    link(i, pan) {
      A.tone(FRIEND_NOTES[i], { gain: 0.05, decay: 2.2, pan, rev: 0.7 });
      A.tone(FRIEND_NOTES[i] * 2, { type: 'triangle', gain: 0.012, decay: 1.4, pan, rev: 0.7 });
      holds[i].gain(0.016, 0.8);
    },
    together() { [hz('C4'), hz('E4'), hz('G4'), hz('C5')].forEach((f, i) => A.tone(f, { gain: 0.03, attack: 0.1, decay: 2.5, when: i * 0.07, rev: 0.8 })); },
    reset() { holds.forEach((h) => h.gain(0, 0.3)); step = 0; },
  };
});
const linkedSound = new Set();
const pans = [0, 0, 0, 0, 0];
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { createStage, addStarfield } from '../stage.js';

const stage = createStage({
  cameraPos: [0.3, 0.9, 7.8],
  background: 0x03070a,
  bloom: { strength: 0.45, radius: 0.55, threshold: 0.62 },
  minDistance: 3.5,
  maxDistance: 15,
});
const { scene, camera, controls, bloomPass } = stage;
addStarfield(scene, { count: 500, opacity: 0.3 });
scene.add(new THREE.AmbientLight(0xffffff, 0.35));

// ---------- 설정값 ----------
const ME_COLOR = new THREE.Color('#43d9c4');
const FRIEND_COLORS = ['#ff8a7a', '#ffd25e', '#a58bff', '#6cc4ff', '#8eea8a'].map((h) => new THREE.Color(h));
const F = FRIEND_COLORS.length;
const R = 2.2;                 // 함께 이룰 구면의 반지름
const AUTO_FIRST = 7, AUTO_GAP = 3.2; // 클릭하지 않을 때 저절로 이어지는 시각과 간격
const TOGETHER_DELAY = 2.2;    // 모두 이어진 뒤 함께 돌기 시작하기까지
const THREAD_PTS = 40, TRAIL_PTS = 150;

// ---------- 공용 텍스처 ----------
function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,0.4)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const GLOW = glowTexture();

function orb(color, radius) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 20), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.3, roughness: 0.4 }));
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.scale.setScalar(radius * 5);
  group.add(body, glow);
  scene.add(group);
  return { group, body, glow };
}

// 가장자리만 은은하게 빛나는 구 껍질 (인사의 물결, 마지막의 구면)
function shell(color) {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(1, 64, 40),
    new THREE.ShaderMaterial({
      uniforms: { uColor: { value: color.clone() }, uOpacity: { value: 0 } },
      vertexShader: `varying vec3 vN; varying vec3 vV;
        void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying vec3 vN; varying vec3 vV;
        void main() { float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.6); gl_FragColor = vec4(uColor * f * uOpacity, 1.0); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    })
  );
  scene.add(m);
  return m;
}

function makeLine(points, width) {
  const geo = new LineGeometry();
  geo.setPositions(new Float32Array(points * 3));
  geo.setColors(new Float32Array(points * 3));
  const mat = new LineMaterial({ linewidth: width, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const line = new Line2(geo, mat);
  line.frustumCulled = false;
  scene.add(line);
  return line;
}
// 점 목록(xyz…)과 색 목록(rgb…)을 선분 쌍 버퍼에 바로 써 넣음 (매 프레임 새로 만들지 않음)
function writeLine(line, pts, cols, count) {
  const pa = line.geometry.attributes.instanceStart.data;
  const ca = line.geometry.attributes.instanceColorStart.data;
  for (let s = 0; s < count - 1; s++) {
    for (let k = 0; k < 3; k++) {
      pa.array[s * 6 + k] = pts[s * 3 + k]; pa.array[s * 6 + 3 + k] = pts[(s + 1) * 3 + k];
      ca.array[s * 6 + k] = cols[s * 3 + k]; ca.array[s * 6 + 3 + k] = cols[(s + 1) * 3 + k];
    }
  }
  pa.needsUpdate = true;
  ca.needsUpdate = true;
}

// ---------- 나와 다섯 친구 ----------
const me = orb(ME_COLOR, 0.2);
const meLight = new THREE.PointLight(ME_COLOR, 3, 0, 1.6);
// 나 = 원자핵처럼 작은 알갱이들이 뭉친 덩어리
me.body.visible = false;
const nucleus = new THREE.Group();
me.group.add(nucleus);
const nucleons = [];
{
  const ga = Math.PI * (3 - Math.sqrt(5));
  const mats = [
    new THREE.MeshStandardMaterial({ color: ME_COLOR, emissive: ME_COLOR, emissiveIntensity: 0.55, roughness: 0.35 }),
    new THREE.MeshStandardMaterial({ color: '#e6fff8', emissive: '#9ff3e4', emissiveIntensity: 0.35, roughness: 0.35 }),
  ];
  const g = new THREE.SphereGeometry(0.068, 20, 14);
  for (let i = 0; i < 14; i++) {
    const y = 1 - (i / 13) * 2, r = Math.sqrt(1 - y * y);
    const base = new THREE.Vector3(Math.cos(i * ga) * r, y, Math.sin(i * ga) * r).multiplyScalar(0.12);
    const m = new THREE.Mesh(g, mats[i % 2]);
    m.position.copy(base);
    nucleus.add(m);
    nucleons.push({ m, base });
  }
}
scene.add(meLight);
const friends = FRIEND_COLORS.map((color, i) => {
  const o = orb(color, 0.13);
  const a = (i / F) * Math.PI * 2 + 0.5;
  return {
    ...o, color, i,
    dir: new THREE.Vector3(Math.cos(a), Math.sin(i * 2.1) * 0.45, Math.sin(a)).normalize(),
    pos: new THREE.Vector3(),
    freq: 0.55 + i * 0.13, phase: i * 1.7,
    connectedAt: Infinity,
    thread: makeLine(THREAD_PTS, 2.2),
    trail: makeLine(TRAIL_PTS, 2.6),
    trailPts: new Float32Array(TRAIL_PTS * 3),
    // 함께 돌 때의 궤도면 (서로 다른 기울기)
    u: new THREE.Vector3(), v: new THREE.Vector3(), theta: 0, bright: 0.3,
  };
});
// 원자 모형처럼: 긴 축이 고르게 돌아가며 놓인 납작한 타원 궤도들 (크기·납작함·세차 속도는 저마다 다름)
friends.forEach((f, i) => {
  const phi = (i / F) * Math.PI + 0.2;
  f.u0 = new THREE.Vector3(Math.cos(phi), Math.sin(phi), 0);                              // 긴 축
  f.v0 = new THREE.Vector3(-Math.sin(phi) * 0.3, Math.cos(phi) * 0.3, 1).normalize();      // 짧은 축(주로 깊이 방향)
  f.axis = new THREE.Vector3(Math.sin(i * 2.3) * 0.4, 1, Math.cos(i * 1.7) * 0.4).normalize(); // 세차 축
  f.a = 2.5 + (i % 3) * 0.18;
  f.b = 0.72 + (i % 2) * 0.22;
  f.prec = (i % 2 ? 1 : -1) * (0.08 + i * 0.025);
  f.omega = 2.0 + i * 0.17;
  f.guide = makeLine(129, 1.2);
});
const guidePts = new Float32Array(129 * 3), guideCol = new Float32Array(129 * 3);

const ripple = shell(ME_COLOR);
const sphereShell = shell(new THREE.Color('#bfeee6'));
sphereShell.scale.setScalar(2.75);

// 대화처럼 실 위를 오가는 빛
const PULSES = F * 3;
const pulsePos = new Float32Array(PULSES * 3);
const pulseCol = new Float32Array(PULSES * 3);
const pulseGeo = new THREE.BufferGeometry();
pulseGeo.setAttribute('position', new THREE.BufferAttribute(pulsePos, 3));
pulseGeo.setAttribute('color', new THREE.BufferAttribute(pulseCol, 3));
const pulses = new THREE.Points(pulseGeo, new THREE.PointsMaterial({ size: 0.11, map: GLOW, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
pulses.frustumCulled = false;
scene.add(pulses);

// 함께 돌 때 흩날리는 작은 빛
const SPARK = 360;
const sPos = new Float32Array(SPARK * 3), sVel = new Float32Array(SPARK * 3), sCol = new Float32Array(SPARK * 3), sBase = new Float32Array(SPARK * 3), sLife = new Float32Array(SPARK);
const sparkGeo = new THREE.BufferGeometry();
sparkGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
sparkGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ size: 0.05, map: GLOW, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
sparks.frustumCulled = false;
scene.add(sparks);
let sNext = 0;

// ---------- 상태 ----------
const cue = document.querySelector('.cue');
let t = 0, nextAuto = AUTO_FIRST, allAt = Infinity, rippleAt = -99, togetherStarted = false;

function reset() {
  t = 0; nextAuto = AUTO_FIRST; allAt = Infinity; rippleAt = -99; togetherStarted = false;
  friends.forEach((f) => {
    f.connectedAt = Infinity;
    f.pos.copy(f.dir).multiplyScalar(4);
    f.bright = 0.3;
    for (let k = 0; k < TRAIL_PTS; k++) f.trailPts.set([f.pos.x, f.pos.y, f.pos.z], k * 3);
  });
  sLife.fill(0);
  cue?.classList.remove('gone');
}
reset();

const connectedCount = () => friends.filter((f) => f.connectedAt <= t).length;
function connectNext() {
  const waiting = friends.filter((f) => f.connectedAt === Infinity);
  if (!waiting.length) return;
  waiting.sort((a, b) => a.pos.length() - b.pos.length());
  waiting[0].connectedAt = t + 0.35; // 인사의 물결이 닿을 즈음
  cue?.classList.add('gone');
  rippleAt = t;
  snd.emit('ripple');
  nextAuto = t + AUTO_GAP;
  if (waiting.length === 1) allAt = t + 0.35;
}
stage.onClick(() => { if (t - rippleAt > 0.4) connectNext(); });
stage.onRestart(() => {
  reset();
  linkedSound.clear();
  snd.emit('reset');
  camera.position.set(0.3, 0.9, 7.8);
  controls.target.set(0, 0, 0);
});

const lineRes = () => friends.forEach((f) => [f.thread, f.trail, f.guide].forEach((l) => l.material.resolution.set(innerWidth, innerHeight)));
window.addEventListener('resize', lineRes);
lineRes();

const mouse = new THREE.Vector3();
const target = new THREE.Vector3(), tmp = new THREE.Vector3(), perp = new THREE.Vector3(), mid = new THREE.Vector3();
const threadPts = new Float32Array(THREAD_PTS * 3), threadCol = new Float32Array(THREAD_PTS * 3), trailCol = new Float32Array(TRAIL_PTS * 3);
const c = new THREE.Color();
const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);

stage.run((dt) => {
  t += dt;
  if (t >= nextAuto && allAt === Infinity) connectNext();
  const n = connectedCount();
  const together = smooth(0, 4, t - allAt - TOGETHER_DELAY);
  const woven = smooth(3, 9, t - allAt - TOGETHER_DELAY);
  const hasMouse = stage.pointerOnPlane(mouse) !== null;

  // 나: 이어질수록 설레어 빨라지는 두근거림
  const rate = 0.7 + n * 0.2 + together * 0.3;
  const beat = Math.pow(Math.max(0, Math.sin(t * rate * Math.PI * 2)), 8);
  me.group.scale.setScalar(1 + beat * 0.12 + together * 0.15);
  me.body.material.emissiveIntensity = 0.5 + n * 0.12 + beat * 0.4;
  me.glow.material.opacity = 0.25 + n * 0.04 + beat * 0.15;
  meLight.intensity = 2 + n * 0.8 + together * 2;
  me.group.position.y = Math.sin(t * 0.8) * 0.12 * together; // 들떠서 둥실
  nucleus.rotation.y += dt * (0.5 + together);
  nucleus.rotation.x += dt * 0.3 * (0.5 + together);
  nucleons.forEach((p, k) => p.m.position.copy(p.base).multiplyScalar(1 + Math.sin(t * 3.2 + k * 2.1) * 0.06 + beat * 0.12));

  snd.tick(dt, { n, together, woven, pans });
  if (together > 0 && !togetherStarted) {
    togetherStarted = true;
    snd.emit('together');
    friends.forEach((f) => {
      f.u.copy(f.u0).applyAxisAngle(f.axis, t * f.prec); f.v.copy(f.v0).applyAxisAngle(f.axis, t * f.prec);
      f.theta = Math.atan2(f.pos.dot(f.v) / f.b, f.pos.dot(f.u) / f.a);
      for (let k = 0; k < TRAIL_PTS; k++) f.trailPts.set([f.pos.x, f.pos.y, f.pos.z], k * 3); // 이전 자취는 지우고 새로 그림
    });
  }

  friends.forEach((f) => {
    const linked = t >= f.connectedAt;
    const fi = friends.indexOf(f);
    pans[fi] = THREE.MathUtils.clamp(f.pos.x / 3, -0.9, 0.9);
    if (linked && !linkedSound.has(f)) { linkedSound.add(f); snd.emit('link', fi, pans[fi]); }
    const since = t - f.connectedAt;

    // 1) 처음 본 사이: 다가섰다 머뭇거리며 물러남 (저마다의 몸짓)
    f.dir.applyAxisAngle(THREE.Object3D.DEFAULT_UP, dt * 0.06 * (f.i % 2 ? 1 : -1));
    const shy = 3.75 + Math.sin(t * f.freq + f.phase) * 0.85;
    const close = R + Math.sin(t * 1.6 + f.phase) * 0.12;
    const dist = linked ? THREE.MathUtils.lerp(shy, close, smooth(0, 1.6, since)) : shy;
    target.copy(f.dir).multiplyScalar(dist);
    target.y += Math.sin(t * (1.1 + f.i * 0.2) + f.phase) * 0.25;
    if (f.i === 1) target.y += Math.abs(Math.sin(t * 2.4)) * 0.3 * (linked ? 1 : 0.4); // 통통 튀는 아이
    if (f.i === 3) { target.x += Math.sin(t * 3.1) * 0.12; target.z += Math.cos(t * 3.1) * 0.12; } // 빙글빙글 도는 아이

    // 2) 함께: 핵 둘레의 타원 궤도를 휘돎 — 긴 축 끝에서 휙 빨라졌다가 옆구리에서 느려짐
    f.u.copy(f.u0).applyAxisAngle(f.axis, t * f.prec);
    f.v.copy(f.v0).applyAxisAngle(f.axis, t * f.prec);
    if (together > 0) {
      f.theta += dt * f.omega * (1 + 0.55 * Math.cos(2 * f.theta)) * (0.4 + 0.6 * together);
      tmp.copy(f.u).multiplyScalar(Math.cos(f.theta) * f.a).addScaledVector(f.v, Math.sin(f.theta) * f.b);
      tmp.add(me.group.position);
      target.lerp(tmp, together);
    }

    // 마우스 쪽으로 살짝 기울어짐
    if (hasMouse) {
      const d = f.pos.distanceTo(mouse);
      if (d < 1.6) target.addScaledVector(tmp.copy(mouse).sub(f.pos), (1 - d / 1.6) * 0.35);
    }

    f.pos.lerp(target, 1 - Math.exp(-(together > 0 ? 6 + 24 * together : 2.2) * dt));
    f.group.position.copy(f.pos);
    f.bright += ((linked ? 1 : 0.3) - f.bright) * (1 - Math.exp(-3 * dt));
    f.body.material.emissiveIntensity = f.bright * 0.9;
    f.glow.material.opacity = 0.08 + f.bright * 0.22;
    f.group.scale.setScalar(1 + (linked ? Math.exp(-since * 3) * 0.5 : 0));

    // 실: 나와 친구 사이. 처음엔 닿을 듯 말 듯 희미하게 끊기고, 이어지면 팽팽하게 떨림
    const reach = smooth(3.4, 2.9, f.pos.length());
    const attempt = linked ? 0 : reach * Math.pow(0.5 + 0.5 * Math.sin(t * 5 + f.phase * 3), 3) * 0.6;
    const solid = linked ? smooth(0, 0.6, since) * (1 - together * 0.85) : 0;
    const alpha = Math.max(attempt, solid);
    const sag = linked ? 0.18 : 0.7;
    mid.copy(f.pos).multiplyScalar(0.5);
    perp.copy(f.pos).cross(THREE.Object3D.DEFAULT_UP);
    if (perp.lengthSq() < 1e-4) perp.set(1, 0, 0);
    perp.normalize();
    for (let k = 0; k < THREAD_PTS; k++) {
      const u = k / (THREAD_PTS - 1);
      const bow = Math.sin(u * Math.PI);
      const wave = Math.sin(u * Math.PI * 3 - t * (linked ? 6 : 2)) * bow * (linked ? 0.05 + beat * 0.05 : 0.12);
      tmp.copy(me.group.position).lerp(f.pos, u).addScaledVector(perp, bow * sag * 0.5 + wave);
      tmp.y -= bow * sag * 0.4;
      threadPts.set([tmp.x, tmp.y, tmp.z], k * 3);
      c.lerpColors(ME_COLOR, f.color, u).multiplyScalar(alpha * (0.45 + 0.55 * bow));
      threadCol.set([c.r, c.g, c.b], k * 3);
    }
    writeLine(f.thread, threadPts, threadCol, THREAD_PTS);

    // 실 위를 오가는 빛 (나 → 친구, 친구 → 나)
    for (let p = 0; p < 3; p++) {
      const pi = f.i * 3 + p;
      let u = ((t * 0.55 + p / 3 + f.i * 0.21) % 1);
      if (p === 1) u = 1 - u;
      const k = Math.min(Math.floor(u * (THREAD_PTS - 1)), THREAD_PTS - 1);
      pulsePos.set([threadPts[k * 3], threadPts[k * 3 + 1], threadPts[k * 3 + 2]], pi * 3);
      c.lerpColors(ME_COLOR, f.color, u).multiplyScalar(solid * 0.9);
      pulseCol.set([c.r, c.g, c.b], pi * 3);
    }

    // 자취: 함께 도는 동안 남기는 길 → 겹쳐서 구면을 엮음
    f.trailPts.copyWithin(3, 0, (TRAIL_PTS - 1) * 3);
    f.trailPts.set([f.pos.x, f.pos.y, f.pos.z], 0);
    for (let k = 0; k < TRAIL_PTS; k++) {
      const fade = Math.pow(1 - k / TRAIL_PTS, 1.4) * together * 0.75;
      c.copy(f.color).multiplyScalar(fade);
      trailCol.set([c.r, c.g, c.b], k * 3);
    }
    writeLine(f.trail, f.trailPts, trailCol, TRAIL_PTS);

    // 궤도선: 원자 모형의 가는 타원
    for (let k = 0; k < 129; k++) {
      const th = (k / 128) * Math.PI * 2;
      tmp.copy(f.u).multiplyScalar(Math.cos(th) * f.a).addScaledVector(f.v, Math.sin(th) * f.b).add(me.group.position);
      guidePts.set([tmp.x, tmp.y, tmp.z], k * 3);
      c.copy(f.color).multiplyScalar(0.22 * together);
      guideCol.set([c.r, c.g, c.b], k * 3);
    }
    writeLine(f.guide, guidePts, guideCol, 129);

    // 함께일 때 가끔 흩날리는 작은 빛
    if (together > 0.5 && Math.random() < dt * 7) {
      const s = sNext; sNext = (sNext + 1) % SPARK;
      sPos.set([f.pos.x, f.pos.y, f.pos.z], s * 3);
      tmp.copy(f.pos).normalize().multiplyScalar(0.25).add(new THREE.Vector3().randomDirection().multiplyScalar(0.15));
      sVel.set([tmp.x, tmp.y, tmp.z], s * 3);
      sBase.set([f.color.r, f.color.g, f.color.b], s * 3);
      sLife[s] = 1.4;
    }
  });
  pulseGeo.attributes.position.needsUpdate = true;
  pulseGeo.attributes.color.needsUpdate = true;

  for (let s = 0; s < SPARK; s++) {
    if (sLife[s] <= 0) { sCol[s * 3] = sCol[s * 3 + 1] = sCol[s * 3 + 2] = 0; continue; }
    sLife[s] -= dt;
    for (let k = 0; k < 3; k++) sPos[s * 3 + k] += sVel[s * 3 + k] * dt;
    const a = Math.max(sLife[s] / 1.4, 0) * 0.8;
    sCol[s * 3] = sBase[s * 3] * a; sCol[s * 3 + 1] = sBase[s * 3 + 1] * a; sCol[s * 3 + 2] = sBase[s * 3 + 2] * a;
  }
  sparkGeo.attributes.position.needsUpdate = true;
  sparkGeo.attributes.color.needsUpdate = true;

  // 인사의 물결
  const ra = t - rippleAt;
  ripple.visible = ra < 1.3;
  ripple.position.copy(me.group.position);
  ripple.scale.setScalar(0.3 + ra * 3.2);
  ripple.material.uniforms.uOpacity.value = Math.max(0, 1 - ra / 1.3) * 0.8;

  // 마지막: 자취가 엮은 자리에 구면이 은은히 드러남
  sphereShell.position.copy(me.group.position);
  sphereShell.material.uniforms.uOpacity.value = woven * 0.16;
  sphereShell.rotation.y += dt * 0.1;
  if (bloomPass) bloomPass.strength = 0.45 + together * 0.15;
  controls.autoRotate = together > 0.5;
  controls.autoRotateSpeed = 0.25;
});
