/* game.js — 🚙 오프로드 v1.0 : 3D 오프로드 주행 · 차량 파손·화재 시뮬레이터 (Three.js r128) */
(function(){
  'use strict';
  const V3 = THREE.Vector3;
  const UP = new V3(0,1,0), YAXIS = new V3(0,1,0);
  const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
  const lerp = (a,b,t)=>a+(b-a)*t;
  const smoothstep = (e0,e1,x)=>{ const t = clamp((x-e0)/(e1-e0),0,1); return t*t*(3-2*t); };
  const easeIO = t => t < 0.5 ? 2*t*t : 1 - Math.pow(-2*t + 2, 2) / 2;
  const D2R = Math.PI / 180;
  const $ = id => document.getElementById(id);
  const TAU = Math.PI * 2;

  // =====================================================================
  //  RENDERER / SCENE / CAMERA
  // =====================================================================
  const canvas = $('gl');
  const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  if ('sRGBEncoding' in THREE) renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  WORLD.build(scene);

  const camera = new THREE.PerspectiveCamera(66, window.innerWidth / window.innerHeight, 0.02, 1400);
  scene.add(camera);

  function makeCanvasTex(w, h, draw){
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    if (draw) draw(cv.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(cv);
    if ('sRGBEncoding' in THREE) t.encoding = THREE.sRGBEncoding;
    return t;
  }

  // =====================================================================
  //  MATERIALS & HELPERS
  // =====================================================================
  const M = {
    body: new THREE.MeshStandardMaterial({ color: 0x4b5436, roughness: 0.74, metalness: 0.26 }),
    body2: new THREE.MeshStandardMaterial({ color: 0x3a4229, roughness: 0.8, metalness: 0.2 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1c1f20, roughness: 0.86, metalness: 0.15 }),
    black: new THREE.MeshStandardMaterial({ color: 0x101213, roughness: 0.68, metalness: 0.32 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x8c9295, roughness: 0.42, metalness: 0.76 }),
    accent: new THREE.MeshStandardMaterial({ color: 0xe2701a, roughness: 0.55, metalness: 0.2, emissive: 0x3a1400, emissiveIntensity: 0.4 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x151617, roughness: 0.96, metalness: 0.0 }),
    rim: new THREE.MeshStandardMaterial({ color: 0x9aa0a4, roughness: 0.38, metalness: 0.72 }),
    seat: new THREE.MeshStandardMaterial({ color: 0x2a2d31, roughness: 0.93 }),
    glass: new THREE.MeshPhongMaterial({ color: 0xa6cfe2, transparent: true, opacity: 0.16, shininess: 150, specular: 0xaaccdd, depthWrite: false, side: THREE.DoubleSide }),
    helmet: new THREE.MeshStandardMaterial({ color: 0xeae7e0, roughness: 0.42, metalness: 0.08 }),
    visor: new THREE.MeshStandardMaterial({ color: 0x14181d, roughness: 0.1, metalness: 0.92, emissive: 0x241200, emissiveIntensity: 0.6 }),
    glove: new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.85 }),
    gloveAcc: new THREE.MeshStandardMaterial({ color: 0xe2701a, roughness: 0.6 }),
    sleeve: new THREE.MeshStandardMaterial({ color: 0x3a4030, roughness: 0.9 }),
    dash: new THREE.MeshStandardMaterial({ color: 0x16191a, roughness: 0.88 }),
    interior: new THREE.MeshStandardMaterial({ color: 0x23272a, roughness: 0.9 }),
    headlight: new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xfff0c0, emissiveIntensity: 1.5, roughness: 0.3 }),
    taillight: new THREE.MeshStandardMaterial({ color: 0x5a0808, emissive: 0x660000, emissiveIntensity: 0.7, roughness: 0.4 })
  };

  const _tmpD = new V3(), _tmpQ = new THREE.Quaternion();
  function addBox(parent, mat, w, h, d, x, y, z){
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); parent.add(m); return m;
  }
  function limbMesh(r1, r2, mat, seg){
    const g = new THREE.CylinderGeometry(r2, r1, 1, seg || 8); g.translate(0, 0.5, 0);
    return new THREE.Mesh(g, mat);
  }
  function placeLimb(mesh, a, b){
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const len = Math.sqrt(dx*dx + dy*dy + dz*dz) || 0.0001;
    mesh.position.copy(a); mesh.scale.set(1, len, 1);
    _tmpD.set(dx / len, dy / len, dz / len);
    _tmpQ.setFromUnitVectors(UP, _tmpD);
    mesh.quaternion.copy(_tmpQ);
  }
  function bar(parent, mat, ax, ay, az, bx, by, bz, r){
    const m = limbMesh(r, r, mat, 7);
    placeLimb(m, new V3(ax, ay, az), new V3(bx, by, bz));
    parent.add(m); return m;
  }

  // =====================================================================
  //  CAR MODEL
  // =====================================================================
  const carGroup = new THREE.Group();
  scene.add(carGroup);

  // dimensions
  const WHEEL_R = 0.42, SUSP_L0 = 0.57, SUSP_MIN = 0.17, SUSP_ATT_Y = -0.10;
  const SUSP_K = 38000, SUSP_C = 4400, ARB_K = 8500;
  const MASS = 1600, INV_M = 1 / MASS;
  const INV_I = new V3(1/3000, 1/3300, 1/820);
  const IDLE = 850, REDLINE = 5200, FINAL = 4.3;
  const GEAR_RATIO = { '-1': -4.2, 1: 4.6, 2: 2.95, 3: 2.15, 4: 1.72, 5: 1.42 };
  const WHEELS = [
    { key:'FL', x:-0.86, z:-1.30, front:true,  drive:0.42, tire:'tireFL', susp:'suspFL' },
    { key:'FR', x: 0.86, z:-1.30, front:true,  drive:0.42, tire:'tireFR', susp:'suspFR' },
    { key:'RL', x:-0.86, z: 1.32, front:false, drive:0.58, tire:'tireRL', susp:'suspRL' },
    { key:'RR', x: 0.86, z: 1.32, front:false, drive:0.58, tire:'tireRR', susp:'suspRR' }
  ];
  const TIRE_NAME = { tireFL:'앞좌', tireFR:'앞우', tireRL:'뒤좌', tireRR:'뒤우' };

  // ---- exterior ----
  addBox(carGroup, M.body2, 1.86, 0.34, 4.02, 0, -0.32, 0);            // lower chassis (floor y=-0.15)
  addBox(carGroup, M.dark, 1.88, 0.1, 4.1, 0, -0.46, 0);              // underbody armor
  addBox(carGroup, M.steel, 1.45, 0.05, 0.95, 0, -0.525, -1.5);       // skid plates
  addBox(carGroup, M.steel, 1.45, 0.05, 0.95, 0, -0.525, 1.4);
  addBox(carGroup, M.body, 1.86, 0.42, 1.08, 0, 0.03, -1.32);         // engine bay block (z -1.86..-0.78)
  addBox(carGroup, M.body, 1.78, 0.08, 1.06, 0, 0.27, -1.30);         // hood
  addBox(carGroup, M.body2, 1.5, 0.05, 0.5, 0, 0.33, -1.12);          // hood bulge
  addBox(carGroup, M.black, 1.3, 0.2, 0.06, 0, 0.02, -1.875);         // grille
  addBox(carGroup, M.headlight, 0.34, 0.13, 0.06, -0.65, 0.09, -1.875);
  addBox(carGroup, M.headlight, 0.34, 0.13, 0.06, 0.65, 0.09, -1.875);
  const bumperF = addBox(carGroup, M.steel, 1.96, 0.24, 0.22, 0, -0.16, -1.97);   // dynamic (body dmg)
  addBox(bumperF, M.accent, 0.5, 0.1, 0.05, 0, 0, -0.12);
  const bumperR = addBox(carGroup, M.steel, 1.96, 0.24, 0.22, 0, -0.14, 1.99);    // dynamic
  const tailL = addBox(carGroup, M.taillight, 0.3, 0.13, 0.05, -0.7, 0.2, 2.02);
  const tailR = addBox(carGroup, M.taillight, 0.3, 0.13, 0.05, 0.7, 0.2, 2.02);
  // door skins
  addBox(carGroup, M.body, 0.07, 0.40, 1.6, -0.93, 0.05, 0.09);
  addBox(carGroup, M.body, 0.07, 0.40, 1.6, 0.93, 0.05, 0.09);
  addBox(carGroup, M.accent, 0.02, 0.06, 1.1, -0.972, 0.14, 0.05);
  addBox(carGroup, M.accent, 0.02, 0.06, 1.1, 0.972, 0.14, 0.05);
  // rear body
  addBox(carGroup, M.body, 1.86, 0.42, 1.1, 0, 0.03, 1.46);           // z 0.91..2.01
  addBox(carGroup, M.body2, 1.6, 0.05, 0.9, 0, 0.265, 1.46);          // bed lid
  addBox(carGroup, M.accent, 1.7, 0.035, 0.03, 0, 0.18, 2.0);
  // fender flares above wheels
  [[-0.96, -1.30], [0.96, -1.30], [-0.96, 1.32], [0.96, 1.32]].forEach(p => addBox(carGroup, M.black, 0.24, 0.09, 1.14, p[0], -0.12, p[1]));
  // side steps
  addBox(carGroup, M.steel, 0.14, 0.07, 1.3, -1.0, -0.3, 0.05);
  addBox(carGroup, M.steel, 0.14, 0.07, 1.3, 1.0, -0.3, 0.05);
  // spare tire on rear
  const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 16), M.rubber);
  spare.rotation.x = Math.PI/2; spare.position.set(0.42, 0.1, 2.16); carGroup.add(spare);

  // ---- roll cage (open cabin) ----
  const CAGE = [
    [-0.80, 0.25, -0.70, -0.72, 0.86, -0.36], [0.80, 0.25, -0.70, 0.72, 0.86, -0.36],
    [-0.72, 0.86, -0.36, -0.72, 0.86, 0.88], [0.72, 0.86, -0.36, 0.72, 0.86, 0.88],
    [-0.72, 0.86, 0.88, 0.72, 0.86, 0.88],
    [-0.76, 0.22, 0.12, -0.72, 0.86, 0.12], [0.76, 0.22, 0.12, 0.72, 0.86, 0.12],
    [-0.76, 0.22, 0.12, -0.80, 0.25, -0.70], [0.76, 0.22, 0.12, 0.80, 0.25, -0.70],
    [-0.76, 0.22, 0.12, -0.80, 0.25, 0.90], [0.76, 0.22, 0.12, 0.80, 0.25, 0.90]
  ];
  CAGE.forEach(s => bar(carGroup, M.black, s[0], s[1], s[2], s[3], s[4], s[5], 0.032));

  // ---- windshield glass + cracks ----
  const wsGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.58, 0.70), M.glass);
  wsGlass.position.set(0, 0.565, -0.53); wsGlass.rotation.x = 0.5236;
  carGroup.add(wsGlass);
  const crackCv = document.createElement('canvas'); crackCv.width = 512; crackCv.height = 256;
  const crackCtx = crackCv.getContext('2d');
  const crackTex = new THREE.CanvasTexture(crackCv);
  const crackMat = new THREE.MeshBasicMaterial({ map: crackTex, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const wsCracks = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 0.68), crackMat);
  wsCracks.position.set(0, 0.571, -0.541); wsCracks.rotation.x = 0.5236; wsCracks.renderOrder = 3;
  carGroup.add(wsCracks);
  function drawCracks(health){
    const c = crackCtx, W = 512, H = 256;
    c.clearRect(0, 0, W, H);
    if (health >= 97){ crackMat.opacity = 0; crackTex.needsUpdate = true; return; }
    const dmgLvl = (100 - health) / 100;
    const centers = health > 62 ? 1 : health > 30 ? 2 : 3;
    let seed = 7;
    const rr = () => { seed = (seed * 16807) % 2147483647; return (seed & 0xffff) / 0xffff; };
    // smudge
    c.fillStyle = 'rgba(200,215,225,' + (0.06 + 0.12 * dmgLvl).toFixed(3) + ')';
    c.fillRect(0, 0, W, H);
    for (let k = 0; k < centers; k++){
      const cx = k === 0 ? W * 0.36 : (k === 1 ? W * 0.68 : W * 0.52), cy = k === 0 ? H * 0.56 : (k === 1 ? H * 0.42 : H * 0.3);
      const rays = 10 + Math.round(dmgLvl * 14);
      const maxLen = (0.35 + dmgLvl * 1.25) * 190;
      for (let i = 0; i < rays; i++){
        const a = (i / rays) * TAU + rr() * 0.4;
        let len = maxLen * (0.35 + rr() * 0.65);
        let px = cx, py = cy, ang = a;
        c.beginPath(); c.moveTo(px, py);
        const segs = 3 + Math.floor(rr() * 3);
        for (let s = 0; s < segs; s++){
          ang += (rr() - 0.5) * 0.7;
          px += Math.cos(ang) * len / segs; py += Math.sin(ang) * len / segs;
          c.lineTo(px, py);
        }
        c.strokeStyle = 'rgba(232,244,255,' + (0.55 + rr() * 0.4).toFixed(2) + ')';
        c.lineWidth = 1.1 + rr() * 1.2;
        c.stroke();
      }
      // concentric rings
      for (let r = 1; r <= 2 + Math.round(dmgLvl * 3); r++){
        c.beginPath();
        c.ellipse(cx, cy, r * 15 * (0.7 + dmgLvl), r * 12 * (0.7 + dmgLvl), rr(), 0, TAU);
        c.strokeStyle = 'rgba(220,235,250,' + (0.32 * (1 - r * 0.15)).toFixed(2) + ')'; c.lineWidth = 1.2; c.stroke();
      }
      c.beginPath(); c.arc(cx, cy, 4 + dmgLvl * 6, 0, TAU); c.fillStyle = 'rgba(240,248,255,.85)'; c.fill();
    }
    crackMat.opacity = 0.96;
    crackTex.needsUpdate = true;
  }
  drawCracks(100);

  // ---- dashboard & interior ----
  // main dash block behind the cluster
  addBox(carGroup, M.dash, 1.62, 0.36, 0.14, 0, 0.15, -0.72);          // z -0.79..-0.65 top 0.33
  addBox(carGroup, M.dash, 1.62, 0.22, 0.28, 0, -0.02, -0.56);         // knee panel
  addBox(carGroup, M.interior, 0.3, 0.1, 0.03, 0.16, 0.2, -0.645);     // centre vents
  addBox(carGroup, M.interior, 0.5, 0.05, 0.03, 0.34, 0.26, -0.645);   // passenger trim
  // centre console with H-pattern gear plate
  addBox(carGroup, M.dash, 0.32, 0.26, 0.86, -0.17, -0.02, -0.02);     // top y=0.11
  const hPlateTex = makeCanvasTex(256, 256, function(c, w, h){
    c.fillStyle = '#14181a'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#39434a'; c.lineWidth = 6; c.strokeRect(5, 5, w-10, h-10);
    c.strokeStyle = '#5d6a73'; c.lineWidth = 5; c.lineCap = 'round';
    [[64, 62, 64, 194], [128, 62, 128, 194], [192, 62, 192, 194]].forEach(s => { c.beginPath(); c.moveTo(s[0], s[1]); c.lineTo(s[2], s[3]); c.stroke(); });
    c.beginPath(); c.moveTo(64, 128); c.lineTo(192, 128); c.stroke();
    c.font = '900 34px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#e9eef2'; c.fillText('1', 64, 36); c.fillText('3', 128, 36); c.fillText('5', 192, 36);
    c.fillText('2', 64, 222); c.fillText('4', 128, 222);
    c.fillStyle = '#ff7c45'; c.fillText('R', 192, 222);
  });
  const hPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.26), new THREE.MeshBasicMaterial({ map: hPlateTex, toneMapped: false }));
  hPlate.rotation.x = -Math.PI/2; hPlate.position.set(-0.17, 0.116, -0.34);
  carGroup.add(hPlate);
  const LEVER_PIVOT = new V3(-0.17, 0.10, -0.34);
  const leverBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.048, 0.07, 12), M.rubber);
  leverBoot.position.set(LEVER_PIVOT.x, LEVER_PIVOT.y + 0.035, LEVER_PIVOT.z); carGroup.add(leverBoot);
  const leverRod = limbMesh(0.017, 0.023, M.steel, 8); carGroup.add(leverRod);
  const leverKnob = new THREE.Mesh(new THREE.SphereGeometry(0.038, 14, 10), M.black); carGroup.add(leverKnob);
  const knobCap = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), M.accent); leverKnob.add(knobCap); knobCap.position.set(0, 0.03, 0);

  // seats
  const seatDriver = new THREE.Group(); carGroup.add(seatDriver);
  const seatPass = new THREE.Group(); carGroup.add(seatPass);
  [seatDriver, seatPass].forEach(function(g, idx){
    const sx = idx === 0 ? -0.42 : 0.42;
    const base = addBox(g, M.seat, 0.5, 0.13, 0.52, sx, -0.08, 0.02);
    const back = addBox(g, M.seat, 0.48, 0.58, 0.12, sx, 0.22, 0.30); back.rotation.x = 0.14;
    const head = addBox(g, M.seat, 0.28, 0.17, 0.11, sx, 0.555, 0.365);
    addBox(g, M.accent, 0.26, 0.03, 0.015, sx, 0.36, 0.228);
  });

  // steering wheel
  const WHEEL_C = new V3(-0.42, 0.07, -0.46), RIM_R = 0.175, WHEEL_TILT = 0.45;
  const W_EX = new V3(1, 0, 0), W_EY = new V3(0, Math.cos(WHEEL_TILT), -Math.sin(WHEEL_TILT)), W_EZ = new V3(0, Math.sin(WHEEL_TILT), Math.cos(WHEEL_TILT));
  const steerGrp = new THREE.Group();
  steerGrp.position.copy(WHEEL_C); steerGrp.rotation.x = -WHEEL_TILT; carGroup.add(steerGrp);
  const steerSpin = new THREE.Group(); steerGrp.add(steerSpin);
  const rimTorus = new THREE.Mesh(new THREE.TorusGeometry(RIM_R, 0.022, 9, 34), M.black); steerSpin.add(rimTorus);
  addBox(steerSpin, M.dark, 0.17, 0.034, 0.026, -0.089, 0, 0);
  addBox(steerSpin, M.dark, 0.17, 0.034, 0.026, 0.089, 0, 0);
  addBox(steerSpin, M.dark, 0.034, 0.17, 0.026, 0, -0.09, 0);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.045, 14), M.dark); hub.rotation.x = Math.PI/2; steerSpin.add(hub);
  const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.052, 10), M.accent); hubCap.rotation.x = Math.PI/2; steerSpin.add(hubCap);
  const topMark = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 6), M.accent); topMark.position.set(0, 0.176, 0.022); steerSpin.add(topMark);
  // steering column
  bar(carGroup, M.dash, WHEEL_C.x, WHEEL_C.y + 0.02, WHEEL_C.z + 0.01, -0.42, 0.15, -0.68, 0.036);
  // side mirrors (door mirrors)
  [[-1, -0.99], [1, 0.99]].forEach(function(s){
    bar(carGroup, M.black, s[1] * 0.94, 0.27, -0.58, s[1], 0.4, -0.62, 0.018);
    addBox(carGroup, M.black, 0.07, 0.15, 0.21, s[1], 0.43, -0.64);
    addBox(carGroup, new THREE.MeshStandardMaterial({ color: 0x9db6c4, roughness: 0.1, metalness: 0.8 }), 0.062, 0.115, 0.012, s[1], 0.43, -0.531);
  });

  // cluster plane (canvas texture)
  const dashCv = document.createElement('canvas'); dashCv.width = 1024; dashCv.height = 384;
  const dctx = dashCv.getContext('2d');
  const dashTex = new THREE.CanvasTexture(dashCv);
  if ('sRGBEncoding' in THREE) dashTex.encoding = THREE.sRGBEncoding;
  dashTex.anisotropy = 4;
  const dashMat = new THREE.MeshBasicMaterial({ map: dashTex, toneMapped: false });
  const cluster = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.2025), dashMat);
  cluster.position.set(-0.42, 0.30, -0.64); cluster.rotation.x = -0.30;
  carGroup.add(cluster);

  // ---- driver ----
  const driverBody = new THREE.Group(); carGroup.add(driverBody);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.155, 0.42, 12), M.sleeve);
  torso.position.set(-0.42, 0.16, -0.06); driverBody.add(torso);
  const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), M.sleeve);
  shoulders.scale.set(1.12, 0.72, 0.85); shoulders.position.set(-0.42, 0.39, -0.07); driverBody.add(shoulders);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.12, 10), M.glove);
  neck.position.set(-0.42, 0.46, -0.07); driverBody.add(neck);
  const chestStrap = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.02), M.accent);
  chestStrap.position.set(-0.42, 0.2, 0.1); chestStrap.rotation.x = -0.12; driverBody.add(chestStrap);
  // helmet
  const helmetGrp = new THREE.Group(); helmetGrp.position.set(-0.42, 0.575, -0.075); carGroup.add(helmetGrp);
  const helmetShell = new THREE.Mesh(new THREE.SphereGeometry(0.158, 22, 16), M.helmet); helmetGrp.add(helmetShell);
  const visorGeo = new THREE.SphereGeometry(0.162, 22, 12, Math.PI/2 - 0.95, 1.9, 0.95, 0.62);
  const visorMesh = new THREE.Mesh(visorGeo, M.visor); helmetGrp.add(visorMesh);
  const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.1575, 0.014, 8, 26, Math.PI), M.accent);
  stripe.rotation.y = Math.PI/2; stripe.rotation.z = 0; stripe.position.y = 0.0; helmetGrp.add(stripe);
  const chin = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.055, 0.1), M.helmet); chin.position.set(0, -0.115, -0.1); helmetGrp.add(chin);

  // arms (IK-lite)
  const SHOULDER_L = new V3(-0.63, 0.41, -0.07), SHOULDER_R = new V3(-0.21, 0.41, -0.07);
  const ELBOW_L_REST = new V3(-0.66, 0.12, -0.20), ELBOW_R_REST = new V3(-0.18, 0.12, -0.20), ELBOW_R_SHIFT = new V3(-0.105, 0.10, -0.31);
  const upperArmL = limbMesh(0.058, 0.05, M.sleeve, 8); carGroup.add(upperArmL);
  const upperArmR = limbMesh(0.058, 0.05, M.sleeve, 8); carGroup.add(upperArmR);
  const forearmL = limbMesh(0.05, 0.04, M.sleeve, 8); carGroup.add(forearmL);
  const forearmR = limbMesh(0.05, 0.04, M.sleeve, 8); carGroup.add(forearmR);
  function makeHand(){
    const g = new THREE.Group();
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), M.glove); palm.scale.set(1.0, 0.82, 1.22); g.add(palm);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.011, 0.022), M.gloveAcc); band.position.set(0, 0.038, 0.028); g.add(band);
    const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), M.glove); thumb.position.set(0.035, 0.022, -0.04); g.add(thumb);
    carGroup.add(g); return g;
  }
  const handL = makeHand(), handR = makeHand();

  // ---- wheels ----
  const wheelPivots = [], wheelSpins = [];
  WHEELS.forEach(function(W){
    const piv = new THREE.Group();
    piv.position.set(W.x, SUSP_ATT_Y, W.z);
    carGroup.add(piv);
    const spin = new THREE.Group(); piv.add(spin);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.30, 18), M.rubber);
    tire.rotation.z = Math.PI/2; spin.add(tire);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.31, 14), M.rim);
    rim.rotation.z = Math.PI/2; spin.add(rim);
    for (let k = 0; k < 5; k++){
      const sp = addBox(spin, M.dark, 0.045, 0.42, 0.058, 0, 0, 0);
      sp.rotation.x = k * Math.PI * 2 / 5;
    }
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.33, 10), M.accent); cap.rotation.z = Math.PI/2; spin.add(cap);
    wheelPivots.push(piv); wheelSpins.push(spin);
  });

  // blob shadow
  const shadowTex = makeCanvasTex(128, 128, function(c, w, h){
    const g = c.createRadialGradient(w/2, h/2, w*0.12, w/2, h/2, w*0.5);
    g.addColorStop(0, 'rgba(0,0,0,0.62)'); g.addColorStop(0.6, 'rgba(0,0,0,0.38)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  });
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 6.6), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.85 }));
  blob.rotation.x = -Math.PI/2; blob.renderOrder = 2; scene.add(blob);

  // fire light
  const fireLight = new THREE.PointLight(0xff6a1a, 0, 26, 2); fireLight.position.set(0, 1.5, -1.0);

  // author colours in sRGB -> linear for correct output encoding
  (function linearizeMaterials(){
    const seen = new Set();
    const fix = (m) => {
      if (!m || seen.has(m) || !m.color) return;
      seen.add(m);
      m.color.convertSRGBToLinear();
      if (m.emissive) m.emissive.convertSRGBToLinear();
    };
    scene.traverse(o => { if (o.material) Array.isArray(o.material) ? o.material.forEach(fix) : fix(o.material); });
  })();

  // =====================================================================
  //  AUDIO
  // =====================================================================
  const audio = new OffroadAudio();

  // =====================================================================
  //  STATE : damage / vehicle / systems
  // =====================================================================
  const PARTS = ['engine','radiator','oil','gearbox','brakes','battery','body','windshield','tireFL','tireFR','tireRL','tireRR','suspFL','suspFR','suspRL','suspRR'];
  const dmg = {}; const warned = {};
  function resetDamage(){ PARTS.forEach(p => { dmg[p] = 100; warned[p] = false; }); }
  resetDamage();

  let oilLeak = 0, temp = 82, oilPress = 3.2, brakeHeat = 0, fuel = 100, odometer = 0;
  let engineOn = true, engineOffReason = '';
  let sensitivity = 1.0;
  let extCount = 3;
  let paused = false;
  let simTime = 0, vTime = 0;
  let camShake = 0;
  let firstPerson = false;
  const eventLog = [];
  const fire = { on: false, intensity: 0, burned: false, heatT: 0, oilT: 0 };
  const shift = { active: false, t: 0, dur: 0.58, from: 1, to: 2, engaged: false, leverFrom: new THREE.Vector2(0, 0), leverTo: new THREE.Vector2(0, 0), lever: new THREE.Vector2(0.06, 0.06), hard: false };
  let shiftBlend = 0;
  let blade = 0; // unused
  const GEAR_SLOT = { '1': [-0.06, -0.06], '2': [-0.06, 0.055], '3': [0, -0.06], '4': [0, 0.055], '5': [0.06, -0.06], 'R': [0.06, 0.055] };
  function slot2(g){ const k = g === -1 ? 'R' : String(g); const s = GEAR_SLOT[k] || [0, 0]; return new THREE.Vector2(s[0], s[1]); }

  const car = {
    pos: new V3(), vel: new V3(), quat: new THREE.Quaternion(), angVel: new V3(),
    suspLen: [SUSP_L0, SUSP_L0, SUSP_L0, SUSP_L0], comp: [0, 0, 0, 0], wasTouch: [false, false, false, false],
    wheelSpin: [0, 0, 0, 0], airTime: 0, steerAngle: 0, steerUI: 0, steerVel: 0,
    throttle: 0, brake: 0, vf: 0, mud: false, water: false, grounded: 0
  };
  let gear = 1, rpm = 850;
  let revHold = 0;
  let toeTimer = 0, bodyCrashCool = 0, beepT = 0;
  let campActive = false, campDoneToast = false, campDoneTimer = 0;
  let hazardSparkT = 0;

  // input
  const input = { keyGas: false, keyBrake: false, keyLeft: false, keyRight: false, keyHand: false, dragPtr: null, gasPtrs: new Set(), brakePtrs: new Set() };
  const test = { throttle: 0, brake: 0, steer: null };

  function resetCarAtStart(){
    const z = -216, x = WORLD.trackCenterX(z);
    car.pos.set(x, WORLD.groundHeight(x, z) + 0.99 + 0.02, z);
    car.vel.set(0, 0, 0); car.angVel.set(0, 0, 0);
    car.quat.setFromAxisAngle(YAXIS, Math.PI);  // forward(-Z) -> +Z (track direction)
    car.throttle = 0; car.brake = 0; car.steerUI = 0; car.steerVel = 0; car.steerAngle = 0;
    car.suspLen = [SUSP_L0, SUSP_L0, SUSP_L0, SUSP_L0]; car.comp = [0, 0, 0, 0]; car.wasTouch = [false, false, false, false];
    car.airTime = 0; car.vf = 0; car.mud = false; car.water = false;
    gear = 1; rpm = 850; shift.active = false; shift.engaged = false; shift.t = 0; shift.lever.copy(slot2(1)); shiftBlend = 0; revHold = 0;
    camYaw = Math.PI; snapCam = true;
  }

  // =====================================================================
  //  DASHBOARD (canvas)
  // =====================================================================
  let dashSpeedShow = 0, dashRpmShow = 850, dashAccum = 0;
  let warnings = {};
  let lastFlashPhase = true;

  function drawGauge(c, cx, cy, r, o){
    c.save();
    c.beginPath(); c.arc(cx, cy, r + 15, 0, TAU); c.fillStyle = '#0c1114'; c.fill();
    c.lineWidth = 3; c.strokeStyle = '#2b3338'; c.stroke();
    c.beginPath(); c.arc(cx, cy, r + 5, 0, TAU); c.lineWidth = 2; c.strokeStyle = '#1b2226'; c.stroke();
    const a0 = 135 * D2R, sweep = 270 * D2R;
    const ang = v => a0 + sweep * clamp(v / o.max, 0, 1);
    if (o.redFrom !== undefined){
      c.beginPath(); c.arc(cx, cy, r - 15, ang(o.redFrom), ang(o.max)); c.lineWidth = 13; c.strokeStyle = '#b8271d'; c.stroke();
    }
    for (let v = 0; v <= o.max + 1e-6; v += o.majStep){
      const a = ang(v);
      const major = Math.abs(v / o.labelStep - Math.round(v / o.labelStep)) < 1e-6;
      const r1 = r - 4, r2 = r - (major ? 23 : 14);
      c.beginPath(); c.moveTo(cx + Math.cos(a)*r1, cy + Math.sin(a)*r1); c.lineTo(cx + Math.cos(a)*r2, cy + Math.sin(a)*r2);
      c.strokeStyle = major ? '#e8eef2' : '#84919a'; c.lineWidth = major ? 4.5 : 2; c.stroke();
      if (major){
        const rr2 = r - 42;
        c.fillStyle = '#d7dfe4'; c.font = '800 24px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(String(Math.round(v)), cx + Math.cos(a)*rr2, cy + Math.sin(a)*rr2);
      }
    }
    c.fillStyle = '#86939c'; c.font = '800 16px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(o.title, cx, cy + (o.titleY || 46));
    c.fillStyle = o.digitalColor || '#ffb84a'; c.font = '900 ' + (o.digitalSize || 34) + 'px Arial, sans-serif';
    c.fillText(o.digital, cx, cy + (o.digitalY || 80));
    // needle
    const a = ang(o.value);
    c.save(); c.translate(cx, cy); c.rotate(a);
    c.beginPath(); c.moveTo(-18, -4.5); c.lineTo(r - 18, -1.8); c.lineTo(r - 12, 0); c.lineTo(r - 18, 1.8); c.lineTo(-18, 4.5); c.closePath();
    c.fillStyle = o.needleColor; c.shadowColor = o.needleColor; c.shadowBlur = 12; c.fill();
    c.restore();
    c.beginPath(); c.arc(cx, cy, 15, 0, TAU); c.fillStyle = '#1b2227'; c.fill(); c.strokeStyle = '#5b6771'; c.lineWidth = 2.5; c.stroke();
    c.beginPath(); c.arc(cx, cy, 5, 0, TAU); c.fillStyle = o.needleColor; c.fill();
    c.restore();
  }

  function roundRect(c, x, y, w, h, r){
    if (w < 2*r) r = w / 2; if (h < 2*r) r = h / 2;
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }

  function drawIcon(c, key, x, y, s, col){
    c.save(); c.translate(x, y); c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 2.4; c.lineJoin = 'round'; c.lineCap = 'round';
    const u = s / 2;
    if (key === 'cel'){
      c.beginPath(); c.moveTo(-u*0.9, -u*0.5); c.lineTo(-u*0.4, -u*0.5); c.lineTo(-u*0.2, -u*0.8); c.lineTo(u*0.5, -u*0.8); c.lineTo(u*0.5, -u*0.5);
      c.lineTo(u*0.9, -u*0.5); c.lineTo(u*0.9, u*0.25); c.lineTo(u*0.4, u*0.25); c.lineTo(u*0.4, u*0.6); c.lineTo(-u*0.5, u*0.6); c.lineTo(-u*0.5, u*0.15); c.lineTo(-u*0.9, u*0.15); c.closePath();
      c.fill();
    } else if (key === 'oil'){
      c.beginPath(); c.moveTo(-u, u*0.35); c.lineTo(u*0.35, u*0.35); c.lineTo(u*0.75, -u*0.15); c.lineTo(u*0.85, u*0.0); c.lineTo(u*0.95, -u*0.2); c.lineTo(u*0.55, u*0.65); c.lineTo(-u, u*0.65); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(u*0.15, -u*0.9); c.quadraticCurveTo(u*0.55, -u*0.35, u*0.15, -u*0.15); c.quadraticCurveTo(-u*0.2, -u*0.35, u*0.15, -u*0.9); c.fill();
    } else if (key === 'temp'){
      c.beginPath(); c.moveTo(-u*0.15, -u*0.9); c.lineTo(u*0.15, -u*0.9); c.lineTo(u*0.15, u*0.2); c.lineTo(-u*0.15, u*0.2); c.closePath(); c.fill();
      c.beginPath(); c.arc(0, u*0.5, u*0.42, 0, TAU); c.fill();
      c.beginPath(); c.moveTo(-u*0.5, u*0.65); c.lineTo(-u*0.75, u*0.65); c.moveTo(u*0.5, u*0.65); c.lineTo(u*0.75, u*0.65); c.stroke();
      c.beginPath(); c.moveTo(u*0.4, -u*0.5); c.lineTo(u*0.7, -u*0.5); c.moveTo(u*0.4, -u*0.15); c.lineTo(u*0.7, -u*0.15); c.stroke();
    } else if (key === 'tpms'){
      c.beginPath(); c.arc(0, 0, u*0.95, 0.55*Math.PI, 2.45*Math.PI); c.lineWidth = 3.2; c.stroke();
      c.beginPath(); c.moveTo(0, -u*0.5); c.lineTo(0, u*0.05); c.stroke(); c.beginPath(); c.arc(0, u*0.42, 1.9, 0, TAU); c.fill();
    } else if (key === 'brake'){
      c.beginPath(); c.arc(0, 0, u*0.95, 0, TAU); c.lineWidth = 2.8; c.stroke();
      c.beginPath(); c.arc(0, 0, u*0.72, 0.02*Math.PI, 0.98*Math.PI); c.lineWidth = 3.2; c.stroke();
      c.beginPath(); c.moveTo(0, -u*0.5); c.lineTo(0, u*0.08); c.stroke(); c.beginPath(); c.arc(0, u*0.42, 1.9, 0, TAU); c.fill();
    } else if (key === 'batt'){
      c.strokeRect(-u*0.85, -u*0.55, u*1.7, u*1.1); c.lineWidth = 1.4;
      c.fillRect(-u*0.5, -u*0.85, u*0.35, u*0.3); c.fillRect(u*0.15, -u*0.85, u*0.35, u*0.3);
      c.fillRect(-u*0.45, -u*0.1, u*0.4, u*0.2); c.fillRect(-u*0.25, -u*0.3, u*0.0, u*0.0);
      c.fillRect(u*0.1, -u*0.1, u*0.4, u*0.2);
    } else if (key === 'gear'){
      c.beginPath(); c.arc(0, 0, u*0.5, 0, TAU); c.fill();
      for (let i = 0; i < 8; i++){ c.save(); c.rotate(i * Math.PI / 4); c.fillRect(-u*0.13, -u*0.98, u*0.26, u*0.42); c.restore(); }
      c.beginPath(); c.arc(0, 0, u*0.2, 0, TAU); c.fillStyle = '#12161a'; c.fill();
    } else if (key === 'fire'){
      c.beginPath(); c.moveTo(0, -u*1.0); c.bezierCurveTo(u*0.75, -u*0.35, u*0.8, u*0.3, u*0.35, u*0.8);
      c.bezierCurveTo(u*0.1, u*1.05, -u*0.3, u*1.0, -u*0.5, u*0.6); c.bezierCurveTo(-u*0.85, u*0.05, -u*0.35, -u*0.3, 0, -u*1.0); c.fill();
      c.beginPath(); c.moveTo(0, -u*0.05); c.bezierCurveTo(u*0.3, u*0.35, u*0.25, u*0.7, 0, u*0.85); c.bezierCurveTo(-u*0.3, u*0.6, -u*0.25, u*0.3, 0, -u*0.05); c.fillStyle = '#ffef8a'; c.fill();
    }
    c.restore();
  }
  const LAMP_META = {
    cel: { label: 'CHECK', col: '#ffb01a' }, oil: { label: 'OIL', col: '#ff4334' }, temp: { label: 'TEMP', col: '#ff4334' },
    tpms: { label: 'TPMS', col: '#ffb01a' }, brake: { label: 'BRAKE', col: '#ff4334' }, batt: { label: 'BATT', col: '#ff4334' },
    gear: { label: 'GEAR', col: '#ffb01a' }, fire: { label: 'FIRE', col: '#ff5a1a' }
  };
  const LAMP_ORDER = ['cel', 'oil', 'temp', 'tpms', 'brake', 'batt', 'gear', 'fire'];

  function drawLamp(c, key, x, y, w, h, lit){
    const meta = LAMP_META[key];
    if (lit){
      c.save();
      c.shadowColor = meta.col; c.shadowBlur = 14;
      roundRect(c, x, y, w, h, 8); c.fillStyle = meta.col; c.fill();
      c.restore();
      c.lineWidth = 2; c.strokeStyle = '#fff3d0'; roundRect(c, x + 1.5, y + 1.5, w - 3, h - 3, 7); c.stroke();
      drawIcon(c, key, x + 20, y + h/2, 17, '#1b0e00');
      c.fillStyle = '#1b0e00'; c.font = '900 12px Arial, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle';
      c.fillText(meta.label, x + 36, y + h/2 + 1);
    } else {
      roundRect(c, x, y, w, h, 8); c.fillStyle = '#0f1418'; c.fill();
      c.lineWidth = 1.5; c.strokeStyle = '#242c31'; roundRect(c, x + 1, y + 1, w - 2, h - 2, 7); c.stroke();
      drawIcon(c, key, x + 20, y + h/2, 17, '#3a444c');
      c.fillStyle = '#3a444c'; c.font = '900 12px Arial, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle';
      c.fillText(meta.label, x + 36, y + h/2 + 1);
    }
  }

  function drawBar(c, x, y, w, label, valText, frac, color, alert){
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    c.font = '800 12px Arial, sans-serif'; c.fillStyle = '#8b98a1'; c.fillText(label, x, y + 11);
    c.textAlign = 'right'; c.font = '900 16px Arial, sans-serif'; c.fillStyle = alert ? '#ff5546' : color; c.fillText(valText, x + w, y + 12);
    roundRect(c, x, y + 20, w, 15, 7); c.fillStyle = '#10161a'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = '#2a3338'; c.stroke();
    const fw = Math.max(0, (w - 4) * clamp(frac, 0, 1));
    if (fw > 1){ roundRect(c, x + 2, y + 22, fw, 11, 5); c.fillStyle = color; c.fill(); }
    // ticks
    for (let i = 1; i < 4; i++){ c.beginPath(); c.moveTo(x + (w - 4) * i / 4 + 2, y + 32); c.lineTo(x + (w - 4) * i / 4 + 2, y + 35); c.strokeStyle = '#2a3338'; c.lineWidth = 1.5; c.stroke(); }
  }

  function drawDash(t){
    const c = dctx, W = 1024, H = 384;
    c.setTransform(1, 0, 0, 1, 0, 0);
    const bg = c.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0d1114'); bg.addColorStop(0.5, '#07090c'); bg.addColorStop(1, '#0b0e11');
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    c.lineWidth = 5; c.strokeStyle = '#222a2f'; roundRect(c, 3, 3, W - 6, H - 6, 22); c.stroke();

    // speedometer
    drawGauge(c, 148, 198, 122, {
      max: 180, majStep: 20, labelStep: 40, value: dashSpeedShow, needleColor: '#ff5e2b',
      title: 'km/h', digital: String(Math.round(dashSpeedShow)), digitalSize: 38, titleY: 42, digitalY: 76
    });
    // tachometer
    const red = dashRpmShow >= REDLINE;
    drawGauge(c, 876, 198, 122, {
      max: 7, majStep: 0.5, labelStep: 1, value: dashRpmShow / 1000, needleColor: red ? '#ff3b2a' : '#ffb02e', redFrom: REDLINE / 1000,
      title: 'x1000 RPM', digital: String(Math.round(dashRpmShow)), digitalSize: 36, titleY: 42, digitalY: 76, digitalColor: red ? '#ff5b47' : '#ffb84a'
    });

    // warning lamps
    for (let i = 0; i < LAMP_ORDER.length; i++){
      const k = LAMP_ORDER[i];
      const x = 322 + (i % 4) * 94, y = 14 + Math.floor(i / 4) * 48;
      const st = warnings[k] || { on: false, flash: false };
      const lit = st.on && (!st.flash || lastFlashPhase);
      drawLamp(c, k, x, y, 88, 44, lit);
    }

    // gear indicator
    const shiftingNow = shift.active && !shift.engaged;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#7c8992'; c.font = '800 13px Arial, sans-serif'; c.fillText('GEAR', 512, 128);
    const gch = shiftingNow ? 'N' : (gear === -1 ? 'R' : String(gear));
    c.font = '900 104px Arial, sans-serif';
    c.fillStyle = shiftingNow ? '#ffb84a' : (gear === -1 ? '#ff9d55' : '#f1f5ee');
    if (fire.on && lastFlashPhase) c.fillStyle = '#ff6a2a';
    c.fillText(gch, 512, 190);
    c.font = '800 11px Arial, sans-serif'; c.fillStyle = '#5e6b74';
    c.fillText(shiftingNow ? 'CLUTCH · SHIFTING' : 'AUTO · MANUAL SHIFT', 512, 250);

    // bottom bars
    const tFrac = clamp((temp - 40) / 90, 0, 1);
    drawBar(c, 292, 262, 140, 'TEMP', Math.round(temp) + '°C', tFrac, temp > 108 ? '#ff4a38' : temp > 96 ? '#ffb02e' : '#4fc3e8', temp > 108);
    const oFrac = clamp(oilPress / 7, 0, 1);
    drawBar(c, 442, 262, 140, 'OIL PRESS', oilPress.toFixed(1) + ' bar', oFrac, oilPress < 1.3 ? '#ff4a38' : oilPress < 2 ? '#ffb02e' : '#57d68a', oilPress < 1.3);
    drawBar(c, 592, 262, 140, 'FUEL', Math.round(fuel) + '%', fuel / 100, fuel < 15 ? '#ff4a38' : fuel < 30 ? '#ffb02e' : '#7fd66a', fuel < 15);

    // fire tint
    if (fire.on){
      const a = 0.07 + 0.1 * fire.intensity + 0.04 * Math.sin(t * 19);
      const fg = c.createRadialGradient(W/2, H/2, H*0.2, W/2, H/2, W*0.62);
      fg.addColorStop(0, 'rgba(255,90,20,0)'); fg.addColorStop(1, 'rgba(255,80,16,' + Math.max(0, a + 0.25).toFixed(3) + ')');
      c.fillStyle = fg; c.fillRect(0, 0, W, H);
    }
    // battery flicker / blackout
    let dark = 0;
    if (dmg.battery < 50){
      const lvl = (50 - dmg.battery) / 50;
      const f = (Math.sin(t * 43.0) * Math.sin(t * 17.3) + Math.sin(t * 7.7)) > 0.55 ? 1 : 0.1;
      dark = lvl * 0.6 * f * (0.75 + 0.25 * Math.random());
    }
    if (dmg.battery <= 0) dark = 0.94;
    if (dark > 0.01){ c.fillStyle = 'rgba(2,3,4,' + dark.toFixed(3) + ')'; c.fillRect(0, 0, W, H); }
  }

  // =====================================================================
  //  WARNINGS / TOASTS / DAMAGE
  // =====================================================================
  function computeWarnings(){
    const w = {};
    const add = (k, on, flash) => { w[k] = { on: !!on, flash: !!flash }; };
    const minTire = Math.min(dmg.tireFL, dmg.tireFR, dmg.tireRL, dmg.tireRR);
    const blown = minTire <= 0.01;
    add('cel', dmg.engine < 72 || fire.on || !engineOn, dmg.engine < 35 || fire.on || (!engineOn && dmg.engine < 90));
    add('oil', oilPress < 1.3 || dmg.oil < 45, oilPress < 0.75 || dmg.oil < 22);
    add('temp', temp > 102, temp > 112);
    add('tpms', minTire < 48, blown || minTire < 18);
    add('brake', dmg.brakes < 48 || brakeHeat > 96, dmg.brakes < 22 || brakeHeat > 130);
    add('batt', dmg.battery < 48, dmg.battery < 22);
    add('gear', dmg.gearbox < 56, dmg.gearbox < 28);
    add('fire', fire.on, fire.on);
    return w;
  }

  function toast(text, level){
    eventLog.push(text); if (eventLog.length > 40) eventLog.shift();
    const box = $('toasts');
    const d = document.createElement('div');
    d.className = 'toast ' + (level || '');
    d.textContent = text;
    box.appendChild(d);
    while (box.children.length > 4) box.removeChild(box.firstChild);
    setTimeout(function(){ d.classList.add('out'); setTimeout(function(){ if (d.parentNode) d.parentNode.removeChild(d); }, 480); }, 3800);
  }

  function hurt(part, amt, raw){
    if (!(part in dmg) || !(amt > 0)) return;
    const was = dmg[part];
    const v = clamp(was - amt * (raw ? 1 : sensitivity), 0, 100);
    if (v >= was - 1e-6) return;
    dmg[part] = v;
    const t = TIRE_NAME[part];
    if (t){
      if (was > 0 && v <= 0) blowTire(part);
      else if (was >= 48 && v < 48 && !warned[part]){ warned[part] = true; toast('⚠️ ' + t + ' 타이어 손상 — 공기압 저하', 'warn'); }
      return;
    }
    if (part === 'suspFL' || part === 'suspFR' || part === 'suspRL' || part === 'suspRR'){
      if (was > 0 && v <= 0 && !warned[part]){ warned[part] = true; toast('🔩 서스펜션 파손 — 차체 처짐!', 'danger'); camShake = Math.max(camShake, 0.12); }
      return;
    }
    if (part === 'radiator' && was >= 55 && v < 55 && !warned.radiator){ warned.radiator = true; toast('🌡️ 라디에이터 손상 — 수온 상승 주의', 'warn'); }
    if (part === 'engine' && was >= 60 && v < 60 && !warned.engine){ warned.engine = true; toast('⚠️ 엔진 손상 — 출력 저하·시동 불안', 'warn'); }
    if (part === 'gearbox' && was >= 55 && v < 55 && !warned.gearbox){ warned.gearbox = true; toast('⚙️ 변속기 손상 — 변속 지연·슬립', 'warn'); }
    if (part === 'brakes' && was >= 45 && v < 45 && !warned.brakes){ warned.brakes = true; toast('🛑 브레이크 손상 — 제동력 저하', 'warn'); }
    if (part === 'battery' && was >= 45 && v < 45 && !warned.battery){ warned.battery = true; toast('🔋 배터리 손상 — 전장 불안정', 'warn'); }
    if (part === 'windshield' && was >= 60 && v < 60 && !warned.windshield){ warned.windshield = true; toast('💨 앞유리 균열!', 'warn'); drawCracks(v); }
    if (part === 'body' && was >= 30 && v < 30 && !warned.body){ warned.body = true; toast('🚗 차체 심각 손상 — 범퍼 파손!', 'warn'); }
    if ((part === 'windshield' || part === 'body') && Math.random() < 0.4) drawCracks(dmg.windshield);
  }

  function setDamage(part, val){
    const v = clamp(val, 0, 100);
    dmg[part] = v;
    if (TIRE_NAME[part] && v <= 0.01) blowTire(part);
  }

  function blowTire(part){
    if (dmg[part] > 0.01) dmg[part] = 0;
    audio.tirePop();
    toast('💥 ' + TIRE_NAME[part] + ' 타이어 파열!', 'danger');
    camShake = Math.max(camShake, 0.22);
    const wi = WHEELS.findIndex(w => w.tire === part);
    const W = WHEELS[wi];
    // rubber debris + sparks at the wheel
    const wp = new V3(W.x, -0.75, W.z).applyQuaternion(car.quat).add(car.pos);
    for (let i = 0; i < 12; i++){
      WORLD.Particles.spawn({ x: wp.x, y: wp.y + 0.2, z: wp.z, vx: car.vel.x*0.5 + (Math.random()-0.5)*5, vy: 1 + Math.random()*3, vz: car.vel.z*0.5 + (Math.random()-0.5)*5, life: 0.6 + Math.random()*0.4, size: 0.1, color: 0x141414, alpha: 0.9, grav: -9, drag: 0.5 });
    }
    for (let i = 0; i < 8; i++){
      WORLD.Particles.spawn({ add: true, x: wp.x, y: wp.y + 0.1, z: wp.z, vx: (Math.random())-0.5*4 + car.vel.x*0.4, vy: 0.5 + Math.random()*2, vz: (Math.random()-0.5)*4 + car.vel.z*0.4, life: 0.35, size: 0.09, color: 0xffd070, alpha: 0.95, grav: -4 });
    }
    // jolt toward the blown side
    const side = W.x < 0 ? -1 : 1;
    const rightW = new V3(1, 0, 0).applyQuaternion(car.quat);
    car.vel.addScaledVector(rightW, -side * 1.2);
    car.angVel.z += side * 0.35;
    // drag: pull the steering to that side
  }

  function startLeak(rate, msg){
    if (fire.burned) return;
    if (oilLeak <= 0.001){ if (msg) toast(msg, 'danger'); }
    oilLeak = Math.max(oilLeak, rate);
  }

  function stall(reason){
    if (!engineOn) return;
    engineOn = false; engineOffReason = reason;
    audio.stall();
    toast('🛑 ' + reason, 'danger');
    camShake = Math.max(camShake, 0.14);
  }
  function restartEngine(silent){
    if (engineOn) return;
    engineOn = true; engineOffReason = ''; rpm = 950;
    if (!silent) toast('🔑 시동 재시동', 'info');
  }

  function igniteNow(reason){
    if (fire.on || fire.burned) return;
    fire.on = true; fire.intensity = Math.max(fire.intensity, 0.26);
    audio.ignite();
    camShake = Math.max(camShake, 0.16);
    toast('🔥 엔진 화재 발생! (' + reason + ') — 🧯 소화기로 진화!', 'fire');
  }
  function douse(amount, text){
    if (!fire.on) return false;
    fire.intensity -= amount;
    if (fire.intensity <= 0.02){
      fire.on = false; fire.intensity = 0;
      if (text) toast(text, 'good');
      return true;
    }
    return false;
  }

  function useExtinguisher(){
    audio.unlock();
    if (!fire.on){ toast('🧯 지금은 불이 나지 않았습니다', 'info'); return; }
    if (extCount <= 0){ toast('🧯 소화기가 비었습니다 — 🔧 수리로 충전', 'warn'); audio.click(); return; }
    extCount--;
    sprayT = 0.85;
    audio.extinguish();
    const out = douse(0.52, '🧯 진화 완료!');
    if (!out) toast('🧯 분사! 불길이 잦아듭니다 — 한 번 더!', 'info');
    updateExtUI();
  }
  let sprayT = 0;

  function repairAll(reason){
    resetDamage(); oilLeak = 0; temp = 82; brakeHeat = 0; fuel = 100; extCount = 3;
    fire.on = false; fire.intensity = 0; fire.burned = false; fire.heatT = 0; fire.oilT = 0;
    engineOn = true; engineOffReason = '';
    oilPress = 2.2;
    // upright, on ground, keep heading
    const f = new V3(0, 0, -1).applyQuaternion(car.quat);
    const yaw = Math.atan2(-f.x, -f.z);
    car.quat.setFromAxisAngle(YAXIS, yaw);
    car.angVel.set(0, 0, 0); car.vel.set(0, 0, 0);
    car.pos.y = WORLD.groundHeight(car.pos.x, car.pos.z) + 0.99 + 0.02;
    car.suspLen = [SUSP_L0, SUSP_L0, SUSP_L0, SUSP_L0]; car.comp = [0, 0, 0, 0]; car.wasTouch = [false, false, false, false]; car.airTime = 0;
    car.throttle = 0; car.brake = 0; car.steerUI = 0; car.steerVel = 0; car.steerAngle = 0; car.steerAngle = 0;
    gear = 1; rpm = 850; shift.active = false; shift.engaged = false; shift.t = 0; shift.lever.copy(slot2(1)); shiftBlend = 0; revHold = 0;
    camShake = 0;
    drawCracks(100);
    updateExtUI();
    refreshHud();
    toast('🔧 전체 수리 완료 — 모든 부품 100% 복구!', 'good');
    audio.repair();
  }

  function updateExtUI(){
    $('extCount').textContent = String(extCount);
    $('btnExt').classList.toggle('empty', extCount <= 0);
  }

  function forceFault(name){
    switch(name){
      case 'fire': igniteNow('강제 테스트'); fire.intensity = 0.5; break;
      case 'overheat': dmg.radiator = Math.min(dmg.radiator, 8); temp = Math.max(temp, 121); hurt('engine', 25, true); toast('🌡️ 엔진 과열 — 라디에이터 파손!', 'danger'); break;
      case 'radiator': dmg.radiator = 8; warned.radiator = true; toast('💨 라디에이터 파손 — 수온 상승!', 'danger'); break;
      case 'oil': startLeak(3.4, '💧 엔진 오일 누유 시작!'); hurt('oil', 45, true); break;
      case 'tireFL': setDamage('tireFL', 0); break;
      case 'tireFR': setDamage('tireFR', 0); break;
      case 'tireRL': setDamage('tireRL', 0); break;
      case 'susp': dmg.suspFL = 0; dmg.suspRR = 8; toast('🔩 서스펜션 파손 — 차체 처짐!', 'danger'); break;
      case 'gearbox': dmg.gearbox = 20; warned.gearbox = true; toast('⚙️ 변속기 손상 — 변속 지연·슬립!', 'warn'); break;
      case 'brakes': dmg.brakes = 18; brakeHeat = 126; warned.brakes = true; toast('🛑 브레이크 손상 — 제동력 저하!', 'warn'); break;
      case 'battery': dmg.battery = 18; warned.battery = true; toast('🔋 배터리 손상 — 전장 불안정!', 'warn'); break;
      case 'windshield': dmg.windshield = 16; warned.windshield = true; drawCracks(16); toast('💨 앞유리 균열!', 'warn'); break;
      case 'crash': hurt('radiator', 85, true); hurt('engine', 42, true); hurt('body', 72, true); hurt('battery', 30, true); hurt('windshield', 46, true);
        camShake = Math.max(camShake, 0.4); audio.crash(1.6); toast('💥 전면 충돌 — 엔진·범퍼 손상!', 'danger'); break;
    }
    if (name === 'fire' || name === 'overheat') { /* keep */ }
    refreshHud();
  }

  function refreshHud(){
    warnings = computeWarnings();
    updateSvgDiagram();
    drawDashNow();
    updateExtUI();
  }

  // =====================================================================
  //  INPUT
  // =====================================================================
  function rawGas(){ return Math.max(input.keyGas ? 1 : 0, input.gasPtrs.size > 0 ? 1 : 0, test.throttle || 0); }
  function rawBrake(){ return Math.max(input.keyBrake ? 1 : 0, input.brakePtrs.size > 0 ? 1 : 0, test.brake || 0); }

  function updateInputs(h){
    // --- steering (slider drag / keyboard / test override / spring return) ---
    let keyDir = (input.keyRight ? 1 : 0) - (input.keyLeft ? 1 : 0);
    if (input.dragPtr !== null){
      car.steerVel = 0;
    } else if (keyDir !== 0 || test.steer !== null){
      const target = keyDir !== 0 ? keyDir : clamp(test.steer, -1, 1);
      const d = target - car.steerUI;
      const step = clamp(d, -1, 1) * Math.min(1, h * 5.2);
      car.steerUI += step; car.steerVel = 0;
    } else {
      // critically-ish damped spring back to centre
      const k = 130, c = 17;
      car.steerVel += (-k * car.steerUI - c * car.steerVel) * h;
      car.steerUI += car.steerVel * h;
      if (Math.abs(car.steerUI) < 0.0008 && Math.abs(car.steerVel) < 0.008){ car.steerUI = 0; car.steerVel = 0; }
    }
    car.steerUI = clamp(car.steerUI, -1, 1);

    // --- pedals ---
    const g = rawGas(), b = rawBrake();
    const rateUp = 5.5, rateDn = 8;
    car.throttle += clamp(g - car.throttle, -h * rateDn, h * rateUp);
    car.brake += clamp(b - car.brake, -h * 10, h * 9);

    // --- steering angle with speed sensitivity ---
    const spd = Math.abs(car.vf);
    const maxSteer = 0.56 * (1 - 0.55 * clamp(spd / 28, 0, 1));
    const targetAngle = car.steerUI * maxSteer;
    car.steerAngle += (targetAngle - car.steerAngle) * Math.min(1, h * 11);
  }

  // =====================================================================
  //  PHYSICS
  // =====================================================================
  const _fwd = new V3(), _qi = new THREE.Quaternion(), _torque = new V3(), _rl = new V3(), _rw = new V3(),
    _n = new V3(), _ww = new V3(), _va = new V3(), _wf = new V3(), _wr = new V3(), _Fw = new V3(), _Fl = new V3(),
    _wq = new THREE.Quaternion(), _dq = new THREE.Quaternion(), _J = new V3(), _upW = new V3(0, 1, 0), _rt = new V3(),
    _of = new V3(), _rl2 = new V3();

  function torqueCurve(r){
    if (r < 600) return 200;
    if (r < 1800) return 200 + (r - 600) / 1200 * 105;
    if (r < 3800) return 305;
    if (r < 5200) return 305 - (r - 3800) / 1400 * 45;
    if (r < 6300) return 260 - (r - 5200) / 1100 * 230;
    return 0;
  }

  function requestShift(to){
    if (shift.active || to === gear) return;
    if (to > 5 || to < -1 || to === 0) return;
    if (!engineOn){ gear = to; shift.lever.copy(slot2(to)); return; }
    shift.active = true; shift.t = 0; shift.engaged = false; shift.from = gear; shift.to = to;
    shift.dur = 0.58 * (1 + (1 - dmg.gearbox / 100) * 1.4) * ((to === -1 || gear === -1) ? 1.2 : 1);
    shift.leverFrom.copy(shift.lever); shift.leverTo.copy(slot2(to));
    shift.hard = rpm > 4600;
  }

  function updateShift(h){
    if (!shift.active){
      shiftBlend += (0 - shiftBlend) * Math.min(1, h * 14);
      return;
    }
    shift.t += h;
    const p = clamp(shift.t / shift.dur, 0, 1);
    if (p < 0.22) shift.lever.copy(shift.leverFrom);
    else if (p < 0.68){
      const s = (p - 0.22) / 0.46;
      if (s < 0.5) shift.lever.set(lerp(shift.leverFrom.x, 0, easeIO(s * 2)), lerp(shift.leverFrom.y, 0, easeIO(s * 2)));
      else shift.lever.set(lerp(0, shift.leverTo.x, easeIO(s * 2 - 1)), lerp(0, shift.leverTo.y, easeIO(s * 2 - 1)));
    } else shift.lever.copy(shift.leverTo);
    // right hand blend
    shiftBlend = p < 0.2 ? smoothstep(0, 0.2, p) : p < 0.74 ? 1 : 1 - smoothstep(0.74, 1, p);
    if (!shift.engaged && p >= 0.62){
      shift.engaged = true;
      gear = shift.to;
      audio.shiftClunk();
      camShake = Math.max(camShake, 0.035);
      if (shift.hard){ hurt('gearbox', 2.4); audio.gearGrind(); }
    }
    if (p >= 1){ shift.active = false; shift.lever.copy(shift.leverTo); }
  }

  function handleLanding(i, vn){
    const impact = -vn;
    if (impact < 4.2) return;
    const W = WHEELS[i];
    camShake = Math.max(camShake, Math.min(0.45, impact * 0.022));
    audio.thud(impact / 6);
    hurt(W.susp, (impact - 3.4) * 5.6);
    hurt(W.tire, Math.max(0, (impact - 6) * 4.4));
    hurt('body', Math.max(0, (impact - 7) * 3.4));
    if (impact > 8.5) startLeak(1.3 + (impact - 8) * 0.18);
    if (impact > 10.5) hurt('engine', (impact - 10) * 2.2);
    if (impact > 9) toast('💥 강한 착지 충격!', 'warn');
    const wp = new V3(W.x, -0.95, W.z).applyQuaternion(car.quat).add(car.pos);
    for (let k = 0; k < 10; k++){
      WORLD.Particles.spawn({ x: wp.x, y: wp.y + 0.1, z: wp.z, vx: (Math.random() - 0.5) * 6, vy: 0.6 + Math.random() * 2, vz: (Math.random() - 0.5) * 6, life: 0.9 + Math.random() * 0.5, size: 0.55, grow: 1.6, color: 0xbca57f, alpha: 0.45, drag: 1.3 });
    }
  }

  function onImpact(impact, nx, nz, cz, px, py, pz){
    if (impact < 1.5) return;
    const f = _fwdTmp.set(0, 0, -1).applyQuaternion(car.quat);
    const fl = Math.hypot(f.x, f.z) || 1;
    const fx = f.x / fl, fz = f.z / fl;
    const r = _rt.set(1, 0, 0).applyQuaternion(car.quat);
    const frontness = -(nx * fx + nz * fz);
    const side = -(nx * r.x + nz * r.z);
    camShake = Math.max(camShake, Math.min(0.5, impact * 0.03));
    audio.crash(impact / 8);
    for (let i = 0; i < Math.min(18, 6 + impact); i++){
      WORLD.Particles.spawn({ add: true, x: px - nx * 0.6, y: py + 0.1, z: pz - nz * 0.6, vx: (Math.random() - 0.5) * 7, vy: 0.5 + Math.random() * 3.5, vz: (Math.random() - 0.5) * 7, life: 0.3 + Math.random() * 0.25, size: 0.1, color: 0xffd070, alpha: 1, grav: -9 });
    }
    if (frontness > 0.45){
      hurt('radiator', impact * 6.2); hurt('engine', impact * 3.0); hurt('body', impact * 4.4); hurt('windshield', impact * 2.6);
      if (impact > 7) hurt('battery', (impact - 7) * 1.3);
      if (impact > 6.5 && Math.random() < 0.55) startLeak(1.4 + impact * 0.12);
      if (impact > 12.5 && !fire.on && !fire.burned && dmg.engine < 80) igniteNow('전면 충돌');
    } else if (frontness < -0.45){
      hurt('body', impact * 4.8); hurt('battery', impact * 1.8);
      if (impact > 10 && Math.random() < 0.4) startLeak(1.2 + impact * 0.08);
    } else {
      hurt('body', impact * 4.0);
      const wi = (cz < 0 ? 0 : 2) + (side > 0 ? 1 : 0);
      hurt(WHEELS[wi].tire, impact * 4.4); hurt(WHEELS[wi].susp, impact * 3.6);
      if (impact > 8.5) hurt(WHEELS[wi].tire, impact * 2.4);
    }
  }
  const _fwdTmp = new V3();

  function physicsStep(h){
    const q = car.quat;
    const fwd = _fwd.set(0, 0, -1).applyQuaternion(q);
    const vf = car.vel.dot(fwd);
    car.vf = vf;
    const ratio = GEAR_RATIO[gear === -1 ? '-1' : String(gear)] || 4.6;

    // pedal mapping: in R the brake pedal is reverse throttle
    const driveIn = gear === -1 ? car.brake : car.throttle;
    let brakeIn = gear === -1 ? car.throttle : car.brake;
    if (input.keyHand) brakeIn = Math.max(brakeIn, 0.92);
    const shifting = shift.active;

    // --- engine RPM ---
    const wheelRpm = Math.max(0, (vf / WHEEL_R) * 9.5493 * ratio * FINAL);
    let targetRpm;
    if (!engineOn) targetRpm = 0;
    else if (shifting) targetRpm = IDLE + driveIn * 2400;
    else {
      targetRpm = Math.max(IDLE, wheelRpm);
      const launch = clamp(1 - Math.abs(vf) / 5, 0, 1);
      targetRpm = Math.max(targetRpm, IDLE + driveIn * 1500 * launch);
    }
    rpm += (targetRpm - rpm) * (1 - Math.exp(-(engineOn ? 9 : 6) * h));
    if (rpm > 6800) rpm = 6800;

    // --- torque ---
    let torqueN = 0;
    const thr = (engineOn && !shifting) ? driveIn : 0;
    if (engineOn && !shifting){
      const lim = rpm > 6300 ? 0 : 1;
      const fireF = 1 - Math.min(0.93, fire.intensity * 1.15);
      const engF = 0.32 + 0.68 * dmg.engine / 100;
      const gbxF = 0.5 + 0.5 * dmg.gearbox / 100;
      const oilF = dmg.oil < 30 ? (0.5 + 0.5 * dmg.oil / 30) : 1;
      torqueN = torqueCurve(rpm) * thr * lim * fireF * engF * gbxF * oilF;
      // engine braking
      if (thr < 0.05 && Math.abs(vf) > 0.6){
        torqueN -= Math.sign(vf / ratio) * (rpm / 1000) * 34 * engF;
      }
    }
    const FdriveTotal = torqueN * ratio * FINAL * 0.86 / WHEEL_R;

    // --- gravity & drag ---
    car.vel.y -= 9.81 * h;
    const sp = car.vel.length();
    if (sp > 0.2) car.vel.addScaledVector(car.vel, -Math.min(0.25, 0.0009 * sp * h));

    const qInv = _qi.copy(q).invert();
    const torque = _torque.set(0, 0, 0);
    let groundCount = 0;

    for (let i = 0; i < 4; i++){
      const W = WHEELS[i];
      const rLocal = _rl.set(W.x, SUSP_ATT_Y, W.z);
      const rWorld = _rw.copy(rLocal).applyQuaternion(q);
      const ax = car.pos.x + rWorld.x, ay = car.pos.y + rWorld.y, az = car.pos.z + rWorld.z;
      const gy = WORLD.groundHeight(ax, az);
      const rad = dmg[W.tire] <= 0.01 ? 0.30 : WHEEL_R;
      const suspRaw = ay - rad - gy;
      const contact = suspRaw < SUSP_L0;
      const suspLen = clamp(suspRaw, SUSP_MIN, SUSP_L0);
      car.suspLen[i] = suspLen;
      car.comp[i] = contact ? SUSP_L0 - suspLen : 0;
      if (!contact){ car.wasTouch[i] = false; continue; }
      groundCount++;
      const n = WORLD.groundNormal(ax, az, _n);
      const wWorld = _ww.copy(car.angVel).applyQuaternion(q);
      const vAt = _va.copy(wWorld).cross(rWorld).add(car.vel);
      const vn = vAt.dot(n);
      if (!car.wasTouch[i]){
        if (car.airTime > 0.22 && vn < -3.2) handleLanding(i, vn);
        car.wasTouch[i] = true;
      }
      const sH = dmg[W.susp] / 100;
      const kEff = SUSP_K * (0.10 + 0.90 * sH);
      const cEff = SUSP_C * (0.2 + 0.8 * sH);
      const comp = SUSP_L0 - suspLen;
      let Fs = kEff * comp - cEff * vn;
      if (suspRaw < SUSP_MIN) Fs += (SUSP_MIN - suspRaw) * SUSP_K * 2.5;
      if (Fs < 0) Fs = 0;

      const tH = dmg[W.tire] / 100;
      const blown = dmg[W.tire] <= 0.01;
      let grip = blown ? 0.12 : (0.32 + 0.68 * tH);
      if (car.mud) grip *= 0.55;
      if (car.water) grip *= 0.7;

      const steer = W.front ? car.steerAngle : 0;
      const wf = _wf.set(0, 0, -1).applyAxisAngle(YAXIS, -steer).applyQuaternion(q);
      wf.addScaledVector(n, -wf.dot(n));
      if (wf.lengthSq() < 1e-6) wf.set(0, 0, -1); wf.normalize();
      const wr = _wr.crossVectors(wf, n).normalize();
      const vfW = vAt.dot(wf), vsW = vAt.dot(wr);

      // lateral grip
      let Flat = -vsW * (MASS / 4) * 11;
      const maxLat = 1.08 * grip * Fs;
      if (Flat > maxLat) Flat = maxLat; else if (Flat < -maxLat) Flat = -maxLat;

      // longitudinal
      let Flong = FdriveTotal * W.drive;
      const bH = dmg.brakes / 100;
      const bEff = (0.30 + 0.70 * bH) * (1 - Math.min(0.85, brakeHeat / 140));
      const brakeF = brakeIn * MASS * 8.2 * 0.25 * bEff;
      const stopF = Math.abs(vfW) * (MASS / 4) / h;
      if (Math.abs(vfW) > 0.02) Flong += -Math.sign(vfW) * Math.min(brakeF, stopF * 0.9);
      // rolling resistance (+mud, blown tire)
      const rollC = 0.03 + (car.mud ? 0.17 : 0) + (car.water ? 0.22 : 0) + (blown ? 0.95 : 0);
      Flong += -Math.sign(vfW) * Math.min(Math.abs(vfW) * (MASS / 4) / h, rollC * Fs);
      // blown tire drags the car toward its own side
      if (blown && Math.abs(vfW) > 1) Flat += (W.x < 0 ? -1 : 1) * 0.14 * Fs * clamp(Math.abs(vfW) / 7, 0, 1);
      // traction clamp
      const maxLong = (1.18 * grip * Fs) + brakeF;
      if (Flong > maxLong) Flong = maxLong; else if (Flong < -maxLong) Flong = -maxLong;

      _Fw.copy(n).multiplyScalar(Fs).addScaledVector(wf, Flong).addScaledVector(wr, Flat);
      _Fl.copy(_Fw).applyQuaternion(qInv);
      torque.add(_rl2.copy(rLocal).cross(_Fl));
      car.vel.addScaledVector(_Fw, h * INV_M);
      car.wheelSpin[i] += (vfW / rad) * h;
    }

    // anti-roll bars
    for (let a = 0; a < 2; a++){
      const iL = a * 2, iR = a * 2 + 1;
      if (car.wasTouch[iL] && car.wasTouch[iR]){
        const F = clamp((car.comp[iL] - car.comp[iR]) * ARB_K, -6500, 6500);
        for (let s = 0; s < 2; s++){
          const wi = s === 0 ? iL : iR, f = s === 0 ? F : -F;
          const W = WHEELS[wi];
          _rl2.set(W.x, SUSP_ATT_Y, W.z);
          _Fl.set(0, f, 0);
          torque.add(_J.copy(_rl2).cross(_Fl));
          car.vel.addScaledVector(_upW, f * h * INV_M);
        }
      }
    }

    // angular integration
    const damp = groundCount > 0 ? 1.35 : 0.3;
    car.angVel.multiplyScalar(Math.max(0, 1 - damp * h));
    car.angVel.x += torque.x * INV_I.x * h;
    car.angVel.y += torque.y * INV_I.y * h;
    car.angVel.z += torque.z * INV_I.z * h;
    const am = car.angVel.length();
    if (am > 7) car.angVel.multiplyScalar(7 / am);
    _wq.set(car.angVel.x * h * 0.5, car.angVel.y * h * 0.5, car.angVel.z * h * 0.5, 0);
    _dq.copy(q).multiply(_wq);
    q.set(q.x + _dq.x, q.y + _dq.y, q.z + _dq.z, q.w + _dq.w).normalize();
    car.pos.addScaledVector(car.vel, h);

    // ---- body / roof ground contact ----
    if (bodyCrashCool > 0) bodyCrashCool -= h;
    for (let b = 0; b < BODY_PTS.length; b++){
      const pt = BODY_PTS[b];
      const wx = car.pos.x + q.x * 0 + (pt[0] * (1 - 2 * (q.y * q.y + q.z * q.z)) + pt[1] * 2 * (q.x * q.y - q.z * q.w) + pt[2] * 2 * (q.x * q.z + q.y * q.w));
      const wy = car.pos.y + (pt[0] * 2 * (q.x * q.y + q.z * q.w) + pt[1] * (1 - 2 * (q.x * q.x + q.z * q.z)) + pt[2] * 2 * (q.y * q.z - q.x * q.w));
      const wz = car.pos.z + (pt[0] * 2 * (q.x * q.z - q.y * q.w) + pt[1] * 2 * (q.y * q.z + q.x * q.w) + pt[2] * (1 - 2 * (q.x * q.x + q.y * q.y)));
      const gy = WORLD.groundHeight(wx, wz);
      if (wy < gy){
        const n = WORLD.groundNormal(wx, wz, _n);
        const pen = gy - wy;
        car.pos.addScaledVector(n, pen * 0.65);
        _rl2.set(wx - car.pos.x, wy - car.pos.y, wz - car.pos.z);
        const wWorld = _ww.copy(car.angVel).applyQuaternion(q);
        const vAt = _va.copy(wWorld).cross(_rl2).add(car.vel);
        const vn = vAt.dot(n);
        if (vn < 0){
          car.vel.addScaledVector(n, -vn * 1.12);
          // tangential friction
          car.vel.x *= 0.985; car.vel.z *= 0.985;
          if (vn < -4.5 && bodyCrashCool <= 0){
            bodyCrashCool = 0.4;
            const impact = -vn;
            camShake = Math.max(camShake, Math.min(0.5, impact * 0.03));
            audio.crash(impact / 7);
            hurt('body', (impact - 3.5) * 2.6);
            hurt('windshield', (impact - 5) * 1.6);
            if (impact > 8) hurt('engine', (impact - 7) * 1.5);
          }
        }
      }
    }

    // ---- world object collisions ----
    const fl2 = Math.hypot(fwd.x, fwd.z) || 1;
    const fx = fwd.x / fl2, fz = fwd.z / fl2;
    const cols = WORLD.colliders;
    for (let ci = 0; ci < cols.length; ci++){
      const C = cols[ci];
      if (C.cool > 0) C.cool -= h;
      if (Math.abs(C.x - car.pos.x) > 7 || Math.abs(C.z - car.pos.z) > 7) continue;
      for (let k = 0; k < 3; k++){
        const cz = CIRC[k];
        const off = _of.set(0, -0.1, cz).applyQuaternion(q);
        const px = car.pos.x + off.x, py = car.pos.y + off.y, pz = car.pos.z + off.z;
        if (py - 0.3 > C.top) continue;
        let dx = px - C.x, dz = pz - C.z;
        let dist = Math.hypot(dx, dz);
        const minD = C.r + 0.98;
        if (dist >= minD) continue;
        if (dist < 1e-4){ dx = -fx; dz = -fz; dist = 1; }
        const nx = dx / dist, nz = dz / dist;
        const pen = minD - dist;
        car.pos.x += nx * pen; car.pos.z += nz * pen;
        const vn = car.vel.x * nx + car.vel.z * nz;
        if (vn < 0){
          const impact = -vn;
          const jn = -(1 + 0.2) * vn;
          car.vel.x += nx * jn; car.vel.z += nz * jn;
          _J.set(nx * jn * MASS, 0, nz * jn * MASS).applyQuaternion(qInv);
          _rl2.set(0, -0.1, cz).cross(_J);
          car.angVel.x += _rl2.x * INV_I.x * 0.8; car.angVel.y += _rl2.y * INV_I.y * 0.8; car.angVel.z += _rl2.z * INV_I.z * 0.8;
          if (impact > 1.5 && C.cool <= 0){
            C.cool = 0.45;
            onImpact(impact, nx, nz, cz, px, py, pz);
          }
        }
      }
    }

    // ---- air time ----
    if (groundCount === 0) car.airTime += h; else car.airTime = 0;
    car.grounded = groundCount;

    // ---- bounds ----
    const lim = WORLD.HALF - 10;
    if (car.pos.x > lim){ car.pos.x = lim; car.vel.x = -Math.abs(car.vel.x) * 0.3; }
    if (car.pos.x < -lim){ car.pos.x = -lim; car.vel.x = Math.abs(car.vel.x) * 0.3; }
    if (car.pos.z > lim){ car.pos.z = lim; car.vel.z = -Math.abs(car.vel.z) * 0.3; }
    if (car.pos.z < -lim){ car.pos.z = -lim; car.vel.z = Math.abs(car.vel.z) * 0.3; }
    if (car.pos.y < -30) resetCarAtStart();
  }
  const CIRC = [-1.42, 0, 1.40];
  const BODY_PTS = [[-0.9,-0.5,-1.8],[0.9,-0.5,-1.8],[-0.9,-0.5,1.9],[0.9,-0.5,1.9],[0,0.9,-0.36],[-0.72,0.9,0.86],[0.72,0.9,0.86],[0,0.9,0.12],[-0.8,0.25,-0.7],[0.8,0.25,-0.7],[0,-0.5,-0.5],[0,-0.5,1.2],[-1.0,-0.1,0.1],[1.0,-0.1,0.1]];

  // =====================================================================
  //  SYSTEMS (each sim step)
  // =====================================================================
  function updateSystems(h){
    simTime += h;
    updateShift(h);

    // zone flags
    const zn = WORLD.zoneAt(car.pos.x, car.pos.z);
    car.mud = !!(zn && zn.kind === 'mud');
    car.water = !!(zn && zn.kind === 'water');

    // reverse / drive selection
    if (!shift.active){
      if (gear === -1){
        if (car.vf > -0.4 && rawGas() > 0.4) revHold += h; else revHold = 0;
        if (revHold > 0.4){ revHold = 0; requestShift(1); }
      } else if (gear >= 1){
        if (Math.abs(car.vf) < 0.5 && rawBrake() > 0.5) revHold += h; else revHold = 0;
        if (revHold > 0.55 && engineOn){ revHold = 0; requestShift(-1); }
      }
    } else revHold = 0;

    // auto shift (player is "auto", character shifts manually)
    if (!shift.active && engineOn){
      if (gear >= 1){
        if (car.throttle > 0.15 && rpm > 3550 + (gear >= 3 ? 200 : 0) && gear < 5) requestShift(gear + 1);
        else if (gear > 1 && rpm < 1320) requestShift(gear - 1);
      }
    }

    // engine stall conditions
    if (engineOn){
      if (dmg.engine <= 0) stall('엔진 파손 — 시동 정지');
      else if (fuel <= 0) stall('연료 소진 — 시동 정지');
      else if (dmg.battery <= 0) stall('배터리 방전 — 시동 정지');
      else if (fire.on && fire.intensity > 0.78) stall('엔진 화재 — 시동 정지');
    }

    // coolant temperature
    const radH = dmg.radiator / 100;
    const load = engineOn ? (car.throttle * 0.24 + (rpm / 6500) * 0.17 + (car.mud ? 0.09 : 0)) : 0;
    const heatIn = load * (1 + (1 - radH) * 6.5) * (dmg.oil < 40 ? 1.15 : 1) + (fire.on ? 0.9 * fire.intensity : 0);
    const cool = (temp - 25) * (0.00045 + 0.0026 * radH) + (car.water ? 0.25 : 0);
    temp = clamp(temp + (heatIn - cool) * h, 20, 145);
    if (temp > 108) hurt('engine', (temp - 108) * 0.15 * h);

    // oil leak & low oil
    if (oilLeak > 0) dmg.oil = Math.max(0, dmg.oil - oilLeak * h);
    if (dmg.oil < 40 && engineOn){
      hurt('engine', (1 - dmg.oil / 40) * 1.2 * h);
      temp += (1 - dmg.oil / 40) * 0.32 * h;
    }
    const oilF = dmg.oil < 50 ? 0.12 + 0.88 * Math.pow(dmg.oil / 50, 2) : 1;
    oilPress = clamp((1.75 + (rpm / 6500) * 3.6) * oilF * (engineOn ? 1 : 0), 0, 7);

    // brake heat
    const brakeIn = gear === -1 ? car.throttle : car.brake;
    brakeHeat = clamp(brakeHeat + (brakeIn * Math.abs(car.vf) * 0.5 * (0.6 + 0.4 * (1 - dmg.brakes / 100)) - brakeHeat * 0.085) * h, 0, 180);
    if (brakeHeat > 100) hurt('brakes', (brakeHeat - 100) * 0.05 * h);

    // over-rev wear
    if (engineOn && rpm > 5250 && car.throttle > 0.3){
      hurt('engine', (rpm - 5200) / 1000 * 3.2 * h);
      hurt('gearbox', (rpm - 5200) / 1000 * 0.9 * h);
    }

    // fuel
    if (engineOn) fuel = Math.max(0, fuel - ((0.012 + car.throttle * 0.045) + (fire.on ? 0.4 + 2.0 * fire.intensity : 0)) * h);

    // hazard patches (sharp rocks)
    const spd = Math.abs(car.vf);
    for (let i = 0; i < WORLD.zones.length; i++){
      const zz = WORLD.zones[i];
      if (zz.kind !== 'hazard') continue;
      const dx = car.pos.x - zz.x, dz = car.pos.z - zz.z;
      if (dx*dx + dz*dz < (zz.r + 1.2) * (zz.r + 1.2) && spd > 4.5 && car.grounded > 0){
        for (let w = 0; w < 4; w++){
          if (!car.wasTouch[w]) continue;
          hurt(WHEELS[w].tire, (spd - 3.2) * 3.1 * h);
          hurt(WHEELS[w].susp, Math.max(0, spd - 6) * 0.95 * h);
        }
        hazardSparkT -= h;
        if (hazardSparkT <= 0){
          hazardSparkT = 0.09;
          const p = new V3(car.pos.x + (Math.random()-0.5)*1.6, car.pos.y - 0.9, car.pos.z + (Math.random()-0.5)*2.6);
          for (let k = 0; k < 3; k++) WORLD.Particles.spawn({ add: true, x: p.x, y: WORLD.groundHeight(p.x, p.z) + 0.1, z: p.z, vx: car.vel.x*0.4 + (Math.random()-0.5)*4, vy: 0.8 + Math.random()*2.5, vz: car.vel.z*0.4 + (Math.random()-0.5)*4, life: 0.3, size: 0.09, color: 0xffc860, alpha: 1, grav: -9 });
          camShake = Math.max(camShake, 0.035);
        }
      }
    }

    // water & camp
    if (car.water && fire.on){
      douse(1, '💧 강물에 입수 — 화재 진화!');
    }
    updateFire(h);
    if (WORLD.inCamp(car.pos.x, car.pos.z) && Math.abs(car.vf) < 3.0){
      if (!campActive){ campActive = true; toast('🛠️ 베이스캠프 정비소 — 자동 정비 시작', 'info'); }
      let need = false;
      for (let i = 0; i < PARTS.length; i++){
        const p = PARTS[i];
        if (dmg[p] < 100){ dmg[p] = Math.min(100, dmg[p] + 55 * h); need = true; if (dmg[p] >= 99) warned[p] = false; }
      }
      if (fire.on){ fire.intensity = Math.max(0, fire.intensity - 0.9 * h); if (fire.intensity <= 0.02){ fire.on = false; fire.burned = false; toast('💧 정비소에서 화재 진화 완료', 'good'); } }
      if (fire.burned && !fire.on) fire.burned = false;
      oilLeak = 0;
      if (dmg.oil < 100){ dmg.oil = Math.min(100, dmg.oil + 70 * h); need = true; }
      if (temp > 82){ temp = Math.max(82, temp - 25 * h); need = true; }
      if (fuel < 100){ fuel = Math.min(100, fuel + 30 * h); need = true; }
      brakeHeat = Math.max(0, brakeHeat - 60 * h);
      if (extCount < 3) extCount = Math.min(3, extCount + 0.6 * h);
      if (!engineOn && dmg.engine > 55 && fuel > 5 && dmg.battery > 5 && !fire.burned) restartEngine(true);
      if (need) campDoneTimer = 0.7;
      else if (campDoneTimer > 0){
        campDoneTimer -= h;
        if (campDoneTimer <= 0 && !campDoneToast){ campDoneToast = true; toast('✅ 정비소 정비 완료 — 모든 부품 정상!', 'good'); audio.repair(); updateExtUI(); }
      }
      updateExtUI();
    } else if (campActive && !WORLD.inCamp(car.pos.x, car.pos.z)){
      campActive = false; campDoneToast = false; campDoneTimer = 0;
    }

    // warnings + beeps
    warnings = computeWarnings();
    const flashPhase = Math.sin(simTime * 18) > -0.15;
    lastFlashPhase = flashPhase;
    beepT -= h;
    if (beepT <= 0){
      const crit = fire.on || warnings.temp.on || warnings.oil.flash || warnings.batt.flash || !engineOn;
      if (crit){ audio.beep(fire.on || temp > 114 || !engineOn); beepT = fire.on ? 0.7 : 1.1; }
    }
    odometer += Math.abs(car.vf) * h;
  }

  function updateFire(h){
    if (!fire.on){
      if (!fire.burned){
        if (temp > 117 && dmg.engine < 55){ fire.heatT += h; if (fire.heatT > 1.4) igniteNow('엔진 과열'); }
        else fire.heatT = Math.max(0, fire.heatT - h * 0.5);
        if (dmg.oil < 45 && temp > 104){ fire.oilT += h; if (fire.oilT > 1.6) igniteNow('오일 누유 과열'); }
        else fire.oilT = 0;
      }
      return;
    }
    fire.intensity = Math.min(1, fire.intensity + h * (0.045 + 0.045 * (1 - dmg.engine / 100) + (dmg.oil < 50 ? 0.02 : 0)));
    hurt('engine', (1.6 + 8.0 * fire.intensity) * h);
    hurt('body', 1.1 * fire.intensity * h);
    if (fire.intensity >= 1 && !fire.burned){
      fire.burned = true; fire.intensity = 0.55;
      audio.explosion(); camShake = Math.max(camShake, 0.7);
      toast('💥 전소! 차량이 불탔습니다 — 🔧 수리로 복구하세요', 'fire');
      hurt('engine', 100, true); hurt('body', 35, true);
      const p = localToWorld(0, 0.5, -1.2, new V3());
      for (let i = 0; i < 40; i++){
        WORLD.Particles.spawn({ add: true, x: p.x + (Math.random()-0.5), y: p.y + Math.random()*0.6, z: p.z + (Math.random()-0.5), vx: (Math.random()-0.5)*10, vy: 2 + Math.random()*7, vz: (Math.random()-0.5)*10, life: 0.6 + Math.random()*0.5, size: 0.45, grow: 0.8, color: i%3===0 ? 0xffe066 : (i%3===1 ? 0xff8a1a : 0xff3b0a), alpha: 1, grav: -2, drag: 0.8 });
      }
      for (let i = 0; i < 26; i++){
        WORLD.Particles.spawn({ x: p.x + (Math.random()-0.5)*1.5, y: p.y + Math.random(), z: p.z + (Math.random()-0.5)*1.5, vx: (Math.random()-0.5)*5, vy: 2.5 + Math.random()*4, vz: (Math.random()-0.5)*5, life: 2.4 + Math.random(), size: 0.8, grow: 1.8, color: i%2 ? 0x141414 : 0x242220, alpha: 0.7, drag: 0.7 });
      }
    }
  }

  function localToWorld(x, y, z, out){
    return out.set(x, y, z).applyQuaternion(car.quat).add(car.pos);
  }

  function simStep(h){
    updateInputs(h);
    physicsStep(h);
    updateSystems(h);
  }

  // =====================================================================
  //  CAMERA
  // =====================================================================
  let camYaw = Math.PI, camPos = new V3(), snapCam = true, camFov = 60;
  const eye = new V3(-0.42, 0.565, -0.045); let eyePitch = 0.24; let fov1 = 68, fov3 = 58;
  const _eye = new V3(), _want = new V3(), _look = new V3(), _camF = new V3();
  const camEuler = new THREE.Euler(0, 0, 0, 'XYZ'), _q1 = new THREE.Quaternion();

  function layoutCamera(){
    const w = window.innerWidth, h = window.innerHeight;
    const aspect = w / Math.max(1, h);
    renderer.setSize(w, h, false);
    camera.aspect = aspect;
    const portrait = aspect < 0.85, mid = aspect < 1.5;
    if (portrait){ eye.set(-0.42, 0.68, 0.34); eyePitch = 0.20; fov1 = 74; fov3 = 68; }
    else if (mid){ eye.set(-0.42, 0.62, 0.12); eyePitch = 0.24; fov1 = 72; fov3 = 62; }
    else { eye.set(-0.42, 0.60, -0.045); eyePitch = 0.27; fov1 = 68; fov3 = 58; }
    camera.updateProjectionMatrix();
  }

  function snapCamera(){
    const f = _camF.set(0, 0, -1).applyQuaternion(car.quat);
    camYaw = Math.atan2(f.x, f.z);
    camPos.set(car.pos.x - f.x * 7.4, car.pos.y + 3.05, car.pos.z - f.z * 7.4);
    snapCam = true;
  }

  function updateCamera(dt){
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const f = _camF.set(0, 0, -1).applyQuaternion(car.quat);
    if (firstPerson){
      if (camFov !== fov1){ camFov = fov1; camera.fov = fov1; camera.updateProjectionMatrix(); }
      const vib = Math.abs(rpm - 850) / 5000 * 0.003 + Math.abs(car.vf) * 0.00025;
      _eye.copy(eye);
      if (vib > 0.0002){ _eye.x += (Math.random() - 0.5) * vib * 2; _eye.y += (Math.random() - 0.5) * vib * 2; }
      _eye.applyQuaternion(car.quat).add(car.pos);
      camera.position.copy(_eye);
      camEuler.set(-eyePitch + (Math.random() - 0.5) * vib * 3, 0, (Math.random() - 0.5) * vib * 2.5);
      camera.quaternion.copy(car.quat).multiply(_q1.setFromEuler(camEuler));
    } else {
      if (camFov !== fov3){ camFov = fov3; camera.fov = fov3; camera.updateProjectionMatrix(); }
      const heading = Math.atan2(f.x, f.z);
      let dy = heading - camYaw;
      while (dy > Math.PI) dy -= TAU; while (dy < -Math.PI) dy += TAU;
      camYaw += dy * (1 - Math.exp(-(snapCam ? 60 : 3.6) * dt));
      const portrait = aspect < 0.85;
      const dist = portrait ? 8.3 : 7.4, hgt = portrait ? 3.5 : 3.05;
      const bx = -Math.sin(camYaw), bz = -Math.cos(camYaw);
      _want.set(car.pos.x + bx * dist, car.pos.y + hgt, car.pos.z + bz * dist);
      camPos.lerp(_want, 1 - Math.exp(-(snapCam ? 60 : 5.5) * dt));
      snapCam = false;
      const gy = WORLD.groundHeight(camPos.x, camPos.z) + 1.25;
      if (camPos.y < gy) camPos.y = gy;
      camera.position.copy(camPos);
      _look.set(car.pos.x + f.x * 1.9, car.pos.y + 0.7, car.pos.z + f.z * 1.9);
      camera.lookAt(_look);
    }
    // shake
    if (camShake > 0.0006){
      const s = camShake * 0.55;
      camera.position.x += (Math.random() - 0.5) * s;
      camera.position.y += (Math.random() - 0.5) * s;
      camera.rotation.z += (Math.random() - 0.5) * s * 0.09;
      camShake *= Math.exp(-5.5 * dt);
    } else camShake = 0;
  }

  function setFirstPerson(v){
    firstPerson = !!v;
    $('camLabel').textContent = firstPerson ? '3인칭' : '1인칭';
    helmetGrp.visible = !firstPerson; driverBody.visible = !firstPerson; seatDriver.visible = !firstPerson;
    $('hudPill').classList.toggle('hidden', firstPerson);
    camFov = -1;
    if (!firstPerson){ snapCamera(); }
    drawDashNow();
  }
  function toggleCam(){ audio.unlock(); audio.click(); setFirstPerson(!firstPerson); }

  // =====================================================================
  //  VISUAL UPDATE
  // =====================================================================
  const handLPos = new V3(), handRPos = new V3(), rimRest = new V3(), knobLocal = new V3();
  const elbowL = new V3(), elbowR = new V3(), tmpA = new V3(), tmpB = new V3();
  const LEVER_LEN = 0.215;
  function rimPoint(a, out){
    return out.copy(WHEEL_C).addScaledVector(W_EX, Math.cos(a) * RIM_R).addScaledVector(W_EY, Math.sin(a) * RIM_R).addScaledVector(W_EZ, 0.035);
  }

  let dustAcc = 0, smokeAcc = 0, burnAcc = 0, fsmokeAcc = 0, steamAcc = 0, oilAcc = 0, exhaustAcc = 0, sprayAcc = 0;
  const _p = new V3(), _v = new V3();

  function spawnDust(dt){
    const spd = Math.abs(car.vf);
    if (car.grounded === 0 || spd < 2.2){ dustAcc = 0; return; }
    const rate = spd * 1.25 + car.throttle * 9 + 4;
    dustAcc += dt * rate;
    while (dustAcc > 1){
      dustAcc -= 1;
      const wi = Math.floor(Math.random() * 4);
      if (!car.wasTouch[wi]) continue;
      const W = WHEELS[wi];
      localToWorld(W.x + (Math.random() - 0.5) * 0.3, -0.92, W.z + (Math.random() - 0.5) * 0.4, _p);
      const mud = car.mud;
      WORLD.Particles.spawn({
        x: _p.x, y: _p.y + 0.1, z: _p.z,
        vx: car.vel.x * 0.22 + (Math.random() - 0.5) * 1.6, vy: 0.5 + Math.random() * 1.1, vz: car.vel.z * 0.22 + (Math.random() - 0.5) * 1.6,
        life: 0.9 + Math.random() * 0.7, size: 0.45 + Math.random() * 0.3, grow: 1.5,
        color: mud ? 0x4a361f : (car.water ? 0x9cc4d2 : 0xbfa77e), alpha: mud ? 0.7 : 0.36, drag: 1.4, grav: 0.25
      });
    }
  }

  function spawnEffects(dt){
    spawnDust(dt);
    // exhaust smoke when engine damaged
    if (dmg.engine < 62 || rpm > 5900){
      exhaustAcc += dt * (dmg.engine < 62 ? 16 : 8);
      while (exhaustAcc > 1){
        exhaustAcc -= 1;
        localToWorld(0.55, -0.42, 1.98, _p);
        WORLD.Particles.spawn({ x: _p.x, y: _p.y, z: _p.z, vx: car.vel.x*0.5 + (Math.random()-0.5)*0.4, vy: 0.6 + Math.random()*0.6, vz: car.vel.z*0.5 + (Math.random()-0.5)*0.4, life: 1.0 + Math.random()*0.6, size: 0.22, grow: 1.0, color: dmg.engine < 35 ? 0x1a1a1a : 0x555555, alpha: 0.42, drag: 0.9 });
      }
    }
    // radiator steam
    if ((dmg.radiator < 55 && temp > 88) || temp > 101){
      steamAcc += dt * (14 + (temp - 90) * 0.5);
      while (steamAcc > 1){
        steamAcc -= 1;
        localToWorld((Math.random()-0.5) * 1.0, 0.34, -1.78 + Math.random()*0.3, _p);
        WORLD.Particles.spawn({ x: _p.x, y: _p.y, z: _p.z, vx: car.vel.x*0.4 + (Math.random()-0.5)*0.7, vy: 1.3 + Math.random()*1.4, vz: car.vel.z*0.4 + (Math.random()-0.5)*0.7, life: 1.1 + Math.random()*0.8, size: 0.3, grow: 1.3, color: 0xeef2f4, alpha: 0.42, drag: 1.0, grav: 0.4 });
      }
    }
    // oil drips
    if (oilLeak > 0){
      oilAcc += dt * (oilLeak * 7);
      while (oilAcc > 1){
        oilAcc -= 1;
        localToWorld((Math.random()-0.5) * 0.8, -0.52, -1.1 + Math.random()*0.6, _p);
        WORLD.Particles.spawn({ x: _p.x, y: _p.y, z: _p.z, vx: car.vel.x*0.3, vy: -1.5, vz: car.vel.z*0.3, life: 0.7, size: 0.14, grow: 0.05, color: 0x0c0b0a, alpha: 0.85, grav: -9 });
      }
    }
    // ---- FIRE ----
    if (fire.on){
      const fi = fire.intensity;
      burnAcc += dt * (18 + 62 * fi);
      while (burnAcc > 1){
        burnAcc -= 1;
        localToWorld((Math.random()-0.5) * 1.1, 0.26 + Math.random()*0.16, -1.62 + Math.random() * 0.85, _p);
        const cols = [0xffe066, 0xffa526, 0xff6412, 0xff3b08];
        WORLD.Particles.spawn({
          add: true, x: _p.x, y: _p.y, z: _p.z,
          vx: car.vel.x * 0.32 + (Math.random()-0.5) * 1.3, vy: 1.5 + Math.random() * (1.8 + fi * 1.5), vz: car.vel.z * 0.32 + (Math.random()-0.5) * 1.3,
          life: 0.3 + Math.random() * 0.4, size: (0.17 + Math.random()*0.15) * (0.75 + fi*0.5), grow: 0.85,
          color: cols[Math.floor(Math.random() * 4)], alpha: 0.78, drag: 0.9, grav: 1.2
        });
      }
      fsmokeAcc += dt * (10 + 22 * fi);
      while (fsmokeAcc > 1){
        fsmokeAcc -= 1;
        localToWorld((Math.random()-0.5) * 1.0, 0.45 + Math.random()*0.3, -1.3 + Math.random() * 0.7, _p);
        WORLD.Particles.spawn({
          x: _p.x, y: _p.y, z: _p.z,
          vx: car.vel.x * 0.3 + 0.5 + (Math.random()-0.5) * 0.6, vy: 2.0 + Math.random() * 1.8, vz: car.vel.z * 0.3 + 0.3 + (Math.random()-0.5) * 0.6,
          life: 1.5 + Math.random() * 1.2, size: 0.4 + Math.random()*0.2, grow: 1.3,
          color: Math.random() < 0.5 ? 0x151515 : 0x262321, alpha: 0.58, drag: 0.55, grav: 0.5
        });
      }
      // embers
      if (Math.random() < fi * 0.7){
        localToWorld((Math.random()-0.5) * 1.0, 0.5, -1.3 + Math.random()*0.7, _p);
        WORLD.Particles.spawn({ add: true, x: _p.x, y: _p.y, z: _p.z, vx: car.vel.x*0.3 + (Math.random()-0.5)*2.2, vy: 2.4 + Math.random()*2.6, vz: car.vel.z*0.3 + (Math.random()-0.5)*2.2, life: 0.7 + Math.random()*0.5, size: 0.075, color: 0xffd24a, alpha: 1, grav: -1.6, drag: 0.4 });
      }
    }
    // extinguisher spray
    if (sprayT > 0){
      sprayT -= dt;
      sprayAcc += dt * 70;
      while (sprayAcc > 1){
        sprayAcc -= 1;
        localToWorld((Math.random()-0.5) * 1.2, 0.4 + Math.random()*0.25, -1.2 + (Math.random()-0.5)*0.9, _p);
        WORLD.Particles.spawn({ x: _p.x, y: _p.y, z: _p.z, vx: car.vel.x*0.4 + (Math.random()-0.5)*2.4, vy: 1.2 + Math.random()*2.0, vz: car.vel.z*0.4 + (Math.random()-0.5)*2.4, life: 0.45 + Math.random()*0.35, size: 0.24, grow: 1.6, color: 0xe6eef2, alpha: 0.55, drag: 1.6 });
      }
    }
  }

  function updateVisual(dt){
    vTime += dt;
    carGroup.position.copy(car.pos); carGroup.quaternion.copy(car.quat);

    // wheels
    for (let i = 0; i < 4; i++){
      const W = WHEELS[i], piv = wheelPivots[i], sp = wheelSpins[i];
      piv.position.y = SUSP_ATT_Y - car.suspLen[i];
      piv.rotation.y = W.front ? -car.steerAngle : 0;
      sp.rotation.x = car.wheelSpin[i];
      const ti = dmg[W.tire] / 100;
      const blown = ti <= 0.01;
      sp.scale.set(blown ? 1.16 : 1, blown ? 0.68 : (ti < 0.45 ? 0.9 : 1), 1);
      piv.rotation.z = blown && car.wasTouch[i] ? Math.sin(car.wheelSpin[i] * 0.6) * 0.05 : 0;
    }

    // steering wheel
    steerSpin.rotation.z = -car.steerAngle * 14.1;
    updateArms();

    // lever & knob
    knobLocal.set(LEVER_PIVOT.x + shift.lever.x, LEVER_PIVOT.y + LEVER_LEN, LEVER_PIVOT.z + shift.lever.y);
    placeLimb(leverRod, LEVER_PIVOT, tmpA.copy(knobLocal).add(tmpB.set(0, -0.02, 0)));
    leverKnob.position.copy(knobLocal);

    // bumpers sag with body damage
    const bd = dmg.body / 100;
    const sag = bd < 0.7 ? (0.7 - bd) / 0.7 : 0;
    bumperF.rotation.x = sag * 0.32; bumperF.position.y = -0.16 - sag * 0.09; bumperF.position.z = -1.97 + sag * 0.05;
    bumperR.rotation.x = -sag * 0.24; bumperR.position.y = -0.14 - sag * 0.07; bumperR.position.z = 1.99 - sag * 0.04;
    // brake lights
    const braking = (gear !== -1 ? car.brake : car.throttle) > 0.08 || input.keyHand;
    const tl = braking ? 1.9 : 0.65;
    M.taillight.emissiveIntensity = tl;
    // headlights dim with battery
    M.headlight.emissiveIntensity = dmg.battery < 45 ? (0.3 + 0.9 * (dmg.battery / 45)) * (Math.random() < 0.08 ? 0.4 : 1) : 1.5;

    // blob shadow
    const bg = WORLD.groundHeight(car.pos.x, car.pos.z) + 0.09;
    blob.position.set(car.pos.x, bg, car.pos.z);
    const upness = clamp(1 - (car.pos.y - bg) / 8, 0.25, 1);
    blob.material.opacity = 0.85 * upness;
    blob.scale.setScalar(0.75 + 0.25 * upness);

    // fire light + vignette
    if (fire.on){
      if (!fireLight.parent) scene.add(fireLight);
      localToWorld(0, 0.72, -1.2, fireLight.position);
      fireLight.intensity = fire.intensity * (3.4 + Math.sin(vTime * 27) * 0.8 + Math.random() * 0.7);
      fireLight.distance = 18 + 10 * fire.intensity;
    } else if (fireLight.parent){ scene.remove(fireLight); }
    const fv = $('fireVignette');
    if (fire.on) fv.style.opacity = (0.3 + fire.intensity * 0.45 + Math.sin(vTime * 21) * 0.08).toFixed(3);
    else if (fv.style.opacity !== '0') fv.style.opacity = '0';

    // dashboard
    dashSpeedShow += (Math.abs(car.vf) * 3.6 - dashSpeedShow) * 0.3;
    dashRpmShow += (rpm - dashRpmShow) * 0.45;
    dashAccum += dt;
    if (dashAccum > 0.032 || paused){ drawDashNow(); }
    // cracks follow damage
    if (dmg.windshield < 97 && Math.random() < 0.02) drawCracks(dmg.windshield);

    spawnEffects(dt);
    updateCamera(dt);

    // audio state
    audio.update({ rpm: rpm, throttle: Math.max(car.throttle, car.brake * (gear === -1 ? 1 : 0)), engineOn: engineOn, speed: Math.abs(car.vf), mud: car.mud, fire: fire.on ? fire.intensity : 0 }, dt);
  }

  function updateArms(){
    const phi = -car.steerAngle * 14.1;
    rimPoint(Math.PI - 0.32 + phi, handLPos);
    rimPoint(0.32 + phi, rimRest);
    const b = clamp(shiftBlend, 0, 1);
    handRPos.copy(rimRest).lerp(knobLocal, b);
    handRPos.y += Math.sin(Math.PI * b) * 0.075;
    handL.position.copy(handLPos);
    handR.position.copy(handRPos);
    handL.rotation.z = -phi * 0.35; handR.rotation.z = -phi * 0.35 * (1 - b);
    elbowL.copy(ELBOW_L_REST);
    elbowR.copy(ELBOW_R_REST).lerp(ELBOW_R_SHIFT, b);
    placeLimb(upperArmL, SHOULDER_L, elbowL);
    placeLimb(upperArmR, SHOULDER_R, elbowR);
    tmpA.copy(handLPos).sub(elbowL).normalize().multiplyScalar(-0.03).add(handLPos);
    placeLimb(forearmL, elbowL, tmpA);
    tmpB.copy(handRPos).sub(elbowR).normalize().multiplyScalar(-0.03).add(handRPos);
    placeLimb(forearmR, elbowR, tmpB);
  }

  // =====================================================================
  //  HUD : SVG diagram, pill, slider
  // =====================================================================
  const SVG_PARTS = {
    dmgEngine: 'engine', dmgRadiator: 'radiator', dmgOil: 'oil', dmgGearbox: 'gearbox', dmgBattery: 'battery',
    dmgBody: 'body', dmgWindshield: 'windshield',
    dmgTireFL: 'tireFL', dmgTireFR: 'tireFR', dmgTireRL: 'tireRL', dmgTireRR: 'tireRR',
    dmgSuspFL: 'suspFL', dmgSuspFR: 'suspFR', dmgSuspRL: 'suspRL', dmgSuspRR: 'suspRR'
  };
  const BRAKE_IDS = ['dmgBrakeFL', 'dmgBrakeFR', 'dmgBrakeRL', 'dmgBrakeRR'];
  let svgEls = null, hudAccum = 0;
  function healthColor(v){
    if (v >= 80) return '#3ec46a';
    if (v >= 50) return '#e8c531';
    if (v >= 25) return '#f08a2a';
    if (v > 0.01) return '#e8412f';
    return '#0a0a0a';
  }
  function updateSvgDiagram(){
    if (!svgEls){
      svgEls = {};
      Object.keys(SVG_PARTS).forEach(id => { svgEls[id] = $(id); });
      BRAKE_IDS.forEach(id => { svgEls[id] = $(id); });
    }
    const blink = (Math.floor(vTime * 3.2) % 2) === 0;
    let sum = 0, n = 0;
    Object.keys(SVG_PARTS).forEach(function(id){
      const p = SVG_PARTS[id]; const v = dmg[p]; sum += v; n++;
      const el = svgEls[id]; if (!el) return;
      const c = healthColor(v);
      el.setAttribute('fill', c);
      if (v <= 0.01){
        el.setAttribute('stroke', '#ff3b2f'); el.setAttribute('stroke-width', '2'); el.setAttribute('opacity', blink ? '1' : '0.28');
      } else {
        el.setAttribute('stroke', '#0c0f0a'); el.setAttribute('stroke-width', '1'); el.setAttribute('opacity', '1');
      }
    });
    BRAKE_IDS.forEach(function(id){
      const el = svgEls[id]; if (!el) return;
      el.setAttribute('fill', healthColor(dmg.brakes));
      el.setAttribute('opacity', dmg.brakes < 22 ? (blink ? '1' : '0.3') : '1');
    });
    $('dmgFire').classList.toggle('on', fire.on);
    const ov = Math.round(sum / n);
    const ovEl = $('dmgOverall');
    ovEl.textContent = ov + '%';
    ovEl.style.color = healthColor(ov);
  }

  function updateHUD(dt){
    // steering knob UI
    const track = $('steerTrack');
    const tw = track.clientWidth || 300;
    const kx = 15 + (car.steerUI * 0.5 + 0.5) * (tw - 30);
    steerKnobEl.style.left = kx.toFixed(1) + 'px';
    $('dotL').classList.toggle('on', car.steerUI < -0.8);
    $('dotR').classList.toggle('on', car.steerUI > 0.8);
    // pedals visual for keyboard too
    $('btnGas').classList.toggle('on', rawGas() > 0.05);
    $('btnBrake').classList.toggle('on', rawBrake() > 0.05);
    // pill
    const gch = shift.active && !shift.engaged ? 'N' : (gear === -1 ? 'R' : String(gear));
    $('pillSpeed').textContent = String(Math.round(Math.abs(car.vf) * 3.6));
    $('pillGear').textContent = gch;
    $('btnExt').classList.toggle('empty', extCount <= 0);
    hudAccum += dt;
    if (hudAccum > 0.1){ hudAccum = 0; updateSvgDiagram(); }
  }

  const steerKnobEl = $('steerKnob');

  function drawDashNow(){
    dashAccum = 0;
    drawDash(vTime);
    dashTex.needsUpdate = true;
  }

  // =====================================================================
  //  UI EVENTS
  // =====================================================================
  const trackEl = $('steerTrack');
  function steerFromEvent(e){
    const r = trackEl.getBoundingClientRect();
    const x = e.clientX - r.left;
    const inner = Math.max(10, r.width - 30);
    return clamp(((x - 15) / inner) * 2 - 1, -1, 1);
  }
  trackEl.addEventListener('pointerdown', function(e){
    e.preventDefault(); audio.unlock();
    if (input.dragPtr !== null) return;
    input.dragPtr = e.pointerId;
    try { trackEl.setPointerCapture(e.pointerId); } catch(err){}
    car.steerUI = steerFromEvent(e); car.steerVel = 0;
  });
  trackEl.addEventListener('pointermove', function(e){
    if (e.pointerId !== input.dragPtr) return;
    e.preventDefault();
    car.steerUI = steerFromEvent(e); car.steerVel = 0;
  });
  function trackRelease(e){
    if (e.pointerId === input.dragPtr){ input.dragPtr = null; }
  }
  trackEl.addEventListener('pointerup', trackRelease);
  trackEl.addEventListener('pointercancel', trackRelease);
  trackEl.addEventListener('lostpointercapture', trackRelease);

  function bindPedal(el, set){
    el.addEventListener('pointerdown', function(e){
      e.preventDefault(); audio.unlock();
      set.add(e.pointerId);
      try { el.setPointerCapture(e.pointerId); } catch(err){}
      el.classList.add('on');
    });
    function up(e){
      if (set.delete(e.pointerId)) set.size === 0 && el.classList.remove('on');
    }
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
    el.addEventListener('contextmenu', e => e.preventDefault());
  }
  bindPedal($('btnGas'), input.gasPtrs);
  bindPedal($('btnBrake'), input.brakePtrs);

  window.addEventListener('keydown', function(e){
    audio.unlock();
    const k = e.key.toLowerCase();
    if (k === 'w' || e.key === 'ArrowUp'){ input.keyGas = true; e.preventDefault(); }
    else if (k === 's' || e.key === 'ArrowDown'){ input.keyBrake = true; e.preventDefault(); }
    else if (k === 'a' || e.key === 'ArrowLeft'){ input.keyLeft = true; e.preventDefault(); }
    else if (k === 'd' || e.key === 'ArrowRight'){ input.keyRight = true; e.preventDefault(); }
    else if (e.key === ' '){ input.keyHand = true; e.preventDefault(); }
    else if (k === 'c'){ if (!e.repeat) toggleCam(); }
    else if (k === 'r'){ if (!e.repeat){ audio.unlock(); repairAll('key'); } }
    else if (k === 'escape'){ closeSettings(); }
  });
  window.addEventListener('keyup', function(e){
    const k = e.key.toLowerCase();
    if (k === 'w' || e.key === 'ArrowUp') input.keyGas = false;
    else if (k === 's' || e.key === 'ArrowDown') input.keyBrake = false;
    else if (k === 'a' || e.key === 'ArrowLeft') input.keyLeft = false;
    else if (k === 'd' || e.key === 'ArrowRight') input.keyRight = false;
    else if (e.key === ' ') input.keyHand = false;
  });
  window.addEventListener('blur', function(){
    input.keyGas = input.keyBrake = input.keyLeft = input.keyRight = input.keyHand = false;
    input.gasPtrs.clear(); input.brakePtrs.clear(); input.dragPtr = null;
  });

  $('btnCam').addEventListener('click', toggleCam);
  $('btnRepair').addEventListener('click', function(){ audio.unlock(); audio.click(); repairAll('btn'); });
  $('btnExt').addEventListener('click', useExtinguisher);

  function openSettings(){ paused = true; $('settingsModal').classList.remove('hidden'); }
  function closeSettings(){ paused = false; $('settingsModal').classList.add('hidden'); }
  $('btnSettings').addEventListener('click', function(){ audio.unlock(); audio.click(); if ($('settingsModal').classList.contains('hidden')) openSettings(); else closeSettings(); });
  $('btnCloseSettings').addEventListener('click', closeSettings);
  $('settingsModal').addEventListener('pointerdown', function(e){ if (e.target === $('settingsModal')) closeSettings(); });

  $('volRange').addEventListener('input', function(){
    const v = Number(this.value); $('volVal').textContent = String(v); audio.setVolume(v / 100);
  });
  Array.prototype.forEach.call(document.querySelectorAll('#sensSeg button'), function(b){
    b.addEventListener('click', function(){
      sensitivity = Number(b.dataset.sens);
      Array.prototype.forEach.call(document.querySelectorAll('#sensSeg button'), x => x.classList.toggle('on', x === b));
      toast('🛠️ 고장 민감도: ' + b.textContent, 'info');
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll('#faultGrid button'), function(b){
    b.addEventListener('click', function(){
      audio.unlock(); audio.click();
      forceFault(b.dataset.fault);
      closeSettings();
    });
  });

  // first-run hint
  setTimeout(function(){ toast('🎮 조향 ● 드래그 · 액셀/브레이크 · 🎥 시점(C) · 🔧 수리(R) · ⚙️ 설정에 강제 고장 테스트!', 'info'); }, 700);

  window.addEventListener('resize', function(){ layoutCamera(); });

  // =====================================================================
  //  INIT & MAIN LOOP
  // =====================================================================
  resetCarAtStart();
  layoutCamera();
  camPos.set(car.pos.x, car.pos.y + 3.05, car.pos.z + 7.4);
  snapCamera();
  setFirstPerson(false);
  drawDashNow();
  updateSvgDiagram();
  updateExtUI();
  warnings = computeWarnings();

  let last = performance.now();
  function frame(now){
    requestAnimationFrame(frame);
    let dt = Math.min(0.1, Math.max(0.0005, (now - last) / 1000));
    last = now;
    if (!paused){
      const steps = Math.max(1, Math.min(6, Math.ceil(dt / (1 / 60))));
      const h = dt / steps;
      for (let i = 0; i < steps; i++) simStep(h);
    }
    updateVisual(dt);
    updateHUD(dt);
    WORLD.updateParticles(dt);
    renderer.render(scene, camera);
    frameCount++;
  }
  let frameCount = 0;
  requestAnimationFrame(frame);

  // =====================================================================
  //  DEBUG / TEST API
  // =====================================================================
  window.__offroad = {
    state: function(){
      return {
        ready: true, three: THREE.REVISION, cam: firstPerson ? '1p' : '3p', helmetVisible: helmetGrp.visible,
        speed: Math.abs(car.vf) * 3.6, vf: car.vf, rpm: rpm, gear: gear, gearShow: shift.active && !shift.engaged ? 'N' : (gear === -1 ? 'R' : String(gear)),
        shifting: shift.active, shiftT: shift.t, shiftDur: shift.dur, shiftBlend: shiftBlend, shiftTo: shift.to,
        lever: [shift.lever.x, shift.lever.y], handR: [handRPos.x, handRPos.y, handRPos.z], wheelAngle: car.steerAngle * 14.1,
        steerUI: car.steerUI, steerAngle: car.steerAngle, throttle: car.throttle, brake: car.brake,
        pos: [car.pos.x, car.pos.y, car.pos.z], grounded: car.grounded, airTime: car.airTime,
        dmg: JSON.parse(JSON.stringify(dmg)), oilLeak: oilLeak, temp: temp, oilPress: oilPress, brakeHeat: brakeHeat, fuel: fuel,
        engineOn: engineOn, engineOffReason: engineOffReason,
        fire: { on: fire.on, intensity: fire.intensity, burned: fire.burned },
        ext: extCount, sensitivity: sensitivity,
        warnings: JSON.parse(JSON.stringify(warnings)), lampCount: Object.keys(warnings).filter(k => warnings[k].on).length,
        eventLog: eventLog.slice(-12), camPos: camera.position.toArray(), paused: paused, frameCount: frameCount,
        particles: WORLD.Particles.count(), svgOverall: $('dmgOverall').textContent, hudPillHidden: $('hudPill').classList.contains('hidden'),
        camLabel: $('camLabel').textContent, settingsOpen: !$('settingsModal').classList.contains('hidden'),
        fireLightOn: !!fireLight.parent, knobLeft: $('steerKnob').style.left
      };
    },
    forceFault: forceFault,
    setInput: function(o){ if ('throttle' in o) test.throttle = o.throttle; if ('brake' in o) test.brake = o.brake; if ('steer' in o) test.steer = o.steer; },
    step: function(sec){ const n = Math.round(sec * 60); for (let i = 0; i < n; i++) simStep(1 / 60); updateVisual(1 / 60); drawDashNow(); updateSvgDiagram(); updateHUD(0.2); },
    render: function(){ updateVisual(1 / 60); WORLD.updateParticles(1 / 60); renderer.render(scene, camera); },
    setPaused: function(v){ paused = !!v; },
    snap: function(){ snapCamera(); },
    toggleCam: toggleCam,
    setFirstPerson: setFirstPerson,
    repair: repairAll,
    extinguish: useExtinguisher,
    openSettings: openSettings,
    closeSettings: closeSettings,
    setSens: function(v){ sensitivity = v; },
    setWheel: function(x, z){ car.pos.set(x, WORLD.groundHeight(x, z) + 1.05, z); car.vel.set(0, 0, 0); car.angVel.set(0, 0, 0); },
    setPose: function(x, z, yaw){ car.pos.set(x, WORLD.groundHeight(x, z) + 1.0, z); car.vel.set(0, 0, 0); car.angVel.set(0, 0, 0); car.quat.setFromAxisAngle(YAXIS, yaw === undefined ? Math.PI : yaw); snapCamera(); },
    lampPixel: function(key){ const i = LAMP_ORDER.indexOf(key); const x = 322 + (i % 4) * 94 + 46, y = 14 + Math.floor(i / 4) * 48 + 7; const d = dctx.getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2]]; },
    dashPixel: function(x, y){ const d = dctx.getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2], d[3]]; },
    svgFill: function(id){ const el = $(id); return el ? el.getAttribute('fill') : null; },
    heading: function(){ const f = new V3(0, 0, -1).applyQuaternion(car.quat); return Math.atan2(f.x, f.z); },
    setCamera: function(yaw, dist){ /* noop helper */ },
    info: function(){ return { colliders: WORLD.colliders.length, zones: WORLD.zones.length, ramps: WORLD.ramps.length }; },
    _carChildren: function(){ return carGroup.children.length; },
    _setCarChild: function(i, v){ carGroup.children[i].visible = v; },
    _childName: function(i){ const c = carGroup.children[i]; return (c.geometry ? c.geometry.type : c.type) + ':' + c.position.toArray().map(v => v.toFixed(2)).join(','); }
  };
})();
