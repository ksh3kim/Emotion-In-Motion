// 11월 — 전원 집합
// 알고리즘: 황금각(약 137.5°) 엽서(葉序, phyllotaxis) — n번째 꽃잎은 각도 n·137.5°, 안쪽부터 바깥으로 차례로 놓임.
//          넓은 공간 곳곳에 떠 있는 일곱 무리(집합)의 꽃잎들. 무리를 누르면 그 꽃잎들이 나선을 그리며 날아와
//          한가운데의 꽃에 '도착한 순서대로' 안쪽부터 자리를 채움 → 모두가 모여야 한 송이가 완성되고 활짝 핌.
//          꽃잎은 두근거림처럼 나선의 결을 따라 물결치고, 모일수록 박동이 빨라짐(설렘).
import * as THREE from 'three';
import { createStage } from '../stage.js';

const stage = createStage({
  cameraPos: [0, 7.5, 17.5],
  background: 0x06030a,
  bloom: { strength: 0.4, radius: 0.6, threshold: 0.82 },
  minDistance: 6,
  maxDistance: 40,
});
const { scene, camera, controls, bloomPass, renderer } = stage;
controls.target.set(0, 1.6, 0);

// ---------- 설정값 ----------
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const GROUP_SIZES = [380, 340, 400, 300, 420, 360, 320]; // 무리마다 꽃잎 수
const G = GROUP_SIZES.length;
const N = GROUP_SIZES.reduce((a, b) => a + b, 0);
const TRAVEL = 6.5, STREAM_DELAY = 2.4;   // 날아오는 시간, 같은 무리의 꽃잎이 줄지어 출발하는 시간 폭
const FLOWER_R = 4.2, CENTER = new THREE.Vector3(0, 1.6, 0);
const IDLE_HINT = 6, IDLE_AUTO = 20, AUTO_GAP = 3.5;
const PALETTE = ['#ffb36b', '#ff7a5a', '#ffd18a', '#ff8fa0', '#ffe2a8', '#ffa24a', '#ff6f7d'].map((h) => new THREE.Color(h));
const HEART = new THREE.Color('#fff3dc');

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.4)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const GLOW = glowTexture();

// ---------- 깊은 공간의 먼지 (스케일감) ----------
{
  const n = 3200, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(14 + Math.random() * 40);
    pos.set([v.x, v.y * 0.6, v.z], i * 3);
    const k = 0.15 + Math.random() * 0.35;
    col.set([k, k * 0.75, k * 0.6], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const dust = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.12, map: GLOW, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  dust.userData.spin = true;
  scene.add(dust);
  stage.dust = dust;
}

// ---------- 꽃잎 ----------
const shape = new THREE.Shape();
shape.moveTo(0, 0);
shape.bezierCurveTo(0.75, 0.12, 0.62, 0.92, 0, 1);   // 끝이 둥근 꽃잎
shape.bezierCurveTo(-0.62, 0.92, -0.75, 0.12, 0, 0);
const petalGeo = new THREE.ShapeGeometry(shape, 10);
{ // 꽃잎 밑동은 밝고 끝으로 갈수록 어두워짐
  const p = petalGeo.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const k = 1 - p.getY(i) * 0.65; col.set([k, k, k], i * 3); }
  petalGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
}
const petals = new THREE.InstancedMesh(petalGeo, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.45, metalness: 0.05, emissive: 0x4a1e0c, emissiveIntensity: 0.8 }), N);
petals.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
petals.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage);
petals.frustumCulled = false;
scene.add(petals);

