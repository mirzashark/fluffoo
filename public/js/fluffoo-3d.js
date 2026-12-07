import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function createHeartShape(scale = 1) {
  const s = new THREE.Shape();
  s.moveTo(0, 0.25 * scale);
  s.bezierCurveTo(0, 0.25 * scale, -0.05 * scale, 0, -0.25 * scale, 0);
  s.bezierCurveTo(-0.55 * scale, 0, -0.55 * scale, 0.35 * scale, -0.55 * scale, 0.35 * scale);
  s.bezierCurveTo(-0.55 * scale, 0.55 * scale, -0.35 * scale, 0.77 * scale, 0, 0.95 * scale);
  s.bezierCurveTo(0.35 * scale, 0.77 * scale, 0.55 * scale, 0.55 * scale, 0.55 * scale, 0.35 * scale);
  s.bezierCurveTo(0.55 * scale, 0.35 * scale, 0.55 * scale, 0, 0.25 * scale, 0);
  s.bezierCurveTo(0.1 * scale, 0, 0, 0.25 * scale, 0, 0.25 * scale);
  return s;
}

function createStarShape(outerR = 0.42, innerR = 0.2, points = 5) {
  const shape = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / points - Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  return renderer;
}

// =========================================================================
// 1. HERO AMBIENT 3D SCENE (Floating Plush Hearts, Stars & Pastel Spheres)
// =========================================================================
function initHeroAmbientScene() {
  const canvas = document.getElementById('hero3dAmbientCanvas');
  if (!canvas) return;

  let renderer;
  try {
    renderer = createRenderer(canvas);
  } catch (err) {
    console.warn('Hero ambient WebGL unavailable:', err);
    return;
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(0, 0, 9.5);

  // Warm 3-point lighting
  scene.add(new THREE.AmbientLight(0xfff8e7, 1.25));
  const dirLight = new THREE.DirectionalLight(0xfff3d6, 1.35);
  dirLight.position.set(4, 6, 7);
  scene.add(dirLight);

  const pinkLight = new THREE.PointLight(0xff3d79, 2.2, 24);
  pinkLight.position.set(-5, -2, 5);
  scene.add(pinkLight);

  const sunLight = new THREE.PointLight(0xffd52a, 2.4, 24);
  sunLight.position.set(5, 3, 5);
  scene.add(sunLight);

  const palette = [0xff3d79, 0xffd52a, 0xff7096, 0xffb703];
  const materials = palette.map(
    color =>
      new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.58,
        metalness: 0.08,
        sheen: 0.95,
        sheenRoughness: 0.45,
        sheenColor: new THREE.Color(0xffffff)
      })
  );

  const heartGeo = new THREE.ExtrudeGeometry(createHeartShape(0.65), {
    depth: 0.18,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.06,
    bevelSegments: 4
  });
  heartGeo.center();
  heartGeo.rotateZ(Math.PI);

  const starGeo = new THREE.ExtrudeGeometry(createStarShape(0.38, 0.19, 5), {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 3
  });
  starGeo.center();

  const sphereGeo = new THREE.SphereGeometry(0.28, 24, 24);
  const icoGeo = new THREE.IcosahedronGeometry(0.3, 1);

  const geos = [heartGeo, starGeo, sphereGeo, icoGeo];
  const group = new THREE.Group();
  scene.add(group);

  const floaters = [];
  const count = 18;
  for (let i = 0; i < count; i++) {
    const geo = geos[i % geos.length];
    const mat = materials[i % materials.length];
    const mesh = new THREE.Mesh(geo, mat);

    const spreadX = ((i % 6) - 2.5) * 2.1 + (Math.random() - 0.5) * 0.8;
    const spreadY = (Math.floor(i / 6) - 1) * 1.95 + (Math.random() - 0.5) * 0.8;
    const baseZ = -1.1 - (i % 4) * 0.7;
    const scale = 0.85 + (i % 3) * 0.28;

    mesh.position.set(spreadX, spreadY, baseZ);
    mesh.scale.setScalar(scale);
    mesh.rotation.set(Math.random() * 0.6, Math.random() * Math.PI, Math.random() * 0.4);

    group.add(mesh);
    floaters.push({
      mesh,
      baseX: spreadX,
      baseY: spreadY,
      baseZ,
      speed: 0.95 + (i % 4) * 0.24,
      phase: i * 0.85,
      rotSpeedX: 0.28 + (i % 3) * 0.12,
      rotSpeedY: 0.36 + (i % 4) * 0.11
    });
  }

  let pointerX = 0;
  let pointerY = 0;
  const heroContainer = canvas.parentElement;
  if (heroContainer && window.matchMedia('(pointer: fine)').matches) {
    heroContainer.addEventListener('pointermove', e => {
      const rect = heroContainer.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointerX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      pointerY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    });
    heroContainer.addEventListener('pointerleave', () => {
      pointerX = 0;
      pointerY = 0;
    });
  }

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  let isVisible = true;
  let rafId = null;
  const clock = new THREE.Clock();

  function renderFrame() {
    const t = clock.getElapsedTime();
    for (const f of floaters) {
      f.mesh.position.y = f.baseY + Math.sin(t * f.speed + f.phase) * 0.28;
      f.mesh.position.x = f.baseX + Math.cos(t * (f.speed * 0.7) + f.phase) * 0.16;
      f.mesh.rotation.x += 0.004 * f.rotSpeedX;
      f.mesh.rotation.y += 0.006 * f.rotSpeedY;
    }
    group.rotation.y += (pointerX * 0.14 - group.rotation.y) * 0.05;
    group.rotation.x += (-pointerY * 0.1 - group.rotation.x) * 0.05;
    renderer.render(scene, camera);
  }

  function loop() {
    if (!isVisible || document.hidden) {
      rafId = null;
      return;
    }
    renderFrame();
    rafId = requestAnimationFrame(loop);
  }

  function startLoop() {
    if (prefersReducedMotion()) {
      renderer.render(scene, camera);
      return;
    }
    if (!rafId && isVisible && !document.hidden) {
      clock.getDelta();
      rafId = requestAnimationFrame(loop);
    }
  }

  const io = new IntersectionObserver(
    entries => {
      isVisible = entries[0]?.isIntersecting ?? true;
      if (isVisible) startLoop();
      else if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    },
    { threshold: 0.02 }
  );
  io.observe(canvas);

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && isVisible) startLoop();
  });

  startLoop();
}

