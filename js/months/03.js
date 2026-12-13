// 3월 — 독립변수
// 알고리즘: 좁은 상자 안 입자들의 탄성 충돌 시뮬레이션
//          → 클릭하면 응축(charge) 후 폭발, 조각들이 연쇄적으로 터지며 불꽃 입자를 뿌림(마음의 폭죽)
import * as THREE from 'three';
import { createStage, addStarfield } from '../stage.js';
import { useSound, hz } from '../sound.js';

// 소리: 상자 안에서 부딪히는 작은 소리들(긴장), 응축되는 소리, 터지는 순간과 이어지는 작은 폭죽들
const SCALE = ['D5', 'E5', 'F#5', 'A5', 'B5', 'D6'].map(hz);
const pick = () => SCALE[(Math.random() * SCALE.length) | 0];
const snd = useSound((A) => {
  const pad = A.pad({ freqs: [hz('D3'), hz('A3'), hz('E4'), hz('A4')], gain: 0.03, cutoff: 700, rev: 0.6 });
  const hum = A.bed({ type: 'bandpass', freq: 600, Q: 3, gain: 0 });
  return {
    tick(dt, s) {
      pad.cutoff(600 + s.energy * 1800, 0.5);
      hum.gain(s.confined ? 0.004 + s.tension * 0.012 : 0, 0.4);
      hum.freq(500 + s.tension * 900, 0.4);
    },
    knock(n) {
      if (!A.every('knock', 0.06)) return;
      A.tone(pick(), { type: 'triangle', gain: 0.01 + Math.min(n, 8) * 0.003, decay: 0.16, pan: Math.random() * 1.2 - 0.6, rev: 0.2 });
    },
    charge() {
      A.noise({ type: 'bandpass', freq: 300, sweepTo: 4200, Q: 2, gain: 0.08, attack: 0.42, decay: 0.08, rev: 0.3 });
      A.tone(hz('D3'), { type: 'sawtooth', gain: 0.03, attack: 0.42, decay: 0.12, glideTo: hz('D5'), glide: 0.45, cutoff: 1800 });
    },
    burst() {
      A.noise({ type: 'lowpass', freq: 3200, sweepTo: 180, Q: 0.5, gain: 0.3, attack: 0.004, decay: 1.5, rev: 0.6 });
      A.tone(60, { gain: 0.35, attack: 0.004, decay: 0.9, glideTo: 32 });
      SCALE.forEach((f, i) => A.tone(f, { type: 'triangle', gain: 0.04, decay: 1.3, when: 0.05 + i * 0.06, pan: (i / 5 - 0.5) * 1.2, rev: 0.7 }));
      pad.freqs([hz('D3'), hz('F#4'), hz('A4'), hz('E5')], 1.2);
      pad.gain(0.045, 1);
    },
    pop(x) {
      if (!A.every('pop', 0.05)) return;
      A.tone(pick() * 2, { gain: 0.025, decay: 0.4, pan: x, rev: 0.6 });
      A.noise({ type: 'highpass', freq: 5000, gain: 0.025, attack: 0.002, decay: 0.1, pan: x, rev: 0.4 });
    },
    reset() { pad.freqs([hz('D3'), hz('A3'), hz('E4'), hz('A4')], 0.5); pad.gain(0.03, 0.5); },
  };
});
let hits = 0;

const BLOOM_BASE = 0.8;
const stage = createStage({
  cameraPos: [0.8, 0.8, 4.3],
  bloom: { strength: BLOOM_BASE, radius: 0.6, threshold: 0.6 },
  minDistance: 2.2,
  maxDistance: 16,
});
const { scene, camera, controls, bloomPass } = stage;

scene.add(new THREE.AmbientLight(0xfff1d6, 0.55));
const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
keyLight.position.set(3, 4, 5);
const rimLight = new THREE.DirectionalLight(0xff9a3c, 1.6);
rimLight.position.set(-4, -2, -4);
const flashLight = new THREE.PointLight(0xffe2a8, 0, 0, 1.4);
scene.add(keyLight, rimLight, flashLight);
addStarfield(scene, { count: 700, opacity: 0.4 });