// ---------- 일곱 무리 ----------
const groups = GROUP_SIZES.map((size, g) => {
  const a = (g / G) * Math.PI * 2 + 0.3;
  const r = 10 + (g % 3) * 1.6;
  const home = new THREE.Vector3(Math.cos(a) * r * 1.25, 1.6 + Math.sin(g * 2.3) * 3.2, Math.sin(a) * r * 0.85);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: PALETTE[g], transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.position.copy(home);
  halo.scale.setScalar(3.2);
  scene.add(halo);
  return { size, g, home, halo, color: PALETTE[g], calledAt: Infinity, slot0: 0, hover: 0, arrived: false };
});
const pGroup = new Uint8Array(N), pDelay = new Float32Array(N), pPhase = new Float32Array(N), pSwirl = new Float32Array(N), pSlot = new Int32Array(N);
const pLocal = [];
{
  let n = 0;
  groups.forEach((grp) => {
    grp.first = n;
    for (let m = 0; m < grp.size; m++, n++) {
      pGroup[n] = grp.g;
      pDelay[n] = Math.random() * STREAM_DELAY;
      pPhase[n] = Math.random() * Math.PI * 2;
      pSwirl[n] = 0.6 + Math.random() * 0.8;
      pLocal.push(new THREE.Vector3().randomDirection().multiplyScalar(0.35 + Math.random() * 0.75));
    }
  });
}

// 꽃 안의 자리: 안쪽(작은 번호)부터 바깥으로. 반구 위의 황금각 배치
function slotPose(i, open, out, dirOut) {
  const u = (i + 0.5) / N;
  const alpha = Math.acos(1 - u * 1.45);   // 꼭대기(0)에서 옆구리 아래(약 117°)까지 → 둥근 꽃송이
  const th = i * GOLDEN;
  const R = FLOWER_R * (0.92 + open * 0.12);
  dirOut.set(Math.sin(alpha) * Math.cos(th), Math.cos(alpha), Math.sin(alpha) * Math.sin(th));
  out.copy(dirOut).multiplyScalar(R * (0.82 + 0.18 * u)).add(CENTER);
  return u;
}