// =========================================================================
// 2. INTERACTIVE 3D FLUFFOO BEAR (Drag 360° + Click-to-Squish)
// =========================================================================
function createFluffooBearGroup() {
  const bear = new THREE.Group();

  const plushMat = new THREE.MeshPhysicalMaterial({
    color: 0xd99b66,
    roughness: 0.88,
    metalness: 0.02,
    sheen: 1.0,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0xfff7d9)
  });

  const creamMat = new THREE.MeshPhysicalMaterial({
    color: 0xfff3d1,
    roughness: 0.86,
    metalness: 0.02,
    sheen: 1.0,
    sheenRoughness: 0.6,
    sheenColor: new THREE.Color(0xffffff)
  });

  const cocoaMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b2418,
    roughness: 0.16,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1
  });

  const heartMat = new THREE.MeshPhysicalMaterial({
    color: 0xff3d79,
    roughness: 0.55,
    metalness: 0.04,
    sheen: 0.9,
    sheenColor: new THREE.Color(0xffe0e9)
  });

  // Body
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.88, 32, 32), plushMat);
  body.scale.set(1.0, 1.12, 0.92);
  body.position.set(0, -0.32, 0);
  bear.add(body);

  // Belly patch
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.62, 28, 28), creamMat);
  belly.scale.set(0.95, 1.05, 0.45);
  belly.position.set(0, -0.35, 0.56);
  bear.add(belly);

  // Pink chest heart
  const chestHeartGeo = new THREE.ExtrudeGeometry(createHeartShape(0.32), {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 3
  });
  chestHeartGeo.center();
  chestHeartGeo.rotateZ(Math.PI);
  const chestHeart = new THREE.Mesh(chestHeartGeo, heartMat);
  chestHeart.position.set(0, -0.15, 0.84);
  bear.add(chestHeart);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.76, 32, 32), plushMat);
  head.scale.set(1.06, 0.98, 0.98);
  head.position.set(0, 0.85, 0.04);
  bear.add(head);

  // Ears & Inner Ears
  const earGeo = new THREE.SphereGeometry(0.28, 24, 24);
  const innerEarGeo = new THREE.SphereGeometry(0.17, 20, 20);
  [-1, 1].forEach(side => {
    const ear = new THREE.Mesh(earGeo, plushMat);
    ear.scale.set(1, 1, 0.65);
    ear.position.set(side * 0.62, 1.44, -0.02);
    bear.add(ear);

    const innerEar = new THREE.Mesh(innerEarGeo, creamMat);
    innerEar.scale.set(1, 1, 0.5);
    innerEar.position.set(side * 0.62, 1.43, 0.1);
    bear.add(innerEar);
  });

  // Snout
  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 24), creamMat);
  snout.scale.set(1.18, 0.88, 0.85);
  snout.position.set(0, 0.72, 0.68);
  bear.add(snout);

  // Nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 20), cocoaMat);
  nose.scale.set(1.3, 0.9, 0.8);
  nose.position.set(0, 0.81, 0.92);
  bear.add(nose);

  // Glossy Eyes
  const eyeGeo = new THREE.SphereGeometry(0.085, 20, 20);
  [-1, 1].forEach(side => {
    const eye = new THREE.Mesh(eyeGeo, cocoaMat);
    eye.position.set(side * 0.28, 0.97, 0.69);
    bear.add(eye);
  });

  // Arms
  const armGeo = new THREE.CapsuleGeometry(0.24, 0.45, 12, 20);
  [-1, 1].forEach(side => {
    const arm = new THREE.Mesh(armGeo, plushMat);
    arm.position.set(side * 0.92, -0.05, 0.14);
    arm.rotation.z = side * 0.55;
    arm.rotation.x = -0.25;
    bear.add(arm);
  });

  // Legs + Cream Paw Pads
  const legGeo = new THREE.CapsuleGeometry(0.28, 0.36, 12, 20);
  const padGeo = new THREE.SphereGeometry(0.2, 20, 20);
  [-1, 1].forEach(side => {
    const leg = new THREE.Mesh(legGeo, plushMat);
    leg.position.set(side * 0.52, -1.16, 0.34);
    leg.rotation.x = Math.PI / 2.3;
    leg.rotation.z = side * -0.15;
    bear.add(leg);

    const pad = new THREE.Mesh(padGeo, creamMat);
    pad.scale.set(0.9, 1.0, 0.45);
    pad.position.set(side * 0.55, -1.24, 0.68);
    bear.add(pad);
  });

  return bear;
}

