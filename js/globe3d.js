// =====================================================================
//  globe3d.js — Visualização 3D (Three.js) com rótulos HTML "decluttered"
//  Os nomes das cidades são divs sobrepostos ao canvas, projetados a cada
//  frame; rótulos no lado oculto do globo somem e os que colidem são
//  empurrados verticalmente — resolvendo a sobreposição.
// =====================================================================
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { latLonToVec3 } from './tsp.js';

const R = 1;

export class Globe3D {
  constructor(container) {
    this.container = container;
    this.W = container.clientWidth;
    this.H = container.clientHeight;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, this.W / this.H, 0.1, 100);
    this.camera.position.set(1.9, 1.2, 2.6);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(this.W, this.H);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setClearColor(0x070b16, 1);
    container.appendChild(this.renderer.domElement);

    // camada de rótulos (HTML)
    this.labelLayer = document.createElement('div');
    this.labelLayer.className = 'label-layer';
    container.appendChild(this.labelLayer);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.4;
    this.controls.minDistance = 1.45;
    this.controls.maxDistance = 6;

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(this.W, this.H), 0.32, 0.7, 0.9));

    this._lights();
    this._stars();
    this._globe();

    this.cityGroup = new THREE.Group(); this.scene.add(this.cityGroup);
    this.routeGroup = new THREE.Group(); this.scene.add(this.routeGroup);
    this.labels = [];
    this.pos3 = [];
    this.marker = null;
    this.markerPath = null;

    this._raf = null;
    this._tick = this._tick.bind(this);
    window.addEventListener('resize', () => this.resize());
  }

  _lights() {
    this.scene.add(new THREE.AmbientLight(0x415a82, 1.0));
    const sun = new THREE.DirectionalLight(0xffffff, 1.0);
    sun.position.set(3, 2, 4);
    this.scene.add(sun);
  }

  _stars() {
    const g = new THREE.BufferGeometry();
    const N = 1500, p = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const r = 20 + Math.random() * 30;
      const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
      p[i*3] = r*Math.sin(ph)*Math.cos(th); p[i*3+1] = r*Math.sin(ph)*Math.sin(th); p[i*3+2] = r*Math.cos(ph);
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xbcd4ff, size: 0.05, transparent: true, opacity: 0.75 })));
  }

  _globe() {
    this.globeMat = new THREE.MeshStandardMaterial({ color: 0x17354f, roughness: 0.95, emissive: 0x081621, emissiveIntensity: 0.5 });
    this.globe = new THREE.Mesh(new THREE.SphereGeometry(R, 96, 96), this.globeMat);
    this.scene.add(this.globe);

    const url = 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r150/examples/textures/planets/earth_atmos_2048.jpg';
    new THREE.TextureLoader().load(url, t => {
      t.colorSpace = THREE.SRGBColorSpace;
      this.globeMat.map = t; this.globeMat.color.set(0xffffff);
      this.globeMat.emissiveIntensity = 0.12; this.globeMat.needsUpdate = true;
    });

    this.scene.add(new THREE.Mesh(
      new THREE.SphereGeometry(R * 1.002, 36, 24),
      new THREE.MeshBasicMaterial({ color: 0x356a9c, wireframe: true, transparent: true, opacity: 0.10 })
    ));
    this.scene.add(new THREE.Mesh(
      new THREE.SphereGeometry(R * 1.14, 64, 64),
      new THREE.MeshBasicMaterial({ color: 0x4ea2ff, transparent: true, opacity: 0.12, side: THREE.BackSide, blending: THREE.AdditiveBlending })
    ));
  }

  setCities(cities) {
    this.cityGroup.clear();
    this.labelLayer.innerHTML = '';
    this.labels = [];
    this.pos3 = cities.map(c => latLonToVec3(c.lat, c.lon, R, THREE));
    this.pos3.forEach((p, i) => {
      const isStart = i === 0;
      const dot = new THREE.Mesh(new THREE.SphereGeometry(isStart ? 0.024 : 0.016, 16, 16),
        new THREE.MeshBasicMaterial({ color: isStart ? 0xffd35e : 0xff6184 }));
      dot.position.copy(p.clone().multiplyScalar(1.008));
      this.cityGroup.add(dot);
      const halo = new THREE.Mesh(new THREE.SphereGeometry(isStart ? 0.045 : 0.032, 16, 16),
        new THREE.MeshBasicMaterial({ color: isStart ? 0xffd35e : 0xff6184, transparent: true, opacity: 0.22 }));
      halo.position.copy(dot.position);
      this.cityGroup.add(halo);

      const div = document.createElement('div');
      div.className = 'city-label' + (isStart ? ' start' : '');
      div.textContent = cities[i].n;
      this.labelLayer.appendChild(div);
      this.labels.push({ div, p });
    });
  }

  // arco de grande círculo (slerp + elevação) entre dois pontos 3D
  _arc(a, b, seg = 28, bump = 0.16) {
    const va = a.clone().normalize(), vb = b.clone().normalize();
    const omega = Math.acos(THREE.MathUtils.clamp(va.dot(vb), -1, 1));
    const pts = [];
    for (let i = 0; i <= seg; i++) {
      const t = i / seg;
      let p;
      if (omega < 1e-6) p = va.clone();
      else {
        const s1 = Math.sin((1 - t) * omega) / Math.sin(omega);
        const s2 = Math.sin(t * omega) / Math.sin(omega);
        p = va.clone().multiplyScalar(s1).add(vb.clone().multiplyScalar(s2));
      }
      pts.push(p.normalize().multiplyScalar(R * (1 + bump * Math.sin(Math.PI * t))));
    }
    return pts;
  }

  drawRoute(order, colorHex) {
    this.routeGroup.clear();
    const all = [];
    const n = order.length;
    for (let i = 0; i < n; i++) {
      const segPts = this._arc(this.pos3[order[i]], this.pos3[order[(i + 1) % n]]);
      segPts.forEach(p => all.push(p));
    }
    const g = new THREE.BufferGeometry().setFromPoints(all);
    const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.95 }));
    this.routeGroup.add(line);
    this.markerPath = all;
  }

  startMarker(colorHex = 0x66f0ff) {
    if (!this.markerPath) return;
    if (!this.marker) {
      this.marker = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 16),
        new THREE.MeshBasicMaterial({ color: colorHex }));
      this.scene.add(this.marker);
    }
  }
  clearMarker() { if (this.marker) { this.scene.remove(this.marker); this.marker = null; } }

  _updateLabels() {
    const cam = this.camera;
    const placed = [];
    const items = this.labels.map(l => {
      const world = l.p.clone();
      const front = world.clone().normalize().dot(cam.position.clone().sub(world).normalize()) > 0;
      const v = world.clone().project(cam);
      return { l, front, x: (v.x * 0.5 + 0.5) * this.W, y: (-v.y * 0.5 + 0.5) * this.H, z: v.z };
    }).sort((a, b) => a.y - b.y);

    for (const it of items) {
      const { div } = it.l;
      if (!it.front || it.z > 1) { div.style.opacity = '0'; continue; }
      let y = it.y;
      for (const q of placed) if (Math.abs(q.x - it.x) < 78 && Math.abs(q.y - y) < 18) y = q.y + 18;
      placed.push({ x: it.x, y });
      div.style.transform = `translate(-50%,-50%) translate(${it.x}px,${y - 16}px)`;
      div.style.opacity = '1';
    }
  }

  start() { if (!this._raf) this._tick(); }
  stop() { if (this._raf) { cancelAnimationFrame(this._raf); this._raf = null; } }

  _tick() {
    this._raf = requestAnimationFrame(this._tick);
    this.controls.update();
    if (this.marker && this.markerPath) {
      const t = performance.now() / 1000;
      const idx = Math.floor((t * 22) % this.markerPath.length);
      this.marker.position.copy(this.markerPath[idx]);
      this.marker.scale.setScalar(1 + 0.4 * Math.sin(t * 8));
    }
    this.composer.render();
    this._updateLabels();
  }

  resize() {
    this.W = this.container.clientWidth; this.H = this.container.clientHeight;
    if (this.W === 0 || this.H === 0) return;
    this.camera.aspect = this.W / this.H; this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.W, this.H);
    this.composer.setSize(this.W, this.H);
  }
}