// 따뜻한 중심빛, 피어날 때 흩날리는 꽃가루
const heart = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0xffc27a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
heart.position.copy(CENTER);
scene.add(heart);
// 빛: 꽃잎의 입체감
scene.add(new THREE.HemisphereLight(0xffe2c4, 0x1a0a12, 0.9));
const key = new THREE.DirectionalLight(0xfff0dd, 2.2);
key.position.set(6, 10, 8);
const rim = new THREE.DirectionalLight(0xff8a6a, 1.6);
rim.position.set(-8, 2, -6);
const inner = new THREE.PointLight(0xffc27a, 0, 0, 1.2);
inner.position.copy(CENTER);
const fill = new THREE.DirectionalLight(0xffd2b0, 1.2);
fill.position.set(0, 4, 18);
scene.add(key, rim, inner, fill);
const POLLEN = 900;
const sPos = new Float32Array(POLLEN * 3), sVel = new Float32Array(POLLEN * 3), sCol = new Float32Array(POLLEN * 3), sBase = new Float32Array(POLLEN * 3), sLife = new Float32Array(POLLEN);
const pollenGeo = new THREE.BufferGeometry();
pollenGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
pollenGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
const pollen = new THREE.Points(pollenGeo, new THREE.PointsMaterial({ size: 0.16, map: GLOW, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
pollen.frustumCulled = false;
scene.add(pollen);
let sNext = 0;
function emitPollen(p, d, color, speed) {
  const s = sNext; sNext = (sNext + 1) % POLLEN;
  sPos.set([p.x, p.y, p.z], s * 3);
  sVel.set([d.x * speed + (Math.random() - 0.5) * 0.4, d.y * speed + 0.3 + Math.random() * 0.4, d.z * speed + (Math.random() - 0.5) * 0.4], s * 3);
  sBase.set([color.r, color.g, color.b], s * 3);
  sLife[s] = 4 + Math.random() * 3;
}

// ---------- 상태 ----------
let t = 0, filled = 0, lastCall = 0, nextAuto = IDLE_AUTO, allAt = Infinity, burstDone = false, waveAt = -99;
const cue = document.querySelector('.cue');
function reset() {
  t = 0; filled = 0; lastCall = 0; nextAuto = IDLE_AUTO; allAt = Infinity; burstDone = false; waveAt = -99;
  groups.forEach((grp) => { grp.calledAt = Infinity; grp.arrived = false; });
  sLife.fill(0); sCol.fill(0);
  cue?.classList.add('gone');
}
reset();

function call(grp) {
  if (grp.calledAt !== Infinity) return;
  grp.calledAt = t;
  grp.slot0 = filled;              // 도착 순서대로 안쪽부터
  for (let m = 0; m < grp.size; m++) pSlot[grp.first + m] = filled + m;
  filled += grp.size;
  lastCall = t;
  nextAuto = t + AUTO_GAP;
  cue?.classList.add('gone');
}

// 화면에서 마우스에 가장 가까운 무리
const proj = new THREE.Vector3();
function groupUnderPointer() {
  let best = null, bestD = 0.12;
  groups.forEach((grp) => {
    if (grp.calledAt !== Infinity) return;
    proj.copy(grp.home).project(camera);
    const d = Math.hypot((proj.x - stage.pointer.x) * camera.aspect, proj.y - stage.pointer.y);
    if (proj.z < 1 && d < bestD) { best = grp; bestD = d; }
  });
  return best;
}
stage.onClick(() => {
  const grp = groupUnderPointer();
  if (grp) call(grp);
  else if (allAt !== Infinity) waveAt = t; // 다 핀 뒤엔 꽃 전체로 두근거림이 번짐
});
stage.onRestart(() => {
  reset();
  camera.position.set(0, 7.5, 17.5);
  controls.target.copy(CENTER);
});

const m4 = new THREE.Matrix4();
const P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Vector3(), D = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
const ax = new THREE.Vector3(), b1 = new THREE.Vector3(), b2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const c = new THREE.Color();
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const smooth = (lo, hi, x) => THREE.MathUtils.smoothstep(x, lo, hi);

function writePetal(i, pos, dir, side, len, wid) {
  // 꽃잎의 +Y를 dir로, 면은 side 쪽을 향하게
  Y.copy(dir).normalize();
  X.copy(side).addScaledVector(Y, -side.dot(Y));
  if (X.lengthSq() < 1e-6) X.set(1, 0, 0).cross(Y);
  X.normalize();
  Z.copy(X).cross(Y);
  m4.makeBasis(X.multiplyScalar(wid), Y.multiplyScalar(len), Z);
  m4.setPosition(pos);
  petals.setMatrixAt(i, m4);
}

stage.run((dt) => {
  t += dt;
  const hovered = groupUnderPointer();
  renderer.domElement.style.cursor = hovered ? 'pointer' : '';
  if (lastCall === 0 && t > IDLE_HINT) cue?.classList.remove('gone');
  if (t >= nextAuto && allAt === Infinity) {
    const next = groups.find((grp) => grp.calledAt === Infinity);
    if (next) call(next);
  }

  let arrivedN = 0;
  groups.forEach((grp) => {
    const done = t - grp.calledAt >= TRAVEL + STREAM_DELAY;
    grp.arrived = done;
    if (done) arrivedN++;
    grp.hover += ((hovered === grp ? 1 : 0) - grp.hover) * (1 - Math.exp(-8 * dt));
    const waiting = grp.calledAt === Infinity;
    grp.halo.material.opacity = waiting ? 0.12 + grp.hover * 0.25 + Math.sin(t * 1.5 + grp.g) * 0.04 : Math.max(0, 0.3 - (t - grp.calledAt) * 0.1);
    grp.halo.scale.setScalar(3.2 * (1 + grp.hover * 0.3));
  });
  if (arrivedN === G && allAt === Infinity) allAt = t;
  const since = allAt === Infinity ? -1 : t - allAt;
  const bloom = since < 0 ? 0 : smooth(0, 6, since);              // 활짝 핌
  const progress = arrivedN / G;
  const rate = 0.8 + progress * 1.1 - bloom * 0.9;                 // 설렘의 박동: 모일수록 빨라졌다가, 다 피면 느긋하게
  const beat = Math.pow(Math.max(0, Math.sin(t * rate * Math.PI * 2)), 6);
  const spin = since < 0 ? t * 0.03 : t * 0.03 + since * 0.05;

  if (since > 0.4 && !burstDone) { // 완성되는 순간: 꽃가루가 한꺼번에 터져 나감
    burstDone = true;
    for (let n = 0; n < 500; n++) {
      const i = (Math.random() * filled) | 0;
      slotPose(i, 1, P, D);
      emitPollen(P, D, PALETTE[pGroup[i]], 2 + Math.random() * 3);
    }
  }

  for (let i = 0; i < N; i++) {
    const grp = groups[pGroup[i]];
    const own = t - grp.calledAt - pDelay[i];
    const k = THREE.MathUtils.clamp(own / TRAVEL, 0, 1);
    let len = 0.42, wid = 0.24;

    if (k <= 0) {
      // 무리 속: 작은 봉오리처럼 맴돎
      S.copy(pLocal[i]).applyAxisAngle(UP, t * pSwirl[i] * 0.6 + pPhase[i]);
      S.multiplyScalar(1 + grp.hover * 0.25 + Math.sin(t * 2 + pPhase[i]) * 0.05);
      P.copy(grp.home).add(S);
      // 봉오리: 꽃잎이 겉면을 감싸듯 누움 (바깥을 향해 퍼지지 않음)
      b1.copy(S).normalize();
      D.copy(UP).cross(b1);
      if (D.lengthSq() < 1e-4) D.set(1, 0, 0);
      D.normalize().applyAxisAngle(b1, pPhase[i] * 0.3);
      len = 0.36; wid = 0.24;
      writePetal(i, P, D, b1, len, wid);
    } else {
      // 자리(꽃 안)
      const u = slotPose(pSlot[i], bloom, E, D);
      E.sub(CENTER).applyAxisAngle(UP, spin).add(CENTER);
      D.applyAxisAngle(UP, spin);
      // 두근거림: 나선의 결(21갈래)을 따라 바깥으로 번지는 물결
      const arm = ((pSlot[i] % 21) / 21) * Math.PI * 2;
      let flutter = Math.sin(t * rate * 6.28 - u * 9 + arm) * (0.12 + beat * 0.25) * (1 - bloom * 0.4);
      const wa = t - waveAt;
      if (wa < 3) flutter += Math.exp(-Math.pow((u - wa * 0.5) * 7, 2)) * 0.6;
      // 꽃잎 방향: 바깥을 향하되, 피기 전엔 위로 오므림
      b2.copy(UP).cross(D);
      if (b2.lengthSq() < 1e-4) b2.set(1, 0, 0);
      b2.normalize();
      // 다알리아처럼 꽃잎이 꼭대기 쪽으로 비스듬히 누워 서로 겹침 (피면서 조금씩 벌어짐)
      Y.copy(UP).addScaledVector(D, -D.y);
      if (Y.lengthSq() < 1e-4) Y.copy(b2);
      Y.normalize();
      const lean = THREE.MathUtils.clamp(0.62 - bloom * 0.25 - flutter, 0.1, 1.1);
      D.multiplyScalar(Math.cos(lean)).addScaledVector(Y, Math.sin(lean)).normalize();
      len = (0.75 + u * 1.0) * (0.85 + bloom * 0.25);
      wid = (0.55 + u * 0.55) * (0.85 + bloom * 0.25);

      if (k < 1) {
        // 날아오는 길: 나선을 그리며 줄지어 옴
        const e = ease(k);
        S.copy(grp.home).add(pLocal[i]);
        P.copy(S).lerp(E, e);
        ax.copy(E).sub(S).normalize();
        b1.copy(ax).cross(UP).normalize();
        b2.copy(ax).cross(b1).normalize();
        const ang = pPhase[i] + k * Math.PI * 4 * pSwirl[i];
        const rad = Math.sin(Math.PI * k) * 2.2 * pSwirl[i];
        P.addScaledVector(b1, Math.cos(ang) * rad).addScaledVector(b2, Math.sin(ang) * rad);
        // 나는 방향으로 꽃잎이 누움
        Y.copy(E).sub(S).multiplyScalar(1 / TRAVEL).addScaledVector(b1, -Math.sin(ang) * 3).addScaledVector(b2, Math.cos(ang) * 3);
        D.lerp(Y.normalize(), 1 - k * k);
        len *= 0.7 + 0.3 * k; wid *= 0.7 + 0.3 * k;
      } else {
        P.copy(E);
      }
      writePetal(i, P, D, b2.copy(UP).cross(D).lengthSq() > 1e-4 ? b2.normalize() : b2.set(1, 0, 0), len, wid);

      // 다 핀 뒤 바깥 꽃잎 끝에서 가끔 꽃가루가 날림
      if (bloom > 0.6 && u > 0.7 && Math.random() < dt * 0.25) emitPollen(P, D, PALETTE[pGroup[i]], 0.6);
    }

    // 색: 무리의 빛깔 → 꽃 안에선 가운데가 하얗게 빛남
    c.copy(grp.color);
    let g = 0.7 + grp.hover * 0.5;
    if (k > 0) {
      const u = (pSlot[i] + 0.5) / N;
      c.lerp(HEART, Math.pow(1 - u, 2) * (0.4 + bloom * 0.5));
      g = 0.75 + beat * 0.25 * (1 - bloom * 0.5) + bloom * 0.15;
      if (k >= 1) g *= 1 + Math.exp(-(own - TRAVEL) * 3) * 0.6; // 막 도착한 꽃잎
    }
    c.multiplyScalar(g);
    petals.setColorAt(i, c);
  }
  petals.instanceMatrix.needsUpdate = true;
  petals.instanceColor.needsUpdate = true;

  for (let s = 0; s < POLLEN; s++) {
    if (sLife[s] <= 0) { sCol[s * 3] = sCol[s * 3 + 1] = sCol[s * 3 + 2] = 0; continue; }
    sLife[s] -= dt;
    const drag = Math.exp(-0.6 * dt);
    sVel[s * 3] *= drag; sVel[s * 3 + 1] = sVel[s * 3 + 1] * drag + 0.05 * dt; sVel[s * 3 + 2] *= drag;
    for (let k = 0; k < 3; k++) sPos[s * 3 + k] += sVel[s * 3 + k] * dt;
    const f = Math.min(sLife[s] / 2, 1) * 0.9;
    sCol[s * 3] = sBase[s * 3] * f; sCol[s * 3 + 1] = sBase[s * 3 + 1] * f; sCol[s * 3 + 2] = sBase[s * 3 + 2] * f;
  }
  pollenGeo.attributes.position.needsUpdate = true;
  pollenGeo.attributes.color.needsUpdate = true;

  heart.material.opacity = (filled / N) * 0.12 + bloom * 0.08 + beat * 0.05;
  heart.scale.setScalar(5 + (filled / N) * 4 + beat * 0.6);
  inner.intensity = (filled / N) * 18 + bloom * 14 + beat * 8; // 꽃 속에서 새어 나오는 온기
  stage.dust.rotation.y += dt * 0.01;
  if (bloomPass) bloomPass.strength = 0.4 + bloom * 0.1 + (since < 0 ? 0 : Math.exp(-Math.pow((since - 0.6) * 1.4, 2)) * 0.4);
  controls.autoRotate = bloom > 0.4;
  controls.autoRotateSpeed = 0.35;
});
