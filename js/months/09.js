// 9월
// 알고리즘: 정점 셰이더(onBeforeCompile)에서 3D 심플렉스 노이즈로 구의 표면을 변위.
//          한 점에서 시작되는 불규칙한 통증(국소 노이즈 + 퍼지는 물결)과 전체의 불안한 일렁임,
//          안도에 이르면 진폭이 잦아들고 색이 붉은빛에서 푸른빛으로 보간됨. 법선은 셰이더에서 다시 계산.
import * as THREE from 'three';
import { createStage, addStarfield } from '../stage.js';
import { useSound, hz } from '../sound.js';

// 소리: 낮게 불안하게 일렁이는 울림, 불규칙하게 찌르는 소리, 안도의 긴 숨과 풀리는 화음
const snd = useSound((A) => {
  const uneasy = A.pad({ freqs: [hz('C2'), hz('F#2'), hz('C3'), hz('Db3')], type: 'triangle', gain: 0, cutoff: 300, detune: 10, rev: 0.5, fadeIn: 1 });
  const calmPad = A.pad({ freqs: [hz('C3'), hz('G3'), hz('E4'), hz('B4')], gain: 0, cutoff: 900, rev: 0.8, fadeIn: 1 });
  const press = A.pad({ freqs: [hz('C#2')], type: 'sawtooth', gain: 0, cutoff: 200, rev: 0.3, fadeIn: 0.3 });
  return {
    tick(dt, s) {
      const k = s.anx * (1 - s.calm);
      uneasy.gain(0.005 + k * 0.05, 0.3);
      uneasy.cutoff(260 + k * 500 + s.pain * 900, 0.08);
      calmPad.gain(s.calm * 0.04, 1.2);
      press.gain(s.touch * (1 - s.calm) * 0.03, 0.15);
    },
    pain(k) {
      A.tone(hz('Bb2'), { type: 'sawtooth', gain: 0.05 * k, attack: 0.004, decay: 0.5, glideTo: hz('E2'), cutoff: 900, pan: 0.4, rev: 0.4 });
      A.tone(hz('B5'), { gain: 0.012 * k, attack: 0.002, decay: 0.35, pan: 0.4, rev: 0.4 });
      A.tone(hz('C6'), { gain: 0.012 * k, attack: 0.002, decay: 0.35, pan: 0.4, rev: 0.4 });
      A.noise({ type: 'lowpass', freq: 700, gain: 0.08 * k, attack: 0.003, decay: 0.25, pan: 0.4, rev: 0.2 });
    },
    relief() {
      A.noise({ type: 'lowpass', freq: 2200, sweepTo: 260, Q: 0.6, gain: 0.09, attack: 0.5, decay: 2.8, rev: 0.6 });
      [hz('C4'), hz('E4'), hz('G4'), hz('C5')].forEach((f, i) => A.tone(f, { gain: 0.025, attack: 0.3, decay: 3, when: 0.6 + i * 0.15, pan: (i - 1.5) * 0.3, rev: 0.8 }));
    },
  };
});

const stage = createStage({
  cameraPos: [0.2, 0.25, 4.6],
  background: 0x07040a,
  bloom: { strength: 0.35, radius: 0.5, threshold: 0.72 },
  minDistance: 2.6,
  maxDistance: 11,
});
const { scene, camera, controls, bloomPass } = stage;
addStarfield(scene, { count: 450, opacity: 0.25 });

// ---------- 설정값 ----------
const FIRST_PAIN = 2.6;     // 처음 아파 오는 시각
const AUTO_RELIEF = 21;     // 클릭하지 않으면 저절로 안도에 이르는 시각
const RELIEF_TIME = 7;      // 안도에 이르기까지 걸리는 시간
const PAIN_DIR = new THREE.Vector3(0.55, -0.5, 0.67).normalize(); // 통증이 시작되는 곳