function initHeroInteractiveBear() {
  const canvas = document.getElementById('hero3dBearCanvas');
  const toggleBtn = document.getElementById('toggleHero3dBtn');
  const imgEl = document.getElementById('heroSlide1Img');
  if (!canvas || !toggleBtn || !imgEl) return;

  let initialized = false;
  let is3dActive = false;
  let renderer;
  let scene;
  let camera;
  let bear;
  let rafId = null;
  let isVisible = true;

  // Rotation & Squish state
  let targetRotY = -0.25;
  let targetRotX = 0.08;
  let velY = 0;
  let velX = 0;
  let isDragging = false;
  let dragMoved = false;
  let lastPointerX = 0;
  let lastPointerY = 0;
  let squishSpring = 0;
  let squishVel = 0;
  const clock = new THREE.Clock();

  function setupScene() {
    if (initialized) return true;
    try {
      renderer = createRenderer(canvas);
    } catch (err) {
      console.warn('Interactive 3D bear WebGL unavailable:', err);
      return false;
    }

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    camera.position.set(0, 0.1, 5.2);

    scene.add(new THREE.AmbientLight(0xfff8e7, 1.3));
    const keyLight = new THREE.DirectionalLight(0xfff5e0, 1.5);
    keyLight.position.set(4, 6, 6);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(0xffd52a, 2.2, 18);
    rimLight.position.set(-4, 2, -2);
    scene.add(rimLight);

    const fillLight = new THREE.PointLight(0xffe0e9, 1.4, 18);
    fillLight.position.set(-3, -2, 4);
    scene.add(fillLight);

    bear = createFluffooBearGroup();
    bear.rotation.y = targetRotY;
    bear.rotation.x = targetRotX;
    scene.add(bear);

    const resize = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    // Drag-to-rotate 360° & click-to-squish
    canvas.addEventListener('pointerdown', e => {
      isDragging = true;
      dragMoved = false;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      velX = 0;
      velY = 0;
      canvas.setPointerCapture(e.pointerId);
    });

    canvas.addEventListener('pointermove', e => {
      if (!isDragging) return;
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) dragMoved = true;
      velY = dx * 0.012;
      velX = dy * 0.008;
      targetRotY += velY;
      targetRotX = Math.max(-0.55, Math.min(0.55, targetRotX + velX));
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      if (prefersReducedMotion()) {
        bear.rotation.y = targetRotY;
        bear.rotation.x = targetRotX;
        renderer.render(scene, camera);
      }
    });

    const endDrag = e => {
      if (!isDragging) return;
      isDragging = false;
      if (!dragMoved) {
        // Elastic squish-bounce on click/tap
        squishVel = -0.32;
        if (prefersReducedMotion()) {
          renderer.render(scene, camera);
        }
      }
      if (e.pointerId !== undefined && canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);

    const io = new IntersectionObserver(
      entries => {
        isVisible = entries[0]?.isIntersecting ?? true;
        if (isVisible && is3dActive) startLoop();
        else if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      },
      { threshold: 0.05 }
    );
    io.observe(canvas);

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && isVisible && is3dActive) startLoop();
    });

    initialized = true;
    return true;
  }

  function renderFrame() {
    const t = clock.getElapsedTime();
    if (!isDragging) {
      targetRotY += velY + 0.005;
      targetRotX = Math.max(-0.55, Math.min(0.55, targetRotX + velX));
      velY *= 0.94;
      velX *= 0.94;
    }

    // Elastic spring for squish bounce
    const stiffness = 0.18;
    const damping = 0.82;
    squishVel += -squishSpring * stiffness;
    squishVel *= damping;
    squishSpring += squishVel;

    const breath = 1 + Math.sin(t * 2.2) * 0.015;
    const scaleY = breath + squishSpring;
    const scaleXZ = breath - squishSpring * 0.65;

    bear.scale.set(scaleXZ, scaleY, scaleXZ);
    bear.position.y = Math.sin(t * 2.2) * 0.04;
    bear.rotation.y += (targetRotY - bear.rotation.y) * 0.18;
    bear.rotation.x += (targetRotX - bear.rotation.x) * 0.18;

    renderer.render(scene, camera);
  }

  function loop() {
    if (!is3dActive || !isVisible || document.hidden) {
      rafId = null;
      return;
    }
    renderFrame();
    rafId = requestAnimationFrame(loop);
  }

  function startLoop() {
    if (!initialized) return;
    if (prefersReducedMotion()) {
      renderer.render(scene, camera);
      return;
    }
    if (!rafId && is3dActive && isVisible && !document.hidden) {
      clock.getDelta();
      rafId = requestAnimationFrame(loop);
    }
  }

  toggleBtn.addEventListener('click', () => {
    if (!is3dActive) {
      if (!setupScene()) return;
      is3dActive = true;
      imgEl.classList.add('hidden');
      canvas.classList.remove('hidden');
      toggleBtn.innerHTML =
        '<span class="material-symbols-outlined text-sm text-pink-accent">photo_camera</span> Photo View';
      startLoop();
    } else {
      is3dActive = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      canvas.classList.add('hidden');
      imgEl.classList.remove('hidden');
      toggleBtn.innerHTML =
        '<span class="material-symbols-outlined text-sm text-pink-accent">3d_rotation</span> 3D View';
    }
  });
}

// =========================================================================
// 3. SUBTLE DESKTOP-ONLY 3D PERSPECTIVE CARD TILT
// =========================================================================
function initCardPerspectiveTilt() {
  if (
    typeof window === 'undefined' ||
    !window.matchMedia ||
    !window.matchMedia('(pointer: fine)').matches ||
    prefersReducedMotion()
  ) {
    return;
  }

  let activeCard = null;

  document.addEventListener('pointermove', e => {
    const card = e.target.closest('.product-card, .stagger-child');
    if (activeCard && activeCard !== card) {
      activeCard.style.transform = '';
      activeCard = null;
    }
    if (!card) return;
    activeCard = card;

    const rect = card.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    const rotateY = (x * 6).toFixed(2);
    const rotateX = (-y * 6).toFixed(2);
    card.style.transform = `perspective(900px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-4px)`;
  });

  document.addEventListener('pointerout', e => {
    if (!activeCard) return;
    if (!e.relatedTarget || !activeCard.contains(e.relatedTarget)) {
      activeCard.style.transform = '';
      activeCard = null;
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initHeroAmbientScene();
  initHeroInteractiveBear();
  initCardPerspectiveTilt();
});
