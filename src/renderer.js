(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./platform'));
  } else {
    root.PixelSlice = root.PixelSlice || {};
    root.PixelSlice.Renderer = factory(root.PixelSlice.Platform);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Platform) {
  'use strict';

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w * 0.5, h * 0.5);
    if (rad < 0.5) {
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      return;
    }
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function shadeColor(r, g, b, factor) {
    var nr = clamp(Math.round(r * factor), 0, 255);
    var ng = clamp(Math.round(g * factor), 0, 255);
    var nb = clamp(Math.round(b * factor), 0, 255);
    return 'rgb(' + nr + ',' + ng + ',' + nb + ')';
  }

  function tintColor(r, g, b, amount) {
    var nr = clamp(Math.round(r + (255 - r) * amount), 0, 255);
    var ng = clamp(Math.round(g + (255 - g) * amount), 0, 255);
    var nb = clamp(Math.round(b + (255 - b) * amount), 0, 255);
    return 'rgb(' + nr + ',' + ng + ',' + nb + ')';
  }

  function boostJellyChroma(r, g, b, satBoost) {
    var avg = (r + g + b) / 3;
    return {
      r: clamp(Math.round(avg + (r - avg) * satBoost), 0, 255),
      g: clamp(Math.round(avg + (g - avg) * satBoost), 0, 255),
      b: clamp(Math.round(avg + (b - avg) * satBoost), 0, 255)
    };
  }

  // Precomputed 48-point unit superellipse (p = 7.5) for silky C-infinity jelly contours
  var SUPER_P = 7.5;
  var SUPER_N = 48;
  var SUPER_X = new Float32Array(SUPER_N);
  var SUPER_Y = new Float32Array(SUPER_N);
  (function () {
    var exp = 2 / SUPER_P;
    for (var i = 0; i < SUPER_N; i++) {
      var ang = (i / SUPER_N) * Math.PI * 2;
      var ca = Math.cos(ang);
      var sa = Math.sin(ang);
      SUPER_X[i] = (ca < 0 ? -1 : 1) * Math.pow(Math.abs(ca), exp);
      SUPER_Y[i] = (sa < 0 ? -1 : 1) * Math.pow(Math.abs(sa), exp);
    }
  })();

  function superellipsePath(ctx, x, y, w, h) {
    var cx = x + w * 0.5;
    var cy = y + h * 0.5;
    var rx = w * 0.5;
    var ry = h * 0.5;
    ctx.beginPath();
    ctx.moveTo(cx + SUPER_X[0] * rx, cy + SUPER_Y[0] * ry);
    for (var i = 1; i < SUPER_N; i++) {
      ctx.lineTo(cx + SUPER_X[i] * rx, cy + SUPER_Y[i] * ry);
    }
    ctx.closePath();
  }

  /**
   * Procedurally bakes analytical 3D SDF ray-traced translucent jelly lighting maps ONCE at startup (~10ms):
   *  - shadowMap: silky soft blurred directional cast shadow
   *  - shadeMap:  smooth 3D curved dome shading + bottom-right bevel depth + rim AO
   *  - sssMap:    translucent internal subsurface scattering & bottom-right caustic focus
   *  - specMap:   wet Fresnel rolled rim + dual-lobe Blinn-Phong gloss + softbox studio reflections
   */
  function bakeJellyMaterialMaps() {
    var S = 144;
    var Z = new Float32Array(S * S);
    var MASK = new Float32Array(S * S);
    var RP = new Float32Array(S * S);
    var pxW = 2 / S;

    for (var y = 0; y < S; y++) {
      var v = ((y + 0.5) / S) * 2 - 1;
      var avP = Math.pow(Math.abs(v), SUPER_P);
      for (var x = 0; x < S; x++) {
        var u = ((x + 0.5) / S) * 2 - 1;
        var rp = Math.pow(Math.pow(Math.abs(u), SUPER_P) + avP, 1 / SUPER_P);
        var idx = y * S + x;
        RP[idx] = rp;
        MASK[idx] = clamp((1 - rp) / (pxW * 1.6) + 0.5, 0, 1);
        if (rp < 1) {
          var t = clamp(rp, 0, 0.9999);
          Z[idx] = Math.pow(1 - Math.pow(t, 4.2), 0.46) * 0.86 + (1 - 0.35 * (u * u + v * v)) * 0.14;
        }
      }
    }

    function norm3(a, b, c) {
      var l = Math.sqrt(a * a + b * b + c * c) || 1;
      return [a / l, b / l, c / l];
    }

    var L1 = norm3(-0.52, -0.62, 0.59);
    var H1 = norm3(L1[0], L1[1], L1[2] + 1.0);
    var H2 = norm3(-0.20, -0.35, 1.35);

    var shadeCanvas = Platform.createOffscreenCanvas(S, S);
    var sssCanvas = Platform.createOffscreenCanvas(S, S);
    var specCanvas = Platform.createOffscreenCanvas(S, S);

    var shadeCtx = shadeCanvas.getContext('2d');
    var sssCtx = sssCanvas.getContext('2d');
    var specCtx = specCanvas.getContext('2d');

    var shadeImg = shadeCtx.createImageData(S, S);
    var sssImg = sssCtx.createImageData(S, S);
    var specImg = specCtx.createImageData(S, S);

    var sd = shadeImg.data;
    var ss = sssImg.data;
    var sp = specImg.data;

    for (var py = 0; py < S; py++) {
      var vv = ((py + 0.5) / S) * 2 - 1;
      var ym = py > 0 ? py - 1 : 0;
      var yp = py < S - 1 ? py + 1 : S - 1;
      for (var px = 0; px < S; px++) {
        var idx2 = py * S + px;
        var a = MASK[idx2];
        if (a <= 0.002) continue;

        var uu = ((px + 0.5) / S) * 2 - 1;
        var xm = px > 0 ? px - 1 : 0;
        var xp = px < S - 1 ? px + 1 : S - 1;

        var dzdx = (Z[py * S + xp] - Z[py * S + xm]) * (S * 0.18);
        var dzdy = (Z[yp * S + px] - Z[ym * S + px]) * (S * 0.18);
        var invL = 1 / Math.sqrt(dzdx * dzdx + dzdy * dzdy + 1);
        var nx = -dzdx * invL;
        var ny = -dzdy * invL;
        var nz = invL;
        var rp2 = RP[idx2];

        // 1. Curved 3D bevel shade + ambient occlusion rim
        var ndotl = nx * L1[0] + ny * L1[1] + nz * L1[2];
        var wrap = clamp((ndotl + 0.65) / 1.65, 0, 1);
        var brShadow = clamp(nx * 0.62 + ny * 0.62, 0, 1) * (1 - nz);
        var rimAO = clamp((rp2 - 0.90) / 0.10, 0, 1) * 0.28;
        var shadeVal = 0.70 + 0.34 * wrap - brShadow * 0.36 - rimAO;
        var darkAlpha = clamp(1 - shadeVal, 0, 0.72) * a;

        var p4 = idx2 * 4;
        sd[p4] = 16;
        sd[p4 + 1] = 10;
        sd[p4 + 2] = 22;
        sd[p4 + 3] = Math.round(darkAlpha * 255);

        // 2. Internal translucent subsurface scattering (SSS) & bottom-right caustic focus glow!
        var dxB = (uu - 0.26) / 0.58;
        var dyB = (vv - 0.28) / 0.58;
        var brBelly = Math.exp(-(dxB * dxB + dyB * dyB));
        var dArc = (rp2 - 0.84) / 0.11;
        var causticArc = Math.exp(-(dArc * dArc)) * clamp(uu * 0.65 + vv * 0.65 + 0.18, 0, 1);
        var sssAlpha = clamp((brBelly * 0.18 + causticArc * 0.34) * a, 0, 0.55);

        ss[p4] = 255;
        ss[p4 + 1] = 248;
        ss[p4 + 2] = 240;
        ss[p4 + 3] = Math.round(sssAlpha * 255);

        // 3. Wet gelatin Fresnel rolled rim + dual-lobe Blinn-Phong specular + studio softbox pills
        var fresnel = Math.pow(1 - clamp(nz, 0, 1), 2.15);
        var tlMask = clamp(-nx * 0.72 - ny * 0.72 + 0.22, 0, 1);
        var rimLight = fresnel * tlMask * 0.72;

        var ndoth1 = Math.max(0, nx * H1[0] + ny * H1[1] + nz * H1[2]);
        var ndoth2 = Math.max(0, nx * H2[0] + ny * H2[1] + nz * H2[2]);
        var specWet = Math.pow(ndoth1, 16) * 0.20 + Math.pow(ndoth1, 105) * 0.58 + Math.pow(ndoth2, 10) * 0.11;

        var p1 = Math.exp(-(Math.pow((uu + 0.36) / 0.31, 4) + Math.pow((vv + 0.82) / 0.042, 2))) * 0.84;
        var p2 = Math.exp(-(Math.pow((uu + 0.82) / 0.038, 2) + Math.pow((vv + 0.48) / 0.13, 4))) * 0.64;
        var p3 = Math.exp(-(Math.pow((uu - 0.46) / 0.22, 4) + Math.pow((vv - 0.82) / 0.036, 2))) * 0.34;
        var domeSheen = Math.exp(-(Math.pow((uu + 0.28) / 0.62, 2) + Math.pow((vv + 0.32) / 0.48, 2))) * 0.13;

        var whiteSpec = clamp(rimLight + specWet + p1 + p2 + p3 + domeSheen, 0, 0.96) * a;
        sp[p4] = 255;
        sp[p4 + 1] = 255;
        sp[p4 + 2] = 255;
        sp[p4 + 3] = Math.round(whiteSpec * 255);
      }
    }

    shadeCtx.putImageData(shadeImg, 0, 0);
    sssCtx.putImageData(sssImg, 0, 0);
    specCtx.putImageData(specImg, 0, 0);

    // 4. Soft blurred directional cast shadow sprite (eliminates harsh blocky drop shadows!)
    var SH = 120;
    var shadowCanvas = Platform.createOffscreenCanvas(SH, SH);
    var shCtx = shadowCanvas.getContext('2d');
    var shImg = shCtx.createImageData(SH, SH);
    var shD = shImg.data;
    for (var sy = 0; sy < SH; sy++) {
      var sv = ((sy + 0.5) / SH) * 2.36 - 1.18;
      var asvP = Math.pow(Math.abs(sv), SUPER_P);
      for (var sx = 0; sx < SH; sx++) {
        var su = ((sx + 0.5) / SH) * 2.36 - 1.18;
        var srp = Math.pow(Math.pow(Math.abs(su), SUPER_P) + asvP, 1 / SUPER_P);
        var sa = clamp((1.14 - srp) / 0.32, 0, 1);
        sa = sa * sa * 0.34;
        if (sa <= 0.002) continue;
        var si4 = (sy * SH + sx) * 4;
        shD[si4] = 44;
        shD[si4 + 1] = 24;
        shD[si4 + 2] = 8;
        shD[si4 + 3] = Math.round(sa * 255);
      }
    }
    shCtx.putImageData(shImg, 0, 0);

    return {
      shadeMap: shadeCanvas,
      sssMap: sssCanvas,
      specMap: specCanvas,
      shadowMap: shadowCanvas
    };
  }

  /**
   * Draws a realistic 3D forged chef's knife (Santoku / Gyuto silhouette with
   * curved tip, brushed metal sheen, honed razor bevel, Granton dimples,
   * steel bolster, ergonomic contoured handle, and 3 gleaming rivets).
   * Local coords: cutting edge sits on y = 0, blade spine rises toward -y,
   * pointed tip is at -bladeLen*0.5, heel & bolster & handle extend toward +x.
   */
  function drawChefKnifeVisual(ctx, bladeLen, bh, skin, glintFrac, lift, isMini) {
    var halfB = bladeLen * 0.5;
    var tipX = -halfB;
    var heelX = halfB;
    var bolsterW = isMini ? Math.max(4, bh * 0.34) : clamp(bh * 0.30, 12, 18);
    var handleLen = isMini ? bladeLen * 0.44 : clamp(bh * 2.35, 92, 126);
    var handleH = bh * 0.46;
    var handleTopY = -bh * 0.88;

    function traceBladePath() {
      ctx.beginPath();
      // Start at razor heel
      ctx.moveTo(heelX, 0);
      // Straight razor cutting edge curving smoothly up to the tip
      ctx.lineTo(tipX + bladeLen * 0.24, 0);
      ctx.quadraticCurveTo(tipX + bladeLen * 0.06, -bh * 0.02, tipX, -bh * 0.22);
      // Classic curved Santoku / Chef drop-point spine
      ctx.bezierCurveTo(
        tipX + bladeLen * 0.04, -bh * 0.72,
        tipX + bladeLen * 0.14, -bh * 1.0,
        tipX + bladeLen * 0.28, -bh * 1.0
      );
      // Rigid brushed spine back to bolster
      ctx.lineTo(heelX + 2, -bh * 0.92);
      // Curved choil down to heel
      ctx.lineTo(heelX + 2, -bh * 0.26);
      ctx.quadraticCurveTo(heelX + 2, -bh * 0.04, heelX, 0);
      ctx.closePath();
    }

    function traceHandlePath() {
      var hx0 = heelX + bolsterW - 1;
      var hx1 = hx0 + handleLen;
      var hyMid = handleTopY + handleH * 0.5;
      ctx.beginPath();
      ctx.moveTo(hx0, handleTopY + 1);
      // Top ergonomic arch
      ctx.bezierCurveTo(
        hx0 + handleLen * 0.32, handleTopY - handleH * 0.14,
        hx0 + handleLen * 0.74, handleTopY - handleH * 0.10,
        hx1 - 4, handleTopY + 1
      );
      // Rounded pommel cap
      ctx.quadraticCurveTo(hx1 + 4, hyMid, hx1 - 2, handleTopY + handleH + 2);
      // Bottom finger-grip contour
      ctx.bezierCurveTo(
        hx0 + handleLen * 0.76, handleTopY + handleH + handleH * 0.18,
        hx0 + handleLen * 0.34, handleTopY + handleH * 0.88,
        hx0, handleTopY + handleH - 1
      );
      ctx.closePath();
    }

    // 1. Dynamic height-aware cast shadow onto cutting board & jelly
    if (!isMini) {
      var shOffX = 4 + lift * 16;
      var shOffY = 6 + lift * 22;
      var shAlpha = clamp(0.34 - lift * 0.16, 0.12, 0.36);
      ctx.save();
      ctx.translate(shOffX, shOffY);
      ctx.fillStyle = 'rgba(20, 10, 4, ' + shAlpha.toFixed(3) + ')';
      traceBladePath();
      ctx.fill();
      traceHandlePath();
      ctx.fill();
      ctx.fillRect(heelX, handleTopY, bolsterW + 1, handleH);
      ctx.restore();
    }

    // 2. Forged Steel Blade Body
    ctx.save();
    traceBladePath();
    var bladeGrad = ctx.createLinearGradient(0, -bh, 0, 0);
    bladeGrad.addColorStop(0.0, skin.spineColor);
    bladeGrad.addColorStop(0.14, skin.bodyTop);
    bladeGrad.addColorStop(0.54, skin.bodyMid);
    bladeGrad.addColorStop(0.76, skin.bodyBot);
    bladeGrad.addColorStop(0.84, skin.bodyTop);
    bladeGrad.addColorStop(1.0, skin.edgeGlow);
    ctx.fillStyle = bladeGrad;
    ctx.fill();

    // Clip inside blade for realistic specular & details
    ctx.clip();

    // Subtle brushed steel horizontal grain lines
    if (!isMini) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      for (var gy = -bh * 0.85; gy < -bh * 0.25; gy += 3.5) {
        ctx.moveTo(tipX, gy);
        ctx.lineTo(heelX, gy);
      }
      ctx.stroke();

      // Honed lower bevel crease (开刃倒角光带)
      var bevelGrad = ctx.createLinearGradient(0, -bh * 0.26, 0, 0);
      bevelGrad.addColorStop(0, 'rgba(255,255,255,0.06)');
      bevelGrad.addColorStop(0.45, 'rgba(255,255,255,0.48)');
      bevelGrad.addColorStop(1, skin.edgeGlow);
      ctx.fillStyle = bevelGrad;
      ctx.fillRect(tipX, -bh * 0.24, bladeLen + 8, bh * 0.24);

      // Subtle Granton dimples (主厨刀防粘气槽) along the blade
      var dimpleCount = 7;
      var dStart = tipX + bladeLen * 0.22;
      var dSpan = bladeLen * 0.64;
      for (var d = 0; d < dimpleCount; d++) {
        var dx = dStart + (d / (dimpleCount - 1)) * dSpan;
        var dy = -bh * 0.34;
        ctx.fillStyle = 'rgba(30, 38, 50, 0.13)';
        ctx.beginPath();
        ctx.ellipse(dx, dy, 3.2, 6.2, 0.12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.beginPath();
        ctx.ellipse(dx - 0.8, dy - 0.8, 1.5, 4.2, 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Animated diagonal metallic light sweep across polished steel
    var gxPos = tipX + bladeLen * clamp(glintFrac, 0, 1);
    var glintW = isMini ? 22 : 76;
    var glintGrad = ctx.createLinearGradient(gxPos - glintW, -bh, gxPos + glintW, 0);
    glintGrad.addColorStop(0, 'rgba(255,255,255,0)');
    glintGrad.addColorStop(0.45, 'rgba(255,255,255,0.68)');
    glintGrad.addColorStop(0.55, 'rgba(255,255,255,0.75)');
    glintGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glintGrad;
    ctx.fillRect(tipX - 20, -bh - 4, bladeLen + 40, bh + 8);

    // Thick polished top spine highlight
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = isMini ? 1.0 : 2.2;
    ctx.beginPath();
    ctx.moveTo(tipX + bladeLen * 0.26, -bh * 0.99);
    ctx.lineTo(heelX + 2, -bh * 0.91);
    ctx.stroke();

    // Razor-sharp glowing cutting edge
    ctx.strokeStyle = skin.edgeGlow;
    ctx.lineWidth = isMini ? 1.2 : 2.4;
    ctx.beginPath();
    ctx.moveTo(heelX, -0.6);
    ctx.lineTo(tipX + bladeLen * 0.24, -0.6);
    ctx.quadraticCurveTo(tipX + bladeLen * 0.06, -bh * 0.03, tipX + 1, -bh * 0.22);
    ctx.stroke();
    ctx.restore();

    // Crisp subtle blade silhouette edge
    ctx.save();
    traceBladePath();
    ctx.strokeStyle = 'rgba(20, 26, 34, 0.32)';
    ctx.lineWidth = isMini ? 0.7 : 1.1;
    ctx.stroke();
    ctx.restore();

    // 3. Forged Cylindrical Bolster (护手钢环)
    ctx.save();
    var bGrad = ctx.createLinearGradient(0, handleTopY - 2, 0, handleTopY + handleH + 2);
    bGrad.addColorStop(0, skin.bolsterTop || skin.bodyTop);
    bGrad.addColorStop(0.35, '#FFFFFF');
    bGrad.addColorStop(0.75, skin.bodyMid);
    bGrad.addColorStop(1, skin.bolsterBot || skin.bodyBot);
    ctx.fillStyle = bGrad;
    roundRectPath(ctx, heelX - 1, handleTopY - 1, bolsterW + 1, handleH + 2, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();

    // 4. Ergonomic Contoured Handle (弧形木/碳纤刀柄)
    ctx.save();
    traceHandlePath();
    var hGrad = ctx.createLinearGradient(0, handleTopY, 0, handleTopY + handleH + 4);
    hGrad.addColorStop(0, skin.handleTop || '#3E3835');
    hGrad.addColorStop(0.28, skin.handleMid || '#25211F');
    hGrad.addColorStop(1, skin.handleBot || '#110F0E');
    ctx.fillStyle = hGrad;
    ctx.fill();

    // Soft glossy handle ridge along upper contour
    ctx.clip();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(heelX + bolsterW, handleTopY, handleLen, handleH * 0.28);
    ctx.restore();

    ctx.save();
    traceHandlePath();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 5. Three Gleaming Metallic Rivets (三颗金属铆钉)
    var rivetR = isMini ? 1.5 : clamp(handleH * 0.15, 2.5, 4.0);
    var hxStart = heelX + bolsterW;
    var rY = handleTopY + handleH * 0.50;
    var rivetFracs = [0.22, 0.50, 0.78];
    for (var ri = 0; ri < rivetFracs.length; ri++) {
      var rx = hxStart + handleLen * rivetFracs[ri];
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.beginPath();
      ctx.arc(rx, rY, rivetR + 0.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = skin.rivetColor || '#DCE3EA';
      ctx.beginPath();
      ctx.arc(rx, rY, rivetR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(rx - rivetR * 0.28, rY - rivetR * 0.28, rivetR * 0.36, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function createRenderer() {
    var woodBgCanvas = null;
    var woodThemeId = null;
    var woodW = 0;
    var woodH = 0;

    // Lazy-baked 3D SDF translucent jelly lighting maps (baked ONCE in ~10ms!)
    var jellyMaps = null;
    function getJellyMaps() {
      if (!jellyMaps) {
        jellyMaps = bakeJellyMaterialMaps();
      }
      return jellyMaps;
    }

    // Offscreen cache for dense grids (> 256 beads) + tiny pixel buffer for instant 128x128 blits
    var slabCacheCanvas = null;
    var slabCacheVersion = -1;
    var slabCacheW = 0;
    var slabCacheH = 0;
    var slabCacheIntegral = null;
    var pixelGridCanvas = null;
    var pixelGridSize = 0;
    var pixelGridImgData = null;

    var particles = [];
    var floatingTexts = [];
    var confetti = [];
    var shakeAmp = 0;

    // Global Underdamped Spring-Mass Jelly Physics ("DUANG ~ DUANG ~ duang"!)
    var jelly = {
      squash: 0,
      squashV: 0,
      shearX: 0,
      shearXV: 0,
      shearY: 0,
      shearYV: 0,
      lastTime: 0
    };

    function stepJellyPhysics(now) {
      if (!jelly.lastTime) {
        jelly.lastTime = now;
        return;
      }
      var dt = clamp((now - jelly.lastTime) / 1000, 0.004, 0.032);
      jelly.lastTime = now;

      // Underdamped gelatin/pudding spring constants => 3.5-4 juicy visible bounces!
      var kSquash = 275;
      var dSquash = 7.6;
      var accS = -kSquash * jelly.squash - dSquash * jelly.squashV;
      jelly.squashV += accS * dt;
      jelly.squash += jelly.squashV * dt;

      var kShear = 235;
      var dShear = 7.0;
      var accX = -kShear * jelly.shearX - dShear * jelly.shearXV;
      jelly.shearXV += accX * dt;
      jelly.shearX += jelly.shearXV * dt;

      var accY = -kShear * jelly.shearY - dShear * jelly.shearYV;
      jelly.shearYV += accY * dt;
      jelly.shearY += jelly.shearYV * dt;

      // Clean rest snap
      if (Math.abs(jelly.squash) < 0.0004 && Math.abs(jelly.squashV) < 0.004) {
        jelly.squash = 0;
        jelly.squashV = 0;
      }
      if (Math.abs(jelly.shearX) < 0.0004 && Math.abs(jelly.shearXV) < 0.004) {
        jelly.shearX = 0;
        jelly.shearXV = 0;
      }
      if (Math.abs(jelly.shearY) < 0.0004 && Math.abs(jelly.shearYV) < 0.004) {
        jelly.shearY = 0;
        jelly.shearYV = 0;
      }
    }

    function pokeJelly(strength, dirX, dirY) {
      var s = strength || 0.7;
      jelly.squashV -= 1.35 * s;
      jelly.shearXV += (dirX || 0.4) * 0.75 * s;
      jelly.shearYV += (dirY || 0.2) * 0.55 * s;
    }

    function triggerCutJellyImpulse(cutResult) {
      var lvl = cutResult.level || 0;
      var strength = lvl <= 1 ? 1.15 : lvl <= 3 ? 0.90 : lvl <= 5 ? 0.65 : 0.48;
      var dir = (cutResult.cutEffect && cutResult.cutEffect.dir) || 1;
      if (cutResult.axis === 'h') {
        // Horizontal chop compresses vertically & bulges horizontally + playful pudding sway!
        jelly.squashV = clamp(jelly.squashV - 2.45 * strength, -4.2, 4.2);
        jelly.shearXV = clamp(jelly.shearXV + dir * 1.45 * strength, -2.4, 2.4);
      } else {
        // Vertical chop compresses horizontally & stretches vertically + sway!
        jelly.squashV = clamp(jelly.squashV + 2.35 * strength, -4.2, 4.2);
        jelly.shearYV = clamp(jelly.shearYV + dir * 1.35 * strength, -2.4, 2.4);
      }
    }

    function rebuildWoodBg(w, h, dpr, theme) {
      woodThemeId = theme.id;
      woodW = w;
      woodH = h;
      var cw = Math.round(w * dpr);
      var ch = Math.round(h * dpr);
      woodBgCanvas = Platform.createOffscreenCanvas(cw, ch);
      var ctx = woodBgCanvas.getContext('2d');
      ctx.save();
      ctx.scale(dpr, dpr);

      var grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, theme.baseDark);
      grad.addColorStop(0.22, theme.baseLight);
      grad.addColorStop(0.55, theme.baseMid);
      grad.addColorStop(0.82, theme.baseLight);
      grad.addColorStop(1, theme.baseDark);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      if (theme.id === 'marble') {
        var seed = 42;
        function randM() {
          seed = (seed * 1664525 + 1013904223) % 4294967296;
          return seed / 4294967296;
        }
        ctx.lineCap = 'round';
        for (var v = 0; v < 18; v++) {
          ctx.beginPath();
          var x = randM() * w;
          var y = -20;
          ctx.moveTo(x, y);
          var drift = (randM() - 0.5) * 40;
          while (y < h + 40) {
            y += 28 + randM() * 24;
            x += drift * 0.25 + (randM() - 0.5) * 26;
            ctx.lineTo(x, y);
          }
          ctx.strokeStyle = theme.grainColor;
          ctx.lineWidth = 0.8 + randM() * 2.2;
          ctx.stroke();
        }
      } else {
        var plankCount = Math.max(7, Math.round(w / 62));
        var plankW = w / plankCount;
        var s = 1337;
        function rand() {
          s = (s * 1664525 + 1013904223) % 4294967296;
          return s / 4294967296;
        }

        for (var p = 0; p < plankCount; p++) {
          var px = p * plankW;
          var alpha = (rand() - 0.5) * 0.08;
          ctx.fillStyle = alpha > 0
            ? 'rgba(255,244,216,' + alpha.toFixed(3) + ')'
            : 'rgba(65,34,8,' + (-alpha).toFixed(3) + ')';
          ctx.fillRect(px, 0, plankW, h);
          if (p > 0) {
            ctx.fillStyle = 'rgba(80,45,15,0.08)';
            ctx.fillRect(px, 0, 1, h);
          }
        }

        var lineCount = Math.min(720, Math.floor(w * 0.78));
        for (var i = 0; i < lineCount; i++) {
          var gx = rand() * w;
          var lw = 0.5 + rand() * 1.6;
          ctx.beginPath();
          ctx.moveTo(gx, 0);
          var waveAmp = 0.8 + rand() * 2.2;
          var waveFreq = 0.004 + rand() * 0.008;
          var phase = rand() * Math.PI * 2;
          for (var gy = 48; gy <= h + 48; gy += 48) {
            ctx.lineTo(gx + Math.sin(gy * waveFreq + phase) * waveAmp, gy);
          }
          ctx.strokeStyle = rand() > 0.28 ? theme.grainColor : theme.highlightColor;
          ctx.lineWidth = lw;
          ctx.stroke();
        }
      }

      var lightGrad = ctx.createRadialGradient(
        w * 0.45, h * 0.40, w * 0.08,
        w * 0.5, h * 0.48, Math.max(w, h) * 0.72
      );
      lightGrad.addColorStop(0, 'rgba(255,252,242,0.16)');
      lightGrad.addColorStop(0.55, 'rgba(255,255,255,0)');
      lightGrad.addColorStop(1, theme.vignette);
      ctx.fillStyle = lightGrad;
      ctx.fillRect(0, 0, w, h);

      ctx.restore();
    }

    /**
     * Draws one photorealistic 3D translucent jelly/pudding cube using pre-baked 3D SDF
     * normal-shaded lighting maps (silky C-infinity squircle dome, wet Fresnel rim,
     * internal SSS caustic glow, thick 3D translucent wall, and moving specular reflections!).
     */
    function drawGlossyTile(ctx, x, y, w, h, rgb, detailLevel, scaleX, scaleY, skewX, skewY) {
      var sx = scaleX || 1;
      var sy = scaleY || 1;
      var kx = skewX || 0;
      var ky = skewY || 0;
      var hasDeform = Math.abs(sx - 1) > 0.003 || Math.abs(sy - 1) > 0.003 || Math.abs(kx) > 0.003 || Math.abs(ky) > 0.003;

      var cx = x + w * 0.5;
      var cy = y + h * 0.5;

      ctx.save();
      if (hasDeform) {
        ctx.translate(cx, cy);
        ctx.transform(sx, ky, kx, sy, 0, 0);
        ctx.translate(-cx, -cy);
      }

      var dx = x;
      var dy = y;
      var dw = w;
      var dh = h;
      var minSide = Math.min(dw, dh);
      var depth = clamp(minSide * 0.095, 1.8, 12.5);
      var maps = getJellyMaps();

      // Slight juicy chroma boost for luscious translucent jelly look
      var j = boostJellyChroma(rgb.r, rgb.g, rgb.b, 1.15);

      // 1. Silky soft blurred directional cast shadow onto wood cutting board
      if (detailLevel === 'high' && minSide >= 16) {
        var padX = dw * 0.14;
        var padY = dh * 0.14;
        ctx.drawImage(
          maps.shadowMap,
          dx - padX + depth * 0.72,
          dy - padY + depth * 1.15,
          dw + padX * 2,
          dh + padY * 2
        );
      }

      // 2. Thick 3D extruded translucent jelly side wall (visible thickness like Reference Image 2!)
      if (minSide >= 11) {
        var wallGrad = ctx.createLinearGradient(dx, dy + dh * 0.4, dx + dw * 0.2, dy + dh + depth);
        wallGrad.addColorStop(0, shadeColor(j.r, j.g, j.b, 0.76));
        wallGrad.addColorStop(0.65, shadeColor(j.r, j.g, j.b, 0.54));
        // Subtle luminous translucent bounce along the very bottom jelly wall!
        wallGrad.addColorStop(1, shadeColor(j.r, j.g, j.b, 0.66));
        ctx.fillStyle = wallGrad;
        superellipsePath(ctx, dx + depth * 0.22, dy + depth * 0.72, dw, dh);
        ctx.fill();
      }

      // 3. Main plump translucent C-infinity superellipse jelly body
      if (minSide >= 14) {
        var bodyGrad = ctx.createRadialGradient(
          dx + dw * 0.66, dy + dh * 0.68, minSide * 0.05,
          dx + dw * 0.50, dy + dh * 0.50, Math.max(dw, dh) * 0.85
        );
        // Translucent internal caustic warm glow in lower-right belly!
        bodyGrad.addColorStop(0, tintColor(j.r, j.g, j.b, 0.24));
        bodyGrad.addColorStop(0.55, 'rgb(' + j.r + ',' + j.g + ',' + j.b + ')');
        bodyGrad.addColorStop(1, shadeColor(j.r, j.g, j.b, 0.86));
        ctx.fillStyle = bodyGrad;
        superellipsePath(ctx, dx, dy, dw, dh);
        ctx.fill();

        // 4. Composite pre-baked 3D SDF ray-traced shading + internal SSS + moving wet specular!
        ctx.drawImage(maps.shadeMap, dx, dy, dw, dh);
        ctx.drawImage(maps.sssMap, dx, dy, dw, dh);

        // Specular reflection glides slightly across curved liquid dome when jelly wobbles DUANG-DUANG!
        var specShiftX = clamp(kx * dw * 0.14, -6, 6);
        var specShiftY = clamp(ky * dh * 0.14, -6, 6);
        if (Math.abs(specShiftX) > 0.25 || Math.abs(specShiftY) > 0.25) {
          ctx.save();
          superellipsePath(ctx, dx, dy, dw, dh);
          ctx.clip();
          ctx.drawImage(maps.specMap, dx + specShiftX, dy + specShiftY, dw, dh);
          ctx.restore();
        } else {
          ctx.drawImage(maps.specMap, dx, dy, dw, dh);
        }
      } else {
        // Ultra-fast mini glossy jelly bead for 16x16 (~10-14px)
        var radSmall = clamp(minSide * 0.24, 1.4, 4);
        ctx.fillStyle = 'rgb(' + j.r + ',' + j.g + ',' + j.b + ')';
        roundRectPath(ctx, dx, dy, dw, dh, radSmall);
        ctx.fill();
        ctx.drawImage(maps.shadeMap, dx, dy, dw, dh);
        ctx.drawImage(maps.specMap, dx, dy, dw, dh);
      }

      ctx.restore();
    }

    /**
     * Ultra-fast cached slab canvas for dense grids (> 256 beads, up to 128x128).
     */
    function ensureDenseSlabCache(engineState, integral, slabW, slabH, dpr) {
      if (
        slabCacheCanvas &&
        slabCacheVersion === engineState.gridVersion &&
        slabCacheIntegral === integral &&
        slabCacheW === slabW &&
        slabCacheH === slabH
      ) {
        return slabCacheCanvas;
      }

      slabCacheVersion = engineState.gridVersion;
      slabCacheIntegral = integral;
      slabCacheW = slabW;
      slabCacheH = slabH;

      var cw = Math.max(1, Math.round(slabW * dpr));
      var ch = Math.max(1, Math.round(slabH * dpr));
      if (!slabCacheCanvas || slabCacheCanvas.width !== cw || slabCacheCanvas.height !== ch) {
        slabCacheCanvas = Platform.createOffscreenCanvas(cw, ch);
      }

      var cols = engineState.cols;
      var rows = engineState.rows;
      var colCount = cols.length;
      var rowCount = rows.length;
      var gridRes = Math.pow(2, engineState.maxLevel);

      if (!pixelGridCanvas || pixelGridSize !== gridRes) {
        pixelGridSize = gridRes;
        pixelGridCanvas = Platform.createOffscreenCanvas(gridRes, gridRes);
        pixelGridImgData = pixelGridCanvas.getContext('2d').createImageData(gridRes, gridRes);
      }
      var pData = pixelGridImgData.data;

      for (var r = 0; r < rowCount; r++) {
        var row = rows[r];
        var gy0 = Math.round(row.a * gridRes);
        var gy1 = Math.max(gy0 + 1, Math.round(row.b * gridRes));
        for (var c = 0; c < colCount; c++) {
          var col = cols[c];
          var gx0 = Math.round(col.a * gridRes);
          var gx1 = Math.max(gx0 + 1, Math.round(col.b * gridRes));
          var rgb = integral.getAverageRGB(col.a, row.a, col.b, row.b);

          for (var py = gy0; py < gy1; py++) {
            var rowOff = py * gridRes;
            for (var px = gx0; px < gx1; px++) {
              var idx = (rowOff + px) * 4;
              pData[idx] = rgb.r;
              pData[idx + 1] = rgb.g;
              pData[idx + 2] = rgb.b;
              pData[idx + 3] = 255;
            }
          }
        }
      }
      pixelGridCanvas.getContext('2d').putImageData(pixelGridImgData, 0, 0);

      var ctx = slabCacheCanvas.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cw, ch);
      ctx.scale(dpr, dpr);

      var cellMin = Math.min(slabW / colCount, slabH / rowCount);
      var outerRad = clamp(cellMin * 0.55, 3, 10);

      ctx.save();
      roundRectPath(ctx, 0, 0, slabW, slabH, outerRad);
      ctx.clip();

      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(pixelGridCanvas, 0, 0, gridRes, gridRes, 0, 0, slabW, slabH);

      var physPx = 1 / Math.max(1, dpr);
      var grooveAlpha = cellMin >= 8 ? 0.26 : cellMin >= 4.2 ? 0.16 : (dpr >= 1.5 ? 0.095 : 0.065);
      var lineW = cellMin >= 8 ? 0.85 : Math.min(0.65, Math.max(0.4, physPx));

      ctx.lineWidth = lineW;
      ctx.strokeStyle = 'rgba(0, 0, 0, ' + grooveAlpha + ')';
      ctx.beginPath();
      for (var c2 = 1; c2 < colCount; c2++) {
        var gx = Math.round(cols[c2].a * slabW * dpr) / dpr + physPx * 0.5;
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, slabH);
      }
      for (var r2 = 1; r2 < rowCount; r2++) {
        var gy = Math.round(rows[r2].a * slabH * dpr) / dpr + physPx * 0.5;
        ctx.moveTo(0, gy);
        ctx.lineTo(slabW, gy);
      }
      ctx.stroke();

      if (cellMin >= 5.0) {
        var hlAlpha = cellMin >= 8 ? 0.20 : 0.09;
        ctx.strokeStyle = 'rgba(255, 255, 255, ' + hlAlpha + ')';
        ctx.lineWidth = physPx;
        ctx.beginPath();
        for (var c3 = 0; c3 < colCount; c3++) {
          var hx = Math.round(cols[c3].a * slabW * dpr) / dpr + physPx * 1.5;
          ctx.moveTo(hx, 0);
          ctx.lineTo(hx, slabH);
        }
        for (var r3 = 0; r3 < rowCount; r3++) {
          var hy = Math.round(rows[r3].a * slabH * dpr) / dpr + physPx * 1.5;
          ctx.moveTo(0, hy);
          ctx.lineTo(slabW, hy);
        }
        ctx.stroke();
      }

      if (cellMin >= 8.5) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.30)';
        for (var r4 = 0; r4 < rowCount; r4++) {
          var py2 = rows[r4].a * slabH + 1.5;
          for (var c4 = 0; c4 < colCount; c4++) {
            var px2 = cols[c4].a * slabW + 1.8;
            ctx.fillRect(px2, py2, Math.max(1.5, cellMin * 0.26), 1.1);
          }
        }
      }

      // Overall juicy wet resin-jelly sheen across dense slab (preserves full 128x128 portrait clarity!)
      var sheen = ctx.createLinearGradient(0, 0, slabW, slabH);
      sheen.addColorStop(0, 'rgba(255,255,255,0.14)');
      sheen.addColorStop(0.24, 'rgba(255,255,255,0.03)');
      sheen.addColorStop(0.55, 'rgba(255,255,255,0)');
      sheen.addColorStop(0.88, 'rgba(255,250,242,0.05)');
      sheen.addColorStop(1, 'rgba(0,0,0,0.09)');
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, slabW, slabH);

      // Subtle glossy wet rounded rim wrapping the outer slab
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 2.0;
      roundRectPath(ctx, 1, 1, slabW - 2, slabH - 2, outerRad);
      ctx.stroke();

      ctx.restore();
      return slabCacheCanvas;
    }

    /**
     * Bouncy "duang-duang" separation curve for active cut parting!
     */
    function getCutSpread(cut, now) {
      var elapsed = now - cut.time;
      var bladeDur = cut.bladeDuration || 220;
      var totalDur = cut.duration || 650;
      if (elapsed <= 0 || elapsed >= totalDur) return 0;

      // Phase 1: Knife wedges wide open
      if (elapsed < bladeDur * 0.26) {
        var k = elapsed / (bladeDur * 0.26);
        return cut.spreadPx * (1 - Math.pow(1 - k, 3));
      }
      // Phase 2: Held apart while blade presses through
      if (elapsed < bladeDur * 0.58) {
        return cut.spreadPx;
      }
      // Phase 3: Elastic underdamped spring rebound ("DUANG ~ duang ~ duang")!
      var remT = (elapsed - bladeDur * 0.58) / (totalDur - bladeDur * 0.58);
      var env = Math.exp(-4.2 * remT);
      var osc = Math.abs(Math.cos(remT * Math.PI * 2.35));
      return cut.spreadPx * env * (0.35 + 0.65 * osc);
    }

    /**
     * Computes real 3D animated chef knife chop along cut line!
     */
    function drawKnifeBlade(ctx, cut, slabRect, skin, now) {
      var bladeDur = cut.bladeDuration || 220;
      var t = (now - cut.time) / bladeDur;
      if (t <= 0 || t >= 1) return;

      // 3D Vertical Chop Motion:
      // 0.00 -> 0.18: Descend sharply from elevated hover (lift 1 -> 0, tilt nose down)
      // 0.18 -> 0.50: Press deep onto board & slice forward (lift = 0, bright edge flash)
      // 0.50 -> 1.00: Crisp lift up & exit (lift 0 -> 1)
      var lift = 0;
      var pitchAngle = 0;
      var alpha = 1;
      var sliceShift = 0;

      if (t < 0.18) {
        var k1 = t / 0.18;
        var e1 = 1 - Math.pow(1 - k1, 3);
        lift = 1 - e1;
        pitchAngle = lerp(-0.11, 0, e1);
        alpha = clamp(k1 * 2.2, 0, 1);
        sliceShift = lerp(-24 * (cut.dir || 1), -6 * (cut.dir || 1), e1);
      } else if (t < 0.52) {
        var k2 = (t - 0.18) / 0.34;
        lift = 0;
        pitchAngle = Math.sin(k2 * Math.PI) * 0.025;
        sliceShift = lerp(-6 * (cut.dir || 1), 16 * (cut.dir || 1), k2);
      } else {
        var k3 = (t - 0.52) / 0.48;
        var e3 = k3 * k3;
        lift = e3;
        pitchAngle = lerp(0, 0.09, e3);
        alpha = clamp(1 - (k3 - 0.35) / 0.65, 0, 1);
        sliceShift = lerp(16 * (cut.dir || 1), 36 * (cut.dir || 1), e3);
      }

      var scale = 1 + lift * 0.18;
      var bh = clamp(slabRect.w * 0.145, 42, 56);
      var glintFrac = clamp(0.10 + t * 0.85, 0, 1);

      ctx.save();
      ctx.globalAlpha = alpha;

      // Luminous razor impact slash line right along the jelly crease at impact!
      if (t >= 0.12 && t <= 0.58) {
        var flashA = Math.sin(((t - 0.12) / 0.46) * Math.PI) * 0.90;
        ctx.save();
        ctx.globalAlpha = flashA;
        ctx.fillStyle = skin.edgeGlow;
        ctx.shadowColor = skin.edgeGlow;
        ctx.shadowBlur = 10;
        if (cut.axis === 'h') {
          var fy = slabRect.y + cut.pos * slabRect.h;
          ctx.fillRect(slabRect.x - 14, fy - 1.6, slabRect.w + 28, 3.2);
        } else {
          var fx = slabRect.x + cut.pos * slabRect.w;
          ctx.fillRect(fx - 1.6, slabRect.y - 14, 3.2, slabRect.h + 28);
        }
        ctx.restore();
      }

      if (cut.axis === 'h') {
        var cx = slabRect.x + slabRect.w * 0.5 + sliceShift;
        var cy = slabRect.y + cut.pos * slabRect.h - lift * 20;
        var bLen = slabRect.w + 52;
        ctx.translate(cx, cy);
        ctx.rotate(pitchAngle);
        ctx.scale(scale, scale);
        drawChefKnifeVisual(ctx, bLen, bh, skin, glintFrac, lift, false);
      } else {
        var vx = slabRect.x + cut.pos * slabRect.w + lift * 16;
        var vy = slabRect.y + slabRect.h * 0.5 + sliceShift;
        var vbLen = slabRect.h + 44;
        ctx.translate(vx, vy);
        ctx.rotate(Math.PI * 0.5 + pitchAngle);
        ctx.scale(scale, scale);
        drawChefKnifeVisual(ctx, vbLen, bh, skin, glintFrac, lift, false);
      }

      ctx.restore();
    }

    /**
     * Draws the real forged chef knife resting poised beside the jelly slab when ready to slice!
     */
    function drawRestingKnife(ctx, slabRect, skin, now, screenW) {
      var breathe = Math.sin(now * 0.0028);
      var glint = 0.25 + (Math.sin(now * 0.0018) * 0.5 + 0.5) * 0.55;
      var bh = clamp(slabRect.w * 0.125, 36, 48);
      var bLen = clamp(slabRect.w * 0.64, 170, 235);

      ctx.save();
      // Rest cleanly on the right margin of the wooden cutting board angled gracefully ready to strike
      var rx = Math.min(screenW - 22, slabRect.x + slabRect.w + 22);
      var ry = slabRect.y + slabRect.h * 0.86 + breathe * 2.5;
      ctx.translate(rx, ry);
      ctx.rotate(-0.34 + breathe * 0.015);
      ctx.globalAlpha = 0.94;
      drawChefKnifeVisual(ctx, bLen, bh, skin, glint, 0.22, false);
      ctx.restore();
    }

    function spawnCutSparks(cutResult, slabRect, skin, integral) {
      var count = cutResult.level <= 2 ? 15 : 8;
      var now = Platform.now();
      for (var i = 0; i < count; i++) {
        var frac = 0.06 + Math.random() * 0.88;
        var px, py, vx, vy, rgb;
        if (cutResult.axis === 'h') {
          px = slabRect.x + frac * slabRect.w;
          py = slabRect.y + cutResult.pos * slabRect.h;
          vx = (Math.random() - 0.5) * 160;
          vy = (Math.random() > 0.5 ? 1 : -1) * (42 + Math.random() * 115);
          rgb = integral ? integral.getAverageRGB(frac, clamp(cutResult.pos - 0.02, 0, 0.98), clamp(frac + 0.02, 0.02, 1), clamp(cutResult.pos + 0.02, 0.02, 1)) : null;
        } else {
          px = slabRect.x + cutResult.pos * slabRect.w;
          py = slabRect.y + frac * slabRect.h;
          vx = (Math.random() > 0.5 ? 1 : -1) * (42 + Math.random() * 115);
          vy = (Math.random() - 0.5) * 160;
          rgb = integral ? integral.getAverageRGB(clamp(cutResult.pos - 0.02, 0, 0.98), frac, clamp(cutResult.pos + 0.02, 0.02, 1), clamp(frac + 0.02, 0.02, 1)) : null;
        }

        var isJellyDrop = Math.random() < 0.55 && !!rgb;
        var color = isJellyDrop
          ? 'rgb(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ')'
          : skin.sparkColors[Math.floor(Math.random() * skin.sparkColors.length)];

        particles.push({
          x: px,
          y: py,
          vx: vx,
          vy: vy,
          size: isJellyDrop ? (3.0 + Math.random() * 4.5) : (2.0 + Math.random() * 3.0),
          isDroplet: isJellyDrop,
          rot: Math.random() * Math.PI,
          vrot: (Math.random() - 0.5) * 10,
          color: color,
          born: now,
          life: 280 + Math.random() * 240
        });
      }
      if (particles.length > 100) {
        particles.splice(0, particles.length - 100);
      }

      // Inject juicy DUANG-DUANG jelly physics impulse + tactile shake!
      triggerCutJellyImpulse(cutResult);
      shakeAmp = Math.max(shakeAmp, cutResult.level <= 2 ? 3.8 : 1.9);
    }

    function spawnFloatingText(text, x, y, color, size) {
      floatingTexts.push({
        text: text,
        x: x,
        y: y,
        color: color || '#FFFFFF',
        size: size || 20,
        born: Platform.now(),
        life: 750
      });
    }

    function spawnCompletionConfetti(slabRect) {
      confetti = [];
      var colors = ['#FFE066', '#FF6B6B', '#4ECDC4', '#FFFFFF', '#FFA94D', '#74C0FC'];
      var now = Platform.now();
      for (var i = 0; i < 48; i++) {
        var angle = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.9;
        var speed = 150 + Math.random() * 260;
        confetti.push({
          x: slabRect.x + slabRect.w * (0.2 + Math.random() * 0.6),
          y: slabRect.y + slabRect.h * 0.45,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 60,
          w: 5 + Math.random() * 6,
          h: 3 + Math.random() * 4,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 12,
          color: colors[i % colors.length],
          born: now,
          life: 1600 + Math.random() * 900
        });
      }
      // Final celebratory DUANG bounce!
      jelly.squashV = -2.2;
    }

    function clearEffects() {
      particles = [];
      floatingTexts = [];
      confetti = [];
      shakeAmp = 0;
      jelly.squash = 0;
      jelly.squashV = 0;
      jelly.shearX = 0;
      jelly.shearXV = 0;
      jelly.shearY = 0;
      jelly.shearYV = 0;
    }

    function invalidateCache() {
      slabCacheVersion = -1;
    }

    /**
     * Main scene render function.
     */
    function render(ctx, params) {
      var w = params.width;
      var h = params.height;
      var dpr = params.dpr;
      var now = params.now;
      var theme = params.theme;
      var skin = params.skin;
      var slabRect = params.slabRect;
      var engine = params.engine;
      var integral = params.integral;
      var swipeTrail = params.swipeTrail;
      var showGuide = params.showGuide;
      var hdRevealAlpha = params.hdRevealAlpha || 0;
      var isHoldingRapid = params.isHoldingRapid;

      // Advance underdamped DUANG-DUANG jelly physics!
      stepJellyPhysics(now);

      // 1. Background cutting board
      if (!woodBgCanvas || woodThemeId !== theme.id || woodW !== w || woodH !== h) {
        rebuildWoodBg(w, h, dpr, theme);
      }
      ctx.drawImage(woodBgCanvas, 0, 0, w, h);

      if (!integral) {
        drawGlossyTile(ctx, slabRect.x, slabRect.y, slabRect.w, slabRect.h, { r: 124, g: 120, b: 116 }, 'high', 1, 1, 0, 0);
        return;
      }

      // Micro tactile shake decay
      var sx = 0, sy = 0;
      if (shakeAmp > 0.15) {
        sx = (Math.random() - 0.5) * shakeAmp * 2;
        sy = (Math.random() - 0.5) * shakeAmp * 2;
        shakeAmp *= 0.78;
      } else {
        shakeAmp = 0;
      }

      ctx.save();
      ctx.translate(sx, sy);

      var st = engine.state;
      var cols = st.cols;
      var rows = st.rows;
      var totalTiles = cols.length * rows.length;

      // Volume-preserving global jelly squash/stretch + shear!
      var gSq = clamp(jelly.squash, -0.14, 0.14);
      var gScaleX = 1 - gSq;
      var gScaleY = 1 + gSq;
      var gShearX = clamp(jelly.shearX, -0.09, 0.09);
      var gShearY = clamp(jelly.shearY, -0.09, 0.09);

      // 2. Render Slab with DUANG-DUANG Jelly Physics
      if (totalTiles <= 256) {
        var gap = totalTiles === 1 ? 0 : totalTiles <= 4 ? 3.8 : totalTiles <= 16 ? 2.8 : totalTiles <= 64 ? 2.0 : 1.2;
        var detail = totalTiles <= 64 ? 'high' : 'medium';

        // Per-col & per-row elastic separation AND cascading shockwave squash/stretch!
        var colOffsets = new Float32Array(cols.length);
        var rowOffsets = new Float32Array(rows.length);
        var colWave = new Float32Array(cols.length);
        var rowWave = new Float32Array(rows.length);
        var colShear = new Float32Array(cols.length);
        var rowShear = new Float32Array(rows.length);

        for (var k = 0; k < st.activeCuts.length; k++) {
          var ac = st.activeCuts[k];
          var sp = getCutSpread(ac, now);
          var ageSec = (now - ac.time) / 1000;
          var waveAmp = ac.level <= 1 ? 0.18 : ac.level <= 3 ? 0.14 : 0.10;

          if (ac.axis === 'v') {
            for (var ci = 0; ci < cols.length; ci++) {
              var cm = (cols[ci].a + cols[ci].b) * 0.5;
              var distC = Math.abs(cm - ac.pos);
              if (sp > 0.05) {
                colOffsets[ci] += (cm < ac.pos ? -sp : sp) * Math.exp(-distC * 0.9);
              }
              var localTC = ageSec - distC * 0.13;
              if (localTC > 0 && localTC < 0.78) {
                var wvC = Math.exp(-5.0 * localTC) * Math.sin(localTC * 26.0) * waveAmp * Math.exp(-distC * 2.6);
                colWave[ci] += wvC;
                colShear[ci] += wvC * 0.35 * (ac.dir || 1);
              }
            }
          } else {
            for (var ri = 0; ri < rows.length; ri++) {
              var rm = (rows[ri].a + rows[ri].b) * 0.5;
              var distR = Math.abs(rm - ac.pos);
              if (sp > 0.05) {
                rowOffsets[ri] += (rm < ac.pos ? -sp : sp) * Math.exp(-distR * 0.9);
              }
              var localTR = ageSec - distR * 0.13;
              if (localTR > 0 && localTR < 0.78) {
                var wvR = Math.exp(-5.0 * localTR) * Math.sin(localTR * 26.0) * waveAmp * Math.exp(-distR * 2.6);
                rowWave[ri] += wvR;
                rowShear[ri] += wvR * 0.35 * (ac.dir || 1);
              }
            }
          }
        }

        // Draw each individual bouncy glossy jelly block!
        for (var r = 0; r < rows.length; r++) {
          var row = rows[r];
          var ry = slabRect.y + row.a * slabRect.h + rowOffsets[r] + gap * 0.5;
          var rh = (row.b - row.a) * slabRect.h - gap;
          var rowAge = now - row.birth;

          for (var c = 0; c < cols.length; c++) {
            var col = cols[c];
            var cx = slabRect.x + col.a * slabRect.w + colOffsets[c] + gap * 0.5;
            var cw = (col.b - col.a) * slabRect.w - gap;
            var colAge = now - col.birth;

            // Newly born split-block DUANG elastic birth wobble!
            var birthWave = 0;
            var age = Math.min(rowAge, colAge);
            if (age > 0 && age < 460 && totalTiles > 1) {
              var bt = age / 1000;
              birthWave = Math.exp(-6.2 * bt) * Math.sin(bt * 28.0) * 0.10;
            }

            // Combine global pudding oscillation + local cascading cut wave + birth wobble!
            var localSq = clamp(rowWave[r] - colWave[c] + birthWave, -0.22, 0.22);
            var tileScaleX = clamp(gScaleX * (1 + localSq), 0.76, 1.28);
            var tileScaleY = clamp(gScaleY * (1 - localSq), 0.76, 1.28);
            var tileSkewX = clamp(gShearX + rowShear[r], -0.14, 0.14);
            var tileSkewY = clamp(gShearY + colShear[c], -0.14, 0.14);

            var rgb = integral.getAverageRGB(col.a, row.a, col.b, row.b);
            drawGlossyTile(
              ctx, cx, ry, Math.max(2, cw), Math.max(2, rh),
              rgb, detail, tileScaleX, tileScaleY, tileSkewX, tileSkewY
            );
          }
        }
      } else {
        // Dense grid (> 256 beads, up to 128x128): Ultra-fast cached slab WITH juicy DUANG-DUANG elastic halves!
        var cache = ensureDenseSlabCache(st, integral, slabRect.w, slabRect.h, dpr);
        var latestCut = st.activeCuts.length > 0 ? st.activeCuts[st.activeCuts.length - 1] : null;
        var spread = latestCut ? getCutSpread(latestCut, now) : 0;

        var outerRad = 6;
        var slabDepth = 9;
        var slabCx = slabRect.x + slabRect.w * 0.5;
        var slabCy = slabRect.y + slabRect.h * 0.5;

        ctx.save();
        // Apply live DUANG-DUANG pudding sway & squash across the whole slab!
        ctx.translate(slabCx, slabCy);
        ctx.transform(gScaleX, gShearY * 0.55, gShearX * 0.55, gScaleY, 0, 0);
        ctx.translate(-slabCx, -slabCy);

        if (latestCut && spread > 0.25) {
          var halfAgeSec = (now - latestCut.time) / 1000;
          var halfBounce = Math.exp(-5.4 * halfAgeSec) * Math.sin(halfAgeSec * 27.0) * 0.055;

          if (latestCut.axis === 'h') {
            var splitY = clamp(latestCut.pos * slabRect.h, 2, slabRect.h - 2);
            var srcSplitY = clamp(Math.round(latestCut.pos * cache.height), 1, cache.height - 1);

            // Top half with elastic squash recoil
            ctx.save();
            var topPivotY = slabRect.y + splitY - spread;
            ctx.translate(slabCx, topPivotY);
            ctx.scale(1 + halfBounce, 1 - halfBounce);
            ctx.translate(-slabCx, -topPivotY);

            ctx.fillStyle = 'rgba(38, 22, 6, 0.24)';
            roundRectPath(ctx, slabRect.x + 8, slabRect.y - spread + 10, slabRect.w, splitY, outerRad);
            ctx.fill();
            ctx.fillStyle = 'rgba(22, 22, 26, 0.72)';
            ctx.fillRect(slabRect.x + 1, slabRect.y - spread + splitY - 1, slabRect.w - 2, 4);
            ctx.drawImage(
              cache,
              0, 0, cache.width, srcSplitY,
              slabRect.x, slabRect.y - spread, slabRect.w, splitY
            );
            // Freshly sliced glistening wet jelly cross-section edge!
            ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
            ctx.fillRect(slabRect.x + 2, slabRect.y - spread + splitY - 2.2, slabRect.w - 4, 2.2);
            ctx.restore();

            // Bottom half with opposite elastic squash recoil
            var botH = slabRect.h - splitY;
            ctx.save();
            var botPivotY = slabRect.y + splitY + spread;
            ctx.translate(slabCx, botPivotY);
            ctx.scale(1 + halfBounce, 1 - halfBounce);
            ctx.translate(-slabCx, -botPivotY);

            ctx.fillStyle = 'rgba(38, 22, 6, 0.26)';
            roundRectPath(ctx, slabRect.x + 8, slabRect.y + splitY + spread + 10, slabRect.w, botH, outerRad);
            ctx.fill();
            ctx.fillStyle = 'rgba(18, 18, 22, 0.78)';
            roundRectPath(ctx, slabRect.x + 2, slabRect.y + splitY + spread + slabDepth * 0.65, slabRect.w, botH, outerRad);
            ctx.fill();
            ctx.drawImage(
              cache,
              0, srcSplitY, cache.width, cache.height - srcSplitY,
              slabRect.x, slabRect.y + splitY + spread, slabRect.w, botH
            );
            ctx.restore();
          } else {
            var splitX = clamp(latestCut.pos * slabRect.w, 2, slabRect.w - 2);
            var srcSplitX = clamp(Math.round(latestCut.pos * cache.width), 1, cache.width - 1);

            // Left half
            ctx.save();
            var leftPivotX = slabRect.x + splitX - spread;
            ctx.translate(leftPivotX, slabCy);
            ctx.scale(1 - halfBounce, 1 + halfBounce);
            ctx.translate(-leftPivotX, -slabCy);

            ctx.fillStyle = 'rgba(38, 22, 6, 0.25)';
            roundRectPath(ctx, slabRect.x - spread + 8, slabRect.y + 10, splitX, slabRect.h, outerRad);
            ctx.fill();
            ctx.fillStyle = 'rgba(18, 18, 22, 0.74)';
            roundRectPath(ctx, slabRect.x - spread + 2, slabRect.y + slabDepth * 0.65, splitX, slabRect.h, outerRad);
            ctx.fill();
            ctx.drawImage(
              cache,
              0, 0, srcSplitX, cache.height,
              slabRect.x - spread, slabRect.y, splitX, slabRect.h
            );
            ctx.restore();

            // Right half
            var rightW = slabRect.w - splitX;
            ctx.save();
            var rightPivotX = slabRect.x + splitX + spread;
            ctx.translate(rightPivotX, slabCy);
            ctx.scale(1 - halfBounce, 1 + halfBounce);
            ctx.translate(-rightPivotX, -slabCy);

            ctx.fillStyle = 'rgba(38, 22, 6, 0.26)';
            roundRectPath(ctx, slabRect.x + splitX + spread + 8, slabRect.y + 10, rightW, slabRect.h, outerRad);
            ctx.fill();
            ctx.fillStyle = 'rgba(18, 18, 22, 0.78)';
            roundRectPath(ctx, slabRect.x + splitX + spread + 2, slabRect.y + slabDepth * 0.65, rightW, slabRect.h, outerRad);
            ctx.fill();
            ctx.drawImage(
              cache,
              srcSplitX, 0, cache.width - srcSplitX, cache.height,
              slabRect.x + splitX + spread, slabRect.y, rightW, slabRect.h
            );
            ctx.restore();
          }
        } else {
          ctx.fillStyle = 'rgba(36, 20, 6, 0.28)';
          roundRectPath(ctx, slabRect.x + 9, slabRect.y + 12, slabRect.w, slabRect.h, outerRad);
          ctx.fill();

          ctx.fillStyle = 'rgba(20, 20, 26, 0.78)';
          roundRectPath(ctx, slabRect.x + 2, slabRect.y + slabDepth * 0.75, slabRect.w, slabRect.h, outerRad);
          ctx.fill();

          ctx.drawImage(cache, slabRect.x, slabRect.y, slabRect.w, slabRect.h);

          var baseCompletedBoost = st.completed ? clamp((now - st.completedAt) / 450, 0, 1) * 0.38 : 0;
          var effectiveHDAlpha = Math.max(baseCompletedBoost, clamp(hdRevealAlpha, 0, 1));
          if (effectiveHDAlpha > 0.01 && integral.hdCanvas) {
            ctx.save();
            roundRectPath(ctx, slabRect.x, slabRect.y, slabRect.w, slabRect.h, outerRad);
            ctx.clip();
            ctx.globalAlpha = effectiveHDAlpha;
            ctx.drawImage(integral.hdCanvas, slabRect.x, slabRect.y, slabRect.w, slabRect.h);
            ctx.restore();
          }

          if (st.completed) {
            var sinceDone = now - st.completedAt;
            if (sinceDone < 1100) {
              var stp = sinceDone / 1100;
              ctx.save();
              roundRectPath(ctx, slabRect.x, slabRect.y, slabRect.w, slabRect.h, outerRad);
              ctx.clip();
              var shX = slabRect.x - slabRect.w * 0.5 + stp * slabRect.w * 2.2;
              var shGrad = ctx.createLinearGradient(shX - 70, slabRect.y, shX + 70, slabRect.y + slabRect.h * 0.6);
              shGrad.addColorStop(0, 'rgba(255,255,255,0)');
              shGrad.addColorStop(0.5, 'rgba(255,255,255,0.45)');
              shGrad.addColorStop(1, 'rgba(255,255,255,0)');
              ctx.fillStyle = shGrad;
              ctx.fillRect(slabRect.x, slabRect.y, slabRect.w, slabRect.h);
              ctx.restore();
            }
          }
        }
        ctx.restore();
      }

      // 3. Subtle dotted cut guide & animated onboarding gesture
      if (showGuide && !st.completed && !isHoldingRapid) {
        var guide = engine.getNextGuide();
        if (guide) {
          drawCutGuide(ctx, guide, slabRect, now, st.totalCutsDone === 0);
        }
      }

      // 4. Real 3D Forged Chef Knife (active chopping OR resting ready beside the jelly!)
      var activeBladeCut = null;
      for (var bi = st.activeCuts.length - 1; bi >= 0; bi--) {
        var cand = st.activeCuts[bi];
        if (now - cand.time < (cand.bladeDuration || 220)) {
          activeBladeCut = cand;
          break;
        }
      }
      if (activeBladeCut) {
        drawKnifeBlade(ctx, activeBladeCut, slabRect, skin, now);
      } else if (!st.completed) {
        drawRestingKnife(ctx, slabRect, skin, now, w);
      }

      // 5. Finger swipe metallic trail
      if (swipeTrail && swipeTrail.length > 1) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (var ti = 1; ti < swipeTrail.length; ti++) {
          var p0 = swipeTrail[ti - 1];
          var p1 = swipeTrail[ti];
          var ageT = (now - p1.t) / 180;
          if (ageT >= 1) continue;
          var a = (1 - ageT) * 0.85;
          var widthT = (ti / swipeTrail.length) * 6.5 * (1 - ageT * 0.5);
          ctx.strokeStyle = skin.id === 'neon'
            ? 'rgba(92, 225, 230, ' + a.toFixed(3) + ')'
            : skin.id === 'gold'
              ? 'rgba(255, 230, 128, ' + a.toFixed(3) + ')'
              : 'rgba(255, 255, 255, ' + a.toFixed(3) + ')';
          ctx.lineWidth = Math.max(1.2, widthT);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 6. Bouncy glossy jelly droplets & blade sparks
      for (var pi = particles.length - 1; pi >= 0; pi--) {
        var pt = particles[pi];
        var pAge = (now - pt.born) / pt.life;
        if (pAge >= 1) {
          particles.splice(pi, 1);
          continue;
        }
        var dtSec = (now - pt.born) / 1000;
        var px = pt.x + pt.vx * dtSec;
        var py = pt.y + pt.vy * dtSec + 220 * dtSec * dtSec;
        ctx.save();
        ctx.globalAlpha = 1 - pAge;
        ctx.translate(px, py);
        if (pt.isDroplet) {
          // Glossy rounded jelly droplet with tiny white specular dot!
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(0, 0, pt.size * 0.55, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.75)';
          ctx.beginPath();
          ctx.arc(-pt.size * 0.16, -pt.size * 0.16, pt.size * 0.18, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.rotate(pt.rot + pt.vrot * dtSec);
          ctx.fillStyle = pt.color;
          ctx.fillRect(-pt.size * 0.5, -pt.size * 0.5, pt.size, pt.size);
        }
        ctx.restore();
      }

      // 7. Completion confetti
      for (var ci2 = confetti.length - 1; ci2 >= 0; ci2--) {
        var cf = confetti[ci2];
        var cAge = (now - cf.born) / cf.life;
        if (cAge >= 1) {
          confetti.splice(ci2, 1);
          continue;
        }
        var cdt = (now - cf.born) / 1000;
        var cfx = cf.x + cf.vx * cdt;
        var cfy = cf.y + cf.vy * cdt + 340 * cdt * cdt;
        ctx.save();
        ctx.globalAlpha = cAge > 0.7 ? (1 - cAge) / 0.3 : 1;
        ctx.translate(cfx, cfy);
        ctx.rotate(cf.rot + cf.vrot * cdt);
        ctx.fillStyle = cf.color;
        ctx.fillRect(-cf.w * 0.5, -cf.h * 0.5, cf.w, cf.h);
        ctx.restore();
      }

      // 8. "完成啦！" iconic centerpiece overlay
      if (st.completed && hdRevealAlpha < 0.35) {
        var elapsed = now - st.completedAt;
        var popT = clamp(elapsed / 360, 0, 1);
        var scale = popT < 1 ? 0.55 + Math.sin(popT * Math.PI * 0.65) * 0.52 : 1;
        ctx.save();
        ctx.translate(slabRect.x + slabRect.w * 0.5, slabRect.y + slabRect.h * 0.46);
        ctx.scale(scale, scale);
        ctx.globalAlpha = (1 - hdRevealAlpha * 2.8) * clamp(elapsed / 180, 0, 1);
        ctx.font = '900 44px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.38)';
        ctx.shadowBlur = 14;
        ctx.shadowOffsetY = 3;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
        ctx.fillText('完成啦！', 0, 0);
        ctx.restore();
      }

      // 9. Floating resolution / combo toasts
      for (var fi = floatingTexts.length - 1; fi >= 0; fi--) {
        var ft = floatingTexts[fi];
        var fAge = (now - ft.born) / ft.life;
        if (fAge >= 1) {
          floatingTexts.splice(fi, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = fAge < 0.2 ? fAge / 0.2 : 1 - (fAge - 0.2) / 0.8;
        ctx.font = '800 ' + ft.size + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(0,0,0,0.42)';
        ctx.shadowBlur = 8;
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y - fAge * 36);
        ctx.restore();
      }

      ctx.restore();
    }

    function drawCutGuide(ctx, guide, slabRect, now, showHand) {
      var pulse = 0.45 + Math.sin(now * 0.006) * 0.30;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, ' + pulse.toFixed(3) + ')';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();

      var gx0, gy0, gx1, gy1;
      if (guide.axis === 'h') {
        var y = slabRect.y + guide.pos * slabRect.h;
        gx0 = slabRect.x - 10;
        gx1 = slabRect.x + slabRect.w + 10;
        gy0 = gy1 = y;
      } else {
        var x = slabRect.x + guide.pos * slabRect.w;
        gx0 = gx1 = x;
        gy0 = slabRect.y - 10;
        gy1 = slabRect.y + slabRect.h + 10;
      }
      ctx.moveTo(gx0, gy0);
      ctx.lineTo(gx1, gy1);
      ctx.stroke();
      ctx.setLineDash([]);

      if (showHand) {
        var cycle = (now % 1500) / 1500;
        var eased = cycle < 0.72 ? cycle / 0.72 : 1;
        var alpha = cycle < 0.12 ? cycle / 0.12 : cycle > 0.75 ? (1 - cycle) / 0.25 : 1;
        var px = lerp(gx0 + 24, gx1 - 24, eased);
        var py = lerp(gy0 + 24, gy1 - 24, eased);
        if (guide.axis === 'h') py = gy0;
        if (guide.axis === 'v') px = gx0;

        ctx.globalAlpha = alpha * 0.92;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(px, py, 12, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py, 16 + Math.sin(now * 0.01) * 3, 0, Math.PI * 2);
        ctx.stroke();

        ctx.shadowBlur = 0;
        var pillW = 224;
        var pillH = 34;
        var pillX = slabRect.x + (slabRect.w - pillW) * 0.5;
        var pillY = slabRect.y + slabRect.h * 0.76;
        ctx.fillStyle = 'rgba(24, 18, 12, 0.66)';
        roundRectPath(ctx, pillX, pillY, pillW, pillH, 17);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '600 13px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('横划 / 竖划切开 · 长按极速连切', pillX + pillW * 0.5, pillY + pillH * 0.5);
      }

      ctx.restore();
    }

    return {
      render: render,
      roundRectPath: roundRectPath,
      drawChefKnifeVisual: drawChefKnifeVisual,
      pokeJelly: pokeJelly,
      spawnCutSparks: spawnCutSparks,
      spawnFloatingText: spawnFloatingText,
      spawnCompletionConfetti: spawnCompletionConfetti,
      clearEffects: clearEffects,
      invalidateCache: invalidateCache
    };
  }

  return {
    createRenderer: createRenderer,
    drawChefKnifeVisual: drawChefKnifeVisual
  };
});