// ---------- 빛과 배경색 ----------
const BG_TENSE = new THREE.Color(0x0c0306), BG_CALM = new THREE.Color(0x030611);
scene.add(new THREE.HemisphereLight(0xffffff, 0x10070a, 0.45));
const key = new THREE.DirectionalLight(0xffffff, 1.6);
key.position.set(-2.5, 3, 4);
const rim = new THREE.DirectionalLight(0xff5a5a, 1.4);
rim.position.set(2, 1, -4);
const painLight = new THREE.PointLight(0xff3b2f, 0, 0, 1.6);
painLight.position.copy(PAIN_DIR).multiplyScalar(1.6);
scene.add(key, rim, painLight);

// ---------- 구 (셰이더 변형) ----------
const uniforms = {
  uTime: { value: 0 },
  uAnx: { value: 0 },      // 전체 불안 (일렁임 세기)
  uPain: { value: 0 },     // 통증의 순간 세기
  uCalm: { value: 0 },     // 안도 0 → 1
  uExhale: { value: -1 },  // 안도의 순간 퍼지는 한 번의 큰 숨 (진행 위치)
  uPainDir: { value: PAIN_DIR.clone() },
  uTouchDir: { value: new THREE.Vector3(0, 0, 1) },
  uTouch: { value: 0 },
};
const NOISE = /* glsl */`
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 10.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.5 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 105.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}
`;

const sphereMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0.0, clearcoat: 0.35, clearcoatRoughness: 0.4 });
sphereMat.onBeforeCompile = (shader) => {
  Object.assign(shader.uniforms, uniforms);
  const header = /* glsl */`
uniform float uTime, uAnx, uPain, uCalm, uExhale, uTouch;
uniform vec3 uPainDir, uTouchDir;
varying float vHurt;
varying vec3 vDir;
${NOISE}
// 표면의 한 점(단위 방향 n)이 얼마나 밀려 나오는지
float disp(vec3 n, out float hurt) {
  float tense = uAnx * (1.0 - uCalm);
  float slow = uTime * (0.18 + 0.3 * tense);
  // 큰 물결 두 겹만: 울퉁불퉁한 덩어리가 생기지 않게 낮은 주파수로 부드럽게
  float d = (snoise(n * 1.1 + vec3(0.0, slow, slow * 0.6)) * 0.7 + snoise(n * 2.0 - vec3(slow * 0.5)) * 0.3) * (0.015 + 0.04 * tense);
  float dp = distance(n, uPainDir);
  float near = exp(-dp * 2.4);
  float sharp = pow(max(0.0, 1.0 - dp * 1.4), 2.0);
  float dt = distance(n, uTouchDir);
  float touch = uTouch * exp(-dt * dt * 9.0) * (1.0 - uCalm);
  hurt = clamp(uPain * near + touch * 0.8, 0.0, 1.5);
  d += sin(dp * 12.0 - uTime * 6.0) * near * uPain * 0.012;   // 통증에서 퍼지는 잔물결
  d += sharp * (uPain * 0.07 + touch * 0.04);                    // 아픈 곳이 살짝 부풂
  d += sin(uTime * 0.9) * 0.025 * uCalm;                         // 안도: 고른 숨
  if (uExhale >= 0.0) d += exp(-pow((dp - uExhale) * 3.0, 2.0)) * 0.035 * (1.0 - uExhale / 2.2);
  return d;
}`;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\n' + header)
    .replace('#include <beginnormal_vertex>', /* glsl */`
vec3 n0 = normalize(position);
vec3 up = abs(n0.y) > 0.99 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
vec3 t1 = normalize(cross(n0, up));
vec3 t2 = cross(n0, t1);
float eps = 0.012;
float h0, h1, h2;
float d0 = disp(n0, h0);
vec3 na = normalize(n0 + t1 * eps), nb = normalize(n0 + t2 * eps);
vec3 p0 = n0 * (1.0 + d0);
vec3 pa = na * (1.0 + disp(na, h1));
vec3 pb = nb * (1.0 + disp(nb, h2));
vec3 objectNormal = normalize(cross(pa - p0, pb - p0));
if (dot(objectNormal, n0) < 0.0) objectNormal = -objectNormal;
vHurt = h0;
vDir = n0;
#ifdef USE_TANGENT
  vec3 objectTangent = vec3( tangent.xyz );
#endif`)
    .replace('#include <begin_vertex>', /* glsl */`vec3 transformed = p0;
#ifdef USE_ALPHAHASH
  vPosition = vec3( position );
#endif`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float uTime, uCalm, uPain, uAnx;\nuniform vec3 uPainDir;\nvarying float vHurt;\nvarying vec3 vDir;\n' + NOISE)
    .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
// 몸: 짙은 붉은빛 → 깊은 남색
diffuseColor.rgb = mix(vec3(0.2, 0.02, 0.035), vec3(0.03, 0.07, 0.2), uCalm);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.08, 0.06), clamp(vHurt, 0.0, 1.0) * 0.5);`)
    .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
// 표면을 타고 번지는 신경 같은 가는 줄기: 아픈 곳에서 바깥으로 신호가 흘러감
vec3 q = vDir * 3.2 + vec3(snoise(vDir * 1.3 + uTime * 0.05), snoise(vDir * 1.3 + 7.0), snoise(vDir * 1.3 + 13.0)) * 0.6;
float ridge = 1.0 - abs(snoise(q));
float ridge2 = 1.0 - abs(snoise(q * 2.1 + 3.0));
float veins = pow(ridge, 14.0) + pow(ridge2, 18.0) * 0.6;
float dp = distance(vDir, uPainDir);
float signal = 0.55 + 0.45 * sin(dp * 13.0 - uTime * 9.0);
float tenseV = (uPain * exp(-dp * 1.1) * 1.6 + uAnx * 0.22) * signal * (1.0 - uCalm);
float calmV = uCalm * 0.18 * (0.6 + 0.4 * sin(uTime * 0.9 - dp * 2.0));
totalEmissiveRadiance += veins * (vec3(1.0, 0.32, 0.15) * tenseV + vec3(0.35, 0.6, 1.0) * calmV);
totalEmissiveRadiance += vec3(1.0, 0.3, 0.18) * pow(clamp(vHurt, 0.0, 1.2), 2.0) * 0.35;
// 가장자리 빛
float fres = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 3.0);
totalEmissiveRadiance += fres * mix(vec3(0.55, 0.06, 0.08), vec3(0.18, 0.38, 0.95), uCalm) * 0.7;`);
};
const sphere = new THREE.Mesh(new THREE.SphereGeometry(1, 192, 128), sphereMat);
sphere.frustumCulled = false; // 표면이 원래 경계보다 솟아오를 수 있음
scene.add(sphere);

