(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./renderer'));
  } else {
    root.PixelSlice = root.PixelSlice || {};
    root.PixelSlice.UI = factory(root.PixelSlice.Renderer);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Renderer) {
  'use strict';

  var FONT = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

  function roundRect(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w * 0.5, h * 0.5);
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

  function createUI() {
    var hitRegions = [];
    var toastMsg = '';
    var toastUntil = 0;

    function showToast(msg, durationMs) {
      toastMsg = msg;
      toastUntil = (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) + (durationMs || 1800);
    }

    function addHit(id, x, y, w, h, payload) {
      hitRegions.push({ id: id, x: x, y: y, w: w, h: h, payload: payload });
    }

    function hitTest(x, y) {
      // Iterate in reverse so top-most overlays match first
      for (var i = hitRegions.length - 1; i >= 0; i--) {
        var r = hitRegions[i];
        if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
          return r;
        }
      }
      return null;
    }

    function drawPillButton(ctx, x, y, w, h, opts) {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.16)';
      ctx.shadowBlur = opts.active ? 12 : 8;
      ctx.shadowOffsetY = 3;
      ctx.fillStyle = opts.bg || 'rgba(28, 22, 16, 0.72)';
      roundRect(ctx, x, y, w, h, opts.radius || h * 0.5);
      ctx.fill();
      ctx.shadowBlur = 0;

      if (opts.border) {
        ctx.strokeStyle = opts.border;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      if (opts.icon && opts.label) {
        ctx.fillStyle = opts.color || '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '700 ' + (opts.iconSize || 16) + 'px ' + FONT;
        ctx.fillText(opts.icon, x + w * 0.5, y + h * 0.36);
        ctx.font = '600 ' + (opts.fontSize || 11) + 'px ' + FONT;
        ctx.fillStyle = opts.subColor || 'rgba(255,255,255,0.90)';
        ctx.fillText(opts.label, x + w * 0.5, y + h * 0.73);
      } else if (opts.label) {
        ctx.fillStyle = opts.color || '#FFFFFF';
        ctx.font = (opts.weight || '700') + ' ' + (opts.fontSize || 14) + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(opts.label, x + w * 0.5, y + h * 0.5 + 0.5);
      }
      ctx.restore();
    }

    function drawIconCircle(ctx, cx, cy, r, icon, bg, color, border) {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.16)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = bg || 'rgba(28, 22, 16, 0.68)';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      if (border) {
        ctx.strokeStyle = border;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.fillStyle = color || '#FFFFFF';
      ctx.font = '700 15px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(icon, cx, cy + 0.5);
      ctx.restore();
    }

    function render(ctx, p) {
      hitRegions = [];
      var w = p.width;
      var h = p.height;
      var safeTop = p.safeTop;
      var safeBottom = p.safeBottom;
      var now = p.now;
      var engine = p.engine;
      var st = engine.state;
      var level = p.currentLevel;
      var isCustom = p.isCustom;
      var progress = engine.getProgress();
      var pct = Math.round(progress * 100);

      // Responsive centered UI column: full-bleed on phones, balanced centered column on desktop wide viewports
      var uiW = Math.min(w, 480);
      var uiX = Math.round((w - uiW) * 0.5);

      // 1. TOP HUD BAR
      var topY = safeTop + 6;
      var pillH = 38;
      var padX = 16;

      // Left Level Pill (clickable -> opens level selector)
      var lvlText = isCustom
        ? '自定义 · ' + (p.customName || '我的照片')
        : '第 ' + level.id + ' 关 · ' + level.title;
      ctx.save();
      ctx.font = '700 14px ' + FONT;
      var textW = ctx.measureText(lvlText).width;
      ctx.restore();
      var rightReserve = p.canRecord ? 182 : 138;
      var pillW = Math.min(uiW - rightReserve, Math.max(126, textW + 40));

      drawPillButton(ctx, uiX + padX, topY, pillW, pillH, {
        bg: 'rgba(24, 18, 12, 0.72)',
        border: 'rgba(255, 255, 255, 0.16)',
        label: lvlText + ' ▾',
        fontSize: 13.5
      });
      addHit('open_levels', uiX + padX, topY, pillW, pillH);

      // Right utility circles: Sound & Reset (& Recorder on Douyin)
      var btnR = 19;
      var soundX = uiX + uiW - padX - btnR;
      var resetX = soundX - btnR * 2 - 10;
      var btnY = topY + btnR;

      drawIconCircle(
        ctx, soundX, btnY, btnR,
        p.muted ? '🔇' : '🔊',
        'rgba(24, 18, 12, 0.70)', '#FFFFFF', 'rgba(255,255,255,0.16)'
      );
      addHit('toggle_mute', soundX - btnR, btnY - btnR, btnR * 2, btnR * 2);

      drawIconCircle(
        ctx, resetX, btnY, btnR,
        '↺',
        'rgba(24, 18, 12, 0.70)', '#FFFFFF', 'rgba(255,255,255,0.16)'
      );
      addHit('reset_board', resetX - btnR, btnY - btnR, btnR * 2, btnR * 2);

      if (p.canRecord) {
        var recX = resetX - btnR * 2 - 10;
        drawIconCircle(
          ctx, recX, btnY, btnR,
          p.isRecording ? '■' : '●',
          p.isRecording ? 'rgba(235, 64, 52, 0.90)' : 'rgba(24, 18, 12, 0.70)',
          p.isRecording ? '#FFFFFF' : '#FF5C5C',
          'rgba(255,255,255,0.2)'
        );
        addHit('toggle_record', recX - btnR, btnY - btnR, btnR * 2, btnR * 2);
      }

      // 2. CLARITY PROGRESS & RESOLUTION STRIP
      var barY = topY + pillH + 10;
      var barX = uiX + padX;
      var barW = uiW - padX * 2;
      var barH = 26;

      ctx.save();
      ctx.fillStyle = 'rgba(24, 18, 12, 0.52)';
      roundRect(ctx, barX, barY, barW, barH, 13);
      ctx.fill();

      // Inner progress fill
      var innerPad = 3;
      var trackW = barW - innerPad * 2;
      var fillW = Math.max(progress > 0 ? 18 : 0, trackW * progress);
      if (fillW > 0) {
        var pGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
        pGrad.addColorStop(0, '#FFB347');
        pGrad.addColorStop(0.55, '#FF7B54');
        pGrad.addColorStop(1, '#FF4D6D');
        ctx.fillStyle = pGrad;
        roundRect(ctx, barX + innerPad, barY + innerPad, fillW, barH - innerPad * 2, 10);
        ctx.fill();
      }

      // Left clarity text & Right resolution text
      ctx.font = '700 12px ' + FONT;
      ctx.fillStyle = '#FFFFFF';
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 4;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText('清晰度 ' + pct + '%', barX + 12, barY + barH * 0.5 + 0.5);

      ctx.textAlign = 'right';
      ctx.fillText(
        '像素 ' + engine.getResolutionLabel() + ' / ' + engine.getTargetResolutionLabel(),
        barX + barW - 12,
        barY + barH * 0.5 + 0.5
      );
      ctx.restore();

      // Live Combo Pill (when actively comboing >= 3)
      if (st.combo >= 3 && !st.completed) {
        var comboScale = 1 + Math.min(0.18, (st.combo % 4) * 0.04);
        ctx.save();
        ctx.translate(w * 0.5, barY + barH + 19);
        ctx.scale(comboScale, comboScale);
        var cLabel = st.combo >= 15 ? '🔥 极速狂切 x' + st.combo : '⚡ 连切 x' + st.combo;
        ctx.font = '800 13px ' + FONT;
        var cw = ctx.measureText(cLabel).width + 24;
        ctx.fillStyle = st.combo >= 15 ? 'rgba(255, 77, 109, 0.92)' : 'rgba(255, 148, 54, 0.90)';
        roundRect(ctx, -cw * 0.5, -13, cw, 26, 13);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(cLabel, 0, 0.5);
        ctx.restore();
      }

      // 3. BOTTOM AREA: Completion Action Bar OR Tactile Dock
      var dockH = 62;
      var dockY = h - safeBottom - dockH - 8;

      if (st.completed) {
        // Sleek completion action dock right below the finished 128x128 artwork
        var cPad = 16;
        var gap = 10;
        var btnH = 48;
        var btnY2 = dockY + 6;
        var availDockW = uiW - cPad * 2 - gap * 2;
        var peekW = availDockW * 0.30;
        var shareW = availDockW * 0.28;
        var nextW = availDockW - peekW - shareW;
        var cStart = uiX + cPad;

        drawPillButton(ctx, cStart, btnY2, peekW, btnH, {
          bg: p.isPeekingHD ? 'rgba(255, 180, 71, 0.95)' : 'rgba(24, 18, 12, 0.78)',
          border: 'rgba(255, 255, 255, 0.25)',
          label: p.isPeekingHD ? '切回拼豆' : '看高清原图',
          fontSize: 13
        });
        addHit('toggle_hd', cStart, btnY2, peekW, btnH);

        drawPillButton(ctx, cStart + peekW + gap, btnY2, shareW, btnH, {
          bg: 'rgba(24, 18, 12, 0.78)',
          border: 'rgba(255, 255, 255, 0.25)',
          label: '炫耀一下',
          fontSize: 13
        });
        addHit('share_result', cStart + peekW + gap, btnY2, shareW, btnH);

        var nextLabel = isCustom
          ? '再传一张'
          : (p.hasNextLevel ? '下一关 ▶' : '重温关卡');
        var nextX = cStart + peekW + shareW + gap * 2;
        ctx.save();
        var nGrad = ctx.createLinearGradient(nextX, btnY2, nextX + nextW, btnY2 + btnH);
        nGrad.addColorStop(0, '#FF8A3D');
        nGrad.addColorStop(1, '#FF4769');
        drawPillButton(ctx, nextX, btnY2, nextW, btnH, {
          bg: nGrad,
          border: 'rgba(255, 255, 255, 0.35)',
          label: nextLabel,
          fontSize: 15,
          active: true
        });
        ctx.restore();
        addHit('next_level', nextX, btnY2, nextW, btnH);
      } else {
        // 4-Button Bottom Dock: [选关] [传图] [装扮] [长按连切]
        var dPad = 14;
        var dGap = 9;
        var smallW = Math.min(72, (uiW - dPad * 2 - dGap * 3) * 0.215);
        var rapidW = uiW - dPad * 2 - smallW * 3 - dGap * 3;
        var xCur = uiX + dPad;

        drawPillButton(ctx, xCur, dockY, smallW, dockH, {
          bg: 'rgba(24, 18, 12, 0.74)',
          border: 'rgba(255,255,255,0.16)',
          radius: 18,
          icon: '🖼️',
          label: '选关',
          iconSize: 18,
          fontSize: 11.5
        });
        addHit('open_levels', xCur, dockY, smallW, dockH);
        xCur += smallW + dGap;

        drawPillButton(ctx, xCur, dockY, smallW, dockH, {
          bg: 'rgba(24, 18, 12, 0.74)',
          border: 'rgba(255,255,255,0.16)',
          radius: 18,
          icon: '📷',
          label: '传图切',
          iconSize: 18,
          fontSize: 11.5
        });
        addHit('upload_photo', xCur, dockY, smallW, dockH);
        xCur += smallW + dGap;

        drawPillButton(ctx, xCur, dockY, smallW, dockH, {
          bg: 'rgba(24, 18, 12, 0.74)',
          border: 'rgba(255,255,255,0.16)',
          radius: 18,
          icon: '🔪',
          label: '刀具',
          iconSize: 18,
          fontSize: 11.5
        });
        addHit('open_styles', xCur, dockY, smallW, dockH);
        xCur += smallW + dGap;

        // Primary Tactile "长按连切" ASMR Hold Button
        var holdPulse = p.isHoldingRapid ? 1 : (0.5 + 0.5 * Math.sin(now * 0.0045));
        ctx.save();
        var rGrad = ctx.createLinearGradient(xCur, dockY, xCur + rapidW, dockY + dockH);
        if (p.isHoldingRapid) {
          rGrad.addColorStop(0, '#FF4D6D');
          rGrad.addColorStop(1, '#FF8C42');
        } else {
          rGrad.addColorStop(0, '#FF9A3C');
          rGrad.addColorStop(1, '#FF5757');
        }
        drawPillButton(ctx, xCur, dockY, rapidW, dockH, {
          bg: rGrad,
          border: 'rgba(255, 255, 255, ' + (0.28 + holdPulse * 0.25).toFixed(2) + ')',
          radius: 18,
          icon: p.isHoldingRapid ? '⚡⚡⚡' : '⚡',
          label: p.isHoldingRapid ? '极速连切中...' : '按住极速连切',
          iconSize: 16,
          fontSize: 12.5,
          active: p.isHoldingRapid
        });
        ctx.restore();
        addHit('hold_rapid', xCur, dockY, rapidW, dockH);
      }

      // 4. MODAL DRAWERS (Levels Gallery OR Knife/Board Style Drawer)
      if (p.activeModal === 'levels') {
        renderLevelsModal(ctx, p);
      } else if (p.activeModal === 'styles') {
        renderStylesModal(ctx, p);
      }

      // 5. TRANSIENT TOAST
      if (toastMsg && now < toastUntil) {
        var rem = toastUntil - now;
        var ta = rem < 260 ? rem / 260 : 1;
        ctx.save();
        ctx.globalAlpha = ta;
        ctx.font = '600 13.5px ' + FONT;
        var tw = Math.min(w - 40, ctx.measureText(toastMsg).width + 32);
        var th = 36;
        var tx = (w - tw) * 0.5;
        var ty = safeTop + 88;
        ctx.fillStyle = 'rgba(20, 16, 12, 0.86)';
        roundRect(ctx, tx, ty, tw, th, 18);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(toastMsg, w * 0.5, ty + th * 0.5 + 0.5);
        ctx.restore();
      }
    }

    function renderLevelsModal(ctx, p) {
      var w = p.width;
      var h = p.height;
      var safeBottom = p.safeBottom;

      // Backdrop scrim (click outside to close)
      ctx.save();
      ctx.fillStyle = 'rgba(10, 8, 6, 0.62)';
      ctx.fillRect(0, 0, w, h);
      addHit('close_modal', 0, 0, w, h);

      var sheetW = Math.min(w, 500);
      var sheetX = Math.round((w - sheetW) * 0.5);
      var sheetH = Math.min(h * 0.80, 560);
      var sheetY = h - sheetH;
      ctx.fillStyle = '#1E1A16';
      roundRect(ctx, sheetX, sheetY, sheetW, sheetH + 24, 24);
      ctx.fill();
      // Swallow clicks inside sheet
      addHit('modal_body', sheetX, sheetY, sheetW, sheetH);

      // Header
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 18px ' + FONT;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('选择关卡 · 越往后越精彩', sheetX + 20, sheetY + 30);

      // Close button
      drawIconCircle(ctx, sheetX + sheetW - 32, sheetY + 30, 15, '✕', 'rgba(255,255,255,0.12)', '#FFFFFF');
      addHit('close_modal', sheetX + sheetW - 50, sheetY + 12, 36, 36);

      // 3x2 Grid of Level Cards
      var pad = 16;
      var gap = 11;
      var cols = 3;
      var rows = 2;
      var gridTop = sheetY + 58;
      var footerH = 66 + safeBottom;
      var availH = sheetH - 58 - footerH;
      var cardW = (sheetW - pad * 2 - gap * (cols - 1)) / cols;
      var cardH = Math.min(182, (availH - gap * (rows - 1)) / rows);

      var levels = p.levels;
      for (var i = 0; i < levels.length; i++) {
        var lvl = levels[i];
        var col = i % cols;
        var row = Math.floor(i / cols);
        var cx = sheetX + pad + col * (cardW + gap);
        var cy = gridTop + row * (cardH + gap);

        var isCleared = !!p.clearedIds[lvl.id];
        var isUnlocked = lvl.id <= p.unlockedMaxId || isCleared;
        var isCurrent = !p.isCustom && p.currentLevel && p.currentLevel.id === lvl.id;

        ctx.save();
        roundRect(ctx, cx, cy, cardW, cardH, 14);
        ctx.fillStyle = '#2C2621';
        ctx.fill();
        ctx.clip();

        // Thumbnail preview: Crisp if cleared, mysterious 6x8 mosaic if not yet cleared!
        var thumb = p.thumbnails[lvl.id];
        if (thumb) {
          var srcCanvas = isCleared ? thumb.crisp : thumb.mosaic;
          ctx.drawImage(srcCanvas, cx, cy, cardW, cardH - 36);
        }

        // Subtle dark vignette over locked/mystery thumb
        if (!isCleared) {
          ctx.fillStyle = isUnlocked ? 'rgba(0,0,0,0.22)' : 'rgba(0,0,0,0.52)';
          ctx.fillRect(cx, cy, cardW, cardH - 36);
        }

        // Top-left tag badge
        ctx.fillStyle = isCleared ? 'rgba(46, 196, 118, 0.92)' : lvl.accent;
        roundRect(ctx, cx + 6, cy + 6, 54, 18, 9);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 10px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(isCleared ? '✓ 已切出' : lvl.tag, cx + 33, cy + 15.5);

        // Lock indicator or Mystery icon
        if (!isUnlocked) {
          ctx.fillStyle = 'rgba(0,0,0,0.58)';
          ctx.beginPath();
          ctx.arc(cx + cardW * 0.5, cy + (cardH - 36) * 0.52, 18, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFD666';
          ctx.font = '700 15px ' + FONT;
          ctx.fillText('🔓', cx + cardW * 0.5, cy + (cardH - 36) * 0.52);
        } else if (!isCleared) {
          ctx.fillStyle = 'rgba(255,255,255,0.86)';
          ctx.font = '800 22px ' + FONT;
          ctx.fillText('?', cx + cardW * 0.5, cy + (cardH - 36) * 0.54);
        }

        // Bottom caption bar
        ctx.fillStyle = '#25201C';
        ctx.fillRect(cx, cy + cardH - 36, cardW, 36);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 12px ' + FONT;
        ctx.textAlign = 'center';
        ctx.fillText('第' + lvl.id + '关 ' + lvl.title, cx + cardW * 0.5, cy + cardH - 22);
        ctx.fillStyle = isUnlocked ? 'rgba(255,255,255,0.55)' : '#FFD666';
        ctx.font = '500 10px ' + FONT;
        var subTxt = isUnlocked
          ? (Math.pow(2, lvl.targetLevel) + '×' + Math.pow(2, lvl.targetLevel) + ' 像素')
          : '点此抢先解锁';
        ctx.fillText(subTxt, cx + cardW * 0.5, cy + cardH - 8);
        ctx.restore();

        // Highlight border for active level
        if (isCurrent) {
          ctx.strokeStyle = '#FF8A3D';
          ctx.lineWidth = 2.5;
          roundRect(ctx, cx, cy, cardW, cardH, 14);
          ctx.stroke();
        }

        addHit('select_level', cx, cy, cardW, cardH, { levelId: lvl.id, unlocked: isUnlocked });
      }

      // Bottom Custom Upload CTA inside Levels Modal
      var ctaY = h - safeBottom - 54;
      var ctaW = sheetW - pad * 2;
      var ctaGrad = ctx.createLinearGradient(sheetX + pad, ctaY, sheetX + pad + ctaW, ctaY + 44);
      ctaGrad.addColorStop(0, '#FF9A3C');
      ctaGrad.addColorStop(1, '#FF4D6D');
      drawPillButton(ctx, sheetX + pad, ctaY, ctaW, 44, {
        bg: ctaGrad,
        label: '📷 上传相册 / 本地照片自定义切豆',
        fontSize: 14,
        radius: 22
      });
      addHit('upload_photo', sheetX + pad, ctaY, ctaW, 44);

      ctx.restore();
    }

    function renderStylesModal(ctx, p) {
      var w = p.width;
      var h = p.height;
      var safeBottom = p.safeBottom;

      ctx.save();
      ctx.fillStyle = 'rgba(10, 8, 6, 0.62)';
      ctx.fillRect(0, 0, w, h);
      addHit('close_modal', 0, 0, w, h);

      var sheetW = Math.min(w, 500);
      var sheetX = Math.round((w - sheetW) * 0.5);
      var sheetH = Math.min(h * 0.64, 410) + safeBottom;
      var sheetY = h - sheetH;
      ctx.fillStyle = '#1E1A16';
      roundRect(ctx, sheetX, sheetY, sheetW, sheetH + 24, 24);
      ctx.fill();
      addHit('modal_body', sheetX, sheetY, sheetW, sheetH);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 18px ' + FONT;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('刀具与案板装扮', sheetX + 20, sheetY + 30);

      drawIconCircle(ctx, sheetX + sheetW - 32, sheetY + 30, 15, '✕', 'rgba(255,255,255,0.12)', '#FFFFFF');
      addHit('close_modal', sheetX + sheetW - 50, sheetY + 12, 36, 36);

      var pad = 18;
      var gap = 10;

      // Section 1: Knife Skins
      ctx.fillStyle = 'rgba(255,255,255,0.70)';
      ctx.font = '600 13px ' + FONT;
      ctx.fillText('切豆刀具', sheetX + pad, sheetY + 66);

      var kW = (sheetW - pad * 2 - gap * 2) / 3;
      var kH = 106;
      var kY = sheetY + 84;
      for (var i = 0; i < p.knifeSkins.length; i++) {
        var sk = p.knifeSkins[i];
        var kx = sheetX + pad + i * (kW + gap);
        var selected = p.currentSkin.id === sk.id;
        var owned = sk.free || !!p.unlockedSkins[sk.id];

        ctx.fillStyle = selected ? '#362D24' : '#2A241E';
        roundRect(ctx, kx, kY, kW, kH, 14);
        ctx.fill();
        if (selected) {
          ctx.strokeStyle = '#FF8A3D';
          ctx.lineWidth = 2.2;
          ctx.stroke();
        }

        // Miniature blade preview bar
        var bx = kx + 12;
        var by = kY + 26;
        var bw = kW - 24;
        var bh = 16;
        var bg = ctx.createLinearGradient(0, by, 0, by + bh);
        bg.addColorStop(0, sk.spineColor);
        bg.addColorStop(0.5, sk.bodyMid);
        bg.addColorStop(1, sk.edgeGlow);
        ctx.fillStyle = bg;
        roundRect(ctx, bx, by, bw, bh, 3);
        ctx.fill();

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 12.5px ' + FONT;
        ctx.textAlign = 'center';
        ctx.fillText(sk.name, kx + kW * 0.5, kY + 66);

        ctx.fillStyle = selected ? '#FF9A3C' : owned ? 'rgba(255,255,255,0.55)' : '#FFD666';
        ctx.font = '600 11px ' + FONT;
        ctx.fillText(selected ? '使用中' : owned ? '点击切换' : '点此解锁', kx + kW * 0.5, kY + 87);

        addHit('select_skin', kx, kY, kW, kH, { skinId: sk.id, owned: owned });
      }

      // Section 2: Board Themes
      var bLabelY = kY + kH + 28;
      ctx.fillStyle = 'rgba(255,255,255,0.70)';
      ctx.font = '600 13px ' + FONT;
      ctx.textAlign = 'left';
      ctx.fillText('案板材质', sheetX + pad, bLabelY);

      var bY = bLabelY + 18;
      var bH = 92;
      for (var j = 0; j < p.boardThemes.length; j++) {
        var th = p.boardThemes[j];
        var tx = sheetX + pad + j * (kW + gap);
        var thSelected = p.currentTheme.id === th.id;

        ctx.fillStyle = thSelected ? '#362D24' : '#2A241E';
        roundRect(ctx, tx, bY, kW, bH, 14);
        ctx.fill();
        if (thSelected) {
          ctx.strokeStyle = '#FF8A3D';
          ctx.lineWidth = 2.2;
          ctx.stroke();
        }

        // Swatch circle
        var swGrad = ctx.createLinearGradient(tx + kW * 0.5 - 18, bY + 12, tx + kW * 0.5 + 18, bY + 48);
        swGrad.addColorStop(0, th.baseLight);
        swGrad.addColorStop(1, th.baseDark);
        ctx.fillStyle = swGrad;
        ctx.beginPath();
        ctx.arc(tx + kW * 0.5, bY + 32, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 12.5px ' + FONT;
        ctx.textAlign = 'center';
        ctx.fillText(th.name, tx + kW * 0.5, bY + 70);

        addHit('select_theme', tx, bY, kW, bH, { themeId: th.id });
      }

      ctx.restore();
    }

    return {
      render: render,
      hitTest: hitTest,
      showToast: showToast
    };
  }

  return {
    createUI: createUI
  };
});