// ---------- 설정값 ----------
const N = 240;            // 도형 개수
const B = 0.85;           // 상자 반지름(한 변의 절반)
const R = 0.06;           // 도형 충돌 반지름
const T_BUILD = 5;        // 걱정이 최고조에 이르는 시간 — 그 뒤로는 클릭할 때까지 계속 떨림
const T_CHARGE = 0.45;    // 클릭 뒤 숨을 들이켜듯 응축되는 시간
const POP_RATIO = 0.6;    // 터지면서 다시 불꽃으로 터지는 조각의 비율
const PUSH_RADIUS = 1.35; // 마우스가 밀어내는 범위
const PUSH_FORCE = 30;    // 마우스가 밀어내는 세기
const SPARK_MAX = 5000;   // 불꽃 입자 최대 개수

// 부드러운 빛 점 텍스처
function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.3, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const GLOW = glowTexture();

// ---------- 도형 3종 (InstancedMesh) ----------
const geoms = [
  new THREE.IcosahedronGeometry(R * 1.05, 0),
  new THREE.BoxGeometry(R * 1.45, R * 1.45, R * 1.45),
  new THREE.TetrahedronGeometry(R * 1.35, 0),
];
const material = new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0.05, flatShading: true, emissive: '#ff8a1f', emissiveIntensity: 0.05 });
const type = new Uint8Array(N);
const slot = new Uint16Array(N);
const perType = [0, 0, 0];
for (let i = 0; i < N; i++) { type[i] = i % 3; slot[i] = perType[type[i]]++; }
const meshes = geoms.map((g, k) => {
  const m = new THREE.InstancedMesh(g, material, perType[k]);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(m);
  return m;
});
const yellow = new THREE.Color('#ffe14d');
const orange = new THREE.Color('#ff7418');
const tmpColor = new THREE.Color();
for (let i = 0; i < N; i++) {
  tmpColor.lerpColors(yellow, orange, Math.random());
  meshes[type[i]].setColorAt(slot[i], tmpColor);
}
meshes.forEach((m) => { m.instanceColor.needsUpdate = true; });

// ---------- 작은 공간(상자) ----------
const box = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(B * 2, B * 2, B * 2)),
  new THREE.LineBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.75 })
);
scene.add(box);

// ---------- 폭발의 충격파 고리 ----------
const rings = [0, 0.12].map((delay) => {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(0.92, 1, 96),
    new THREE.MeshBasicMaterial({ color: 0xffe6a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
  );
  m.userData.delay = delay;
  scene.add(m);
  return m;
});

// ---------- 불꽃 입자 ----------
const sPos = new Float32Array(SPARK_MAX * 3);
const sVel = new Float32Array(SPARK_MAX * 3);
const sCol = new Float32Array(SPARK_MAX * 3);
const sBase = new Float32Array(SPARK_MAX * 3);
const sLife = new Float32Array(SPARK_MAX);
const sMax = new Float32Array(SPARK_MAX);
const sparkGeo = new THREE.BufferGeometry();
sparkGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3).setUsage(THREE.DynamicDrawUsage));
sparkGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3).setUsage(THREE.DynamicDrawUsage));
const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({
  size: 0.07, map: GLOW, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
}));
sparks.frustumCulled = false;
scene.add(sparks);
const SPARK_COLORS = ['#fff6d0', '#ffd23f', '#ff9a2e', '#ffffff', '#ffb86b'].map((h) => new THREE.Color(h));
let sNext = 0;
const tmpDir = new THREE.Vector3();

function emitSparks(x, y, z, count, speed, ivx = 0, ivy = 0, ivz = 0) {
  for (let n = 0; n < count; n++) {
    const i = sNext;
    sNext = (sNext + 1) % SPARK_MAX;
    tmpDir.randomDirection().multiplyScalar(speed * (0.35 + Math.random() * 0.65));
    sPos.set([x, y, z], i * 3);
    sVel.set([tmpDir.x + ivx, tmpDir.y + ivy, tmpDir.z + ivz], i * 3);
    const c = SPARK_COLORS[(Math.random() * SPARK_COLORS.length) | 0];
    sBase.set([c.r, c.g, c.b], i * 3);
    sMax[i] = sLife[i] = 0.7 + Math.random() * 1.1;
  }
}

