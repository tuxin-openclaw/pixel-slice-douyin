(function () {
  'use strict';

  var THREE = window.THREE;
  var PS = window.PixelSlice;
  var Platform = PS.Platform;
  var Audio = PS.Audio;
  var Levels = PS.Levels;
  var IntegralImage = PS.IntegralImage;
  var SlicerEngine = PS.SlicerEngine;

  var SLAB_W = 3.9;
  var SLAB_D = 5.0; // 0.78 aspect ratio matching our portraits & reference screenshots

  var MATERIAL_PRESETS = {
    jelly: {
      id: 'jelly',
      label: '🍮 Q弹果冻',
      height: 0.46,
      roughness: 0.14,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.42,
      chromaBoost: 1.12,
      bounceAmp: 1.0,
      tiltDeg: 17,
      hopAmp: 0.04,
      damping: 4.8,
      freq: 25.0,
      spreadScale: 1.18,
      pitchBias: 0.92
    },
    bead: {
      id: 'bead',
      label: '🧊 脆皮拼豆',
      height: 0.36,
      roughness: 0.22,
      metalness: 0.04,
      clearcoat: 0.80,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.25,
      chromaBoost: 1.06,
      bounceAmp: 0.55,
      tiltDeg: 10,
      hopAmp: 0.15, // Crisp little hop off the wooden board!
      damping: 8.2,
      freq: 34.0,
      spreadScale: 0.95,
      pitchBias: 1.22
    },
    butter: {
      id: 'butter',
      label: '🧈 丝滑奶油',
      height: 0.42,
      roughness: 0.44,
      metalness: 0.0,
      clearcoat: 0.18,
      clearcoatRoughness: 0.38,
      envMapIntensity: 0.78,
      chromaBoost: 1.02,
      bounceAmp: 0.28,
      tiltDeg: 7,
      hopAmp: 0.0,
      damping: 10.5,
      freq: 14.0,
      spreadScale: 1.32, // Clean wide butter-parting groove!
      pitchBias: 0.78
    }
  };

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  /**
   * Builds a watertight, analytical-normal 3D rounded-bevel cube geometry centered at origin (1x1x1).
   * Silky smooth curved top/bottom/side edges catch true 3D clearcoat studio reflections!
   */
  function createRoundedBoxGeometry(radXZ, radY, segXZ, segY) {
    var geo = new THREE.BoxGeometry(1, 1, 1, segXZ, segY, segXZ);
    var pos = geo.attributes.position;
    var norm = geo.attributes.normal;
    var ix = 0.5 - radXZ;
    var iy = 0.5 - radY;
    var iz = 0.5 - radXZ;

    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i);
      var y = pos.getY(i);
      var z = pos.getZ(i);

      var cx = clamp(x, -ix, ix);
      var cy = clamp(y, -iy, iy);
      var cz = clamp(z, -iz, iz);

      var dx = x - cx;
      var dy = y - cy;
      var dz = z - cz;
      var len = Math.sqrt(dx * dx + dy * dy + dz * dz);

      if (len > 1e-5) {
        var ux = dx / len;
        var uy = dy / len;
        var uz = dz / len;
        pos.setXYZ(i, cx + ux * radXZ, cy + uy * radY, cz + uz * radXZ);
        // True analytical ellipsoid surface normal for crisp distortion-free studio highlights!
        var nx = ux / Math.max(0.01, radXZ);
        var ny = uy / Math.max(0.01, radY);
        var nz = uz / Math.max(0.01, radXZ);
        var nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        norm.setXYZ(i, nx / nl, ny / nl, nz / nl);
      }
    }
    pos.needsUpdate = true;
    norm.needsUpdate = true;
    return geo;
  }

  /**
   * Builds a procedural studio softbox environment scene for PMREM PBR reflections
   * (gives realistic Blender/Cycles white softbox reflections on wet jelly & forged stainless steel!).
   */
  function buildStudioEnvironment(renderer) {
    var pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    var envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x2d241c);

    // Warm surrounding room sphere
    var roomGeo = new THREE.BoxGeometry(24, 16, 24);
    var roomMat = new THREE.MeshBasicMaterial({ color: 0x3b2f24, side: THREE.BackSide });
    envScene.add(new THREE.Mesh(roomGeo, roomMat));

    // Huge overhead top-left studio softbox (creates the iconic white curved gloss on every jelly cube!)
    var softbox1 = new THREE.Mesh(
      new THREE.PlaneGeometry(11, 7),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
    );
    softbox1.position.set(-4.2, 7.6, -3.5);
    softbox1.lookAt(0, 0, 0);
    envScene.add(softbox1);

    // Left vertical strip softbox (catches the vertical shoulder bevel of every 3D cube!)
    var softbox2 = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 9),
      new THREE.MeshBasicMaterial({ color: 0xfff8ee, side: THREE.DoubleSide })
    );
    softbox2.position.set(-9.5, 4.5, -1.2);
    softbox2.lookAt(0, 0, 0);
    envScene.add(softbox2);

    // Subtle lower-right warm fill strip (delicate rim accent)
    var softbox3 = new THREE.Mesh(
      new THREE.PlaneGeometry(7, 4),
      new THREE.MeshBasicMaterial({ color: 0xffe4c4, side: THREE.DoubleSide })
    );
    softbox3.position.set(6.5, 3.8, 5.5);
    softbox3.lookAt(0, 0, 0);
    envScene.add(softbox3);

    // Warm honey-wood floor reflection bounce
    var floorPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(22, 22),
      new THREE.MeshBasicMaterial({ color: 0xc49c68, side: THREE.DoubleSide })
    );
    floorPlane.rotation.x = -Math.PI * 0.5;
    floorPlane.position.y = -4.5;
    envScene.add(floorPlane);

    var rt = pmrem.fromScene(envScene, 0.045);
    pmrem.dispose();
    return rt.texture;
  }

  /**
   * Builds a high-res procedural maple wood cutting board color + subtle bump texture.
   */
  function buildWoodTextures() {
    var S = 1024;
    var c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    var ctx = c.getContext('2d');

    var grad = ctx.createLinearGradient(0, 0, S, 0);
    grad.addColorStop(0, '#D4AE74');
    grad.addColorStop(0.24, '#E8CB9B');
    grad.addColorStop(0.55, '#DFBF8B');
    grad.addColorStop(0.80, '#EAD0A3');
    grad.addColorStop(1, '#CFA76B');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, S, S);

    var seed = 2026;
    function rand() {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    }

    // Laminated vertical wood planks
    var planks = 12;
    var pw = S / planks;
    for (var p = 0; p < planks; p++) {
      var px = p * pw;
      var a = (rand() - 0.5) * 0.09;
      ctx.fillStyle = a > 0 ? 'rgba(255,244,216,' + a.toFixed(3) + ')' : 'rgba(72,40,10,' + (-a).toFixed(3) + ')';
      ctx.fillRect(px, 0, pw, S);
      if (p > 0) {
        ctx.fillStyle = 'rgba(92,52,16,0.12)';
        ctx.fillRect(px, 0, 1.5, S);
      }
    }

    // Fine vertical organic wood fibers
    for (var i = 0; i < 1100; i++) {
      var gx = rand() * S;
      var lw = 0.6 + rand() * 2.0;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      var amp = 1.0 + rand() * 3.2;
      var freq = 0.003 + rand() * 0.007;
      var ph = rand() * Math.PI * 2;
      for (var gy = 48; gy <= S + 48; gy += 48) {
        ctx.lineTo(gx + Math.sin(gy * freq + ph) * amp, gy);
      }
      ctx.strokeStyle = rand() > 0.28 ? 'rgba(134,86,34,0.15)' : 'rgba(255,247,226,0.20)';
      ctx.lineWidth = lw;
      ctx.stroke();
    }

    var colorTex = new THREE.CanvasTexture(c);
    colorTex.encoding = THREE.sRGBEncoding;
    colorTex.anisotropy = 8;

    return { colorTex: colorTex };
  }

  /**
   * Bakes a true tangent-space 3D rounded-bead Normal Map (64x64) ONCE at boot so
   * dense 64x64 & 128x128 slabs sparkle with real 3D clearcoat studio reflections on every tiny bead!
   */
  function buildMicroBeadNormalTexture() {
    var S = 64;
    var c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    var ctx = c.getContext('2d');
    var img = ctx.createImageData(S, S);
    var d = img.data;

    var R_CORNER = 0.22;
    var BEVEL_W = 0.26;
    var bx = 1 - R_CORNER;
    var by = 1 - R_CORNER;
    var Z = new Float32Array(S * S);

    for (var y = 0; y < S; y++) {
      var v = ((y + 0.5) / S) * 2 - 1;
      var qy = Math.abs(v) - by;
      for (var x = 0; x < S; x++) {
        var u = ((x + 0.5) / S) * 2 - 1;
        var qx = Math.abs(u) - bx;
        var sd = Math.sqrt(Math.max(qx, 0) * Math.max(qx, 0) + Math.max(qy, 0) * Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - R_CORNER;
        var dist = Math.max(0, -sd);
        var t = clamp(dist / BEVEL_W, 0, 1);
        var sm = t * t * t * (t * (t * 6 - 15) + 10);
        Z[y * S + x] = Math.pow(sm, 0.52);
      }
    }

    for (var py = 0; py < S; py++) {
      var ym = py > 0 ? py - 1 : 0;
      var yp = py < S - 1 ? py + 1 : S - 1;
      for (var px = 0; px < S; px++) {
        var xm = px > 0 ? px - 1 : 0;
        var xp = px < S - 1 ? px + 1 : S - 1;
        var dzdx = (Z[py * S + xp] - Z[py * S + xm]) * 6.5;
        var dzdy = (Z[yp * S + px] - Z[ym * S + px]) * 6.5;
        var inv = 1 / Math.sqrt(dzdx * dzdx + dzdy * dzdy + 1);
        var nx = -dzdx * inv;
        var ny = dzdy * inv; // Flip Y for Three.js tangent normal map convention
        var nz = inv;
        var p4 = (py * S + px) * 4;
        d[p4] = Math.round((nx * 0.5 + 0.5) * 255);
        d[p4 + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        d[p4 + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        d[p4 + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    return tex;
  }

  /**
   * Builds a REAL 3D forged stainless-steel chef's knife mesh group!
   * Local space: razor edge lies along y = 0, blade stands vertically in +Y (height ~0.92),
   * blade spans x in [-2.65, +2.35], bolster + dark ebony riveted handle extend toward +X!
   */
  function build3DChefKnife() {
    var group = new THREE.Group();

    // 1. Forged Stainless-Steel Blade (Santoku / Gyuto silhouette with real 3D bevel!)
    var bladeShape = new THREE.Shape();
    var tipX = -2.75;
    var heelX = 2.35;
    var bh = 0.88;

    bladeShape.moveTo(heelX, 0.01);
    bladeShape.lineTo(tipX + 0.95, 0.01);
    bladeShape.quadraticCurveTo(tipX + 0.25, 0.03, tipX, 0.22);
    bladeShape.bezierCurveTo(tipX + 0.14, 0.65, tipX + 0.45, bh, tipX + 1.05, bh);
    bladeShape.lineTo(heelX + 0.06, bh * 0.93);
    bladeShape.lineTo(heelX + 0.06, 0.26);
    bladeShape.quadraticCurveTo(heelX + 0.05, 0.04, heelX, 0.01);

    var bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.056,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.018,
      bevelSegments: 3
    });
    bladeGeo.translate(0, 0, -0.028);

    // Subtle brushed-metal roughness texture
    var brC = document.createElement('canvas');
    brC.width = 256;
    brC.height = 64;
    var bctx = brC.getContext('2d');
    bctx.fillStyle = '#303030';
    bctx.fillRect(0, 0, 256, 64);
    for (var i = 0; i < 90; i++) {
      var y = Math.random() * 64;
      bctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)';
      bctx.fillRect(0, y, 256, 1);
    }
    var brushedTex = new THREE.CanvasTexture(brC);
    brushedTex.wrapS = THREE.RepeatWrapping;
    brushedTex.wrapT = THREE.RepeatWrapping;

    var steelMat = new THREE.MeshPhysicalMaterial({
      color: 0xe6ecf2,
      metalness: 0.94,
      roughness: 0.16,
      roughnessMap: brushedTex,
      clearcoat: 0.45,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.55
    });

    var bladeMesh = new THREE.Mesh(bladeGeo, steelMat);
    bladeMesh.castShadow = true;
    bladeMesh.receiveShadow = true;
    group.add(bladeMesh);

    // Razor bright honed cutting edge strip along bottom
    var edgeGeo = new THREE.BoxGeometry(4.2, 0.04, 0.018);
    var edgeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.98,
      roughness: 0.05,
      emissive: 0x334455,
      emissiveIntensity: 0.35
    });
    var edgeMesh = new THREE.Mesh(edgeGeo, edgeMat);
    edgeMesh.position.set(-0.08, 0.025, 0);
    group.add(edgeMesh);

    // 2. Forged Chrome Bolster (护手钢环)
    var bolsterGeo = new THREE.BoxGeometry(0.28, 0.46, 0.22);
    var bolsterMat = new THREE.MeshPhysicalMaterial({
      color: 0xdce3ea,
      metalness: 0.95,
      roughness: 0.14,
      envMapIntensity: 1.5
    });
    var bolster = new THREE.Mesh(bolsterGeo, bolsterMat);
    bolster.position.set(heelX + 0.16, bh * 0.68, 0);
    bolster.castShadow = true;
    group.add(bolster);

    // 3. Ergonomic Contoured Ebony Wood Handle (弧形黑檀木刀柄)
    var hLen = 1.85;
    var hH = 0.38;
    var hY0 = bh * 0.47;
    var hShape = new THREE.Shape();
    var hx0 = heelX + 0.28;
    var hx1 = hx0 + hLen;
    hShape.moveTo(hx0, hY0 + 0.03);
    hShape.bezierCurveTo(hx0 + hLen * 0.35, hY0 - 0.05, hx0 + hLen * 0.75, hY0 - 0.04, hx1 - 0.06, hY0 + 0.03);
    hShape.quadraticCurveTo(hx1 + 0.06, hY0 + hH * 0.5, hx1 - 0.04, hY0 + hH + 0.02);
    hShape.bezierCurveTo(hx0 + hLen * 0.76, hY0 + hH + 0.09, hx0 + hLen * 0.32, hY0 + hH - 0.02, hx0, hY0 + hH - 0.02);
    hShape.closePath();

    var handleGeo = new THREE.ExtrudeGeometry(hShape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.055,
      bevelSize: 0.04,
      bevelSegments: 4
    });
    handleGeo.translate(0, 0, -0.08);

    var handleMat = new THREE.MeshStandardMaterial({
      color: 0x261d18,
      metalness: 0.08,
      roughness: 0.44,
      envMapIntensity: 0.75
    });
    var handleMesh = new THREE.Mesh(handleGeo, handleMat);
    handleMesh.castShadow = true;
    handleMesh.receiveShadow = true;
    group.add(handleMesh);

    // 4. Three Real 3D Chrome Rivets on Both Sides of Handle!
    var rivetGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.29, 14);
    rivetGeo.rotateX(Math.PI * 0.5);
    var rivetMat = new THREE.MeshStandardMaterial({
      color: 0xeaf0f6,
      metalness: 0.96,
      roughness: 0.12
    });
    [0.24, 0.52, 0.78].forEach(function (frac) {
      var rMesh = new THREE.Mesh(rivetGeo, rivetMat);
      rMesh.position.set(hx0 + hLen * frac, hY0 + hH * 0.50, 0);
      group.add(rMesh);
    });

    return group;
  }

  function startDemo3D() {
    var container = document.getElementById('canvas-wrap');
    var renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    var scene = new THREE.Scene();
    scene.background = new THREE.Color(0xd7b57d);
    scene.environment = buildStudioEnvironment(renderer);

    // Camera with sleek 3D perspective angle (switchable 18 deg vs 29 deg!)
    var camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.1, 60);
    var highAngleMode = false;
    var camPosCur = new THREE.Vector3(0, 12.2, 3.8);
    var camTargetCur = new THREE.Vector3(0, 0.05, 0.15);
    var camKick = 0;

    function getDesiredCameraPos() {
      var aspect = window.innerWidth / Math.max(1, window.innerHeight);
      // Responsive distance so slab fits beautifully on both portrait phones & landscape desktops!
      var fitScale = aspect < 0.72 ? (0.72 / aspect) * 0.94 : aspect < 1.0 ? 1.0 : 0.96;
      if (highAngleMode) {
        return new THREE.Vector3(0, 10.2 * fitScale, 5.8 * fitScale);
      }
      return new THREE.Vector3(0, 12.0 * fitScale, 3.9 * fitScale);
    }

    // Studio Lighting Rig (Key Softbox Shadow Light + Warm Wood Under-Bounce + Rim Accent!)
    var hemiLight = new THREE.HemisphereLight(0xfff9f0, 0xc89a64, 0.62);
    scene.add(hemiLight);

    var keyLight = new THREE.DirectionalLight(0xfffaf2, 1.38);
    keyLight.position.set(-4.8, 11.5, -4.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 26;
    var sc = 4.6;
    keyLight.shadow.camera.left = -sc;
    keyLight.shadow.camera.right = sc;
    keyLight.shadow.camera.top = sc;
    keyLight.shadow.camera.bottom = -sc;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.radius = 3.2;
    scene.add(keyLight);

    var rimLight = new THREE.DirectionalLight(0xdceaff, 0.42);
    rimLight.position.set(5.5, 6.0, 5.0);
    scene.add(rimLight);

    // 3D Maple Wood Cutting Board
    var woodTex = buildWoodTextures();
    var boardMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 34),
      new THREE.MeshStandardMaterial({
        map: woodTex.colorTex,
        roughness: 0.72,
        metalness: 0.02,
        envMapIntensity: 0.45
      })
    );
    boardMesh.rotation.x = -Math.PI * 0.5;
    boardMesh.position.y = 0;
    boardMesh.receiveShadow = true;
    scene.add(boardMesh);

    // Current material preset
    var currentPreset = MATERIAL_PRESETS.jelly;

    // --- TIER 1: True 3D Individual Beveled Cubes via GPU InstancedMesh (up to 32x32 = 1,024 cubes!) ---
    var MAX_INSTANCES = 1024;
    var cubeGeoHigh = createRoundedBoxGeometry(0.14, 0.22, 5, 3);
    var cubeMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: currentPreset.roughness,
      metalness: currentPreset.metalness,
      clearcoat: currentPreset.clearcoat,
      clearcoatRoughness: currentPreset.clearcoatRoughness,
      envMapIntensity: currentPreset.envMapIntensity
    });
    var instancedCubes = new THREE.InstancedMesh(cubeGeoHigh, cubeMat, MAX_INSTANCES);
    instancedCubes.castShadow = true;
    instancedCubes.receiveShadow = true;
    instancedCubes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // Pre-allocate instanceColor before first shader compile so USE_INSTANCING_COLOR is guaranteed!
    instancedCubes.setColorAt(0, new THREE.Color(0x888888));
    scene.add(instancedCubes);

    // --- TIER 2: True 3D Normal-Mapped Clearcoat Split Halves (64x64 = 4,096 & 128x128 = 16,384 beads!) ---
    var microBeadNormalTex = buildMicroBeadNormalTexture();
    var denseCanvas = document.createElement('canvas');
    denseCanvas.width = 128;
    denseCanvas.height = 128;
    var denseCtx = denseCanvas.getContext('2d');
    var denseImgData = denseCtx.createImageData(128, 128);
    var denseColorTex = new THREE.CanvasTexture(denseCanvas);
    denseColorTex.encoding = THREE.sRGBEncoding;
    denseColorTex.magFilter = THREE.NearestFilter;
    denseColorTex.minFilter = THREE.LinearFilter;
    denseColorTex.generateMipmaps = false;

    var denseGroup = new THREE.Group();
    denseGroup.visible = false;
    scene.add(denseGroup);

    var denseGeoA = new THREE.BoxGeometry(1, 1, 1);
    var denseGeoB = new THREE.BoxGeometry(1, 1, 1);
    var denseMatA = new THREE.MeshPhysicalMaterial({
      map: denseColorTex,
      normalMap: microBeadNormalTex,
      normalScale: new THREE.Vector2(0.85, 0.85),
      clearcoatNormalMap: microBeadNormalTex,
      clearcoatNormalScale: new THREE.Vector2(0.75, 0.75),
      roughness: currentPreset.roughness,
      metalness: currentPreset.metalness,
      clearcoat: currentPreset.clearcoat,
      clearcoatRoughness: currentPreset.clearcoatRoughness,
      envMapIntensity: currentPreset.envMapIntensity
    });
    var denseMatB = denseMatA.clone();
    // Separate cloned texture references so halfA & halfB can cleanly display exact split UV crops!
    var texA = denseColorTex.clone();
    var texB = denseColorTex.clone();
    var normA = microBeadNormalTex.clone();
    var normB = microBeadNormalTex.clone();
    [texA, texB].forEach(function (t) {
      t.needsUpdate = true;
      t.encoding = THREE.sRGBEncoding;
      t.magFilter = THREE.NearestFilter;
      t.minFilter = THREE.LinearFilter;
      t.generateMipmaps = false;
    });
    [normA, normB].forEach(function (n) {
      n.needsUpdate = true;
      n.wrapS = THREE.RepeatWrapping;
      n.wrapT = THREE.RepeatWrapping;
    });
    denseMatA.map = texA;
    denseMatA.normalMap = normA;
    denseMatA.clearcoatNormalMap = normA;
    denseMatB.map = texB;
    denseMatB.normalMap = normB;
    denseMatB.clearcoatNormalMap = normB;

    var denseSideMat = new THREE.MeshPhysicalMaterial({
      color: 0x2a2422,
      roughness: 0.25,
      metalness: 0.04,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12
    });
    var denseMeshA = new THREE.Mesh(denseGeoA, [denseSideMat, denseSideMat, denseMatA, denseSideMat, denseSideMat, denseSideMat]);
    var denseMeshB = new THREE.Mesh(denseGeoB, [denseSideMat, denseSideMat, denseMatB, denseSideMat, denseSideMat, denseSideMat]);
    denseMeshA.castShadow = true;
    denseMeshA.receiveShadow = true;
    denseMeshB.castShadow = true;
    denseMeshB.receiveShadow = true;
    denseGroup.add(denseMeshA);
    denseGroup.add(denseMeshB);

    // Optional HD Original Overlay Plane on completed 3D slab
    var hdPlaneMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.25,
      metalness: 0.0,
      transparent: true,
      opacity: 0
    });
    var hdPlane = new THREE.Mesh(new THREE.PlaneGeometry(SLAB_W, SLAB_D), hdPlaneMat);
    hdPlane.rotation.x = -Math.PI * 0.5;
    hdPlane.position.y = currentPreset.height + 0.008;
    hdPlane.visible = false;
    scene.add(hdPlane);
    var hdPlaneTex = null;

    // --- REAL 3D FORGED STAINLESS-STEEL CHEF KNIFE (ALWAYS PRESENT!) ---
    var knifeGroup = build3DChefKnife();
    scene.add(knifeGroup);
    var knifeCurPos = new THREE.Vector3(2.8, 0.9, 1.4);
    var knifeCurRotY = -0.25;
    var knifeCurRotZ = 0.08;

    // --- 3D BOUNCING CLEARCOAT JELLY DROPLET PARTICLES (GPU InstancedMesh!) ---
    var MAX_DROPS = 96;
    var dropGeo = new THREE.SphereGeometry(0.055, 10, 8);
    var dropMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05
    });
    var dropMesh = new THREE.InstancedMesh(dropGeo, dropMat, MAX_DROPS);
    dropMesh.castShadow = true;
    dropMesh.setColorAt(0, new THREE.Color(0xffffff));
    dropMesh.count = 0;
    scene.add(dropMesh);
    var drops = [];

    // --- GAME ENGINE + 0MS INSTANT INLINE MICRO-GRIDS + SEAMLESS HD HOT-SWAP ---
    Audio.init();
    var engine = SlicerEngine.createEngine(7); // 128x128!
    var currentLevelIdx = 0;
    var isCustom = false;
    var customName = '';
    var currentIntegral = null;
    var microCache = {};
    var integralCache = {};
    var loadToken = 0;
    var lastDenseGridVersion = -1;
    var lastDenseIntegral = null;
    var isPeekingHD = false;
    var hdRevealAlpha = 0;

    // Global 3D Underdamped Jelly Spring Oscillator ("DUANG ~ DUANG ~ duang"!)
    var spring = {
      sqY: 0,
      sqYV: 0,
      tiltX: 0,
      tiltXV: 0,
      tiltZ: 0,
      tiltZV: 0,
      lastT: performance.now()
    };

    function stepSpring(now) {
      var dt = clamp((now - spring.lastT) / 1000, 0.004, 0.032);
      spring.lastT = now;
      var k = currentPreset.freq * currentPreset.freq * 0.48;
      var d = currentPreset.damping * 1.45;

      var aY = -k * spring.sqY - d * spring.sqYV;
      spring.sqYV += aY * dt;
      spring.sqY += spring.sqYV * dt;

      var aX = -k * 0.85 * spring.tiltX - d * spring.tiltXV;
      spring.tiltXV += aX * dt;
      spring.tiltX += spring.tiltXV * dt;

      var aZ = -k * 0.85 * spring.tiltZ - d * spring.tiltZV;
      spring.tiltZV += aZ * dt;
      spring.tiltZ += spring.tiltZV * dt;
    }

    function applyPreset(presetId) {
      currentPreset = MATERIAL_PRESETS[presetId] || MATERIAL_PRESETS.jelly;
      [cubeMat, denseMatA, denseMatB].forEach(function (m) {
        m.roughness = currentPreset.roughness;
        m.metalness = currentPreset.metalness;
        m.clearcoat = currentPreset.clearcoat;
        m.clearcoatRoughness = currentPreset.clearcoatRoughness;
        m.envMapIntensity = currentPreset.envMapIntensity;
        m.needsUpdate = true;
      });
      // Give a playful DUANG bounce whenever material switches!
      spring.sqYV = -3.0 * Math.max(0.45, currentPreset.bounceAmp);
      lastDenseGridVersion = -1;
      syncUI();
    }

    // Build all 6 instant 0ms micro-grids synchronously!
    Levels.LEVELS.forEach(function (lvl) {
      if (lvl.micro16) {
        microCache[lvl.id] = IntegralImage.createFromMicroGrid(lvl.micro16, 16);
      }
    });

    function updateHDPlaneTexture() {
      if (currentIntegral && currentIntegral.hdCanvas) {
        if (hdPlaneTex) hdPlaneTex.dispose();
        hdPlaneTex = new THREE.CanvasTexture(currentIntegral.hdCanvas);
        hdPlaneTex.encoding = THREE.sRGBEncoding;
        hdPlaneMat.map = hdPlaneTex;
        hdPlaneMat.needsUpdate = true;
      }
    }

    function preloadNextSequentially(startIdx) {
      var order = [];
      for (var i = 0; i < Levels.LEVELS.length; i++) {
        order.push(Levels.LEVELS[(startIdx + i) % Levels.LEVELS.length]);
      }
      function step() {
        if (!order.length) return;
        var lvl = order.shift();
        if (integralCache[lvl.id]) { step(); return; }
        Platform.loadImage(lvl.src)
          .then(function (img) {
            if (!integralCache[lvl.id]) {
              integralCache[lvl.id] = IntegralImage.createFromImage(img, 384, 480);
            }
          })
          .catch(function () {})
          .then(function () { setTimeout(step, 90); });
      }
      setTimeout(step, 140);
    }

    function loadLevel(idx) {
      idx = clamp(idx, 0, Levels.LEVELS.length - 1);
      currentLevelIdx = idx;
      isCustom = false;
      var lvl = Levels.LEVELS[idx];
      var myToken = ++loadToken;
      isPeekingHD = false;
      hdRevealAlpha = 0;
      hdPlane.visible = false;
      stopRapidHold();
      drops = [];
      engine.reset(lvl.targetLevel);
      lastDenseGridVersion = -1;
      spring.sqYV = -2.8;

      if (integralCache[lvl.id]) {
        currentIntegral = integralCache[lvl.id];
        updateHDPlaneTexture();
        syncUI();
        return;
      }

      // 0ms Instant start on micro16!
      currentIntegral = microCache[lvl.id] || null;
      syncUI();

      Platform.loadImage(lvl.src)
        .then(function (img) {
          var hd = IntegralImage.createFromImage(img, 384, 480);
          integralCache[lvl.id] = hd;
          if (myToken !== loadToken) return;
          currentIntegral = hd;
          lastDenseGridVersion = -1;
          updateHDPlaneTexture();
          preloadNextSequentially(idx + 1);
        })
        .catch(function () {});
    }

    function loadCustomPhoto() {
      Platform.chooseImage()
        .then(function (res) {
          var myToken = ++loadToken;
          return Platform.loadImage(res.src).then(function (img) {
            if (myToken !== loadToken) return;
            isCustom = true;
            customName = res.name || '我的照片';
            isPeekingHD = false;
            hdRevealAlpha = 0;
            hdPlane.visible = false;
            stopRapidHold();
            drops = [];
            engine.reset(7);
            currentIntegral = IntegralImage.createFromImage(img, 384, 480);
            lastDenseGridVersion = -1;
            updateHDPlaneTexture();
            spring.sqYV = -3.0;
            syncUI();
          });
        })
        .catch(function () {});
    }

    function spawn3DDroplets(cutRes) {
      var count = cutRes.level <= 2 ? 14 : 7;
      var now = performance.now();
      for (var i = 0; i < count; i++) {
        var frac = 0.08 + Math.random() * 0.84;
        var wx, wz, vx, vz, rgb;
        if (cutRes.axis === 'h') {
          wx = (frac - 0.5) * SLAB_W;
          wz = (cutRes.pos - 0.5) * SLAB_D;
          vx = (Math.random() - 0.5) * 1.8;
          vz = (Math.random() > 0.5 ? 1 : -1) * (0.7 + Math.random() * 1.8);
          rgb = currentIntegral ? currentIntegral.getAverageRGB(frac, clamp(cutRes.pos - 0.02, 0, 0.98), clamp(frac + 0.02, 0.02, 1), clamp(cutRes.pos + 0.02, 0.02, 1)) : { r: 240, g: 220, b: 200 };
        } else {
          wx = (cutRes.pos - 0.5) * SLAB_W;
          wz = (frac - 0.5) * SLAB_D;
          vx = (Math.random() > 0.5 ? 1 : -1) * (0.7 + Math.random() * 1.8);
          vz = (Math.random() - 0.5) * 1.8;
          rgb = currentIntegral ? currentIntegral.getAverageRGB(clamp(cutRes.pos - 0.02, 0, 0.98), frac, clamp(cutRes.pos + 0.02, 0.02, 1), clamp(frac + 0.02, 0.02, 1)) : { r: 240, g: 220, b: 200 };
        }
        drops.push({
          x: wx,
          y: currentPreset.height * (0.55 + Math.random() * 0.45),
          z: wz,
          vx: vx,
          vy: 1.8 + Math.random() * 2.4,
          vz: vz,
          scale: 0.65 + Math.random() * 0.95,
          color: new THREE.Color(rgb.r / 255, rgb.g / 255, rgb.b / 255),
          born: now,
          life: 480 + Math.random() * 340
        });
      }
      if (drops.length > MAX_DROPS) drops.splice(0, drops.length - MAX_DROPS);
    }

    function onCutResult(res) {
      if (!res) return;
      Audio.playSlice(res.combo, clamp(res.densityRatio * currentPreset.pitchBias, 0, 1));
      Platform.vibrate(res.level <= 1 ? 'medium' : 'light');
      spawn3DDroplets(res);

      // Inject true 3D DUANG-DUANG spring velocity!
      var lvlBoost = res.level <= 1 ? 1.2 : res.level <= 3 ? 0.95 : 0.78;
      var amp = currentPreset.bounceAmp * lvlBoost;
      spring.sqYV = clamp(spring.sqYV - 4.2 * amp, -6.5, 6.5);
      if (res.axis === 'h') {
        spring.tiltXV = clamp(spring.tiltXV + (res.cutEffect.dir || 1) * 1.5 * amp, -2.5, 2.5);
      } else {
        spring.tiltZV = clamp(spring.tiltZV + (res.cutEffect.dir || 1) * 1.5 * amp, -2.5, 2.5);
      }
      camKick = Math.max(camKick, res.level <= 2 ? 0.14 : 0.06);

      if (res.stageUp && !res.justCompleted) {
        Audio.playStageUp();
      }
      if (res.justCompleted) {
        stopRapidHold();
        Audio.playComplete();
        Platform.vibrate('heavy');
        spring.sqYV = -4.5 * Math.max(0.6, currentPreset.bounceAmp);
      }
      syncUI();
    }

    // --- DENSE 128x128 COLOR TEXTURE UPDATER ---
    function refreshDenseTexture() {
      var st = engine.state;
      if (lastDenseGridVersion === st.gridVersion && lastDenseIntegral === currentIntegral) return;
      lastDenseGridVersion = st.gridVersion;
      lastDenseIntegral = currentIntegral;
      if (!currentIntegral) return;

      var cols = st.cols;
      var rows = st.rows;
      var pData = denseImgData.data;
      var N = 128;

      for (var r = 0; r < rows.length; r++) {
        var row = rows[r];
        var y0 = Math.round(row.a * N);
        var y1 = Math.max(y0 + 1, Math.round(row.b * N));
        for (var c = 0; c < cols.length; c++) {
          var col = cols[c];
          var x0 = Math.round(col.a * N);
          var x1 = Math.max(x0 + 1, Math.round(col.b * N));
          var rgb = currentIntegral.getAverageRGB(col.a, row.a, col.b, row.b);
          for (var py = y0; py < y1; py++) {
            var off = py * N;
            for (var px = x0; px < x1; px++) {
              var i4 = (off + px) * 4;
              pData[i4] = rgb.r;
              pData[i4 + 1] = rgb.g;
              pData[i4 + 2] = rgb.b;
              pData[i4 + 3] = 255;
            }
          }
        }
      }
      denseCtx.putImageData(denseImgData, 0, 0);
      texA.needsUpdate = true;
      texB.needsUpdate = true;
    }

    function getCutSpread3D(cut, now) {
      var elapsed = now - cut.time;
      var bladeDur = cut.bladeDuration || 220;
      var totalDur = cut.duration || 680;
      if (elapsed <= 0 || elapsed >= totalDur) return 0;

      // World-space gap scaled cleanly to block density and material preset
      var baseGap = (cut.level === 0 ? 0.34 : cut.level === 1 ? 0.27 : cut.level === 2 ? 0.21 : cut.level === 3 ? 0.16 : cut.level === 4 ? 0.13 : 0.10) * currentPreset.spreadScale;
      if (elapsed < bladeDur * 0.28) {
        var k = elapsed / (bladeDur * 0.28);
        return baseGap * (1 - Math.pow(1 - k, 3));
      }
      if (elapsed < bladeDur * 0.56) {
        return baseGap;
      }
      var remT = (elapsed - bladeDur * 0.56) / (totalDur - bladeDur * 0.56);
      var env = Math.exp(-currentPreset.damping * 0.72 * remT);
      var osc = currentPreset.bounceAmp > 0.35 ? (0.30 + 0.70 * Math.abs(Math.cos(remT * Math.PI * 2.2))) : 1.0;
      return baseGap * env * osc;
    }

    // Reusable objects for zero-GC 60 FPS InstancedMesh updates!
    var dummy = new THREE.Object3D();
    var tmpColor = new THREE.Color();

    function update3DScene(now) {
      stepSpring(now);
      var st = engine.state;
      var cols = st.cols;
      var rows = st.rows;
      var totalTiles = cols.length * rows.length;
      var baseH = currentPreset.height;

      // Global volume-preserving 3D jelly squash!
      var gSqY = clamp(1 + spring.sqY * 0.16, 0.74, 1.32);
      var gSqXZ = 1 / Math.sqrt(gSqY);

      if (totalTiles <= MAX_INSTANCES && currentIntegral) {
        // --- TIER 1: REAL INDIVIDUAL 3D BEVELED JELLY CUBES (up to 32x32 = 1,024 cubes!) ---
        instancedCubes.visible = true;
        denseGroup.visible = false;
        instancedCubes.count = totalTiles;

        var gapFrac = totalTiles === 1 ? 0 : totalTiles <= 4 ? 0.045 : totalTiles <= 16 ? 0.036 : totalTiles <= 64 ? 0.028 : totalTiles <= 256 ? 0.022 : 0.015;
        var gapWorld = gapFrac * SLAB_W / Math.sqrt(totalTiles) * 2.2;
        gapWorld = clamp(gapWorld, 0.008, 0.085);

        // Precompute per-col & per-row 3D elastic wave, separation, tilt, and hop!
        var cOff = new Float32Array(cols.length);
        var rOff = new Float32Array(rows.length);
        var cWave = new Float32Array(cols.length);
        var rWave = new Float32Array(rows.length);
        var cTilt = new Float32Array(cols.length);
        var rTilt = new Float32Array(rows.length);
        var cHop = new Float32Array(cols.length);
        var rHop = new Float32Array(rows.length);

        var maxTiltRad = (currentPreset.tiltDeg * Math.PI) / 180;

        for (var k = 0; k < st.activeCuts.length; k++) {
          var ac = st.activeCuts[k];
          var sp = getCutSpread3D(ac, now);
          var ageSec = (now - ac.time) / 1000;
          var wAmp = (ac.level <= 1 ? 0.24 : ac.level <= 3 ? 0.19 : 0.13) * currentPreset.bounceAmp;

          if (ac.axis === 'v') {
            for (var ci = 0; ci < cols.length; ci++) {
              var cm = (cols[ci].a + cols[ci].b) * 0.5;
              var distC = Math.abs(cm - ac.pos);
              var signC = cm < ac.pos ? -1 : 1;
              if (sp > 0.002) {
                cOff[ci] += signC * sp * Math.exp(-distC * 1.15);
                // Lean physically outward away from the thick steel blade!
                cTilt[ci] += -signC * maxTiltRad * (sp / 0.22) * Math.exp(-distC * 3.8);
              }
              var ltC = ageSec - distC * 0.12;
              if (ltC > 0 && ltC < 0.85) {
                var wC = Math.exp(-currentPreset.damping * ltC) * Math.sin(ltC * currentPreset.freq) * wAmp * Math.exp(-distC * 2.5);
                cWave[ci] += wC;
                if (currentPreset.hopAmp > 0.001 && ltC < 0.22) {
                  cHop[ci] += Math.sin((ltC / 0.22) * Math.PI) * currentPreset.hopAmp * Math.exp(-distC * 4.5);
                }
              }
            }
          } else {
            for (var ri = 0; ri < rows.length; ri++) {
              var rm = (rows[ri].a + rows[ri].b) * 0.5;
              var distR = Math.abs(rm - ac.pos);
              var signR = rm < ac.pos ? -1 : 1;
              if (sp > 0.002) {
                rOff[ri] += signR * sp * Math.exp(-distR * 1.15);
                rTilt[ri] += signR * maxTiltRad * (sp / 0.22) * Math.exp(-distR * 3.8);
              }
              var ltR = ageSec - distR * 0.12;
              if (ltR > 0 && ltR < 0.85) {
                var wR = Math.exp(-currentPreset.damping * ltR) * Math.sin(ltR * currentPreset.freq) * wAmp * Math.exp(-distR * 2.5);
                rWave[ri] += wR;
                if (currentPreset.hopAmp > 0.001 && ltR < 0.22) {
                  rHop[ri] += Math.sin((ltR / 0.22) * Math.PI) * currentPreset.hopAmp * Math.exp(-distR * 4.5);
                }
              }
            }
          }
        }

        var idx = 0;
        var chroma = currentPreset.chromaBoost;
        for (var r = 0; r < rows.length; r++) {
          var row = rows[r];
          var z0 = (row.a - 0.5) * SLAB_D;
          var z1 = (row.b - 0.5) * SLAB_D;
          var cellD = Math.max(0.03, (z1 - z0) - gapWorld);
          var cz = (z0 + z1) * 0.5 + rOff[r];
          var rowAge = now - row.birth;

          for (var c = 0; c < cols.length; c++) {
            var col = cols[c];
            var x0 = (col.a - 0.5) * SLAB_W;
            var x1 = (col.b - 0.5) * SLAB_W;
            var cellW = Math.max(0.03, (x1 - x0) - gapWorld);
            var cx = (x0 + x1) * 0.5 + cOff[c];
            var colAge = now - col.birth;

            var birthWave = 0;
            var bAge = Math.min(rowAge, colAge);
            if (bAge > 0 && bAge < 480 && totalTiles > 1) {
              var bt = bAge / 1000;
              birthWave = Math.exp(-currentPreset.damping * 1.1 * bt) * Math.sin(bt * currentPreset.freq) * 0.14 * currentPreset.bounceAmp;
            }

            // True 3D volume-preserving jelly squash & stretch!
            var localWave = clamp(rWave[r] + cWave[c] + birthWave, -0.32, 0.32);
            var sy = clamp(gSqY * (1 - localWave), 0.58, 1.42);
            var sXZ = clamp(gSqXZ * (1 / Math.sqrt(Math.max(0.55, 1 - localWave))), 0.78, 1.28);

            var finalH = baseH * sy;
            var hopY = cHop[c] + rHop[r];

            dummy.position.set(cx, finalH * 0.5 + hopY, cz);
            dummy.scale.set(cellW * sXZ, finalH, cellD * sXZ);
            dummy.rotation.set(
              clamp(rTilt[r] + spring.tiltX * 0.08, -0.45, 0.45),
              0,
              clamp(cTilt[c] + spring.tiltZ * 0.08, -0.45, 0.45)
            );
            dummy.updateMatrix();
            instancedCubes.setMatrixAt(idx, dummy.matrix);

            var rgb = currentIntegral.getAverageRGB(col.a, row.a, col.b, row.b);
            var avg = (rgb.r + rgb.g + rgb.b) / 3;
            var rr = clamp(avg + (rgb.r - avg) * chroma, 0, 255) / 255;
            var gg = clamp(avg + (rgb.g - avg) * chroma, 0, 255) / 255;
            var bb = clamp(avg + (rgb.b - avg) * chroma, 0, 255) / 255;
            tmpColor.setRGB(rr, gg, bb).convertSRGBToLinear();
            instancedCubes.setColorAt(idx, tmpColor);
            idx++;
          }
        }
        instancedCubes.instanceMatrix.needsUpdate = true;
        if (instancedCubes.instanceColor) instancedCubes.instanceColor.needsUpdate = true;
      } else if (currentIntegral) {
        // --- TIER 2: REAL 3D NORMAL-MAPPED CLEARCOAT SPLIT HALVES (64x64 -> 128x128!) ---
        instancedCubes.visible = false;
        denseGroup.visible = true;
        refreshDenseTexture();

        var latestCut = st.activeCuts.length > 0 ? st.activeCuts[st.activeCuts.length - 1] : null;
        var sp3 = latestCut ? getCutSpread3D(latestCut, now) : 0;
        var colCount = cols.length;
        var rowCount = rows.length;
        // Adaptive normal strength so 64x64 is richly beaded & 128x128 is crisp HD with gleaming micro-beads!
        var normStrength = colCount >= 128 ? 0.52 : 0.88;
        denseMatA.normalScale.set(normStrength, normStrength);
        denseMatA.clearcoatNormalScale.set(normStrength * 0.9, normStrength * 0.9);
        denseMatB.normalScale.set(normStrength, normStrength);
        denseMatB.clearcoatNormalScale.set(normStrength * 0.9, normStrength * 0.9);

        var finalH2 = baseH * gSqY;

        if (latestCut && sp3 > 0.004) {
          denseMeshB.visible = true;
          var p = clamp(latestCut.pos, 0.02, 0.98);
          var halfTilt = (currentPreset.tiltDeg * Math.PI / 180) * 0.45 * clamp(sp3 / 0.14, 0, 1);

          if (latestCut.axis === 'h') {
            var dA = SLAB_D * p;
            var dB = SLAB_D * (1 - p);

            // Top half (z < split): CanvasTexture y=1 is top of image (v in [1-p, 1])
            texA.repeat.set(1, p);
            texA.offset.set(0, 1 - p);
            normA.repeat.set(colCount, rowCount * p);
            normA.offset.set(0, 0);
            denseMeshA.scale.set(SLAB_W * gSqXZ, finalH2, dA);
            denseMeshA.position.set(0, finalH2 * 0.5, -SLAB_D * 0.5 + dA * 0.5 - sp3);
            denseMeshA.rotation.set(-halfTilt + spring.tiltX * 0.04, 0, spring.tiltZ * 0.04);

            // Bottom half (z > split): v in [0, 1-p]
            texB.repeat.set(1, 1 - p);
            texB.offset.set(0, 0);
            normB.repeat.set(colCount, rowCount * (1 - p));
            normB.offset.set(0, 0);
            denseMeshB.scale.set(SLAB_W * gSqXZ, finalH2, dB);
            denseMeshB.position.set(0, finalH2 * 0.5, SLAB_D * 0.5 - dB * 0.5 + sp3);
            denseMeshB.rotation.set(halfTilt + spring.tiltX * 0.04, 0, spring.tiltZ * 0.04);
          } else {
            var wA = SLAB_W * p;
            var wB = SLAB_W * (1 - p);

            texA.repeat.set(p, 1);
            texA.offset.set(0, 0);
            normA.repeat.set(colCount * p, rowCount);
            normA.offset.set(0, 0);
            denseMeshA.scale.set(wA, finalH2, SLAB_D * gSqXZ);
            denseMeshA.position.set(-SLAB_W * 0.5 + wA * 0.5 - sp3, finalH2 * 0.5, 0);
            denseMeshA.rotation.set(spring.tiltX * 0.04, 0, halfTilt + spring.tiltZ * 0.04);

            texB.repeat.set(1 - p, 1);
            texB.offset.set(p, 0);
            normB.repeat.set(colCount * (1 - p), rowCount);
            normB.offset.set(0, 0);
            denseMeshB.scale.set(wB, finalH2, SLAB_D * gSqXZ);
            denseMeshB.position.set(SLAB_W * 0.5 - wB * 0.5 + sp3, finalH2 * 0.5, 0);
            denseMeshB.rotation.set(spring.tiltX * 0.04, 0, -halfTilt + spring.tiltZ * 0.04);
          }
        } else {
          denseMeshB.visible = false;
          texA.repeat.set(1, 1);
          texA.offset.set(0, 0);
          normA.repeat.set(colCount, rowCount);
          normA.offset.set(0, 0);
          denseMeshA.scale.set(SLAB_W * gSqXZ, finalH2, SLAB_D * gSqXZ);
          denseMeshA.position.set(0, finalH2 * 0.5, 0);
          denseMeshA.rotation.set(spring.tiltX * 0.05, 0, spring.tiltZ * 0.05);
        }
      }

      // Smooth HD Original peek overlay when completed
      var targetHD = isPeekingHD && st.completed ? 1 : 0;
      hdRevealAlpha += (targetHD - hdRevealAlpha) * 0.2;
      if (hdRevealAlpha > 0.01 && hdPlaneTex) {
        hdPlane.visible = true;
        hdPlane.position.y = baseH * gSqY + 0.008;
        hdPlaneMat.opacity = clamp(hdRevealAlpha, 0, 1);
      } else {
        hdPlane.visible = false;
      }

      // --- UPDATE ALWAYS-PRESENT 3D FORGED CHEF KNIFE ---
      update3DKnife(now, baseH);

      // --- UPDATE 3D BOUNCING JELLY DROPLETS ---
      var dropIdx = 0;
      for (var di = drops.length - 1; di >= 0; di--) {
        var dp = drops[di];
        var dAge = (now - dp.born) / dp.life;
        if (dAge >= 1) {
          drops.splice(di, 1);
          continue;
        }
        var dtS = (now - dp.born) / 1000;
        var dx = dp.x + dp.vx * dtS;
        var dz = dp.z + dp.vz * dtS;
        var dy = dp.y + dp.vy * dtS - 4.8 * dtS * dtS;
        if (dy < 0.04) {
          // Cute tiny bounce off the wooden cutting board!
          dy = 0.04 + Math.abs(dy - 0.04) * 0.35;
        }
        var sc = dp.scale * (1 - dAge * 0.65);
        dummy.position.set(dx, dy, dz);
        dummy.scale.set(sc, sc * 0.85, sc);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        dropMesh.setMatrixAt(dropIdx, dummy.matrix);
        dropMesh.setColorAt(dropIdx, dp.color);
        dropIdx++;
      }
      dropMesh.count = dropIdx;
      if (dropIdx > 0) {
        dropMesh.instanceMatrix.needsUpdate = true;
        if (dropMesh.instanceColor) dropMesh.instanceColor.needsUpdate = true;
      }

      // --- DYNAMIC 3D CAMERA WITH SUBTLE IMPACT BREATHING ---
      var desiredCam = getDesiredCameraPos();
      // Subtle zoom-in as portrait gets finer & clearer!
      var prog = engine.getProgress();
      desiredCam.multiplyScalar(1 - prog * 0.06);
      if (camKick > 0.002) {
        desiredCam.y -= camKick * 0.6;
        desiredCam.x += (Math.random() - 0.5) * camKick * 0.35;
        camKick *= 0.80;
      } else {
        camKick = 0;
      }
      camPosCur.lerp(desiredCam, 0.12);
      camera.position.copy(camPosCur);
      camera.lookAt(camTargetCur);
    }

    function update3DKnife(now, slabH) {
      var st = engine.state;
      var activeBladeCut = null;
      for (var i = st.activeCuts.length - 1; i >= 0; i--) {
        var c = st.activeCuts[i];
        if (now - c.time < (c.bladeDuration || 220) + 40) {
          activeBladeCut = c;
          break;
        }
      }

      var targetPos = new THREE.Vector3();
      var targetRotY = 0;
      var targetRotZ = 0;

      if (activeBladeCut) {
        var dur = activeBladeCut.bladeDuration || 220;
        var t = clamp((now - activeBladeCut.time) / dur, 0, 1);

        // True 3D CHOP trajectory:
        // 0.00->0.20: Heavy downward slam (y: 1.55 -> 0.015)
        // 0.20->0.56: Press deep through jelly right onto cutting board with forward slice glide!
        // 0.56->1.00: Crisp lift back up ready for the very next row!
        var yPos = 0.02;
        var glide = 0;
        var tiltPitch = 0;

        if (t < 0.20) {
          var k1 = t / 0.20;
          var e1 = k1 * k1; // Accelerating gravity chop!
          yPos = lerp(1.48, 0.02, e1);
          glide = lerp(-0.22 * (activeBladeCut.dir || 1), -0.04, e1);
          tiltPitch = lerp(0.14, 0.0, e1);
        } else if (t < 0.56) {
          var k2 = (t - 0.20) / 0.36;
          yPos = 0.018;
          glide = lerp(-0.04, 0.24 * (activeBladeCut.dir || 1), k2);
          tiltPitch = -0.02 * Math.sin(k2 * Math.PI);
        } else {
          var k3 = (t - 0.56) / 0.44;
          var e3 = 1 - Math.pow(1 - k3, 2);
          yPos = lerp(0.02, 1.15, e3);
          glide = lerp(0.24 * (activeBladeCut.dir || 1), 0.12, e3);
          tiltPitch = lerp(0.0, 0.12, e3);
        }

        if (activeBladeCut.axis === 'h') {
          var wz = (activeBladeCut.pos - 0.5) * SLAB_D;
          targetPos.set(glide, yPos, wz);
          targetRotY = 0;
          targetRotZ = tiltPitch;
        } else {
          var wx = (activeBladeCut.pos - 0.5) * SLAB_W;
          targetPos.set(wx, yPos, glide);
          targetRotY = -Math.PI * 0.5;
          targetRotZ = tiltPitch;
        }

        // Snap briskly to cut line so rapid ASMR chops never lag behind!
        knifeCurPos.lerp(targetPos, 0.68);
        knifeCurRotY = lerp(knifeCurRotY, targetRotY, 0.55);
        knifeCurRotZ = lerp(knifeCurRotZ, targetRotZ, 0.60);
      } else if (st.completed) {
        // Rest knife gracefully on right margin of wooden cutting board admiring finished artwork!
        targetPos.set(SLAB_W * 0.72, 0.08, 1.35);
        targetRotY = -Math.PI * 0.44;
        targetRotZ = 0.02;
        knifeCurPos.lerp(targetPos, 0.09);
        knifeCurRotY = lerp(knifeCurRotY, targetRotY, 0.09);
        knifeCurRotZ = lerp(knifeCurRotZ, targetRotZ, 0.09);
      } else {
        // Hover poised smoothly right above the next suggested cut line!
        var guide = engine.getNextGuide();
        var breathe = Math.sin(now * 0.004) * 0.07;
        if (guide && guide.axis === 'v') {
          targetPos.set((guide.pos - 0.5) * SLAB_W, slabH + 0.85 + breathe, 0.55);
          targetRotY = -Math.PI * 0.5;
          targetRotZ = 0.10;
        } else {
          var gz = guide ? (guide.pos - 0.5) * SLAB_D : 0;
          targetPos.set(0.45, slabH + 0.85 + breathe, gz);
          targetRotY = 0;
          targetRotZ = 0.09;
        }
        knifeCurPos.lerp(targetPos, 0.12);
        knifeCurRotY = lerp(knifeCurRotY, targetRotY, 0.12);
        knifeCurRotZ = lerp(knifeCurRotZ, targetRotZ, 0.12);
      }

      knifeGroup.position.copy(knifeCurPos);
      // Slight 14-deg face cant so the brushed metallic blade gleams vividly from overhead 18-deg camera!
      knifeGroup.rotation.set(0.24, knifeCurRotY, knifeCurRotZ);
    }

    // --- INPUT HANDLING (Ray-mapped Swipe + Tap + Hold-to-ASMR-Chop!) ---
    var raycaster = new THREE.Raycaster();
    var boardPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    var pointerDown = false;
    var downPt = { x: 0, y: 0 };
    var lastDragPt = { x: 0, y: 0 };
    var downAt = 0;
    var swipeCount = 0;
    var isHoldingRapid = false;
    var nextRapidAt = 0;
    var rapidDir = 1;

    function stopRapidHold() {
      isHoldingRapid = false;
      var btn = document.getElementById('btn-rapid');
      if (btn) btn.classList.remove('active');
    }

    function clientToBoardNorm(clientX, clientY) {
      var ndc = new THREE.Vector2(
        (clientX / window.innerWidth) * 2 - 1,
        -(clientY / window.innerHeight) * 2 + 1
      );
      raycaster.setFromCamera(ndc, camera);
      var hit = new THREE.Vector3();
      if (raycaster.ray.intersectPlane(boardPlane, hit)) {
        return {
          u: clamp(hit.x / SLAB_W + 0.5, 0.02, 0.98),
          v: clamp(hit.z / SLAB_D + 0.5, 0.02, 0.98),
          inside: Math.abs(hit.x) <= SLAB_W * 0.65 && Math.abs(hit.z) <= SLAB_D * 0.65
        };
      }
      return { u: 0.5, v: 0.5, inside: true };
    }

    var cvs = renderer.domElement;
    cvs.addEventListener('pointerdown', function (e) {
      Audio.unlock();
      pointerDown = true;
      downPt = { x: e.clientX, y: e.clientY };
      lastDragPt = { x: e.clientX, y: e.clientY };
      downAt = performance.now();
      swipeCount = 0;
      if (engine.state.completed) {
        isPeekingHD = true;
        syncUI();
        return;
      }
      // Tactile 3D DUANG poke when touching the jelly!
      spring.sqYV = clamp(spring.sqYV - 2.2 * Math.max(0.35, currentPreset.bounceAmp), -5, 5);
    });

    cvs.addEventListener('pointermove', function (e) {
      if (!pointerDown || engine.state.completed) return;
      var dx = e.clientX - lastDragPt.x;
      var dy = e.clientY - lastDragPt.y;
      var dist = Math.hypot(dx, dy);
      var thresh = swipeCount === 0 ? 22 : 44;
      if (dist >= thresh && !isHoldingRapid) {
        var axis = Math.abs(dx) >= Math.abs(dy) ? 'h' : 'v';
        var dir = axis === 'h' ? (dx >= 0 ? 1 : -1) : (dy >= 0 ? 1 : -1);
        var mid = clientToBoardNorm((e.clientX + lastDragPt.x) * 0.5, (e.clientY + lastDragPt.y) * 0.5);
        var normPos = axis === 'h' ? mid.v : mid.u;
        var resArr = engine.triggerSwipe(axis, normPos, dir, performance.now());
        resArr.forEach(onCutResult);
        swipeCount++;
        lastDragPt = { x: e.clientX, y: e.clientY };
      }
    });

    function endPointer(e) {
      if (!pointerDown) return;
      var now = performance.now();
      if (engine.state.completed) {
        isPeekingHD = false;
        syncUI();
      } else if (!isHoldingRapid && swipeCount === 0 && Math.hypot(e.clientX - downPt.x, e.clientY - downPt.y) < 18 && now - downAt < 240) {
        var pt = clientToBoardNorm(e.clientX, e.clientY);
        if (pt.inside) {
          var axis = engine.getSuggestedAxis() || 'h';
          var res = engine.performSingleCut(axis, axis === 'h' ? pt.v : pt.u, { dir: 1, now: now });
          onCutResult(res);
        }
      }
      pointerDown = false;
      stopRapidHold();
    }
    cvs.addEventListener('pointerup', endPointer);
    cvs.addEventListener('pointercancel', endPointer);

    // Spacebar rapid chop & R reset
    var spaceHeld = false;
    window.addEventListener('keydown', function (e) {
      if (e.code === 'Space' && !engine.state.completed) {
        e.preventDefault();
        Audio.unlock();
        if (!spaceHeld) {
          spaceHeld = true;
          isHoldingRapid = true;
          nextRapidAt = performance.now();
          var btn = document.getElementById('btn-rapid');
          if (btn) btn.classList.add('active');
        }
      } else if (e.key === 'r' || e.key === 'R') {
        loadLevel(currentLevelIdx);
      }
    });
    window.addEventListener('keyup', function (e) {
      if (e.code === 'Space') {
        spaceHeld = false;
        stopRapidHold();
      }
    });

    // --- DOM HUD WIRING ---
    var elTitle = document.getElementById('lvl-title');
    var elPct = document.getElementById('clarity-pct');
    var elRes = document.getElementById('res-label');
    var elFill = document.getElementById('prog-fill');
    var elDoneBanner = document.getElementById('done-banner');
    var elDoneDock = document.getElementById('done-dock');
    var elPlayDock = document.getElementById('play-dock');
    var elPeekBtn = document.getElementById('btn-peek');
    var elMuteBtn = document.getElementById('btn-mute');
    var elAngleBtn = document.getElementById('btn-angle');

    function syncUI() {
      var st = engine.state;
      var lvl = Levels.LEVELS[currentLevelIdx];
      elTitle.textContent = isCustom ? ('自定义 · ' + customName) : ('第 ' + lvl.id + ' 关 · ' + lvl.title);
      var pct = Math.round(engine.getProgress() * 100);
      elPct.textContent = '清晰度 ' + pct + '%';
      elRes.textContent = engine.getResolutionLabel() + ' / ' + engine.getTargetResolutionLabel();
      elFill.style.width = pct + '%';

      elDoneBanner.classList.toggle('show', st.completed && !isPeekingHD);
      elDoneDock.style.display = st.completed ? 'flex' : 'none';
      elPlayDock.style.display = st.completed ? 'none' : 'flex';
      elPeekBtn.textContent = isPeekingHD ? '切回3D微豆' : '看高清原图';
      elPeekBtn.classList.toggle('active', isPeekingHD);
      elMuteBtn.textContent = Audio.isMuted() ? '🔇' : '🔊';
      elAngleBtn.textContent = highAngleMode ? '📐 28°立体' : '📐 18°俯视';

      document.querySelectorAll('.preset-btn').forEach(function (b) {
        b.classList.toggle('active', b.dataset.preset === currentPreset.id);
      });
    }

    document.querySelectorAll('.preset-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        Audio.unlock();
        applyPreset(b.dataset.preset);
      });
    });

    document.getElementById('btn-reset').addEventListener('click', function () {
      Audio.unlock();
      if (isCustom && currentIntegral) {
        isPeekingHD = false;
        hdRevealAlpha = 0;
        engine.reset(7);
        lastDenseGridVersion = -1;
        spring.sqYV = -2.8;
        syncUI();
      } else {
        loadLevel(currentLevelIdx);
      }
    });

    elMuteBtn.addEventListener('click', function () {
      Audio.setMuted(!Audio.isMuted());
      syncUI();
    });

    elAngleBtn.addEventListener('click', function () {
      highAngleMode = !highAngleMode;
      syncUI();
    });

    document.getElementById('btn-upload').addEventListener('click', function () {
      Audio.unlock();
      loadCustomPhoto();
    });

    document.getElementById('btn-next-lvl').addEventListener('click', function () {
      Audio.unlock();
      loadLevel((currentLevelIdx + 1) % Levels.LEVELS.length);
    });

    document.getElementById('btn-cycle-lvl').addEventListener('click', function () {
      Audio.unlock();
      loadLevel((currentLevelIdx + 1) % Levels.LEVELS.length);
    });

    document.getElementById('lvl-pill').addEventListener('click', function () {
      Audio.unlock();
      loadLevel((currentLevelIdx + 1) % Levels.LEVELS.length);
    });

    elPeekBtn.addEventListener('click', function () {
      isPeekingHD = !isPeekingHD;
      syncUI();
    });

    // Hold-to-ASMR-Rapid-Chop button!
    var rapidBtn = document.getElementById('btn-rapid');
    rapidBtn.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      Audio.unlock();
      if (!engine.state.completed) {
        isHoldingRapid = true;
        nextRapidAt = performance.now();
        rapidBtn.classList.add('active');
      }
    });
    window.addEventListener('pointerup', function () {
      if (!spaceHeld) stopRapidHold();
    });
    window.addEventListener('pointercancel', function () {
      if (!spaceHeld) stopRapidHold();
    });

    window.addEventListener('resize', function () {
      camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });

    // Boot Level 1 immediately at 0ms!
    loadLevel(0);

    // Main 60 FPS Render Loop
    function animate() {
      requestAnimationFrame(animate);
      var now = performance.now();

      // Long-press on board engages ASMR rapid chop after 220ms
      if (pointerDown && !isHoldingRapid && swipeCount === 0 && !engine.state.completed && now - downAt >= 220) {
        isHoldingRapid = true;
        nextRapidAt = now;
        rapidBtn.classList.add('active');
      }

      // Drive ASMR rapid knife chop machine!
      if (isHoldingRapid && !engine.state.completed && currentIntegral) {
        if (now >= nextRapidAt) {
          var axis = engine.getSuggestedAxis();
          if (axis) {
            rapidDir = -rapidDir;
            var cfg = engine.getHoldStepConfig();
            var cutOpts = {
              sequential: true,
              reverse: axis === 'h',
              dir: rapidDir,
              now: now
            };
            var res = cfg.batch > 1
              ? engine.performWaveCut(axis, 0.5, cfg.batch, cutOpts)
              : engine.performSingleCut(axis, 0.5, cutOpts);
            onCutResult(res);
            nextRapidAt = now + cfg.intervalMs;
          } else {
            stopRapidHold();
          }
        }
      }

      // Drain burst queue
      var queued = engine.update(now);
      for (var q = 0; q < queued.length; q++) {
        onCutResult(queued[q]);
      }

      update3DScene(now);
      renderer.render(scene, camera);
    }

    animate();
  }

  startDemo3D();
})();
