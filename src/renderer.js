(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./platform'), require('./jelly'));
  } else {
    root.PixelSlice = root.PixelSlice || {};
    root.PixelSlice.Renderer = factory(root.PixelSlice.Platform, root.PixelSlice.Jelly);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Platform, Jelly) {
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

  /**
   * Draws a realistic 3D forged chef's knife (Santoku / Gyuto silhouette with
   * curved tip, brushed metal sheen, honed razor bevel, Granton dimples,
   * steel bolster, ergonomic contoured handle, and 3 gleaming rivets).
   * Local coords: cutting edge sits on y = 0, blade spine rises toward -y,
   * pointed tip is at -bladeLen*0.5, heel & bolster & handle extend toward +x.
   */
  function drawChefKnifeVisual(ctx, bladeLen, bh, skin, glintFrac, lift, isMini, compact) {
    var halfB = bladeLen * 0.5;
    var tipX = -halfB;
    var heelX = halfB;
    var bolsterW = isMini ? Math.max(4, bh * 0.34) : clamp(bh * 0.30, 12, 18);
    var handleLen = isMini ? bladeLen * 0.44 : compact ? clamp(bladeLen * .115, 25, 56) : clamp(bh * 2.35, 92, 126);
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

    var material = Jelly.createMaterial();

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
    var touch = null;
    var confetti = [];

    // Gentle whole-slab spring for initial touch and level entry only.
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

      // The cut wave has its own clock, independent of the frame rate.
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

    function pokeJelly(strength, dirX, dirY, now) {
      if (now !== undefined) {
        touch = { u: (dirX + 1) * .5, v: (dirY + 1) * .5, start: now };
      }
      var s = strength || 0.7;
      jelly.squashV = clamp(jelly.squashV - 1.1 * s, -1.2, 1.2);
      jelly.shearXV = clamp(jelly.shearXV + dirX * .68 * s, -.75, .75);
      jelly.shearYV = clamp(jelly.shearYV + dirY * .55 * s, -.75, .75);
    }

    function drawTouch(ctx, rect, now) {
      var t = (now - touch.start) / 305;
      if (t >= 1) {
        touch = null;
        return;
      }
      var x = rect.x + touch.u * rect.w;
      var y = rect.y + touch.v * rect.h;
      var radius = Math.min(18 + 44 * t, Math.min(touch.u, 1 - touch.u) * rect.w,
        Math.min(touch.v, 1 - touch.v) * rect.h);
      if (radius < 6) return;
      ctx.save();
      ctx.globalAlpha = Math.sin(Math.PI * Math.sqrt(t)) * (1 - t);
      var dent = ctx.createRadialGradient(x, y - radius * .18, 0, x, y, radius);
      dent.addColorStop(0, 'rgba(85,9,37,.38)');
      dent.addColorStop(.5, 'rgba(97,16,53,.13)');
      dent.addColorStop(.78, 'rgba(255,253,238,.52)');
      dent.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = dent;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      ctx.restore();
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

        var lineCount = Math.min(520, Math.floor(w * 0.42));
        ctx.globalAlpha = .46;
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
        ctx.globalAlpha = 1;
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

    // Cache the sampled photo and micro-bead lighting between cuts.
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
      var outerRad = clamp(cellMin * 0.65, 4, 12);

      ctx.save();
      roundRectPath(ctx, 0, 0, slabW, slabH, outerRad);
      ctx.clip();

      // 1. Crisp true-color pixel mosaic base
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(pixelGridCanvas, 0, 0, gridRes, gridRes, 0, 0, slabW, slabH);

      // 2. Seamless 3D jelly bead edge-bevel pattern across EVERY cell (even mid-pass mixed densities!)
      // Group contiguous row bands & col bands of identical subdivision level => usually only 1-2 bands!
      var micro = material.beadTexture();
      var MB = micro.width;
      var beadPattern = ctx.createPattern(micro, 'repeat');

      var rowBands = [];
      for (var rb = 0; rb < rowCount; rb++) {
        var rItem = rows[rb];
        if (rowBands.length > 0 && rowBands[rowBands.length - 1].level === rItem.level) {
          rowBands[rowBands.length - 1].b = rItem.b;
        } else {
          rowBands.push({ a: rItem.a, b: rItem.b, level: rItem.level });
        }
      }
      var colBands = [];
      for (var cb = 0; cb < colCount; cb++) {
        var cItem = cols[cb];
        if (colBands.length > 0 && colBands[colBands.length - 1].level === cItem.level) {
          colBands[colBands.length - 1].b = cItem.b;
        } else {
          colBands.push({ a: cItem.a, b: cItem.b, level: cItem.level });
        }
      }

      // Adaptive bead bevel intensity: rich plump 3D beads at 32x32 & 64x64, crisp fine jelly shimmer at 128x128!
      var beadAlpha = cellMin >= 8 ? .9 : cellMin >= 4.2 ? .72 : .45;
      ctx.imageSmoothingEnabled = true;

      for (var rbi = 0; rbi < rowBands.length; rbi++) {
        var rBand = rowBands[rbi];
        var cellH = slabH / Math.pow(2, rBand.level);
        var y0 = rBand.a * slabH;
        var y1 = rBand.b * slabH;
        for (var cbi = 0; cbi < colBands.length; cbi++) {
          var cBand = colBands[cbi];
          var cellW = slabW / Math.pow(2, cBand.level);
          var x0 = cBand.a * slabW;
          var x1 = cBand.b * slabW;

          ctx.save();
          ctx.globalAlpha = beadAlpha;
          // Exact floating-point scale => ZERO drift across all 128x128 beads!
          ctx.scale(cellW / MB, cellH / MB);
          ctx.fillStyle = beadPattern;
          ctx.fillRect(
            (x0 / cellW) * MB,
            (y0 / cellH) * MB,
            ((x1 - x0) / cellW) * MB,
            ((y1 - y0) / cellH) * MB
          );
          ctx.restore();
        }
      }

      ctx.restore();
      return slabCacheCanvas;
    }

    // Each piece starts moving when the wave reaches it. The short outward
    // push and the slower return share the same local clock as the squash.
    function drawPieces(ctx, st, integral, rect, tint, now) {
      var latest = st.activeCuts[st.activeCuts.length - 1];
      var pressing = latest && latest.before && now < latest.time + latest.pressMs;
      var cols = pressing && latest.axis === 'v' ? latest.before : st.cols;
      var rows = pressing && latest.axis === 'h' ? latest.before : st.rows;
      var count = cols.length * rows.length;
      var gap = count === 1 ? 0 : count <= 4 ? 3.6 : count <= 16 ? 2.5 : count <= 64 ? 1.8 : 1;
      var pressure = pressing ? smooth((now - latest.time) / latest.pressMs) : 0;

      for (var r = 0; r < rows.length; r++) {
        var row = rows[r];
        var v = (row.a + row.b) * .5;
        var h = (row.b - row.a) * rect.h - gap;
        for (var c = 0; c < cols.length; c++) {
          var col = cols[c];
          var u = (col.a + col.b) * .5;
          var w = (col.b - col.a) * rect.w - gap;
          var x = rect.x + u * rect.w;
          var y = rect.y + v * rect.h;
          var squash = 0, shear = 0, hop = 0;
          for (var k = 0; k < st.activeCuts.length; k++) {
            var cut = st.activeCuts[k];
            var vertical = cut.axis === 'v';
            var across = (vertical ? u : v) - cut.pos;
            var along = vertical ? v : u;
            var direction = across < 0 ? -1 : 1;
            var distance = Math.max(0, Math.abs(across) - (vertical ? col.b - col.a : row.b - row.a) * .5);
            if (pressing && cut === latest) {
              if (distance < .001) {
                squash += (vertical ? .034 : -.034) * pressure;
                y += pressure * 3;
              }
              continue;
            }
            var delay = (cut.dir > 0 ? along : 1 - along) * 57 + distance * 132;
            var elapsed = now - cut.time - cut.pressMs - delay;
            if (elapsed < 0 || now - cut.time > cut.duration) continue;
            var t = elapsed / 1000;
            var influence = Math.exp(-distance * (5 + cut.level * 2));
            var spring = Math.sin(t * 25) * Math.exp(-7.6 * t) * influence;
            var open = Math.max(0, Math.sin(t * 15)) * Math.exp(-5 * t);
            var offset = direction * cut.spreadPx * influence * open * 1.39;
            if (vertical) x += offset;
            else y += offset;
            squash += (vertical ? -1 : 1) * spring * .105;
            shear += direction * cut.dir * spring * .03;
            hop += Math.max(0, spring) * Math.min(5, h * .09);
          }
          squash = clamp(squash, -.11, .11);
          ctx.save();
          ctx.translate(x, y - hop);
          ctx.transform(1 + squash, shear, -shear, 1 / (1 + squash), 0, 0);
          ctx.translate(-w * .5, -h * .5);
          material.drawTile(ctx, w, h, integral.getAverageRGB(col.a, row.a, col.b, row.b), tint, col, row, now);
          ctx.restore();
        }
      }
      if (pressing) drawCrease(ctx, rect, latest, pressure);
    }

    function smooth(t) {
      t = clamp(t, 0, 1);
      return t * t * (3 - 2 * t);
    }

    function drawCrease(ctx, rect, cut, pressure) {
      var vertical = cut.axis === 'v';
      var length = vertical ? rect.h : rect.w;
      var width = Math.min(26, (vertical ? rect.w : rect.h) / Math.pow(2, cut.level) * .19);
      ctx.save();
      ctx.translate(rect.x + (vertical ? rect.w * cut.pos : rect.w * .5),
        rect.y + (vertical ? rect.h * .5 : rect.h * cut.pos) + 3 * pressure);
      if (vertical) ctx.rotate(Math.PI / 2);
      ctx.scale(cut.dir, 1);
      ctx.globalAlpha = pressure;
      var bevel = ctx.createLinearGradient(0, -width, 0, width);
      bevel.addColorStop(0, 'rgba(255,255,255,0)');
      bevel.addColorStop(.23, 'rgba(255,255,255,.5)');
      bevel.addColorStop(.48, 'rgba(89,9,22,.34)');
      bevel.addColorStop(.52, 'rgba(64,4,21,.58)');
      bevel.addColorStop(.8, 'rgba(255,238,201,.38)');
      bevel.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = bevel;
      ctx.fillRect(-length * .48, -width, length * .96, 2 * width);
      var start = -length * .48;
      var tip = start + pressure * length * .96;
      var open = pressure * width * .46;
      ctx.fillStyle = 'rgba(90,12,27,.74)';
      ctx.beginPath();
      ctx.moveTo(start, -open);
      ctx.quadraticCurveTo(start * .4, -open * .9, tip, 0);
      ctx.lineTo(start, open);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,247,235,.87)';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(start, -open);
      ctx.quadraticCurveTo(start * .4, -open * .9, tip, 0);
      ctx.stroke();
      ctx.restore();
    }

    // Keep the high-density atlas, but move only the bands near the blade.
    // Adjacent bands follow a few milliseconds apart, even during burst cuts.
    function drawBeadWave(ctx, cache, rect, st, now) {
      var last = st.activeCuts[st.activeCuts.length - 1];
      if (!last || now - last.time >= 260) {
        ctx.drawImage(cache, rect.x, rect.y, rect.w, rect.h);
        return;
      }
      var vertical = last.axis === 'v';
      var bands = vertical ? st.cols : st.rows;
      var size = vertical ? rect.w : rect.h;
      var sourceSize = vertical ? cache.width : cache.height;
      for (var i = 0; i < bands.length; i++) {
        var band = bands[i];
        var mid = (band.a + band.b) * .5;
        var displacement = 0, lift = 0;
        for (var k = st.activeCuts.length - 1; k >= 0; k--) {
          var cut = st.activeCuts[k];
          if (cut.axis !== last.axis) continue;
          var delta = mid - cut.pos;
          var distance = Math.abs(delta) * size;
          var age = now - cut.time - Math.max(0, distance - 3) * 1.4;
          if (age < 0 || age > 255 || distance > 62) continue;
          var falloff = Math.exp(-distance / 18 - age / 75);
          var pulse = Math.sin(age * .039) * falloff;
          displacement += (delta < 0 ? -1 : 1) * pulse * cut.spreadPx * 2;
          lift += pulse * 5;
        }
        var start = Math.round(band.a * sourceSize);
        var extent = Math.round(band.b * sourceSize) - start;
        var shift = start * size / sourceSize + clamp(displacement, -5, 5);
        var width = extent * size / sourceSize;
        lift = clamp(lift, -1.5, 5);
        if (vertical) {
          ctx.drawImage(cache, start, 0, extent, cache.height,
            rect.x + shift, rect.y - lift, width, rect.h);
        } else {
          ctx.drawImage(cache, 0, start, cache.width, extent,
            rect.x + lift, rect.y + shift, rect.w, width);
        }
      }
    }

    // A travelling front collapses small groups of beads into the original
    // photo. Draw the settled portion in one pass; only the front needs tiles.
    function drawReveal(ctx, rect, hd, progress, wave) {
      if (!hd || progress <= 0) return;
      ctx.save();
      roundRectPath(ctx, rect.x, rect.y, rect.w, rect.h, 9);
      ctx.clip();
      if (!wave || progress >= 1) {
        ctx.globalAlpha = progress;
        ctx.drawImage(hd, rect.x, rect.y, rect.w, rect.h);
      } else {
        var nx = 24, ny = 30;
        var w = rect.w / nx, h = rect.h / ny;
        var front = progress * (ny + nx * .48 + 4);
        for (var j = 0; j < ny; j++) {
          var rowFront = front - j;
          if (rowFront <= 0) break;
          var full = clamp(Math.floor((rowFront - 4) / .48), 0, nx);
          var y = rect.y + j * h;
          if (full) {
            ctx.drawImage(hd, 0, j * hd.height / ny, full * hd.width / nx, hd.height / ny,
              rect.x, y, full * w + .5, h + .5);
          }
          for (var i = full; i < nx && i * .48 < rowFront; i++) {
            var t = smooth((rowFront - i * .48) / 4);
            var x = rect.x + i * w;
            var inset = (1 - t) * .48;
            ctx.drawImage(hd, i * hd.width / nx, j * hd.height / ny, hd.width / nx, hd.height / ny,
              x + inset * w, y + inset * h, w * (1 - 2 * inset) + .5, h * (1 - 2 * inset) + .5);
            ctx.fillStyle = 'rgba(255,242,213,' + (Math.sin(t * Math.PI) * .55) + ')';
            ctx.beginPath();
            ctx.arc(x + w * .5, y + h * .5, w * .46, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.restore();
    }

    function drawKnifeBlade(ctx, cut, rect, skin, now) {
      var t = (now - cut.time) / cut.bladeDuration;
      if (t < 0 || t >= 1) return;
      var vertical = cut.axis === 'v';
      var length = vertical ? rect.h : rect.w;
      var lift = 1 - smooth(t / .24) + smooth((t - .43) / .57);
      var shift = (t - .4) * cut.dir * 26;
      var height = cut.pressMs ? clamp(rect.w * .10, 25, 39) : 14;
      var angle = (t - .36) * .12 * cut.dir * lift;
      ctx.save();
      ctx.translate(rect.x + (vertical ? cut.pos : .5) * rect.w,
        rect.y + (vertical ? .5 : cut.pos) * rect.h);
      if (vertical) ctx.rotate(Math.PI / 2);
      ctx.translate(shift - cut.dir * 5, -lift * 12 + (1 - lift) * 3);
      ctx.rotate(angle);
      ctx.scale(cut.dir, .41 + .59 * lift);
      ctx.globalAlpha = (1 - smooth((t - .54) / .46)) * (cut.pressMs ? 1 : .72);
      drawChefKnifeVisual(ctx, length + 18, height, skin, t, lift, false, true);
      ctx.restore();
    }

    function spawnCutSparks(cutResult, slabRect, skin, integral, tint) {
      var count = cutResult.level <= 2 ? 10 : 3;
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

        var isJellyDrop = Math.random() < .85 && !!rgb;
        var color = isJellyDrop
          ? cutResult.level < 3 ? 'rgb(' + tint.join(',') + ')' : 'rgb(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ')'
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
    }

    function spawnCompletionConfetti(slabRect) {
      confetti = [];
      var colors = ['#FFE89D', '#FF9485', '#FFFFFF'];
      var now = Platform.now();
      for (var i = 0; i < 24; i++) {
        var angle = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.9;
        var speed = 150 + Math.random() * 260;
        confetti.push({
          x: slabRect.x + slabRect.w * (i % 2 ? .12 : .88),
          y: slabRect.y + slabRect.h * 0.45,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 60,
          w: 5 + Math.random() * 6,
          h: 3 + Math.random() * 4,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 12,
          color: colors[i % colors.length],
          born: now,
          life: 850 + Math.random() * 500
        });
      }
    }

    function clearEffects() {
      particles = [];
      touch = null;
      confetti = [];
      jelly.lastTime = 0;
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

      if (!integral) return;
      var st = engine.state;
      var totalTiles = st.cols.length * st.rows.length;
      var tint = params.jellyTint || [253, 67, 92];
      ctx.save();
      ctx.save();
      var cx = slabRect.x + slabRect.w * .5;
      var cy = slabRect.y + slabRect.h * .5;
      ctx.translate(cx, cy);
      ctx.transform(1 - jelly.squash, jelly.shearY, jelly.shearX, 1 + jelly.squash, 0, 0);
      ctx.translate(-cx, -cy);

      if (totalTiles <= 256) {
        drawPieces(ctx, st, integral, slabRect, tint, now);
      } else {
        var cache = ensureDenseSlabCache(st, integral, slabRect.w, slabRect.h, dpr);
        ctx.fillStyle = 'rgba(42,18,8,.2)';
        roundRectPath(ctx, slabRect.x + 3, slabRect.y + 7, slabRect.w, slabRect.h, 9);
        ctx.fill();
        ctx.fillStyle = 'rgba(43,24,18,.6)';
        roundRectPath(ctx, slabRect.x, slabRect.y + 3, slabRect.w, slabRect.h, 8);
        ctx.fill();
        drawBeadWave(ctx, cache, slabRect, st, now);
      }
      if (touch && !st.completed) drawTouch(ctx, slabRect, now);
      if (st.completed) drawReveal(ctx, slabRect, integral.hdCanvas, hdRevealAlpha, params.autoReveal);
      ctx.restore();

      // 3. Subtle dotted cut guide & animated onboarding gesture
      if (showGuide && !st.completed && !isHoldingRapid) {
        var guide = engine.getNextGuide();
        if (guide) {
          drawCutGuide(ctx, guide, slabRect, now, st.totalCutsDone === 0, h);
        }
      }

      // Leave the whole surface visible between cuts.
      var activeBladeCut = st.activeCuts[st.activeCuts.length - 1];
      if (activeBladeCut) drawKnifeBlade(ctx, activeBladeCut, slabRect, skin, now);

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

      ctx.restore();
    }

    function drawCutGuide(ctx, guide, slabRect, now, showHand, height) {
      var pulse = .52 + Math.sin(now * .004) * .14;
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

        ctx.globalAlpha = .94;
        ctx.save();
        ctx.globalAlpha = alpha * .92;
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

        ctx.restore();
        var pillW = 218;
        var pillH = 34;
        var pillX = slabRect.x + (slabRect.w - pillW) * 0.5;
        var pillY = slabRect.y + slabRect.h + 25;
        if (pillY + pillH > height - 90) {
          pillY = slabRect.y + slabRect.h * .76;
        }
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