function updateSparks(dt) {
  const drag = Math.exp(-1.9 * dt);
  for (let i = 0; i < SPARK_MAX; i++) {
    if (sLife[i] <= 0) continue;
    const ix = i * 3;
    sLife[i] -= dt;
    sVel[ix] *= drag; sVel[ix + 1] = sVel[ix + 1] * drag - 1.1 * dt; sVel[ix + 2] *= drag;
    sPos[ix] += sVel[ix] * dt; sPos[ix + 1] += sVel[ix + 1] * dt; sPos[ix + 2] += sVel[ix + 2] * dt;
    const k = Math.max(sLife[i] / sMax[i], 0);
    const twinkle = k < 0.45 ? (Math.random() < 0.5 ? 1 : 0.25) : 1; // 꺼져 갈 때 반짝임
    const f = k * k * twinkle * 1.6;
    sCol[ix] = sBase[ix] * f; sCol[ix + 1] = sBase[ix + 1] * f; sCol[ix + 2] = sBase[ix + 2] * f;
  }
  sparkGeo.attributes.position.needsUpdate = true;
  sparkGeo.attributes.color.needsUpdate = true;
}

// ---------- 상태 ----------
const pos = new Float32Array(N * 3);
const vel = new Float32Array(N * 3);
const axis = Array.from({ length: N }, () => new THREE.Vector3().randomDirection());
const spin = new Float32Array(N);
const angle = new Float32Array(N);
const alive = new Uint8Array(N);
const popAt = new Float32Array(N);
const born = new Float32Array(N);
let t = 0;
let clickedAt = Infinity; // 클릭한 시각
let burstAt = Infinity;   // 실제로 터진 시각
let dollyUntil = 0;
const cue = document.querySelector('.cue');

function reset() {
  t = 0;
  clickedAt = burstAt = Infinity;
  dollyUntil = 0;
  controls.autoRotate = false;
  cue?.classList.remove('gone');
  const lim = B - R;
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (Math.random() * 2 - 1) * lim;
    pos[i * 3 + 1] = (Math.random() * 2 - 1) * lim;
    pos[i * 3 + 2] = (Math.random() * 2 - 1) * lim;
    tmpDir.randomDirection().multiplyScalar(0.9 + Math.random() * 0.7);
    vel.set([tmpDir.x, tmpDir.y, tmpDir.z], i * 3);
    spin[i] = (Math.random() * 2 - 1) * 3;
    angle[i] = Math.random() * Math.PI * 2;
    alive[i] = 1;
    popAt[i] = Infinity;
    born[i] = -10;
  }
  sLife.fill(0);
  sCol.fill(0);
  box.scale.setScalar(1);
  box.position.set(0, 0, 0);
  box.material.opacity = 0.75;
  box.visible = true;
  rings.forEach((r) => { r.material.opacity = 0; });
  flashLight.intensity = 0;
  material.emissiveIntensity = 0.05;
  if (bloomPass) bloomPass.strength = BLOOM_BASE;
}
reset();

// 화면 클릭 = 상자가 터짐
stage.onClick(() => {
  if (clickedAt === Infinity) { clickedAt = t; cue?.classList.add('gone'); snd.emit('charge'); }
});
// R 키 = 처음부터 다시
stage.onRestart(() => {
  reset();
  snd.emit('reset');
  camera.position.set(0.8, 0.8, 4.3);
  controls.target.set(0, 0, 0);
});

// 상자 안 입자끼리의 탄성 충돌 (같은 질량: 법선 방향 속도 교환)
function collide() {
  const minD = R * 2;
  const minD2 = minD * minD;
  for (let i = 0; i < N; i++) {
    const ix = i * 3;
    for (let j = i + 1; j < N; j++) {
      const jx = j * 3;
      const dx = pos[jx] - pos[ix], dy = pos[jx + 1] - pos[ix + 1], dz = pos[jx + 2] - pos[ix + 2];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= minD2 || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d, ny = dy / d, nz = dz / d;
      const rel = (vel[jx] - vel[ix]) * nx + (vel[jx + 1] - vel[ix + 1]) * ny + (vel[jx + 2] - vel[ix + 2]) * nz;
      if (rel < 0) {
        if (rel < -0.6) hits++;
        vel[ix] += rel * nx; vel[ix + 1] += rel * ny; vel[ix + 2] += rel * nz;
        vel[jx] -= rel * nx; vel[jx + 1] -= rel * ny; vel[jx + 2] -= rel * nz;
      }
      const push = (minD - d) * 0.5;
      pos[ix] -= nx * push; pos[ix + 1] -= ny * push; pos[ix + 2] -= nz * push;
      pos[jx] += nx * push; pos[jx + 1] += ny * push; pos[jx + 2] += nz * push;
    }
  }
}