// ---------- 둘레의 미세한 입자 ----------
const P = 700;
const pDir = Array.from({ length: P }, () => new THREE.Vector3().randomDirection());
const pRad = Float32Array.from({ length: P }, () => 1.35 + Math.random() * 0.9);
const pSpd = Float32Array.from({ length: P }, () => 0.08 + Math.random() * 0.12);
const pPush = new Float32Array(P);
const pPos = new Float32Array(P * 3);
const pCol = new Float32Array(P * 3);
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
const dust = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.016, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
dust.frustumCulled = false;
scene.add(dust);
const AXIS = new THREE.Vector3(0.2, 1, 0.1).normalize();

// ---------- 상태 ----------
let t = 0, pain = 0, nextPain = FIRST_PAIN, reliefAt = Infinity, firstDone = false, touch = 0;

function reset() {
  t = 0; pain = 0; nextPain = FIRST_PAIN; reliefAt = Infinity; firstDone = false; touch = 0;
  pPush.fill(0);
  uniforms.uCalm.value = 0; uniforms.uAnx.value = 0; uniforms.uExhale.value = -1;
}
reset();

function relieve() {
  if (reliefAt !== Infinity || !firstDone || t < FIRST_PAIN + 2) return;
  reliefAt = t;
  snd.emit('relief');
}
stage.onClick(relieve);
stage.onRestart(() => {
  reset();
  camera.position.set(0.2, 0.25, 4.6);
  controls.target.set(0, 0, 0);
});

// 마우스가 구 위에 있으면 그 자리를 '누르는' 것
const ray = new THREE.Raycaster();
const hitSphere = new THREE.Sphere(new THREE.Vector3(), 1.05);
const hit = new THREE.Vector3();
const tmp = new THREE.Vector3();
const c = new THREE.Color();
const DUST_TENSE = new THREE.Color(0.9, 0.3, 0.3), DUST_CALM = new THREE.Color(0.4, 0.6, 1);
const RIM_TENSE = new THREE.Color(1, 0.35, 0.35), RIM_CALM = new THREE.Color(0.35, 0.55, 1);
const smooth = (x) => x * x * (3 - 2 * x);

