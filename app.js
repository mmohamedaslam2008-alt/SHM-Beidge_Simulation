(function () {
  'use strict';

  /* ================= CONSTANTS ================= */
  const BG = 0xf4f7fa;
  const F0 = 20.0;
  const RIVER_HALF = 24;                 // river channel half-width (piers at +/-24 stand on the riverbed toe)
  const BRIDGE_HALF = 32;                // deck spans z = -32 .. +32
  const SPAN = 700;                      // world size of terrain
  const DECK_W = 14, DECK_T = 0.85;
  const ROAD_W = 11.2;
  const DECK_TOP = 4.0;                  // lifted deck: ~8 units of clearance above the water
  const DECK_UNDER = DECK_TOP - DECK_T;
  const GIRDER_H = 0.55;
  const CAP_H = 0.6, CAP_BOTTOM = DECK_UNDER - CAP_H;
  const BED_Y = -10, WATER_Y = -4, PIER_BASE = -13;
  const PIER_Z = [-24, -16, -8, 0, 8, 16, 24];
  const SENSOR_Z = [-24, -20, -16, -12, -8, -4, 0, 4, 8, 12, 16, 20, 24];

  // Approach roads: cosine-eased ramps that meet the deck end flush (zero slope at both ends)
  const WALL_U = 28;                     // structured bank quay wall
  const BANK_EDGE = 30;                  // abutment starts here on both banks
  const RAMP_L = 40, RAMP_N = 40, RAMP_END = BRIDGE_HALF + RAMP_L;
  const ROAD_DECK_Y = DECK_TOP + 0.12;   // top of asphalt on the bridge
  const ROAD_BASE_Y = 0.04;              // top of asphalt on level ground
  const rampY = d => ROAD_BASE_Y + (ROAD_DECK_Y - ROAD_BASE_Y) * 0.5 * (1 + Math.cos(Math.PI * Math.min(1, d / RAMP_L)));
  const TILE = 8;                        // world length of one road-marking cycle (bridge + approaches share it)

  /* ================= SCENE ================= */
  const container = document.getElementById('scene');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG);
  scene.fog = new THREE.Fog(BG, 105, 330);

  const INIT_CAM = new THREE.Vector3(58, 19, 54);
  const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.5, 700);
  camera.position.copy(INIT_CAM);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  /* ================= CAMERA CONTROLS ================= */
  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.minDistance = 6;
  controls.maxDistance = 165;
  controls.maxPolarAngle = Math.PI / 2 - 0.02;
  controls.screenSpacePanning = false;
  controls.addEventListener('change', () => {
    controls.target.y = Math.min(Math.max(controls.target.y, -2), 25);
    controls.target.x = Math.max(-130, Math.min(130, controls.target.x));
    controls.target.z = Math.max(-130, Math.min(130, controls.target.z));
    if (camera.position.y < 1.2) camera.position.y = 1.2;
  });
  controls.update();

  function zoomBy(factor) {
    const offset = camera.position.clone().sub(controls.target);
    const newLen = THREE.MathUtils.clamp(offset.length() * factor, controls.minDistance, controls.maxDistance);
    offset.setLength(newLen);
    camera.position.copy(controls.target).add(offset);
    controls.update();
  }
  const zoomInBtn = document.getElementById('zoomIn');
  const zoomOutBtn = document.getElementById('zoomOut');
  const zoomResetBtn = document.getElementById('zoomReset');
  if (zoomInBtn) zoomInBtn.addEventListener('click', () => zoomBy(0.8));
  if (zoomOutBtn) zoomOutBtn.addEventListener('click', () => zoomBy(1.25));
  if (zoomResetBtn) {
    zoomResetBtn.addEventListener('click', () => {
      controls.target.set(0, 0, 0);
      camera.position.copy(INIT_CAM);
      controls.update();
    });
  }

  /* ================= LIGHTING & AMBIENCE ================= */
  scene.add(new THREE.HemisphereLight(0xf8fbff, 0xd8cdb4, 0.82));
  const sun = new THREE.DirectionalLight(0xfffdf8, 0.92);
  sun.position.set(65, 95, 45);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -130, right: 130, top: 130, bottom: -130, near: 10, far: 280 });
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  /* ================= MATERIALS ================= */
  const M = {
    beige:  new THREE.MeshStandardMaterial({ color: 0xd9cdb2, roughness: 0.9 }),
    sand:   new THREE.MeshStandardMaterial({ color: 0xe8dfca, roughness: 0.95 }),
    grey:   new THREE.MeshStandardMaterial({ color: 0xcfd2d6, roughness: 0.9 }),
    dgrey:  new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.95 }),
    black:  new THREE.MeshStandardMaterial({ color: 0x1f2226, roughness: 0.85 }),
    asphalt:new THREE.MeshStandardMaterial({ color: 0x23272e, roughness: 0.9 }),
    railB:  new THREE.MeshStandardMaterial({ color: 0x1f2226, roughness: 0.85, side: THREE.DoubleSide }),
    pcb:    new THREE.MeshStandardMaterial({ color: 0x165b49, roughness: 0.65 }),
    ground: new THREE.MeshStandardMaterial({ color: 0xe9e4d6, roughness: 1, side: THREE.DoubleSide }),
    groundS:new THREE.MeshStandardMaterial({ color: 0xe9e4d6, roughness: 1 }),
    bed:    new THREE.MeshStandardMaterial({ color: 0xb8b09c, roughness: 1 }),
    bark:   new THREE.MeshStandardMaterial({ color: 0x4a3b32, roughness: 0.9 }),
    leaves: new THREE.MeshStandardMaterial({ color: 0x2e6f40, roughness: 0.8, flatShading: true }),
    rock:   new THREE.MeshStandardMaterial({ color: 0x71797e, roughness: 0.9, flatShading: true })
  };

  function box(w, h, d, mat, x, y, z, shadow = true) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = shadow;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  }

  /* Extrude a 2D (u,y) profile along X. u maps to world Z (side = +1 / -1), so one profile builds either bank. */
  function sideExtrude(pts, side, depth, mat, cast) {
    const shape = new THREE.Shape();
    pts.forEach((p, i) => (i ? shape.lineTo(p[0], p[1]) : shape.moveTo(p[0], p[1])));
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
    g.translate(0, 0, -depth / 2);
    g.rotateY(side > 0 ? -Math.PI / 2 : Math.PI / 2);
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    m.castShadow = !!cast;
    scene.add(m);
    return m;
  }

  /* ================= ROAD TEXTURE (world-scaled, one cycle = TILE units) ================= */
  function createRoadTexture() {
    const W = 256, H = 512, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const px = W / ROAD_W, py = H / TILE;                 // pixels per world unit
    ctx.fillStyle = '#23272e';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0.45 * px, 0, 0.22 * px, H);                       // left edge line
    ctx.fillRect(W - 0.67 * px, 0, 0.22 * px, H);                   // right edge line
    ctx.fillRect(W / 2 - 0.11 * px, 2.5 * py, 0.22 * px, 3 * py);   // centre dash (3 on / 5 off)
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return tex;
  }
  const roadMat = new THREE.MeshStandardMaterial({
    map: createRoadTexture(), roughness: 0.85, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
  });

  /* Road ribbon along Z. nodes: {z, y, v}; v is distance/TILE so markings stay phase-locked everywhere. */
  function buildRoadStrip(nodes) {
    const pos = [], uv = [], idx = [], hw = ROAD_W / 2;
    nodes.forEach((n, i) => {
      pos.push(-hw, n.y, n.z, hw, n.y, n.z);
      uv.push(0, n.v, 1, n.v);
      if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, roadMat);
    m.receiveShadow = true;
    scene.add(m);
    return m;
  }

  /* Rectangular beam swept along a path (top + two side faces) used for approach guard rails. */
  function buildBeam(nodes, xc, w, h, mat) {
    const pos = [], x0 = xc - w / 2, x1 = xc + w / 2;
    const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < nodes.length - 1; i++) {
      const A = nodes[i], B = nodes[i + 1];
      quad([x0, A.y + h, A.z], [x1, A.y + h, A.z], [x1, B.y + h, B.z], [x0, B.y + h, B.z]);
      quad([x0, A.y, A.z], [x0, A.y + h, A.z], [x0, B.y + h, B.z], [x0, B.y, B.z]);
      quad([x1, A.y, A.z], [x1, B.y, B.z], [x1, B.y + h, B.z], [x1, A.y + h, A.z]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.castShadow = true; m.receiveShadow = true;
    scene.add(m);
  }

  /* ================= SEEDED RANDOM ================= */
  let seed = 20240611;
  const rnd = () => {
    seed |= 0;
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  /* ================= TERRAIN ================= */
  // Riverbed (between toe lines of both banks)
  box(RIVER_HALF * 2, 6, SPAN, M.bed, 0, BED_Y - 3, 0, false).geometry.dispose();
  scene.children.pop();                                               // (replaced below with correct orientation)
  box(SPAN, 6, RIVER_HALF * 2, M.bed, 0, BED_Y - 3, 0, false);

  // Structured bank (-Z): straight quay wall, level top, clean coping line
  sideExtrude([[RIVER_HALF, -12], [SPAN / 2, -12], [SPAN / 2, 0], [WALL_U, 0], [WALL_U, BED_Y], [RIVER_HALF, BED_Y]],
    -1, SPAN, M.groundS, false);
  box(SPAN, 0.25, 0.7, M.grey, 0, 0.125, -(WALL_U + 0.35), false);

  // Natural bank (+Z): single heightfield mesh with varied contours (calm and fixed near the bridge)
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const natWin = x => smooth(8, 24, Math.abs(x));
  const natToe = x => RIVER_HALF + natWin(x) * (2 + 2 * Math.sin(x * 0.041 + 0.7));
  const natRun = x => 6 + natWin(x) * 1.2 * Math.sin(x * 0.083 + 2.1);
  const natEdge = x => natToe(x) + natRun(x);
  const natY = (x, u) => {
    const toe = natToe(x), t = Math.min(1, Math.max(0, (u - toe) / natRun(x)));
    return BED_Y * (0.5 + 0.5 * Math.cos(Math.PI * t));
  };
  (function buildNaturalBank() {
    const xs = [], us = [];
    for (let x = -SPAN / 2; x <= SPAN / 2; x += 5) xs.push(x);
    for (let u = RIVER_HALF; u <= 38; u += 0.5) us.push(u);
    us.push(44, 80, SPAN / 2);
    const C = xs.length, pos = new Float32Array(C * us.length * 3), idx = [];
    us.forEach((u, j) => xs.forEach((x, i) => pos.set([x, natY(x, u), u], (j * C + i) * 3)));
    for (let j = 0; j < us.length - 1; j++) {
      for (let i = 0; i < C - 1; i++) {
        const a = j * C + i, b = a + 1, c = a + C, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, M.ground);
    m.receiveShadow = true;
    scene.add(m);
  })();

  // Flowing blue water (wide enough to tuck under both banks)
  const wc = document.createElement('canvas');
  wc.width = wc.height = 256;
  const wx = wc.getContext('2d');
  const grad = wx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#3a8bc7');
  grad.addColorStop(0.5, '#2b7ab5');
  grad.addColorStop(1, '#3a8bc7');
  wx.fillStyle = grad;
  wx.fillRect(0, 0, 256, 256);
  wx.strokeStyle = 'rgba(255,255,255,0.35)';
  wx.lineWidth = 2.5;
  for (let i = 0; i < 55; i++) {
    const y = (i * 47) % 256, x = (i * 91) % 256;
    wx.beginPath();
    wx.moveTo(x, y);
    wx.lineTo(x + 50 + (i % 7) * 12, y);
    wx.stroke();
  }
  const waterTex = new THREE.CanvasTexture(wc);
  waterTex.wrapS = waterTex.wrapT = THREE.RepeatWrapping;
  waterTex.repeat.set(40, 4);
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(SPAN, (RIVER_HALF + 8) * 2),
    new THREE.MeshStandardMaterial({ map: waterTex, color: 0x4194d1, transparent: true, opacity: 0.9, roughness: 0.15 })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = WATER_Y;
  water.receiveShadow = true;
  scene.add(water);

  /* ================= APPROACH ROADS, ABUTMENTS & GUARD RAILS ================= */
  [1, -1].forEach(s => {
    // Solid embankment: abutment block under the deck end, then eased ramp down to ground level
    const emb = [[BANK_EDGE, -3], [BANK_EDGE, DECK_UNDER - 0.02], [BRIDGE_HALF, DECK_UNDER - 0.02], [BRIDGE_HALF, rampY(0) - 0.01]];
    for (let i = 1; i <= RAMP_N; i++) { const d = i * RAMP_L / RAMP_N; emb.push([BRIDGE_HALF + d, rampY(d) - 0.01]); }
    emb.push([RAMP_END, -3]);
    sideExtrude(emb, s, DECK_W, M.sand, true);

    // Asphalt strip with phase-locked markings (v continues exactly from the bridge deck end)
    const nodes = [], rail = [];
    let arc = 0, prevU = BRIDGE_HALF, prevY = rampY(0);
    for (let i = 0; i <= RAMP_N; i++) {
      const d = i * RAMP_L / RAMP_N, y = rampY(d);
      arc += Math.hypot(d + BRIDGE_HALF - prevU, y - prevY);
      prevU = d + BRIDGE_HALF; prevY = y;
      nodes.push({ z: s * (BRIDGE_HALF + d), y, v: s * (BRIDGE_HALF + arc) / TILE });
      rail.push({ z: s * (BRIDGE_HALF + d), y: y - 0.145 });
    }
    arc += SPAN / 2 - RAMP_END;
    nodes.push({ z: s * SPAN / 2, y: ROAD_BASE_Y, v: s * (BRIDGE_HALF + arc) / TILE });
    buildRoadStrip(nodes);

    // Guard rails continue the bridge rails (same x, height, and top line at the deck end)
    buildBeam(rail, -DECK_W / 2 + 0.2, 0.35, 0.75, M.railB);
    buildBeam(rail,  DECK_W / 2 - 0.2, 0.35, 0.75, M.railB);
  });

  /* ================= BRIDGE DECK (BENDING MESHES) ================= */
  const bendMeshes = [];
  function bendGeo(g, x, y, mat, shadow) {
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, y, 0);
    m.castShadow = shadow;
    m.receiveShadow = true;
    scene.add(m);
    bendMeshes.push({ mesh: m, base: Float32Array.from(g.attributes.position.array) });
  }
  const bendBox = (w, h, y, x, mat) =>
    bendGeo(new THREE.BoxGeometry(w, h, BRIDGE_HALF * 2, 1, 1, 64), x, y, mat, true);

  bendBox(DECK_W, DECK_T, DECK_TOP - DECK_T / 2, 0, M.beige);                 // deck slab
  bendBox(ROAD_W, 0.12, DECK_TOP + 0.06, 0, M.asphalt);                       // asphalt body (top = ROAD_DECK_Y)
  bendBox(0.35, 0.75, DECK_TOP + 0.35, -DECK_W / 2 + 0.2, M.black);           // left rail
  bendBox(0.35, 0.75, DECK_TOP + 0.35,  DECK_W / 2 - 0.2, M.black);           // right rail
  bendBox(0.9, GIRDER_H + 0.05, DECK_UNDER - GIRDER_H / 2 + 0.025, -4.2, M.grey);  // girders above the pier columns
  bendBox(0.9, GIRDER_H + 0.05, DECK_UNDER - GIRDER_H / 2 + 0.025,  4.2, M.grey);

  // Marked road surface laid on the asphalt body; v = z / TILE matches the approach strips
  (function () {
    const g = new THREE.PlaneGeometry(ROAD_W, BRIDGE_HALF * 2, 1, 64);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / ROAD_W + 0.5, p.getZ(i) / TILE);
    bendGeo(g, 0, ROAD_DECK_Y, roadMat, false);
  })();

  const modeShape = z => Math.sin(Math.PI * (z + BRIDGE_HALF) / (BRIDGE_HALF * 2));

  /* ================= PIERS (grounded in riverbed, tops embedded in caps) ================= */
  const EMBED = 0.2;
  const piers = [], caps = [];
  PIER_Z.forEach(z => {
    box(13.5, 1, 2.8, M.grey, 0, BED_Y + 0.5, z);                  // footing on the riverbed
    [-4.2, 4.2].forEach(x => {
      const g = new THREE.CylinderGeometry(0.8, 0.95, 1, 24);
      g.translate(0, 0.5, 0);
      const col = new THREE.Mesh(g, M.grey);
      col.position.set(x, PIER_BASE, z);
      col.castShadow = col.receiveShadow = true;
      col.scale.y = CAP_BOTTOM - PIER_BASE + EMBED;
      scene.add(col);
      piers.push({ col, z });
    });
    const capH = CAP_H + 0.05;                                     // top embeds 0.05 into the deck underside
    const cap = box(12.2, capH, 1.6, M.sand, 0, CAP_BOTTOM + capH / 2, z);
    caps.push({ cap, z, capH });
  });

  /* ================= DISTRIBUTED SENSOR NODES (bracket reaches into the deck) ================= */
  const sensors = [];
  SENSOR_Z.forEach((z, i) => {
    const g = new THREE.Group();
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.64, 0.24), M.black);
    bracket.position.y = 0.39;                                     // spans plate top -> 0.03 inside deck underside
    const plate = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.06, 0.72), M.dgrey);
    plate.position.y = 0.04;
    const esp = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.54), M.pcb);
    esp.position.set(-0.04, -0.02, 0);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.32), M.grey);
    shield.position.set(-0.22, -0.075, 0);
    const mpu = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.28), M.beige);
    mpu.position.set(0.28, -0.08, -0.04);
    const ledMat = new THREE.MeshStandardMaterial({ color: 0x2e8b57, emissive: 0x2e8b57, emissiveIntensity: 1 });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 12), ledMat);
    led.position.set(0.36, -0.08, 0.18);
    [bracket, plate, esp, shield, mpu, led].forEach(p => { p.castShadow = true; g.add(p); });
    g.position.set(0, CAP_BOTTOM - 0.08, z);
    scene.add(g);
    sensors.push({ g, z, ledMat, phase: i * 0.65 });
  });

  /* ================= NATURAL BANK: instanced rocks & trees (3 draw calls) ================= */
  (function buildNature() {
    const dummy = new THREE.Object3D();
    const ROCKS = 70, TREES = 70;
    const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), M.rock, ROCKS);
    for (let i = 0; i < ROCKS; i++) {
      const x = (rnd() - 0.5) * 360;
      if (Math.abs(x) < 10) { dummy.scale.setScalar(0.0001); dummy.updateMatrix(); rocks.setMatrixAt(i, dummy.matrix); continue; }
      const u = natToe(x) + rnd() * (natRun(x) + 6);                // on the slope or just inland of the edge
      const sc = 0.5 + rnd() * 1.1;
      dummy.position.set(x, natY(x, u) + sc * 0.25, u);
      dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      dummy.scale.set(sc * (1 + rnd() * 0.5), sc * 0.7, sc);
      dummy.updateMatrix();
      rocks.setMatrixAt(i, dummy.matrix);
    }
    rocks.castShadow = rocks.receiveShadow = true;
    rocks.frustumCulled = false;
    scene.add(rocks);

    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 0.35, 1, 6).translate(0, 0.5, 0), M.bark, TREES);
    const crowns = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0), M.leaves, TREES * 2);
    for (let i = 0, placed = 0, tries = 0; placed < TREES && tries < 600; tries++) {
      const x = (rnd() - 0.5) * 340;
      if (Math.abs(x) < 12) continue;
      const e = natEdge(x), u = e + 1.5 + rnd() * Math.max(1, Math.min(8, 42 - e - 1.5));
      const th = 2.4 + rnd() * 1.8, r = 1.2 + rnd() * 0.7;
      dummy.rotation.set(0, 0, 0);
      dummy.position.set(x, 0, u); dummy.scale.set(1, th, 1); dummy.updateMatrix(); trunks.setMatrixAt(placed, dummy.matrix);
      dummy.position.set(x, th * 0.6, u); dummy.scale.set(r, th * 0.8, r); dummy.updateMatrix(); crowns.setMatrixAt(placed * 2, dummy.matrix);
      dummy.position.set(x, th * 1.15, u); dummy.scale.set(r * 0.7, th * 0.6, r * 0.7); dummy.updateMatrix(); crowns.setMatrixAt(placed * 2 + 1, dummy.matrix);
      placed++; i = placed;
    }
    [trunks, crowns].forEach(m => { m.castShadow = true; m.frustumCulled = false; scene.add(m); });
  })();

  /* ================= BUILDINGS WITH HORIZONTAL & VERTICAL LINES ================= */
  function createBuildingMaterial(baseHex) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#' + baseHex.toString(16).padStart(6, '0');
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = baseHex === 0x3a3e43 ? 'rgba(255,255,255,0.22)' : 'rgba(25,30,38,0.16)';
    ctx.lineWidth = 2;
    for (let y = 0; y <= 128; y += 16) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(128, y); ctx.stroke(); }
    for (let x = 0; x <= 128; x += 16) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 128); ctx.stroke(); }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 4);
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.88 });
  }

  const palette = [0xd9cdb2, 0xe8dfca, 0xcfd2d6, 0xb9bec4, 0xe2e4e7, 0xc9bfa6, 0x3a3e43];
  const lots = [];
  const bMats = palette.map(c => createBuildingMaterial(c));

  for (let s = -1; s <= 1; s += 2) {
    for (let n = 0; n < 420; n++) {
      const w = 6 + rnd() * 12, d = 6 + rnd() * 12;
      const x = (rnd() - 0.5) * 340, z = s * (RIVER_HALF + 22 + rnd() * 140);   // clear of the bank contours and trees
      if (Math.abs(x) < w / 2 + ROAD_W * 0.75) continue;                         // keep the road corridor clear
      if (lots.some(l => Math.abs(l.x - x) < (l.w + w) / 2 + 3 && Math.abs(l.z - z) < (l.d + d) / 2 + 3)) continue;
      const dist = Math.hypot(x, z);
      const h = 5 + Math.pow(rnd(), 2.2) * 48 * Math.max(0.25, 1 - dist / 220);
      lots.push({ x, z, w, d });
      box(w, h, d, bMats[Math.floor(rnd() * bMats.length)], x, h / 2, z);
      if (rnd() < 0.5) box(w * 0.55, 1.4, d * 0.55, M.black, x, h + 0.7, z);
    }
  }

  /* ================= UI & TELEMETRY (unchanged math) ================= */
  const ui = {
    f: document.getElementById('tFreq'),
    s: document.getElementById('tShift'),
    k: document.getElementById('tStiff'),
    h: document.getElementById('tSHI'),
    tag: document.getElementById('statusTag'),
    alert: document.getElementById('alert')
  };
  let targetF = F0, f = F0, phase = 0;

  let lastRemoteSyncAt = 0;
  function pushBridgeTelemetry(payload) {
    const now = performance.now();
    if (now - lastRemoteSyncAt < 500) return;
    lastRemoteSyncAt = now;
    if (typeof window.sendBridgeData === 'function') {
      window.sendBridgeData(payload);
    } else if (typeof sendBridgeData === 'function') {
      sendBridgeData(payload);
    }
  }

  const presetsEl = document.getElementById('presets');
  if (presetsEl) {
    presetsEl.addEventListener('click', e => {
      const btn = e.target.closest('button');
      if (!btn) return;
      targetF = parseFloat(btn.dataset.f);
      document.querySelectorAll('#presets button').forEach(b => b.classList.toggle('active', b === btn));
    });
  }

  function statusFor(shi) {
    if (shi >= 95) return { t: 'HEALTHY', c: 0x2e8b57, css: '#2e8b57' };
    if (shi >= 80) return { t: 'MINOR SHIFT', c: 0xd9961a, css: '#d9961a' };
    if (shi >= 65) return { t: 'MODERATE DAMAGE', c: 0xe0702b, css: '#e0702b' };
    return { t: 'CRITICAL ALERT', c: 0xd62d2d, css: '#d62d2d' };
  }

  function updateTelemetry() {
    const shift = ((f - F0) / F0) * 100;
    const stiff = Math.pow(f / F0, 2);
    const shi = stiff * 100;
    const st = statusFor(shi);
    if (ui.f) ui.f.textContent = f.toFixed(1) + ' Hz';
    if (ui.s) ui.s.textContent = shift.toFixed(1) + ' %';
    if (ui.k) ui.k.textContent = stiff.toFixed(3);
    if (ui.h) ui.h.textContent = shi.toFixed(1) + ' %';
    if (ui.tag) { ui.tag.textContent = st.t; ui.tag.style.color = st.css; }
    if (ui.alert) ui.alert.classList.toggle('on', shi < 65);
    pushBridgeTelemetry({
      freq: Number(f.toFixed(2)),
      shift: Number(shift.toFixed(2)),
      stiffness: Number(stiff.toFixed(3)),
      shi: Number(shi.toFixed(2)),
      status: st.t
    });
    return st;
  }

  /* ================= ANIMATION LOOP ================= */
  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;

    f += (targetF - f) * Math.min(1, dt * 3);
    if (Math.abs(targetF - f) < 0.005) f = targetF;
    const st = updateTelemetry();

    phase += dt * Math.PI * 2 * 2.4 * (f / F0);
    const amp = 0.06 * (1 + (F0 - f) * 0.35);
    const osc = Math.sin(phase);
    const disp = z => amp * osc * modeShape(z);       // zero at z = +/-32, so the deck meets the approaches without a step

    bendMeshes.forEach(({ mesh, base }) => {
      const p = mesh.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) p.setY(i, base[i * 3 + 1] + disp(base[i * 3 + 2]));
      p.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
    });

    caps.forEach(c => { c.cap.position.y = CAP_BOTTOM + c.capH / 2 + disp(c.z); });
    piers.forEach(p => { p.col.scale.y = CAP_BOTTOM + disp(p.z) - PIER_BASE + EMBED; });
    sensors.forEach(s => {
      s.g.position.y = CAP_BOTTOM - 0.08 + disp(s.z);
      s.ledMat.color.setHex(st.c);
      s.ledMat.emissive.setHex(st.c);
      s.ledMat.emissiveIntensity = 0.6 + 0.6 * Math.abs(Math.sin(t * 4 + s.phase));
    });

    waterTex.offset.x -= dt * 0.035;
    controls.update();
    renderer.render(scene, camera);
  }
  animate();

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });
})();
