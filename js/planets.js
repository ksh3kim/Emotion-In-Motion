// 메인 궤도 위 여덟 행성 — 모두 '행성'이라는 공통 형태 위에, 그 달의 분위기만 은근히 입힘
import * as THREE from 'three';

// 위아래로 두 색이 섞인 행성 표면 (정점 색)
function gradientPlanet(r, top, bottom, { detail = 4, flat = false, emissive = 0.22 } = {}) {
  const geo = new THREE.IcosahedronGeometry(r, detail);
  const p = geo.attributes.position;
  const col = new Float32Array(p.count * 3);
  const a = new THREE.Color(top), b = new THREE.Color(bottom), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const k = THREE.MathUtils.smoothstep(p.getY(i) / r, -0.9, 0.9);
    c.lerpColors(b, a, k);
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05, flatShading: flat, emissive: new THREE.Color(top).multiplyScalar(emissive) });
  return new THREE.Mesh(geo, mat);
}

function thinRing(radius, color, opacity = 0.6, tube = 0.006) {
  return new THREE.Mesh(
    new THREE.TorusGeometry(radius, tube, 6, 128),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })
  );
}

function sparkCloud(n, radius, colors, glowTex, size = 0.05) {
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const d = new THREE.Vector3().randomDirection().multiplyScalar(radius * (0.85 + Math.random() * 0.5));
    pos.set([d.x, d.y, d.z], i * 3);
    c.set(colors[i % colors.length]);
    col.set([c.r, c.g, c.b], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({ size, map: glowTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
}

const builders = {
  // 3월: 각진 표면의 따뜻한 행성. 잠시 움츠렸다가 작은 불티가 한꺼번에 터져 나감
  '03'(c, glow) {
    const g = new THREE.Group();
    const body = gradientPlanet(0.38, '#ffe066', '#ff8a1f', { detail: 1, flat: true, emissive: 0.3 });
    g.add(body);
    const sparks = sparkCloud(24, 0.42, ['#fff1b0', '#ffb347'], glow, 0.09);
    g.add(sparks);
    const base = sparks.geometry.attributes.position.array.slice();
    const T = 3.4;
    return {
      group: g,
      update(dt, t) {
        body.rotation.y += dt * 0.25;
        const p = (t / T) % 1;
        const charge = THREE.MathUtils.smoothstep(p, 0.7, 0.98);
        const pop = Math.exp(-p * 9);
        body.scale.setScalar(1 - charge * 0.1 + pop * 0.1);
        const s = 0.9 + (1 - Math.pow(1 - p, 3)) * 1.3;
        const a = sparks.geometry.attributes.position.array;
        for (let i = 0; i < a.length; i++) a[i] = base[i] * s;
        sparks.geometry.attributes.position.needsUpdate = true;
        sparks.material.opacity = Math.pow(1 - p, 1.6);
      },
    };
  },

  // 4월: 두꺼운 고리가 무겁게 내려앉을 때마다 행성이 짓눌림
  '04'() {
    const g = new THREE.Group();
    const body = gradientPlanet(0.42, '#8f9cc4', '#2c3352', { emissive: 0.12 });
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.82, 96),
      new THREE.MeshStandardMaterial({ color: '#5a6488', emissive: '#323b5e', emissiveIntensity: 1, roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false })
    );
    ring.rotation.x = Math.PI / 2 - 0.6;
    g.add(body, ring);
    return {
      group: g,
      update(dt, t) {
        body.rotation.y += dt * 0.12;
        const press = Math.pow(Math.max(0, Math.sin(t * 0.8)), 3);
        body.scale.set(1 + press * 0.06, 0.84 - press * 0.1, 1 + press * 0.06);
        ring.position.y = 0.06 - press * 0.1;
        ring.rotation.z = Math.sin(t * 0.4) * 0.05;
      },
    };
  },

  // 5월: 두근거리는 금빛 행성과 높은 궤도를 도는 작은 위성 하나
  '05'(c) {
    const g = new THREE.Group();
    const body = gradientPlanet(0.36, '#ffe9a6', '#b3832a', { emissive: 0.25 });
    const pivot = new THREE.Group();
    pivot.rotation.z = 1.15;
    const moon = new THREE.Mesh(new THREE.SphereGeometry(0.07, 20, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.5) }));
    moon.position.x = 0.62;
    pivot.add(moon, thinRing(0.62, c, 0.25));
    pivot.children[1].rotation.x = Math.PI / 2;
    g.add(body, pivot);
    return {
      group: g,
      update(dt, t) {
        body.rotation.y += dt * 0.2;
        pivot.rotation.y += dt * 0.8;
        // 두근, 두근
        const p = (t % 1.2) / 1.2;
        const thump = Math.exp(-p * 18) + Math.exp(-Math.max(0, p - 0.16) * 18) * 0.6 * (p > 0.16 ? 1 : 0);
        body.scale.setScalar(1 + thump * 0.07);
        body.material.emissiveIntensity = 1 + thump * 0.8;
      },
    };
  },

  // 6월: 제멋대로 기운 궤도선들이 천천히 한 평면으로 모였다가 다시 흩어짐
  '06'(c) {
    const g = new THREE.Group();
    g.add(gradientPlanet(0.34, '#c9bfff', '#5a4aa8', { emissive: 0.2 }));
    const rings = Array.from({ length: 6 }, (_, i) => {
      const r = thinRing(0.5 + i * 0.045, c, 0.5);
      r.userData.tilt = new THREE.Euler(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      g.add(r);
      return r;
    });
    const calm = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - 0.3, 0, 0.2));
    const q = new THREE.Quaternion();
    return {
      group: g,
      update(dt, t) {
        const k = THREE.MathUtils.smoothstep(Math.sin(t * 0.35), -0.2, 0.9);
        rings.forEach((r, i) => {
          q.setFromEuler(new THREE.Euler(r.userData.tilt.x + t * 0.3 * (i % 2 ? 1 : -1), r.userData.tilt.y, r.userData.tilt.z));
          r.quaternion.slerpQuaternions(q, calm, k);
        });
      },
    };
  },

  // 9월: 한 곳이 간헐적으로 욱신거리는 행성. 아플 땐 붉게, 가라앉으면 푸르게
  '09'() {
    const body = gradientPlanet(0.38, '#ffffff', '#6a6a78', { detail: 4, emissive: 0 });
    const geo = body.geometry;
    const base = geo.attributes.position.array.slice();
    const pos = geo.attributes.position;
    const warm = new THREE.Color('#ff5a5a'), cool = new THREE.Color('#5a8cff');
    const spot = new THREE.Vector3(0.6, -0.5, 0.6).normalize();
    let ache = 0, next = 1.5;
    return {
      group: body,
      update(dt, t) {
        if (t > next) { ache = 0.6 + Math.random() * 0.4; next = t + 2.2 + Math.random() * 3; }
        ache *= Math.exp(-dt * 2.2);
        for (let i = 0; i < base.length; i += 3) {
          const x = base[i], y = base[i + 1], z = base[i + 2];
          const d = Math.max(0, (x * spot.x + y * spot.y + z * spot.z) / 0.38);
          const k = 1 + Math.pow(d, 8) * ache * 0.16 + Math.sin(x * 9 + t * 1.2) * Math.sin(y * 8 - t) * 0.012;
          pos.array[i] = x * k; pos.array[i + 1] = y * k; pos.array[i + 2] = z * k;
        }
        pos.needsUpdate = true;
        geo.computeVertexNormals();
        body.material.color.lerpColors(cool, warm, Math.min(0.8 + ache * 0.3, 1));
        body.material.emissive.copy(body.material.color).multiplyScalar(0.1 + ache * 0.15);
        body.rotation.y = Math.sin(t * 0.2) * 0.4;
      },
    };
  },

  // 10월: 저마다 기운 타원 궤도를 휘도는 여러 빛깔의 작은 위성들 (원자 모형처럼)
  '10'(c) {
    const g = new THREE.Group();
    g.add(gradientPlanet(0.3, '#8ff0e2', '#1d7f78', { emissive: 0.2 }));
    const up = new THREE.Vector3(0, 1, 0);
    const moons = ['#ff9a8a', '#ffd25e', '#a58bff', '#7cc8ff', '#9ef09a'].map((col, i) => {
      const tiltQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.cos(i * 1.26), 0, Math.sin(i * 1.26)), 0.35 + i * 0.28);
      const orbitG = new THREE.Group();
      orbitG.quaternion.copy(tiltQ);
      const pts = [];
      for (let k = 0; k <= 64; k++) { const a = (k / 64) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * 0.62, 0, Math.sin(a) * 0.3)); }
      orbitG.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0.22 })));
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 10), new THREE.MeshBasicMaterial({ color: col }));
      orbitG.add(m);
      g.add(orbitG);
      return { m, orbitG, th: i * 1.3, w: 1.6 + i * 0.17 };
    });
    return {
      group: g,
      update(dt) {
        moons.forEach((o) => {
          o.th += dt * o.w * (1 + 0.55 * Math.cos(2 * o.th));
          o.m.position.set(Math.cos(o.th) * 0.62, 0, Math.sin(o.th) * 0.3);
          o.orbitG.rotateOnWorldAxis(up, dt * 0.15);
        });
      },
    };
  },

  // 11월: 흩어진 따뜻한 빛들이 천천히 가운데로 모여들 때마다 행성이 환해짐
  '11'(c, glow) {
    const g = new THREE.Group();
    const body = gradientPlanet(0.33, '#ffd1a0', '#c4552c', { emissive: 0.25 });
    g.add(body);
    const n = 120, ga = Math.PI * (3 - Math.sqrt(5));
    const pos = new Float32Array(n * 3), home = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const r = 0.5 + 0.28 * Math.sqrt(i / n);
      home.set([Math.cos(i * ga) * r, Math.sin(i * ga) * r], i * 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const band = new THREE.Points(geo, new THREE.PointsMaterial({ color: c, size: 0.11, map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    band.rotation.x = 0.35;
    g.add(band);
    return {
      group: g,
      update(dt, t) {
        band.rotation.y += dt * 0.25;
        const p = (t / 9) % 1;
        const gather = THREE.MathUtils.smoothstep(p, 0.1, 0.55) * (1 - THREE.MathUtils.smoothstep(p, 0.82, 1));
        for (let i = 0; i < n; i++) {
          const k = 1 - gather * (0.38 + 0.12 * (i % 5) / 4);
          pos[i * 3] = home[i * 2] * k;
          pos[i * 3 + 1] = gather * 0.06 * Math.sin(i);
          pos[i * 3 + 2] = home[i * 2 + 1] * k;
        }
        geo.attributes.position.needsUpdate = true;
        band.material.size = 0.1 + gather * 0.03;
        body.material.emissiveIntensity = 1 + gather * 1.6;
      },
    };
  },

  // 12월: 분홍과 하늘빛이 섞인 행성, 그 둘레를 날갯짓하듯 8자로 휘도는 두 빛깔의 자취
  '12'(c, glow) {
    const g = new THREE.Group();
    const body = gradientPlanet(0.33, '#ffb3e1', '#79c6ff', { emissive: 0.3 });
    const n = 90;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const trail = new THREE.Line(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    const headGeo = new THREE.BufferGeometry();
    headGeo.setAttribute('position', geo.attributes.position);
    headGeo.setAttribute('color', geo.attributes.color);
    headGeo.setDrawRange(0, 1);
    const head = new THREE.Points(headGeo, new THREE.PointsMaterial({ size: 0.09, map: glow, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    const wings = new THREE.Group();
    wings.rotation.set(0.35, 0, 0.15);
    wings.add(trail);
    wings.add(head);
    g.add(body, wings);
    const pink = new THREE.Color('#ff7fc8'), sky = new THREE.Color('#6fd0ff'), cc = new THREE.Color();
    return {
      group: g,
      update(dt, t) {
        body.rotation.y += dt * 0.4;
        wings.rotation.y += dt * 0.15;
        for (let i = 0; i < n; i++) {
          const th = t * 2.2 - i * 0.06;
          const x = Math.sin(th) * 0.78, y = Math.sin(th) * Math.cos(th) * 0.5, z = Math.cos(th) * 0.22;
          pos.set([x, y, z], i * 3);
          const fade = Math.pow(1 - i / n, 1.2);
          cc.lerpColors(pink, sky, THREE.MathUtils.smoothstep(x, -0.15, 0.15)).multiplyScalar(fade * 1.3);
          col.set([cc.r, cc.g, cc.b], i * 3);
        }
        geo.attributes.position.needsUpdate = true;
        geo.attributes.color.needsUpdate = true;
      },
    };
  },
};

export function buildPlanet(d, glowTex) {
  const built = builders[d.key](d.color, glowTex);
  const holder = new THREE.Group();
  holder.add(built.group);
  // 누르기 쉽도록 보이지 않는 판정용 구
  const hit = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
  holder.add(hit);
  return { holder, hit, form: built.group, update: built.update };
}
