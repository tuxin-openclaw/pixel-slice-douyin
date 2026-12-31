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

  // The blade lies along x. Its honed edge stays at y = 0 while the spine
  // rolls toward the board. The grip keeps its own width in overhead view.
  var knifeFinishes = {
    steel: ['#49545F', '#AAB8C4', '#F7FBFF', '#352720', '#120F0E'],
    gold: ['#835127', '#EBAB46', '#FFF2BB', '#69311A', '#21100D'],
    neon: ['#342647', '#8056DE', '#94FCFF', '#4A3868', '#130F24']
  };

  function drawChefKnifeVisual(ctx, length, height, skin, glint, lift, mini, gripLength) {
    var colors = knifeFinishes[skin.id] || knifeFinishes.steel;
    var h = 200 * height / length;
    var grip = -h * .71;
    var scale = length / 200;
    var nose = Math.min(11, 7 / scale);
    // The grip stays hand-sized even on a tall board.
    var gripX = mini ? 1 : gripLength / (114 * scale);
    var gripY = mini ? 1 : clamp(gripLength * .29, 16, 26) / (26 * scale);
    var band = mini ? 1.8 : 1;
    ctx.save();
    ctx.scale(scale, scale);
    ctx.lineJoin = 'round';

    function bladePath() {
      ctx.beginPath();
      ctx.moveTo(-100 - nose, -h * .14);
      ctx.bezierCurveTo(-91, -h * .76, -76, -h, -50, -h);
      ctx.lineTo(103, -h);
      ctx.lineTo(103, -h * .48);
      ctx.quadraticCurveTo(100, -h * .39, 100, 0);
      ctx.lineTo(-100, 0);
      ctx.quadraticCurveTo(-100 - nose * .65, 0, -100 - nose, -h * .14);
      ctx.closePath();
    }

    function gripTransform() {
      ctx.translate(101, grip);
      ctx.scale(gripX, gripY);
      ctx.translate(-96, -grip);
    }

    function handlePath() {
      ctx.beginPath();
      ctx.moveTo(108, grip - 10);
      ctx.bezierCurveTo(145, grip - 10, 170, grip - 15, 201, grip - 12);
      ctx.bezierCurveTo(213, grip - 11, 213, grip + 12, 202, grip + 13);
      ctx.bezierCurveTo(179, grip + 8, 140, grip + 14, 108, grip + 10);
      ctx.closePath();
    }

    function crossSection(y, width, stops) {
      var gradient = ctx.createLinearGradient(0, y, 0, y + width);
      for (var i = 0; i < stops.length; i++) gradient.addColorStop(i / (stops.length - 1), stops[i]);
      return gradient;
    }

    if (!mini) {
      ctx.save();
      ctx.translate(2 + lift * 4, 2 + lift * 6);
      ctx.fillStyle = 'rgba(30,16,8,.18)';
      ctx.shadowColor = 'rgba(28,14,6,.35)';
      ctx.shadowBlur = 4 + lift * 10;
      bladePath();
      ctx.fill();
      gripTransform();
      handlePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    bladePath();
    ctx.clip();
    var gleam = ctx.createLinearGradient(-105, -h, 105, 0);
    var peak = .34 + glint * .32;
    gleam.addColorStop(0, colors[2]);
    gleam.addColorStop(peak - .28, colors[1]);
    gleam.addColorStop(peak - .12, colors[0]);
    gleam.addColorStop(peak + .08, colors[2]);
    gleam.addColorStop(peak + .27, colors[1]);
    gleam.addColorStop(1, colors[0]);
    ctx.fillStyle = gleam;
    ctx.fillRect(-112, -h, 216, h);
    if (!mini) {
      ctx.fillStyle = 'rgba(255,255,255,.15)';
      for (var y = -h + 3; y < -3; y += 1.6) ctx.fillRect(-112, y, 216, .48);
      // Recesses foreshorten with the face of the blade.
      ctx.fillStyle = crossSection(-h * .63, h * .37, [
        'rgba(12,21,36,.58)', 'rgba(54,63,77,.15)', 'rgba(255,255,255,.86)'
      ]);
      ctx.beginPath();
      var count = clamp(Math.round(length / 23), 9, 24);
      var groove = Math.min(3.7, 4.2 / scale);
      for (var i = 0; i < count; i++) {
        var j = -80 + i * 166 / (count - 1);
        ctx.moveTo(j + groove, -h * .445);
        ctx.ellipse(j, -h * .445, groove, h * .185, 0, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    ctx.fillStyle = crossSection(-h, 3, [colors[2], colors[1], colors[0]]);
    ctx.fillRect(-100, -h, 204, 3);
    ctx.fillStyle = crossSection(-h * .21, h * .21, [colors[0], colors[1], colors[2]]);
    ctx.fillRect(-112, -h * .21, 216, h * .21);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(-100, -band, 200, band);
    ctx.restore();
    bladePath();
    ctx.lineWidth = .8 * band;
    ctx.strokeStyle = 'rgba(15,23,31,.52)';
    ctx.stroke();

    gripTransform();
    ctx.fillStyle = crossSection(grip - 13, 26, ['#100E10', colors[3], '#725D50', colors[3], colors[4], '#080809']);
    handlePath();
    ctx.fill();
    ctx.stroke();
    var metal = crossSection(grip - 11, 22, [colors[0], colors[2], colors[1], colors[0], colors[2], colors[0]]);
    ctx.fillStyle = metal;
    roundRectPath(ctx, 96, grip - 10.7, 15, 21.4, 3);
    ctx.fill();
    ctx.stroke();
    for (var x = 128; x <= 194; x += 32) {
      ctx.beginPath();
      ctx.arc(x, grip, 3.2 * band, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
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
      dent.addColorStop(0, 'rgba(0,0,0,.32)');
      dent.addColorStop(.5, 'rgba(0,0,0,.13)');
      dent.addColorStop(.78, 'rgba(255,253,238,.52)');
      dent.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = dent;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      ctx.restore();
    }

    function rebuildWoodBg(w, h, theme) {
      woodThemeId = theme.id;
      woodW = w;
      woodH = h;
      // Soft wood grain needs fewer pixels than the knife, photo and controls.
      var scale = Math.min(1, Math.sqrt(480000 / (w * h)));
      var cw = Math.round(w * scale);
      var ch = Math.round(h * scale);
      woodBgCanvas = Platform.createOffscreenCanvas(cw, ch);
      var ctx = woodBgCanvas.getContext('2d');
      ctx.save();
      ctx.scale(cw / w, ch / h);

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
        var plankCount = Math.max(5, Math.round(w / 80));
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
        ctx.globalAlpha = .34;
        for (var i = 0; i < lineCount; i++) {
          var gx = rand() * w;
          var lw = 0.5 + rand() * 1.6;
          ctx.beginPath();
          ctx.moveTo(gx, 0);
          var waveAmp = 1.4 + rand() * 4.2;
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

      // On wide screens, keep the game on one continuous, centred board.
      if (w > 620) {
        var inset = (w - 580) / 2;
        var shade = ctx.createLinearGradient(0, 0, inset, 0);
        shade.addColorStop(0, 'rgba(59,29,17,.14)');
        shade.addColorStop(.91, 'rgba(59,29,17,.18)');
        shade.addColorStop(1, 'rgba(59,29,17,.30)');
        ctx.fillStyle = shade;
        ctx.fillRect(0, 0, inset, h);
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
        ctx.fillRect(0, 0, inset, h);
      }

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
    function drawPieces(ctx, st, integral, rect, now) {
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
          material.drawTile(ctx, w, h, integral.getAverageRGB(col.a, row.a, col.b, row.b), col, row, now);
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
      bevel.addColorStop(.48, 'rgba(0,0,0,.34)');
      bevel.addColorStop(.52, 'rgba(0,0,0,.58)');
      bevel.addColorStop(.8, 'rgba(255,238,201,.38)');
      bevel.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = bevel;
      ctx.fillRect(-length * .48, -width, length * .96, 2 * width);
      var start = -length * .48;
      var tip = start + pressure * length * .96;
      var open = pressure * width * .46;
      ctx.fillStyle = 'rgba(0,0,0,.62)';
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

    // The straight part of the blade extends 6 px beyond each end of the
    // cut. Limit the draw to 4 px each way so both ends remain covered.
    function drawLongKnife(ctx, rect, skin, dockY, vertical, pos, slide, lift, glint) {
      var span = vertical ? rect.h : rect.w;
      var length = span + 12;
      var height = clamp(span * .105, 27, 53) * (.82 + lift * .38);
      var gripLength = vertical ? clamp(dockY - rect.y - rect.h - 20, 28, 108) : 96;
      ctx.save();
      ctx.translate(rect.x + rect.w * (vertical ? pos : .5),
        rect.y + rect.h * (vertical ? .5 : pos));
      if (vertical) ctx.rotate(Math.PI / 2);
      ctx.translate(slide, 0);
      if (vertical ? pos > .84 : pos < .16) ctx.scale(1, -1);
      drawChefKnifeVisual(ctx, length, height, skin, glint, lift, false, gripLength);
      ctx.restore();
    }

    function drawKnifeBlade(ctx, cut, rect, skin, now, dockY) {
      var elapsed = now - cut.time;
      var t = elapsed / cut.bladeDuration;
      if (t < 0 || t >= 1) return;
      var lift = 1 - smooth(t / .23) + smooth((t - .57) / .43);
      var sweep = smooth((t - .04) / .61);
      var pressure = cut.pressMs && elapsed < cut.pressMs ? smooth(elapsed / cut.pressMs) : 0;
      ctx.save();
      ctx.translate(0, pressure * 3);
      ctx.globalAlpha *= 1 - smooth((t - .66) / .34);
      drawLongKnife(ctx, rect, skin, dockY, cut.axis === 'v', cut.pos, cut.dir * (sweep * 8 - 4), lift, sweep);
      ctx.restore();
    }

    function spawnCutSparks(cutResult, slabRect, skin, integral) {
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
        rebuildWoodBg(w, h, theme);
      }
      ctx.drawImage(woodBgCanvas, 0, 0, w, h);

      if (!integral) return;
      var st = engine.state;
      var dockY = params.dockY || h - 86;
      var totalTiles = st.cols.length * st.rows.length;
      ctx.save();
      ctx.save();
      var cx = slabRect.x + slabRect.w * .5;
      var cy = slabRect.y + slabRect.h * .5;
      ctx.translate(cx, cy);
      var cutting = st.activeCuts.length > 0;
      ctx.transform(1 - jelly.squash, cutting ? 0 : jelly.shearY, cutting ? 0 : jelly.shearX, 1 + jelly.squash, 0, 0);
      ctx.translate(-cx, -cy);

      if (totalTiles <= 256) {
        drawPieces(ctx, st, integral, slabRect, now);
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
      var activeBladeCut = st.activeCuts[st.activeCuts.length - 1];
      if (activeBladeCut) drawKnifeBlade(ctx, activeBladeCut, slabRect, skin, now, dockY);
      ctx.restore();

      // Subtle dotted cut guide & animated onboarding gesture
      if (showGuide && !st.completed && !isHoldingRapid) {
        var guide = engine.getNextGuide();
        if (guide) {
          drawCutGuide(ctx, guide, slabRect, now, st.totalCutsDone === 0);
        }
      }

      // Park the long knife parallel to the first guide without covering it.
      if (st.totalCutsDone === 0 && !isHoldingRapid) {
        drawLongKnife(ctx, slabRect, skin, dockY, true, .83, 0, .65, .5 + .32 * Math.sin(now * .0015));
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

      ctx.restore();
    }

    function drawCutGuide(ctx, guide, slabRect, now, showHand) {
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
      }

      ctx.restore();
    }

    return {
      render: render,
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