// 한 번에 터지는 순간
function burst() {
  burstAt = t;
  snd.emit('burst');
  dollyUntil = t + 3.5;
  for (let i = 0; i < N; i++) {
    const ix = i * 3;
    const len = Math.hypot(pos[ix], pos[ix + 1], pos[ix + 2]) || 1;
    tmpDir.randomDirection().multiplyScalar(0.55);
    tmpDir.x += (pos[ix] / len) * 0.45; tmpDir.y += (pos[ix + 1] / len) * 0.45; tmpDir.z += (pos[ix + 2] / len) * 0.45;
    tmpDir.normalize().multiplyScalar(4 + Math.random() * 6);
    vel.set([tmpDir.x, tmpDir.y, tmpDir.z], ix);
    spin[i] *= 3;
    popAt[i] = Math.random() < POP_RATIO ? t + 0.35 + Math.random() * 1.9 : Infinity;
  }
  emitSparks(0, 0, 0, 900, 9);
  flashLight.intensity = 80;
  if (bloomPass) bloomPass.strength = 2.2;
  material.emissiveIntensity = 2.2;
}

// 조각 하나가 다시 불꽃으로 터짐
function pop(i) {
  const ix = i * 3;
  snd.emit('pop', THREE.MathUtils.clamp(pos[ix] / 3, -1, 1));
  emitSparks(pos[ix], pos[ix + 1], pos[ix + 2], 34, 3.2, vel[ix] * 0.25, vel[ix + 1] * 0.25, vel[ix + 2] * 0.25);
  alive[i] = 0;
  popAt[i] = Infinity;
  if (bloomPass) bloomPass.strength = Math.min(bloomPass.strength + 0.06, 2.6);
}

const dummy = new THREE.Object3D();
const mouse = new THREE.Vector3();
const camDir = new THREE.Vector3();
const easeOut = (x) => 1 - Math.pow(1 - x, 3);

