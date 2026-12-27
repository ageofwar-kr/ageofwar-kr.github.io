/* world.js — 오프로드 지형·장애물·정비소·파티클 (Three.js r128) */
(function(){
  'use strict';
  const V3 = THREE.Vector3;
  const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
  const lerp = (a,b,t)=>a+(b-a)*t;
  function smoothstep(e0,e1,x){ const t = clamp((x-e0)/(e1-e0),0,1); return t*t*(3-2*t); }
  function mulberry32(a){ return function(){ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }

  const SIZE = 560, HALF = 280;

  // ---------------- track & terrain ----------------
  function trackCenterX(z){ return Math.sin(z*0.016)*34 + Math.sin(z*0.0065+1.2)*16; }
  function trackDirX(z){ return Math.cos(z*0.016)*34*0.016 + Math.cos(z*0.0065+1.2)*16*0.0065; }
  function trackYaw(z){ return Math.atan2(trackDirX(z), 1); }

  function terrainBase(x,z){
    const tx = trackCenterX(z);
    const d = Math.abs(x - tx);
    const off = smoothstep(6, 16, d);
    const hills = Math.sin(x*0.021+0.4)*2.6 + Math.cos(z*0.017+1.1)*2.9 + Math.sin((x+z)*0.037)*0.9;
    const wall = smoothstep(26, 95, d) * (22 + Math.sin(z*0.02 + x*0.008)*6);
    const rough = smoothstep(13, 38, d) * (Math.sin(x*0.12)*0.55 + Math.cos(z*0.11)*0.5);
    return 2.5 + hills*(0.12 + 0.88*off) + wall + rough;
  }

  const camp = { x: trackCenterX(-196) + 17.0, z: -196, r: 6.5 };
  const campH = terrainBase(camp.x, camp.z);

  const zones = [];      // mud / water / hazard / camp
  const ramps = [];      // jump ramps
  const colliders = [];  // static circle colliders

  [[-150, 0.6], [-46, -0.4], [64, 0.75], [170, -0.6]].forEach(function(a){
    const z = a[0], off = a[1], yaw = trackYaw(z);
    ramps.push({ x: trackCenterX(z) + off, z: z, yaw: yaw, sy: Math.sin(yaw), cy: Math.cos(yaw), halfL: 4.4, halfW: 2.4, h: 1.45 });
  });
  // mud
  [[-118, 0], [28, 1.0], [196, -1.0]].forEach(function(a){
    zones.push({ kind:'mud', x: trackCenterX(a[0]) + a[1], z: a[0], r: 4.8, dip: 0.24 });
  });
  // water crossings
  [[-84, 0], [100, 0.5], [240, 0]].forEach(function(a){
    zones.push({ kind:'water', x: trackCenterX(a[0]) + a[1], z: a[0], r: 5.2, dip: 0.42 });
  });
  // sharp-rock hazard patches
  [[-182, 0.3], [-8, 0], [136, 0.4]].forEach(function(a){
    zones.push({ kind:'hazard', x: trackCenterX(a[0]) + a[1], z: a[0], r: 5.8, dip: 0 });
  });
  zones.push({ kind:'camp', x: camp.x, z: camp.z, r: camp.r, dip: 0 });

  function terrainH(x,z){
    let h = terrainBase(x,z);
    const cdx = x - camp.x, cdz = z - camp.z;
    const cd2 = cdx*cdx + cdz*cdz;
    if (cd2 < 144) h = lerp(campH, h, smoothstep(5.5, 12, Math.sqrt(cd2)));
    for (let i = 0; i < zones.length; i++){
      const zn = zones[i];
      if (!zn.dip) continue;
      const dx = x - zn.x, dz = z - zn.z, d2 = dx*dx + dz*dz;
      if (d2 < zn.r*zn.r){
        h -= zn.dip * (1 - smoothstep(zn.r*0.5, zn.r, Math.sqrt(d2)));
      }
    }
    return h;
  }

  function rampH(x,z){
    let h = 0;
    for (let i = 0; i < ramps.length; i++){
      const r = ramps[i];
      const dx = x - r.x, dz = z - r.z;
      if (dx*dx + dz*dz > 90) continue;
      const lz = dx*r.sy + dz*r.cy;
      const lx = dx*r.cy - dz*r.sy;
      if (Math.abs(lx) <= r.halfW && Math.abs(lz) <= r.halfL) h += r.h * (1 - Math.abs(lz)/r.halfL);
    }
    return h;
  }
  function groundHeight(x,z){ return terrainH(x,z) + rampH(x,z); }
  function groundNormal(x,z,out){
    const e = 0.5;
    const hL = groundHeight(x-e,z), hR = groundHeight(x+e,z), hD = groundHeight(x,z-e), hU = groundHeight(x,z+e);
    out.set(hL-hR, 2*e, hD-hU).normalize();
    return out;
  }
  function zoneAt(x,z){
    for (let i = 0; i < zones.length; i++){
      const zn = zones[i];
      if (zn.kind !== 'mud' && zn.kind !== 'water') continue;
      const dx = x - zn.x, dz = z - zn.z;
      if (dx*dx + dz*dz < zn.r*zn.r*0.8) return zn;
    }
    return null;
  }
  function inCamp(x,z){
    const dx = x - camp.x, dz = z - camp.z;
    return dx*dx + dz*dz < camp.r*camp.r;
  }
  function addCollider(x,z,r,top,type,extra){
    const c = Object.assign({ x:x, z:z, r:r, top:top, type:type, cool:0, dead:false, vx:0, vy:0, vz:0, spin:0, mesh:null }, extra||{});
    colliders.push(c);
    return c;
  }

  // ---------------- particles ----------------
  const P = { systems: [], tmp: null };
  function makePoints(additive, MAX){
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(MAX*3), col = new Float32Array(MAX*3), sz = new Float32Array(MAX), al = new Float32Array(MAX);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('pcolor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(sz, 1));
    geo.setAttribute('alpha', new THREE.BufferAttribute(al, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: [
        'attribute float size; attribute vec3 pcolor; attribute float alpha;',
        'varying vec3 vC; varying float vA;',
        'void main(){ vC = pcolor; vA = alpha; vec4 mv = modelViewMatrix * vec4(position, 1.0);',
        'gl_PointSize = size * (560.0 / max(1.0, -mv.z)); gl_Position = projectionMatrix * mv; }'
      ].join('\n'),
      fragmentShader: [
        'varying vec3 vC; varying float vA;',
        'void main(){ vec2 c = gl_PointCoord - vec2(0.5); float d = length(c); if (d > 0.5) discard;',
        'float a = smoothstep(0.5, 0.04, d) * vA; gl_FragColor = vec4(vC, a); }'
      ].join('\n')
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false; pts.renderOrder = 6;
    const sys = { pts: pts, geo: geo, MAX: MAX, pos: pos, col: col, sz: sz, al: al, list: [] };
    return sys;
  }
  const Particles = {
    init: function(scene){
      P.norm = makePoints(false, 680);
      P.add = makePoints(true, 460);
      scene.add(P.norm.pts); scene.add(P.add.pts);
    },
    spawn: function(o){
      const sys = o.add ? P.add : P.norm;
      if (!sys || sys.list.length >= sys.MAX) return;
      const c = o.color !== undefined ? o.color : 0xffffff;
      const r = ((c >> 16) & 255) / 255, g = ((c >> 8) & 255) / 255, b = (c & 255) / 255;
      sys.list.push({
        x: o.x, y: o.y, z: o.z, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0,
        life: o.life || 1, maxLife: o.life || 1, size: o.size || 0.4, grow: o.grow || 0,
        r: r, g: g, b: b, a: o.alpha === undefined ? 1 : o.alpha,
        grav: o.grav || 0, drag: o.drag || 0
      });
    },
    update: function(dt){
      [P.norm, P.add].forEach(function(sys){
        if (!sys) return;
        const L = sys.list;
        let n = 0;
        for (let i = 0; i < L.length; i++){
          const p = L[i];
          p.life -= dt;
          if (p.life <= 0) continue;
          p.vy += p.grav * dt;
          if (p.drag){ const dr = Math.max(0, 1 - p.drag * dt); p.vx *= dr; p.vy *= dr; p.vz *= dr; }
          p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
          p.size += p.grow * dt;
          L[n++] = p;
        }
        L.length = n;
        for (let i = 0; i < n; i++){
          const p = L[i];
          const age = 1 - p.life / p.maxLife;
          const fade = Math.min(1, age * 9) * (p.life / p.maxLife < 0.55 ? (p.life / p.maxLife) / 0.55 : 1);
          sys.pos[i*3] = p.x; sys.pos[i*3+1] = p.y; sys.pos[i*3+2] = p.z;
          sys.col[i*3] = p.r; sys.col[i*3+1] = p.g; sys.col[i*3+2] = p.b;
          sys.sz[i] = Math.max(0.01, p.size);
          sys.al[i] = p.a * fade;
        }
        sys.geo.setDrawRange(0, n);
        sys.geo.attributes.position.needsUpdate = true;
        sys.geo.attributes.pcolor.needsUpdate = true;
        sys.geo.attributes.size.needsUpdate = true;
        sys.geo.attributes.alpha.needsUpdate = true;
      });
    },
    count: function(){ return (P.norm ? P.norm.list.length : 0) + (P.add ? P.add.list.length : 0); }
  };

  // ---------------- canvas texture helper ----------------
  function canvasTex(w, h, draw){
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d');
    draw(ctx, w, h);
    const t = new THREE.CanvasTexture(cv);
    if ('sRGBEncoding' in THREE) t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    return t;
  }

  // ---------------- build world meshes ----------------
  function build(scene){
    const rnd = mulberry32(20261227);

    // --- sky dome ---
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(0x3a72b0) }, hor: { value: new THREE.Color(0xd3dee0) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 hor; varying vec3 vP; void main(){ float h = normalize(vP).y; vec3 c = mix(hor, top, clamp(pow(max(h, 0.0), 0.55), 0.0, 1.0)); if (h < 0.0) c = mix(hor, vec3(0.42, 0.43, 0.38), clamp(-h * 3.0, 0.0, 1.0)); gl_FragColor = vec4(c, 1.0); }'
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(820, 24, 12), skyMat);
    sky.renderOrder = -10; sky.frustumCulled = false;
    scene.add(sky);

    scene.fog = new THREE.Fog(0xc9d4d8, 85, 430);
    scene.add(new THREE.HemisphereLight(0xbcd6f2, 0x4a3f2c, 0.88));
    const sun = new THREE.DirectionalLight(0xfff1dc, 1.18);
    sun.position.set(70, 110, 45);
    scene.add(sun);
    scene.add(new THREE.AmbientLight(0x30342b, 0.35));

    // --- terrain mesh (vertex-coloured) ---
    const SEG = 132;
    const tg = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
    tg.rotateX(-Math.PI/2);
    const tp = tg.attributes.position;
    const colors = new Float32Array(tp.count * 3);
    const cTmp = new THREE.Color();
    for (let i = 0; i < tp.count; i++){
      const x = tp.getX(i), z = tp.getZ(i);
      const h = terrainH(x, z);
      tp.setY(i, h);
      // colour
      const tx = trackCenterX(z);
      const d = Math.abs(x - tx);
      const gx = (terrainBase(x+1.5, z) - terrainBase(x-1.5, z)) / 3;
      const gz = (terrainBase(x, z+1.5) - terrainBase(x, z-1.5)) / 3;
      const slope = Math.sqrt(gx*gx + gz*gz);
      let r = 0.35, g = 0.42, b = 0.23;                    // olive grass
      const dirt = 1 - smoothstep(3.8, 7.8, d + Math.sin(z*0.7)*0.7);
      r = lerp(r, 0.56, dirt); g = lerp(g, 0.44, dirt); b = lerp(b, 0.30, dirt);
      const rk = smoothstep(0.5, 1.15, slope);
      r = lerp(r, 0.47, rk); g = lerp(g, 0.45, rk); b = lerp(b, 0.41, rk);
      const hi = smoothstep(13, 26, h);
      r = lerp(r, 0.43, hi); g = lerp(g, 0.44, hi); b = lerp(b, 0.43, hi);
      // camp dirt
      const cd = Math.hypot(x - camp.x, z - camp.z);
      const cdirt = 1 - smoothstep(5, 12, cd);
      r = lerp(r, 0.50, cdirt); g = lerp(g, 0.45, cdirt); b = lerp(b, 0.35, cdirt);
      // zone tints
      for (let k = 0; k < zones.length; k++){
        const zn = zones[k]; const dz = Math.hypot(x - zn.x, z - zn.z);
        if (dz < zn.r){
          const t = 1 - smoothstep(zn.r*0.45, zn.r, dz);
          if (zn.kind === 'mud'){ r = lerp(r, 0.24, t); g = lerp(g, 0.18, t); b = lerp(b, 0.11, t); }
          else if (zn.kind === 'water'){ r = lerp(r, 0.16, t); g = lerp(g, 0.24, t); b = lerp(b, 0.27, t); }
          else if (zn.kind === 'hazard'){ r = lerp(r, 0.42, t*0.6); g = lerp(g, 0.41, t*0.6); b = lerp(b, 0.38, t*0.6); }
        }
      }
      const v = 0.9 + 0.16 * Math.sin(x*0.83 + z*0.71) + 0.06 * Math.sin(x*2.1 - z*1.7);
      cTmp.setRGB(clamp(r*v, 0, 1), clamp(g*v, 0, 1), clamp(b*v, 0, 1));
      cTmp.convertSRGBToLinear();
      colors[i*3] = cTmp.r; colors[i*3+1] = cTmp.g; colors[i*3+2] = cTmp.b;
    }
    tg.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    tg.computeVertexNormals();
    const terrain = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1.0, metalness: 0.0 }));
    terrain.frustumCulled = false;
    scene.add(terrain);

    // --- zone discs ---
    zones.forEach(function(zn){
      if (zn.kind === 'mud' || zn.kind === 'water'){
        const g = new THREE.CircleGeometry(zn.r * 0.68, 30); g.rotateX(-Math.PI/2);
        const m = zn.kind === 'mud'
          ? new THREE.MeshStandardMaterial({ color: 0x40301c, roughness: 0.22, metalness: 0.15, transparent: true, opacity: 0.94 })
          : new THREE.MeshStandardMaterial({ color: 0x3a7f95, roughness: 0.06, metalness: 0.35, transparent: true, opacity: 0.8, emissive: 0x082430, emissiveIntensity: 0.6 });
        const disc = new THREE.Mesh(g, m);
        disc.position.set(zn.x, terrainH(zn.x, zn.z) + 0.06, zn.z);
        disc.renderOrder = 1;
        scene.add(disc);
      }
    });

    // --- jump ramps (two slanted wedges meeting at a peak) ---
    const matRamp = new THREE.MeshStandardMaterial({ color: 0x6b5a3c, roughness: 0.85, metalness: 0.05 });
    const matRampEdge = new THREE.MeshStandardMaterial({ color: 0xd97a1c, roughness: 0.7, metalness: 0.1 });
    ramps.forEach(function(r){
      const grp = new THREE.Group();
      const baseY = terrainH(r.x, r.z);
      grp.position.set(r.x, baseY, r.z);
      grp.rotation.y = r.yaw;
      const slopeLen = Math.hypot(r.halfL, r.h);
      const ang = Math.atan2(r.h, r.halfL);
      for (let s = -1; s <= 1; s += 2){
        const w = new THREE.Mesh(new THREE.BoxGeometry(r.halfW*2, 0.16, slopeLen), matRamp);
        w.position.set(0, r.h/2 - 0.02, s * r.halfL/2);
        w.rotation.x = s * ang;
        grp.add(w);
        // hazard stripe on the side rails
        for (let e = -1; e <= 1; e += 2){
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, slopeLen), matRampEdge);
          rail.position.set(e * (r.halfW - 0.05), r.h/2 + 0.06, s * r.halfL/2);
          rail.rotation.x = s * ang;
          grp.add(rail);
        }
      }
      scene.add(grp);
    });

    // --- rocks (boulders) + colliders ---
    const rockSpots = [];
    for (let z = -244; z <= 244; z += 9.5){
      if (rnd() < 0.42) continue;
      const side = rnd() < 0.5 ? -1 : 1;
      const d = 5.0 + rnd() * 4.2;
      const x = trackCenterX(z) + side * d;
      const zz = z + (rnd()-0.5)*5;
      // skip camp / ramps / mud / water
      if (Math.hypot(x - camp.x, zz - camp.z) < 15) continue;
      let bad = false;
      for (let k = 0; k < zones.length; k++){
        const zn = zones[k];
        if ((zn.kind === 'mud' || zn.kind === 'water' || zn.kind === 'hazard') && Math.hypot(x-zn.x, zz-zn.z) < zn.r + 2.5) bad = true;
      }
      for (let k = 0; k < ramps.length; k++){
        const rr = ramps[k];
        if (Math.hypot(x - rr.x, zz - rr.z) < 7.5) bad = true;
      }
      if (bad) continue;
      const s = 0.75 + rnd() * 1.25;
      rockSpots.push({ x: x, z: zz, s: s, rot: rnd()*Math.PI*2, col: 0.42 + rnd()*0.16 });
    }
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0.02, flatShading: true });
    const rockIM = new THREE.InstancedMesh(rockGeo, rockMat, rockSpots.length);
    rockIM.frustumCulled = false;
    const dummy = new THREE.Object3D();
    rockSpots.forEach(function(rs, i){
      const gy = terrainH(rs.x, rs.z);
      dummy.position.set(rs.x, gy + rs.s*0.42, rs.z);
      dummy.rotation.set(rnd()*0.5, rs.rot, rnd()*0.4);
      dummy.scale.set(rs.s*1.12, rs.s*0.82, rs.s);
      dummy.updateMatrix();
      rockIM.setMatrixAt(i, dummy.matrix);
      cTmp.setRGB(rs.col, rs.col*0.97, rs.col*0.92); cTmp.convertSRGBToLinear();
      rockIM.setColorAt(i, cTmp);
      addCollider(rs.x, rs.z, rs.s*0.98, gy + rs.s*1.25, 'rock');
    });
    rockIM.instanceMatrix.needsUpdate = true;
    if (rockIM.instanceColor) rockIM.instanceColor.needsUpdate = true;
    scene.add(rockIM);

    // --- sharp rocks in hazard patches ---
    const sharpSpots = [];
    zones.forEach(function(zn){
      if (zn.kind !== 'hazard') return;
      for (let i = 0; i < 20; i++){
        const a = rnd()*Math.PI*2, rr = Math.sqrt(rnd()) * zn.r * 0.8;
        sharpSpots.push({ x: zn.x + Math.cos(a)*rr, z: zn.z + Math.sin(a)*rr, s: 0.16 + rnd()*0.22, rot: rnd()*6, tilt: (rnd()-0.5)*0.7 });
      }
    });
    const sharpGeo = new THREE.ConeGeometry(0.55, 1, 5); sharpGeo.translate(0, 0.5, 0);
    const sharpMat = new THREE.MeshStandardMaterial({ color: 0x6b6a66, roughness: 0.9, flatShading: true });
    const sharpIM = new THREE.InstancedMesh(sharpGeo, sharpMat, sharpSpots.length);
    sharpIM.frustumCulled = false;
    sharpSpots.forEach(function(ss, i){
      const gy = terrainH(ss.x, ss.z);
      dummy.position.set(ss.x, gy - 0.02, ss.z);
      dummy.rotation.set(ss.tilt, ss.rot, ss.tilt*0.7);
      dummy.scale.set(ss.s*1.6, ss.s*2.4, ss.s*1.6);
      dummy.updateMatrix();
      sharpIM.setMatrixAt(i, dummy.matrix);
    });
    sharpIM.instanceMatrix.needsUpdate = true;
    scene.add(sharpIM);

    // --- trees (instanced trunk + 2 foliage cones) ---
    const treeSpots = [];
    for (let z = -252; z <= 252; z += 5.2){
      for (let side = -1; side <= 1; side += 2){
        if (rnd() < 0.5) continue;
        const d = 9.5 + rnd() * 46;
        const x = trackCenterX(z) + side * d;
        const zz = z + (rnd()-0.5)*4.5;
        if (Math.abs(x) > 268 || Math.abs(zz) > 268) continue;
        if (Math.hypot(x - camp.x, zz - camp.z) < 16) continue;
        let bad = false;
        for (let k = 0; k < zones.length; k++){
          const zn = zones[k];
          if (Math.hypot(x - zn.x, zz - zn.z) < zn.r + 1.5) bad = true;
        }
        for (let k = 0; k < ramps.length; k++) if (Math.hypot(x - ramps[k].x, zz - ramps[k].z) < 6) bad = true;
        if (bad) continue;
        treeSpots.push({ x: x, z: zz, s: 0.8 + rnd()*0.75, h: rnd() });
      }
    }
    const trunkGeo = new THREE.CylinderGeometry(0.15, 0.26, 1, 6); trunkGeo.translate(0, 0.5, 0);
    const folGeoA = new THREE.ConeGeometry(1, 1, 7); folGeoA.translate(0, 0.5, 0);
    const folGeoB = new THREE.ConeGeometry(1, 1, 7); folGeoB.translate(0, 0.5, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x46351f, roughness: 1 });
    const folMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
    const trunkIM = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
    const folIMa = new THREE.InstancedMesh(folGeoA, folMat, treeSpots.length);
    const folIMb = new THREE.InstancedMesh(folGeoB, folMat, treeSpots.length);
    [trunkIM, folIMa, folIMb].forEach(function(m){ m.frustumCulled = false; });
    treeSpots.forEach(function(ts, i){
      const gy = terrainH(ts.x, ts.z);
      const s = ts.s;
      dummy.position.set(ts.x, gy - 0.05, ts.z); dummy.rotation.set(0, ts.h*6, 0); dummy.scale.set(s, 2.4*s, s); dummy.updateMatrix(); trunkIM.setMatrixAt(i, dummy.matrix);
      dummy.position.set(ts.x, gy + 1.5*s, ts.z); dummy.scale.set(1.75*s, 3.6*s, 1.75*s); dummy.updateMatrix(); folIMa.setMatrixAt(i, dummy.matrix);
      dummy.position.set(ts.x, gy + 3.5*s, ts.z); dummy.scale.set(1.25*s, 2.8*s, 1.25*s); dummy.updateMatrix(); folIMb.setMatrixAt(i, dummy.matrix);
      const g = 0.26 + ts.h*0.1;
      cTmp.setRGB(0.16 + ts.h*0.06, g + 0.1, 0.14 + ts.h*0.03); cTmp.convertSRGBToLinear();
      folIMa.setColorAt(i, cTmp); folIMb.setColorAt(i, cTmp);
      // collider for trees close to the track
      const dTrack = Math.abs(ts.x - trackCenterX(ts.z));
      if (dTrack < 34) addCollider(ts.x, ts.z, 0.55*s, gy + 6*s, 'tree');
    });
    trunkIM.instanceMatrix.needsUpdate = true; folIMa.instanceMatrix.needsUpdate = true; folIMb.instanceMatrix.needsUpdate = true;
    if (folIMa.instanceColor) folIMa.instanceColor.needsUpdate = true;
    if (folIMb.instanceColor) folIMb.instanceColor.needsUpdate = true;
    scene.add(trunkIM); scene.add(folIMa); scene.add(folIMb);

    // --- fallen logs ---
    const logMat = new THREE.MeshStandardMaterial({ color: 0x5a4327, roughness: 0.95 });
    [[-168, 1], [-62, -1], [14, 1], [86, -1], [150, 1], [214, -1]].forEach(function(a){
      const z = a[0], side = a[1];
      const x = trackCenterX(z) + side * 5.6;
      const gy = terrainH(x, z);
      const yaw = rnd() * 0.8 - 0.4;
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.3, 3.6, 9), logMat);
      log.rotation.z = Math.PI/2; log.rotation.y = yaw;
      log.position.set(x, gy + 0.27, z);
      scene.add(log);
      const ax = Math.cos(yaw), az = -Math.sin(yaw);
      addCollider(x - ax*1.1, z - az*1.1, 0.45, gy + 0.56, 'log');
      addCollider(x + ax*1.1, z + az*1.1, 0.45, gy + 0.56, 'log');
    });

    // --- guardrails (posts + rail + colliders) ---
    const railMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a2, roughness: 0.5, metalness: 0.55 });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x4c5152, roughness: 0.8, metalness: 0.3 });
    [{ z0: -132, z1: -98, side: 1 }, { z0: 38, z1: 92, side: -1 }, { z0: 118, z1: 152, side: 1 }, { z0: 188, z1: 228, side: -1 }].forEach(function(sec){
      let prev = null;
      for (let z = sec.z0; z <= sec.z1 + 0.01; z += 3){
        const x = trackCenterX(z) + sec.side * 12.4;
        const gy = terrainH(x, z);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 0.14), postMat);
        post.position.set(x, gy + 0.5, z);
        scene.add(post);
        const cur = new V3(x, gy + 0.86, z);
        if (prev){
          const mid = prev.clone().add(cur).multiplyScalar(0.5);
          const len = prev.distanceTo(cur) + 0.1;
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.3, len), railMat);
          rail.position.copy(mid);
          rail.lookAt(cur);
          scene.add(rail);
        }
        prev = cur;
      }
      for (let z = sec.z0; z <= sec.z1; z += 1.5){
        const x = trackCenterX(z) + sec.side * 12.4;
        addCollider(x, z, 0.45, terrainH(x, z) + 1.05, 'rail');
      }
    });

    // --- track marker posts (orange/white) ---
    const mkGeo = new THREE.CylinderGeometry(0.075, 0.085, 1.1, 7); mkGeo.translate(0, 0.55, 0);
    const mkMat = new THREE.MeshStandardMaterial({ color: 0xe2701a, roughness: 0.6, emissive: 0x3a1800, emissiveIntensity: 0.4 });
    const mkSpots = [];
    for (let z = -238; z <= 238; z += 17){
      const side = (Math.round(z/17) % 2) ? 1 : -1;
      const x = trackCenterX(z) + side * 5.0;
      mkSpots.push({ x: x, z: z });
    }
    const mkIM = new THREE.InstancedMesh(mkGeo, mkMat, mkSpots.length); mkIM.frustumCulled = false;
    mkSpots.forEach(function(m, i){
      dummy.position.set(m.x, terrainH(m.x, m.z), m.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); mkIM.setMatrixAt(i, dummy.matrix);
    });
    mkIM.instanceMatrix.needsUpdate = true;
    scene.add(mkIM);

    // --- starting arch ---
    (function(){
      const z = -207;
      const ax = trackCenterX(z);
      const gyL = terrainH(ax - 5.2, z), gyR = terrainH(ax + 5.2, z);
      const postG = new THREE.BoxGeometry(0.26, 7.2, 0.26);
      const pm = new THREE.MeshStandardMaterial({ color: 0x2b3028, roughness: 0.7, metalness: 0.3 });
      const pl = new THREE.Mesh(postG, pm); pl.position.set(ax - 5.2, gyL + 3.6, z); scene.add(pl);
      const pr = new THREE.Mesh(postG, pm); pr.position.set(ax + 5.2, gyR + 3.6, z); scene.add(pr);
      const bannerTex = canvasTex(1024, 128, function(ctx, w, h){
        ctx.fillStyle = '#161c12'; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#e2701a'; ctx.fillRect(0, 0, w, 14); ctx.fillRect(0, h-14, w, 14);
        ctx.fillStyle = '#f4f6ef'; ctx.font = '900 64px Pretendard, Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('OFFROAD  v1.0', w/2 - 120, h/2 + 4);
        ctx.fillStyle = '#f2b53a'; ctx.font = '800 30px Pretendard, Arial, sans-serif';
        ctx.fillText('DRAKA GAMES', w - 170, h/2 + 4);
      });
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(10.4, 1.3), new THREE.MeshBasicMaterial({ map: bannerTex, side: THREE.DoubleSide, toneMapped: false }));
      banner.position.set(ax, (gyL + gyR)/2 + 6.05, z);
      banner.rotation.y = Math.PI;
      scene.add(banner);
      addCollider(ax - 5.2, z, 0.4, gyL + 7.2, 'post');
      addCollider(ax + 5.2, z, 0.4, gyR + 7.2, 'post');
    })();

    // --- base camp (repair zone) ---
    (function(){
      const g = new THREE.Group();
      g.position.set(camp.x, campH, camp.z);
      // repair ring
      const ring = new THREE.Mesh(new THREE.RingGeometry(5.7, 6.25, 56), new THREE.MeshBasicMaterial({ color: 0x52e584, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI/2; ring.position.y = 0.1; ring.renderOrder = 2;
      g.add(ring); WORLD_refs.campRing = ring;
      // inner glow disc
      const disc = new THREE.Mesh(new THREE.CircleGeometry(5.65, 40), new THREE.MeshBasicMaterial({ color: 0x2a8a4c, transparent: true, opacity: 0.16, depthWrite: false }));
      disc.rotation.x = -Math.PI/2; disc.position.y = 0.09; disc.renderOrder = 2; g.add(disc); WORLD_refs.campDisc = disc;
      // tent
      const tent = new THREE.Mesh(new THREE.ConeGeometry(2.7, 2.4, 4), new THREE.MeshStandardMaterial({ color: 0x5c6a3d, roughness: 0.9, flatShading: true }));
      tent.rotation.y = Math.PI/4; tent.position.set(-3.2, 1.2, 3.0); g.add(tent);
      // crates & barrels
      const crateM = new THREE.MeshStandardMaterial({ color: 0x7a5a30, roughness: 0.9 });
      const barrelM = new THREE.MeshStandardMaterial({ color: 0xa3382a, roughness: 0.6, metalness: 0.3 });
      [[-3.4, 0.45, -2.2, 0.9, 0.9, 0.9], [-2.4, 0.35, -3.0, 0.7, 0.7, 0.7], [3.1, 0.55, -2.8, 0.8, 1.1, 0.8], [3.9, 0.55, -2.0, 0.8, 1.1, 0.8]].forEach(function(b, i){
        const isBarrel = i >= 2;
        const m = new THREE.Mesh(isBarrel ? new THREE.CylinderGeometry(0.42, 0.42, 1.1, 12) : new THREE.BoxGeometry(b[3], b[4], b[5]), isBarrel ? barrelM : crateM);
        m.position.set(b[0], b[1], b[2]); g.add(m);
        addCollider(camp.x + b[0], camp.z + b[2], 0.55, campH + b[1]*2, 'prop');
      });
      // flood light pole
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 4.2, 7), new THREE.MeshStandardMaterial({ color: 0x3a3f3c, roughness: 0.6, metalness: 0.5 }));
      pole.position.set(3.6, 2.1, 2.6); g.add(pole);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.22, 0.3), new THREE.MeshStandardMaterial({ color: 0xfff0c0, emissive: 0xffe08a, emissiveIntensity: 0.9 }));
      lamp.position.set(3.6, 4.25, 2.6); lamp.rotation.y = -0.5; g.add(lamp);
      addCollider(camp.x + 3.6, camp.z + 2.6, 0.3, campH + 4.2, 'prop');
      // tent collider
      addCollider(camp.x - 3.2, camp.z + 3.0, 2.5, campH + 2.4, 'prop');
      // sign
      const signTex = canvasTex(512, 160, function(ctx, w, h){
        ctx.fillStyle = '#12301c'; ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#5be08a'; ctx.lineWidth = 8; ctx.strokeRect(6, 6, w-12, h-12);
        ctx.fillStyle = '#e6ffee'; ctx.font = '900 62px Pretendard, Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('정비소', w/2, 60);
        ctx.fillStyle = '#8fe8aa'; ctx.font = '800 28px Pretendard, Arial, sans-serif';
        ctx.fillText('BASE CAMP · REPAIR', w/2, 118);
      });
      const sgn = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.0), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.8, side: THREE.DoubleSide }));
      sgn.position.set(0.2, 2.6, -6.0); sgn.rotation.y = Math.PI + 0.25; g.add(sgn);
      const sp1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.0, 0.12), postMat); sp1.position.set(-1.2, 1.5, -6.0); g.add(sp1);
      const sp2 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.0, 0.12), postMat); sp2.position.set(1.6, 1.5, -6.0); g.add(sp2);
      scene.add(g);
      WORLD_refs.campGroup = g;
    })();

    Particles.init(scene);
  }

  const WORLD_refs = {};

  window.WORLD = {
    SIZE: SIZE, HALF: HALF, camp: camp, campH: campH, zones: zones, ramps: ramps, colliders: colliders,
    trackCenterX: trackCenterX, trackDirX: trackDirX, trackYaw: trackYaw,
    terrainBase: terrainBase, terrainH: terrainH, groundHeight: groundHeight, groundNormal: groundNormal,
    zoneAt: zoneAt, inCamp: inCamp, build: build, Particles: Particles, refs: WORLD_refs,
    updateParticles: function(dt){ Particles.update(dt); },
    smoothstep: smoothstep
  };
})();
