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

  function createRenderer() {
    var woodBgCanvas = null;
    var woodThemeId = null;
    var woodW = 0;
    var woodH = 0;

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

      // Base warm horizontal gradient across the cutting board
      var grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, theme.baseDark);
      grad.addColorStop(0.22, theme.baseLight);
      grad.addColorStop(0.55, theme.baseMid);
      grad.addColorStop(0.82, theme.baseLight);
      grad.addColorStop(1, theme.baseDark);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      if (theme.id === 'marble') {
        // Subtle elegant marble veins
        var seed = 42;
        function randM() {
          seed = (seed * 1664525 + 1013904223) % 4294967296;
          return seed / 4294967296;
        }
        ctx.lineCap = 'round';
        for (var v = 0; v < 16; v++) {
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
        // Authentic vertical-plank fine wood grain matching reference images!
        var plankCount = 7;
        var plankW = w / plankCount;
        var s = 1337;
        function rand() {
          s = (s * 1664525 + 1013904223) % 4294967296;
          return s / 4294967296;
        }

        // Subtle plank tone shifts
        for (var p = 0; p < plankCount; p++) {
          var px = p * plankW;
          var alpha = (rand() - 0.5) * 0.08;
          ctx.fillStyle = alpha > 0
            ? 'rgba(255,244,216,' + alpha.toFixed(3) + ')'
            : 'rgba(65,34,8,' + (-alpha).toFixed(3) + ')';
          ctx.fillRect(px, 0, plankW, h);
          // Subtle plank seam
          if (p > 0) {
            ctx.fillStyle = 'rgba(80,45,15,0.08)';
            ctx.fillRect(px, 0, 1, h);
          }
        }

        // Fine vertical wood fibers
        var lineCount = Math.floor(w * 0.85);
        for (var i = 0; i < lineCount; i++) {
          var gx = rand() * w;
          var lw = 0.5 + rand() * 1.6;
          ctx.beginPath();
          ctx.moveTo(gx, 0);
          var waveAmp = 0.8 + rand() * 2.2;
          var waveFreq = 0.004 + rand() * 0.008;
          var phase = rand() * Math.PI * 2;
          for (var gy = 40; gy <= h + 40; gy += 40) {
            ctx.lineTo(gx + Math.sin(gy * waveFreq + phase) * waveAmp, gy);
          }
          ctx.strokeStyle = rand() > 0.28 ? theme.grainColor : theme.highlightColor;
          ctx.lineWidth = lw;
          ctx.stroke();
        }
      }

      // Soft warm overhead studio lighting + gentle edge vignette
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
     * Draws one 3D glossy rounded tile (exact look of reference images 1 & 2).
     */
    function drawGlossyTile(ctx, x, y, w, h, rgb, detailLevel, popScale) {
      var cx = x + w * 0.5;
      var cy = y + h * 0.5;
      var sc = popScale || 1;
      var dw = w * sc;
      var dh = h * sc;
      var dx = cx - dw * 0.5;
      var dy = cy - dh * 0.5;

      var minSide = Math.min(dw, dh);
      var rad = clamp(minSide * 0.16, 1.4, 28);
      var depth = clamp(minSide * 0.085, 1.5, 11);

      // 1. Soft drop shadow onto cutting board (stronger on larger chunky blocks)
      if (detailLevel === 'high') {
        ctx.save();
        ctx.fillStyle = 'rgba(42, 24, 8, 0.24)';
        roundRectPath(ctx, dx + depth * 0.9, dy + depth * 1.15, dw, dh, rad);
        ctx.fill();
        ctx.restore();
      }

      // 2. 3D Extruded thickness skirt (bottom & right wall)
      if (minSide >= 10) {
        ctx.fillStyle = shadeColor(rgb.r, rgb.g, rgb.b, 0.56);
        roundRectPath(ctx, dx + depth * 0.22, dy + depth * 0.65, dw, dh, rad);
        ctx.fill();
      }

      // 3. Main glossy top pillow face
      if (minSide >= 18) {
        var faceGrad = ctx.createLinearGradient(dx, dy, dx + dw, dy + dh);
        faceGrad.addColorStop(0, tintColor(rgb.r, rgb.g, rgb.b, 0.14));
        faceGrad.addColorStop(0.45, 'rgb(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ')');
        faceGrad.addColorStop(1, shadeColor(rgb.r, rgb.g, rgb.b, 0.78));
        ctx.fillStyle = faceGrad;
      } else {
        ctx.fillStyle = 'rgb(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ')';
      }
      roundRectPath(ctx, dx, dy, dw, dh, rad);
      ctx.fill();

      // 4. Inner 3D curved rim bevel (gives the tactile keycap / resin bead depth)
      if (minSide >= 11) {
        ctx.save();
        roundRectPath(ctx, dx, dy, dw, dh, rad);
        ctx.clip();

        // Top-left bright rim
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.30)';
        ctx.lineWidth = clamp(minSide * 0.055, 1.0, 5.0);
        roundRectPath(ctx, dx + 0.5, dy + 0.5, dw, dh, rad);
        ctx.stroke();

        // Bottom-right shadowed rim
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.24)';
        ctx.lineWidth = clamp(minSide * 0.06, 1.0, 5.5);
        roundRectPath(ctx, dx - 0.5, dy - 0.5, dw, dh, rad);
        ctx.stroke();
        ctx.restore();
      }

      // 5. Signature specular glossy pill highlights (from reference images 1 & 2!)
      if (minSide >= 15) {
        ctx.save();
        // Top-left horizontal glossy capsule
        var barW = clamp(dw * 0.29, 3.5, 68);
        var barH = clamp(minSide * 0.044, 1.5, 8.5);
        var barX = dx + dw * 0.14;
        var barY = dy + dh * 0.055;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        roundRectPath(ctx, barX, barY, barW, barH, barH * 0.5);
        ctx.fill();

        // Top-left short vertical glossy dot/pill
        if (dh >= 20) {
          var vW = clamp(minSide * 0.036, 1.4, 7.0);
          var vH = clamp(dh * 0.11, 2.5, 24);
          var vX = dx + dw * 0.085;
          var vY = dy + dh * 0.14;
          ctx.fillStyle = 'rgba(255, 255, 255, 0.50)';
          roundRectPath(ctx, vX, vY, vW, vH, vW * 0.5);
          ctx.fill();
        }

        // Bottom-right soft reflection bar
        var brW = clamp(dw * 0.20, 3, 44);
        var brH = clamp(minSide * 0.028, 1.1, 5.5);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
        roundRectPath(ctx, dx + dw * 0.65, dy + dh * 0.90 - brH, brW, brH, brH * 0.5);
        ctx.fill();
        ctx.restore();
      } else if (minSide >= 7) {
        // Mini glossy bead highlight for 16x16 ~ 32x32
        ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
        ctx.fillRect(dx + dw * 0.16, dy + dh * 0.12, Math.max(1.5, dw * 0.30), Math.max(1, dh * 0.12));
        ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
        ctx.fillRect(dx, dy + dh - 1, dw, 1);
        ctx.fillRect(dx + dw - 1, dy, 1, dh);
      }
    }

    /**
     * Rebuilds the offscreen dense-bead slab canvas (used when cols*rows > 256, up to 128x128).
     * Uses a direct ImageData pixel grid (exact power-of-2 integer coords!) + nearest-neighbor blit
     * + razor-thin adaptive dark bead grooves so 64x64 and 128x128 stay ultra-sharp and locked at 60 FPS!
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
      var gridRes = Math.pow(2, engineState.maxLevel); // 64 or 128

      // Reusable tiny pixel buffer (128x128 = only 16,384 pixels => < 0.3ms write!)
      if (!pixelGridCanvas || pixelGridSize !== gridRes) {
        pixelGridSize = gridRes;
        pixelGridCanvas = Platform.createOffscreenCanvas(gridRes, gridRes);
        pixelGridImgData = pixelGridCanvas.getContext('2d').createImageData(gridRes, gridRes);
      }
      var pData = pixelGridImgData.data;

      // 1. Write exact average RGB for every interval rectangle directly into ImageData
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

      // 2. Blit crisp nearest-neighbor pixel grid onto high-DPI slabCacheCanvas
      var ctx = slabCacheCanvas.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cw, ch);
      ctx.scale(dpr, dpr);

      var cellMin = Math.min(slabW / colCount, slabH / rowCount);
      var outerRad = clamp(cellMin * 0.55, 3, 10);

      ctx.save();
      roundRectPath(ctx, 0, 0, slabW, slabH, outerRad);
      ctx.clip();

      // Disable smoothing for razor-sharp crisp square micro-beads
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(pixelGridCanvas, 0, 0, gridRes, gridRes, 0, 0, slabW, slabH);

      // 3. Adaptive micro-bead 3D grooves:
      // At 32x32 (~10px cells): rich tactile bead bevels & mini specular dots
      // At 64x64 (~5px cells): clean fine dark mesh (no foggy white haze!)
      // At 128x128 (~2.6px cells): whisper-thin micro-texture so image is CRYSTAL CLEAR even on 1x screens!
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

      // Subtle glossy top-left highlight ONLY when beads are >= 5px (never fog up 128x128!)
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

      // Very gentle resin sheen across the entire slab (preserves full contrast & sharpness)
      var sheen = ctx.createLinearGradient(0, 0, slabW, slabH);
      sheen.addColorStop(0, 'rgba(255,255,255,0.06)');
      sheen.addColorStop(0.45, 'rgba(255,255,255,0)');
      sheen.addColorStop(1, 'rgba(0,0,0,0.05)');
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, slabW, slabH);

      ctx.restore();
      return slabCacheCanvas;
    }

    /**
     * Computes elastic physical separation offset (px) for an active cut at normalized progress t in [0, 1].
     */
    function getCutSpread(cut, now) {
      var t = (now - cut.time) / cut.duration;
      if (t <= 0 || t >= 1) return 0;
      if (t < 0.22) {
        // Rapid parting as knife slices in
        var k = t / 0.22;
        return cut.spreadPx * (1 - Math.pow(1 - k, 3));
      }
      if (t < 0.48) {
        return cut.spreadPx;
      }
      // Smooth elastic spring closing back together
      var k2 = (t - 0.48) / 0.52;
      var decay = Math.pow(1 - k2, 2.1);
      var bounce = Math.cos(k2 * Math.PI * 1.5) * 0.14 * (1 - k2);
      return cut.spreadPx * Math.max(0, decay + bounce);
    }

    /**
     * Draws the gleaming metallic knife blade sweeping across the slab (Reference Image 2!).
     */
    function drawKnifeBlade(ctx, cut, slabRect, skin, now) {
      var t = (now - cut.time) / cut.duration;
      if (t <= 0 || t >= 1) return;

      // Blade glides in quickly, slices through, and glides back smoothly
      var slideAlpha = t < 0.15 ? t / 0.15 : t > 0.72 ? (1 - t) / 0.28 : 1;
      var sweepShift = (t - 0.45) * 38 * (cut.dir || 1);
      var pressOffset = t < 0.28 ? (1 - t / 0.28) * 14 : 0;

      ctx.save();
      ctx.globalAlpha = clamp(slideAlpha, 0, 1);

      var bladeThick = clamp(24 - cut.level * 1.6, 15, 25);
      var overhang = 34;

      if (cut.axis === 'h') {
        var y = slabRect.y + cut.pos * slabRect.h;
        var x0 = slabRect.x - overhang + sweepShift;
        var bw = slabRect.w + overhang * 2;
        var by = y - bladeThick * 0.5 - pressOffset * 0.2;

        // Blade cast shadow on board & tiles
        ctx.fillStyle = 'rgba(20, 12, 4, 0.28)';
        ctx.fillRect(x0 + 4, by + bladeThick * 0.65, bw, bladeThick * 0.7);

        // Metallic brushed blade body
        var grad = ctx.createLinearGradient(0, by, 0, by + bladeThick);
        grad.addColorStop(0, skin.spineColor);
        grad.addColorStop(0.22, skin.bodyTop);
        grad.addColorStop(0.65, skin.bodyMid);
        grad.addColorStop(0.90, skin.bodyBot);
        grad.addColorStop(1, skin.edgeGlow);

        ctx.fillStyle = grad;
        roundRectPath(ctx, x0, by, bw, bladeThick, 3);
        ctx.fill();

        // Subtle brushed horizontal specular sheen sweeping across metal
        var glintX = x0 + bw * clamp(0.15 + t * 0.75, 0, 1);
        var glint = ctx.createLinearGradient(glintX - 60, 0, glintX + 60, 0);
        glint.addColorStop(0, 'rgba(255,255,255,0)');
        glint.addColorStop(0.5, 'rgba(255,255,255,0.65)');
        glint.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = glint;
        ctx.fillRect(x0, by + 2, bw, bladeThick - 4);

        // Razor-sharp bright cutting edge flash
        ctx.fillStyle = skin.edgeGlow;
        ctx.fillRect(x0, by + bladeThick - 2.2, bw, 2.2);

        // Slash line glow right along the cut crease
        if (t < 0.55) {
          ctx.globalAlpha = (1 - t / 0.55) * 0.85;
          ctx.fillStyle = skin.edgeGlow;
          ctx.fillRect(slabRect.x - 10, y - 1.5, slabRect.w + 20, 3);
        }
      } else {
        var x = slabRect.x + cut.pos * slabRect.w;
        var y0 = slabRect.y - overhang + sweepShift;
        var bh = slabRect.h + overhang * 2;
        var bx = x - bladeThick * 0.5 - pressOffset * 0.2;

        // Cast shadow
        ctx.fillStyle = 'rgba(20, 12, 4, 0.26)';
        ctx.fillRect(bx + bladeThick * 0.65, y0 + 4, bladeThick * 0.7, bh);

        var vGrad = ctx.createLinearGradient(bx, 0, bx + bladeThick, 0);
        vGrad.addColorStop(0, skin.spineColor);
        vGrad.addColorStop(0.22, skin.bodyTop);
        vGrad.addColorStop(0.65, skin.bodyMid);
        vGrad.addColorStop(0.90, skin.bodyBot);
        vGrad.addColorStop(1, skin.edgeGlow);

        ctx.fillStyle = vGrad;
        roundRectPath(ctx, bx, y0, bladeThick, bh, 3);
        ctx.fill();

        var vGlintY = y0 + bh * clamp(0.15 + t * 0.75, 0, 1);
        var vGlint = ctx.createLinearGradient(0, vGlintY - 60, 0, vGlintY + 60);
        vGlint.addColorStop(0, 'rgba(255,255,255,0)');
        vGlint.addColorStop(0.5, 'rgba(255,255,255,0.65)');
        vGlint.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = vGlint;
        ctx.fillRect(bx + 2, y0, bladeThick - 4, bh);

        ctx.fillStyle = skin.edgeGlow;
        ctx.fillRect(bx + bladeThick - 2.2, y0, 2.2, bh);

        if (t < 0.55) {
          ctx.globalAlpha = (1 - t / 0.55) * 0.85;
          ctx.fillStyle = skin.edgeGlow;
          ctx.fillRect(x - 1.5, slabRect.y - 10, 3, slabRect.h + 20);
        }
      }

      ctx.restore();
    }

    function spawnCutSparks(cutResult, slabRect, skin, integral) {
      var count = cutResult.level <= 2 ? 12 : 7;
      var now = Platform.now();
      for (var i = 0; i < count; i++) {
        var frac = 0.06 + Math.random() * 0.88;
        var px, py, vx, vy, rgb;
        if (cutResult.axis === 'h') {
          px = slabRect.x + frac * slabRect.w;
          py = slabRect.y + cutResult.pos * slabRect.h;
          vx = (Math.random() - 0.5) * 140;
          vy = (Math.random() > 0.5 ? 1 : -1) * (35 + Math.random() * 95);
          rgb = integral ? integral.getAverageRGB(frac, clamp(cutResult.pos - 0.02, 0, 0.98), clamp(frac + 0.02, 0.02, 1), clamp(cutResult.pos + 0.02, 0.02, 1)) : null;
        } else {
          px = slabRect.x + cutResult.pos * slabRect.w;
          py = slabRect.y + frac * slabRect.h;
          vx = (Math.random() > 0.5 ? 1 : -1) * (35 + Math.random() * 95);
          vy = (Math.random() - 0.5) * 140;
          rgb = integral ? integral.getAverageRGB(clamp(cutResult.pos - 0.02, 0, 0.98), frac, clamp(cutResult.pos + 0.02, 0.02, 1), clamp(frac + 0.02, 0.02, 1)) : null;
        }

        var useSkinColor = Math.random() < 0.55 || !rgb;
        var color = useSkinColor
          ? skin.sparkColors[Math.floor(Math.random() * skin.sparkColors.length)]
          : 'rgb(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ')';

        particles.push({
          x: px,
          y: py,
          vx: vx,
          vy: vy,
          size: 2.2 + Math.random() * 3.8,
          rot: Math.random() * Math.PI,
          vrot: (Math.random() - 0.5) * 10,
          color: color,
          born: now,
          life: 240 + Math.random() * 200
        });
      }
      if (particles.length > 90) {
        particles.splice(0, particles.length - 90);
      }

      // Micro tactile screen shake
      shakeAmp = Math.max(shakeAmp, cutResult.level <= 2 ? 3.2 : 1.6);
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
    }

    function clearEffects() {
      particles = [];
      floatingTexts = [];
      confetti = [];
      shakeAmp = 0;
    }

    function invalidateCache() {
      slabCacheVersion = -1;
    }

    /**
     * Main scene draw function.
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

      // 1. Background cutting board
      if (!woodBgCanvas || woodThemeId !== theme.id || woodW !== w || woodH !== h) {
        rebuildWoodBg(w, h, dpr, theme);
      }
      ctx.drawImage(woodBgCanvas, 0, 0, w, h);

      if (!integral) {
        // Sleek shimmering loading slab (prevents blind swiping while network fetches)
        drawGlossyTile(ctx, slabRect.x, slabRect.y, slabRect.w, slabRect.h, { r: 124, g: 120, b: 116 }, 'high', 1);
        ctx.save();
        var loadRad = clamp(Math.min(slabRect.w, slabRect.h) * 0.16, 12, 28);
        roundRectPath(ctx, slabRect.x, slabRect.y, slabRect.w, slabRect.h, loadRad);
        ctx.clip();
        var sweep = ((now % 1100) / 1100);
        var sx0 = slabRect.x - slabRect.w * 0.6 + sweep * slabRect.w * 2.2;
        var sh = ctx.createLinearGradient(sx0 - 70, slabRect.y, sx0 + 70, slabRect.y + slabRect.h * 0.5);
        sh.addColorStop(0, 'rgba(255,255,255,0)');
        sh.addColorStop(0.5, 'rgba(255,255,255,0.22)');
        sh.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = sh;
        ctx.fillRect(slabRect.x, slabRect.y, slabRect.w, slabRect.h);
        ctx.restore();

        // Crisp centered loading spinner + caption
        ctx.save();
        var lcx = slabRect.x + slabRect.w * 0.5;
        var lcy = slabRect.y + slabRect.h * 0.5;
        var ang = (now * 0.0055) % (Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,255,255,0.26)';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(lcx, lcy - 18, 16, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#FFFFFF';
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(lcx, lcy - 18, 16, ang, ang + Math.PI * 1.15);
        ctx.stroke();

        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.font = '700 14px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('关卡加载中...', lcx, lcy + 18);
        ctx.restore();
        return;
      }

      // Micro shake decay
      var sx = 0, sy = 0;
      if (shakeAmp > 0.15) {
        sx = (Math.random() - 0.5) * shakeAmp * 2;
        sy = (Math.random() - 0.5) * shakeAmp * 2;
        shakeAmp *= 0.80;
      } else {
        shakeAmp = 0;
      }

      ctx.save();
      ctx.translate(sx, sy);

      var st = engine.state;
      var cols = st.cols;
      var rows = st.rows;
      var totalTiles = cols.length * rows.length;

      // 2. Render Slab (Individual 3D glossy tiles up to 256 tiles; cached two-half split for dense grids!)
      if (totalTiles <= 256) {
        var gap = totalTiles === 1 ? 0 : totalTiles <= 4 ? 3.5 : totalTiles <= 16 ? 2.6 : totalTiles <= 64 ? 1.8 : 1.1;
        var detail = totalTiles <= 64 ? 'high' : 'medium';

        // Precompute per-col and per-row separation offsets from all active cuts
        var colOffsets = new Float32Array(cols.length);
        var rowOffsets = new Float32Array(rows.length);
        for (var k = 0; k < st.activeCuts.length; k++) {
          var ac = st.activeCuts[k];
          var sp = getCutSpread(ac, now);
          if (sp <= 0.05) continue;
          if (ac.axis === 'v') {
            for (var ci = 0; ci < cols.length; ci++) {
              var cm = (cols[ci].a + cols[ci].b) * 0.5;
              colOffsets[ci] += cm < ac.pos ? -sp : sp;
            }
          } else {
            for (var ri = 0; ri < rows.length; ri++) {
              var rm = (rows[ri].a + rows[ri].b) * 0.5;
              rowOffsets[ri] += rm < ac.pos ? -sp : sp;
            }
          }
        }

        // Draw each glossy 3D block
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

            // Subtle jelly pop on newly born tiles
            var age = Math.min(rowAge, colAge);
            var pop = 1;
            if (age > 0 && age < 160 && totalTiles > 1) {
              var pt = age / 160;
              pop = 1 + Math.sin(pt * Math.PI) * 0.045;
            }

            var rgb = integral.getAverageRGB(col.a, row.a, col.b, row.b);
            drawGlossyTile(ctx, cx, ry, Math.max(2, cw), Math.max(2, rh), rgb, detail, pop);
          }
        }
      } else {
        // Dense grid (> 256 beads, up to 64x64): Ultra-fast cached slab with 3D outer block shadow & real split!
        var cache = ensureDenseSlabCache(st, integral, slabRect.w, slabRect.h, dpr);
        var latestCut = st.activeCuts.length > 0 ? st.activeCuts[st.activeCuts.length - 1] : null;
        var spread = latestCut ? getCutSpread(latestCut, now) : 0;

        var outerRad = 6;
        var slabDepth = 9;

        if (latestCut && spread > 0.25) {
          var sxSplit, sySplit;
          if (latestCut.axis === 'h') {
            var splitY = clamp(latestCut.pos * slabRect.h, 2, slabRect.h - 2);
            var srcSplitY = clamp(Math.round(latestCut.pos * cache.height), 1, cache.height - 1);

            // Top half shadow + 3D skirt + crisp beads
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

            // Bottom half shadow + 3D skirt + crisp beads
            var botH = slabRect.h - splitY;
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
          } else {
            var splitX = clamp(latestCut.pos * slabRect.w, 2, slabRect.w - 2);
            var srcSplitX = clamp(Math.round(latestCut.pos * cache.width), 1, cache.width - 1);

            // Left half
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

            // Right half
            var rightW = slabRect.w - splitX;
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
          }
        } else {
          // Whole crisp slab with authentic 3D thickness & wood shadow (Reference Image 3!)
          ctx.fillStyle = 'rgba(36, 20, 6, 0.28)';
          roundRectPath(ctx, slabRect.x + 9, slabRect.y + 12, slabRect.w, slabRect.h, outerRad);
          ctx.fill();

          // Dark 3D slab extrusion side/bottom wall
          ctx.fillStyle = 'rgba(20, 20, 26, 0.78)';
          roundRectPath(ctx, slabRect.x + 2, slabRect.y + slabDepth * 0.75, slabRect.w, slabRect.h, outerRad);
          ctx.fill();

          ctx.drawImage(cache, slabRect.x, slabRect.y, slabRect.w, slabRect.h);

          // Subtle HD clarity boost upon 100% completion (preserves crisp micro-bead texture while making faces & muscles ultra-sharp),
          // and full 100% lossless HD reveal when user toggles/holds "看高清原图"!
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

          // Celebratory diagonal shimmer across completed masterpiece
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
      }

      // 3. Subtle dotted cut guide & animated onboarding gesture
      if (showGuide && !st.completed && !isHoldingRapid) {
        var guide = engine.getNextGuide();
        if (guide) {
          drawCutGuide(ctx, guide, slabRect, now, st.totalCutsDone === 0);
        }
      }

      // 4. Active metallic knife blades
      for (var bi = 0; bi < st.activeCuts.length; bi++) {
        drawKnifeBlade(ctx, st.activeCuts[bi], slabRect, skin, now);
      }

      // 5. Finger swipe laser/steel trail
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

      // 6. Spark & acrylic chip particles
      for (var pi = particles.length - 1; pi >= 0; pi--) {
        var pt = particles[pi];
        var pAge = (now - pt.born) / pt.life;
        if (pAge >= 1) {
          particles.splice(pi, 1);
          continue;
        }
        var dtSec = (now - pt.born) / 1000;
        var px = pt.x + pt.vx * dtSec;
        var py = pt.y + pt.vy * dtSec + 180 * dtSec * dtSec;
        ctx.save();
        ctx.globalAlpha = 1 - pAge;
        ctx.translate(px, py);
        ctx.rotate(pt.rot + pt.vrot * dtSec);
        ctx.fillStyle = pt.color;
        ctx.fillRect(-pt.size * 0.5, -pt.size * 0.5, pt.size, pt.size);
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

      // 8. "完成啦！" iconic centerpiece overlay (Reference Image 3!)
      if (st.completed && hdRevealAlpha < 0.35) {
        var elapsed = now - st.completedAt;
        var popT = clamp(elapsed / 360, 0, 1);
        // Elastic pop-in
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

      // Animated onboarding swipe pill on first cut
      if (showHand) {
        var cycle = (now % 1500) / 1500;
        var eased = cycle < 0.72 ? cycle / 0.72 : 1;
        var alpha = cycle < 0.12 ? cycle / 0.12 : cycle > 0.75 ? (1 - cycle) / 0.25 : 1;
        var px = lerp(gx0 + 24, gx1 - 24, eased);
        var py = lerp(gy0 + 24, gy1 - 24, eased);
        if (guide.axis === 'h') py = gy0;
        if (guide.axis === 'v') px = gx0;

        ctx.globalAlpha = alpha * 0.92;
        // Glowing finger indicator circle
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(px, py, 12, 0, Math.PI * 2);
        ctx.fill();

        // Outer ripple ring
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py, 16 + Math.sin(now * 0.01) * 3, 0, Math.PI * 2);
        ctx.stroke();

        // Helpful pill caption at bottom of slab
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
      spawnCutSparks: spawnCutSparks,
      spawnFloatingText: spawnFloatingText,
      spawnCompletionConfetti: spawnCompletionConfetti,
      clearEffects: clearEffects,
      invalidateCache: invalidateCache
    };
  }

  return {
    createRenderer: createRenderer
  };
});