stage.run((dt) => {
  t += dt;
  const charging = t >= clickedAt && t < clickedAt + T_CHARGE;
  if (t >= clickedAt + T_CHARGE && burstAt === Infinity) burst();
  const confined = burstAt === Infinity;
  const exploded = !confined;
  const tension = Math.min(t / T_BUILD, 1);
  const chargeK = charging ? (t - clickedAt) / T_CHARGE : 0;
  if (hits) { snd.emit('knock', hits); hits = 0; }
  snd.tick(dt, { confined, tension, energy: exploded ? 1 : 0.15 + tension * 0.25 });

  const hasMouse = stage.pointerOnPlane(mouse) !== null;
  const lim = (B - R) * (1 - 0.25 * chargeK);
  const jitter = 2.2 + 7 * tension * tension;
  const maxSpeed = 1.3 + 1.8 * tension;
  const drag = Math.exp(-(exploded && t - burstAt < 1.5 ? 1.5 : 0.7) * dt);

  for (let i = 0; i < N; i++) {
    const ix = i * 3;
    if (!alive[i]) continue;
    if (confined) {
      // 불안: 무작위로 떨리는 가속, 클릭 뒤엔 숨을 들이켜듯 중심으로 모임
      vel[ix] += (Math.random() * 2 - 1) * jitter * dt - pos[ix] * chargeK * 14 * dt;
      vel[ix + 1] += (Math.random() * 2 - 1) * jitter * dt - pos[ix + 1] * chargeK * 14 * dt;
      vel[ix + 2] += (Math.random() * 2 - 1) * jitter * dt - pos[ix + 2] * chargeK * 14 * dt;
      const sp = Math.hypot(vel[ix], vel[ix + 1], vel[ix + 2]);
      const cap = maxSpeed * (1 + chargeK);
      if (sp > cap) { const s = cap / sp; vel[ix] *= s; vel[ix + 1] *= s; vel[ix + 2] *= s; }
    } else {
      // 자유: 감속하며 춤추듯 흩날림
      vel[ix] *= drag; vel[ix + 1] *= drag; vel[ix + 2] *= drag;
      vel[ix] += Math.cos(t * 1.7 + i) * 0.35 * dt;
      vel[ix + 1] += Math.sin(t * 2.3 + i * 0.7) * 0.45 * dt - 0.25 * dt;
      vel[ix + 2] += Math.sin(t * 1.3 + i * 1.3) * 0.35 * dt;
      const r = Math.hypot(pos[ix], pos[ix + 1], pos[ix + 2]);
      if (r > 7) { const k = (r - 7) * 0.8 * dt / r; vel[ix] -= pos[ix] * k; vel[ix + 1] -= pos[ix + 1] * k; vel[ix + 2] -= pos[ix + 2] * k; }
      if (t >= popAt[i]) { pop(i); continue; }
    }

    if (hasMouse) {
      const dx = pos[ix] - mouse.x, dy = pos[ix + 1] - mouse.y, dz = pos[ix + 2] - mouse.z;
      const d = Math.hypot(dx, dy, dz);
      if (d < PUSH_RADIUS && d > 1e-4) {
        const f = (1 - d / PUSH_RADIUS) * PUSH_FORCE * dt / d;
        vel[ix] += dx * f; vel[ix + 1] += dy * f; vel[ix + 2] += dz * f;
      }
    }

    pos[ix] += vel[ix] * dt;
    pos[ix + 1] += vel[ix + 1] * dt;
    pos[ix + 2] += vel[ix + 2] * dt;

    if (confined) {
      for (let a = 0; a < 3; a++) {
        if (pos[ix + a] > lim) { pos[ix + a] = lim; vel[ix + a] = -Math.abs(vel[ix + a]); }
        else if (pos[ix + a] < -lim) { pos[ix + a] = -lim; vel[ix + a] = Math.abs(vel[ix + a]); }
      }
    }
  }
  if (confined) collide();
  updateSparks(dt);

  // 상자: 떨림 → 응축 → 산산이
  if (confined) {
    const shake = 0.012 * tension * tension + 0.04 * chargeK;
    box.position.set((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    box.scale.setScalar(1 - 0.25 * chargeK);
    material.emissiveIntensity = 0.05 + 0.25 * tension + 1.2 * chargeK;
  } else {
    const k = Math.min((t - burstAt) / 0.6, 1);
    box.scale.setScalar(0.75 + easeOut(k) * 8);
    box.material.opacity = 0.9 * (1 - k);
    box.visible = k < 1;
    const fade = Math.exp(-2.2 * dt);
    flashLight.intensity *= fade;
    material.emissiveIntensity = 0.35 + (material.emissiveIntensity - 0.35) * fade;
    if (bloomPass) bloomPass.strength = 1.0 + (bloomPass.strength - 1.0) * Math.exp(-1.6 * dt);
  }

  // 충격파 고리
  rings.forEach((ring) => {
    const age = t - burstAt - ring.userData.delay;
    if (age < 0 || age > 1.1) { ring.material.opacity = 0; return; }
    ring.lookAt(camera.position);
    ring.scale.setScalar(0.5 + easeOut(age / 1.1) * 9);
    ring.material.opacity = 0.85 * (1 - age / 1.1);
  });

  // 터진 뒤 카메라가 뒤로 물러나 펼쳐진 공간을 보여 줌
  if (exploded && t < dollyUntil) {
    const dist = camera.position.distanceTo(controls.target);
    const next = THREE.MathUtils.lerp(dist, 8.5, 1 - Math.exp(-1.3 * dt));
    camDir.copy(camera.position).sub(controls.target).normalize();
    camera.position.copy(controls.target).addScaledVector(camDir, next);
  }
  controls.autoRotate = exploded;
  controls.autoRotateSpeed = 0.5;

  // 도형 행렬 갱신
  const grow = exploded ? 1 + Math.min((t - burstAt) / 3, 1) * 0.5 : 1;
  for (let i = 0; i < N; i++) {
    let s = 0;
    if (alive[i]) {
      s = grow * Math.min((t - born[i]) / 0.3, 1);
      const left = popAt[i] - t;
      if (left < 0.15) s *= 1 + (1 - left / 0.15) * 0.9; // 터지기 직전 부풀어 오름
    }
    angle[i] += spin[i] * dt * (confined ? 1 + tension * 2 + chargeK * 4 : 0.7);
    dummy.position.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    dummy.quaternion.setFromAxisAngle(axis[i], angle[i]);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    meshes[type[i]].setMatrixAt(slot[i], dummy.matrix);
  }
  meshes.forEach((m) => { m.instanceMatrix.needsUpdate = true; });
});
