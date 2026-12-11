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
  // 3월: 각진 표면의 따뜻한 행성, 가끔 작은 불티가 튀어 오름
  '03'(c, glow) {
    const g = new THREE.Group();
    const body = gradientPlanet(0.38, '#ffe066', '#ff8a1f', { detail: 1, flat: true, emissive: 0.3 });
    g.add(body);
    const sparks = sparkCloud(14, 0.45, ['#fff1b0', '#ffb347'], glow, 0.07);
    g.add(sparks);
    const base = sparks.geometry.attributes.position.array.slice();
    const phase = Array.from({ length: 14 }, () => Math.random());
    return {
      group: g,
      update(dt, t) {
        body.rotation.y += dt * 0.25;
        const p = sparks.geometry.attributes.position.array;
        for (let i = 0; i < 14; i++) {
          const k = (t * 0.35 + phase[i]) % 1;
          const s = 1 + k * 0.9;
          p[i * 3] = base[i * 3] * s; p[i * 3 + 1] = base[i * 3 + 1] * s; p[i * 3 + 2] = base[i * 3 + 2] * s;
        }
        sparks.geometry.attributes.position.needsUpdate = true;
      },
    };
  },

  // 4월: 무겁게 내려앉은 행성과 두꺼운 고리
  '04'() {
    const g = new THREE.Group();
    const body = gradientPlanet(0.42, '#8f9cc4', '#2c3352', { emissive: 0.12 });
    body.scale.y = 0.82;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.82, 96),
      new THREE.MeshStandardMaterial({ color: '#5a6488', emissive: '#323b5e', emissiveIntensity: 1, roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false })
    );
    ring.rotation.x = Math.PI / 2 - 0.6;
    g.add(body, ring);
    return { group: g, update(dt, t) { body.rotation.y += dt * 0.12; ring.rotation.z = Math.sin(t * 0.4) * 0.05; } };
  },

  // 5월: 금빛 행성과 높은 궤도를 도는 작은 위성 하나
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
    return { group: g, update(dt) { body.rotation.y += dt * 0.2; pivot.rotation.y += dt * 0.8; } };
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

  // 9월: 표면이 미세하게 일렁이고, 빛깔이 천천히 바뀌는 행성
  '09'() {
    const body = gradientPlanet(0.38, '#ffffff', '#6a6a78', { detail: 3, emissive: 0 });
    const geo = body.geometry;
    const base = geo.attributes.position.array.slice();
    const pos = geo.attributes.position;
    const warm = new THREE.Color('#ff5a5a'), cool = new THREE.Color('#5a8cff');
    return {
      group: body,
      update(dt, t) {
        const amp = 0.035 + 0.025 * Math.max(0, Math.sin(t * 0.5));
        for (let i = 0; i < base.length; i += 3) {
          const x = base[i], y = base[i + 1], z = base[i + 2];
          const k = 1 + Math.sin(x * 10 + t * 3) * Math.sin(y * 12 - t * 2.2) * Math.sin(z * 9 + t * 3.7) * amp * 3;
          pos.array[i] = x * k; pos.array[i + 1] = y * k; pos.array[i + 2] = z * k;
        }
        pos.needsUpdate = true;
        geo.computeVertexNormals();
        body.material.color.lerpColors(warm, cool, 0.5 + 0.5 * Math.sin(t * 0.3));
        body.material.emissive.copy(body.material.color).multiplyScalar(0.12);
        body.rotation.y += dt * 0.2;
      },
    };
  },

  // 10월: 같은 궤도를 줄지어 도는 여러 빛깔의 작은 위성들
  '10'(c) {
    const g = new THREE.Group();
    g.add(gradientPlanet(0.32, '#8ff0e2', '#1d7f78', { emissive: 0.2 }));
    const pivot = new THREE.Group();
    pivot.rotation.set(0.5, 0, -0.3);
    ['#ff9a8a', '#ffd25e', '#a58bff', '#7cc8ff', '#9ef09a'].forEach((col, i) => {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), new THREE.MeshBasicMaterial({ color: col }));
      const a = i * 0.32;
      s.position.set(Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55);
      pivot.add(s);
    });
    const ring = thinRing(0.55, c, 0.2);
    ring.rotation.x = Math.PI / 2;
    pivot.add(ring);
    g.add(pivot);
    return { group: g, update(dt) { pivot.rotation.y += dt * 0.9; } };
  },

  // 11월: 점점이 빛나는 따뜻한 띠를 두른 행성
  '11'(c, glow) {
    const g = new THREE.Group();
    g.add(gradientPlanet(0.33, '#ffd1a0', '#c4552c', { emissive: 0.25 }));
    const n = 120, ga = Math.PI * (3 - Math.sqrt(5));
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const r = 0.5 + 0.28 * Math.sqrt(i / n);
      pos.set([Math.cos(i * ga) * r, 0, Math.sin(i * ga) * r], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const band = new THREE.Points(geo, new THREE.PointsMaterial({ color: c, size: 0.11, map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    band.rotation.x = 0.35;
    g.add(band);
    return { group: g, update(dt, t) { band.rotation.y += dt * 0.25; band.material.size = 0.1 + Math.sin(t * 2) * 0.015; } };
  },

  // 12월: 분홍과 하늘빛이 섞인 행성, 주위에 반짝이는 빛 알갱이
  '12'(c, glow) {
    const g = new THREE.Group();
    const body = gradientPlanet(0.35, '#ffb3e1', '#79c6ff', { emissive: 0.3 });
    const sparkle = sparkCloud(40, 0.6, ['#ffffff', '#ff9ad5', '#9fdcff'], glow, 0.06);
    g.add(body, sparkle);
    return {
      group: g,
      update(dt, t) {
        body.rotation.y += dt * 0.5;
        sparkle.rotation.y -= dt * 0.7;
        sparkle.rotation.x += dt * 0.2;
        sparkle.material.size = 0.08 + Math.abs(Math.sin(t * 4)) * 0.04;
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