stage.run((dt) => {
  t += dt;
  if (t >= AUTO_RELIEF && reliefAt === Infinity) { reliefAt = t; snd.emit('relief'); }
  const calm = reliefAt === Infinity ? 0 : smooth(Math.min((t - reliefAt) / RELIEF_TIME, 1));

  // 통증: 처음은 크게, 그 뒤로는 불규칙한 간격과 세기로
  if (t >= nextPain && calm < 0.2) {
    const strength = firstDone ? 0.45 + Math.random() * 0.55 : 1.25;
    pain = Math.max(pain, strength);
    firstDone = true;
    nextPain = t + 1.1 + Math.random() * 2.6;
    snd.emit('pain', Math.min(strength, 1.1));
    for (let i = 0; i < P; i++) pPush[i] += strength * Math.max(0, pDir[i].dot(PAIN_DIR)) * 0.9;
  }
  pain *= Math.exp(-dt * 1.6);

  // 불안: 첫 통증 뒤로 커지고, 매끄럽게 출렁임
  const rise = smooth(THREE.MathUtils.clamp((t - FIRST_PAIN) / 5, 0, 1));
  const waver = 0.75 + 0.25 * Math.sin(t * 1.3) * Math.sin(t * 0.47 + 1);
  const anx = rise * waver;

  // 누르기
  ray.setFromCamera(stage.pointer, camera);
  let touching = 0;
  if (stage.pointerOnPlane(tmp) !== null && ray.ray.intersectSphere(hitSphere, hit)) { uniforms.uTouchDir.value.copy(hit).normalize(); touching = 1; }
  touch += (touching - touch) * (1 - Math.exp(-6 * dt));
  snd.tick(dt, { anx, calm, pain, touch });

  uniforms.uTime.value = t;
  uniforms.uAnx.value = anx;
  uniforms.uPain.value = pain * (1 - calm);
  uniforms.uCalm.value = calm;
  uniforms.uTouch.value = touch;
  uniforms.uExhale.value = reliefAt === Infinity ? -1 : Math.min((t - reliefAt) * 0.45, 2.2);

  // 빛·배경: 아플 때 붉은 빛이 번쩍, 안도에 이르면 차분한 푸른 어둠
  painLight.intensity = (pain * 9 + touch * 2) * (1 - calm);
  rim.color.copy(RIM_TENSE).lerp(RIM_CALM, calm);
  scene.background.copy(BG_TENSE).lerp(BG_CALM, calm);
  if (bloomPass) bloomPass.strength = 0.35 + pain * 0.25 * (1 - calm);

  // 둘레의 입자: 불안할 땐 고르지 않게 흔들리며 돌다가, 안도에 이르면 고르게 천천히
  for (let i = 0; i < P; i++) {
    pPush[i] *= Math.exp(-dt * 1.4);
    const spd = pSpd[i] * (1 + anx * (1 - calm) * (1.5 + Math.sin(t * 2 + i) * 1.2));
    pDir[i].applyAxisAngle(AXIS, spd * dt);
    const breathe = 1 + Math.sin(t * 0.9 + i * 0.01) * 0.03 * calm;
    const r = (pRad[i] + pPush[i] * 0.6 + Math.sin(t * 3.1 + i * 1.7) * 0.05 * anx * (1 - calm)) * breathe;
    tmp.copy(pDir[i]).multiplyScalar(r);
    pPos.set([tmp.x, tmp.y, tmp.z], i * 3);
    c.copy(DUST_TENSE).lerp(DUST_CALM, calm).multiplyScalar(0.35 + pPush[i] * 0.5);
    pCol.set([c.r, c.g, c.b], i * 3);
  }
  pGeo.attributes.position.needsUpdate = true;
  pGeo.attributes.color.needsUpdate = true;

  sphere.rotation.y += dt * 0.05 * calm;
});
