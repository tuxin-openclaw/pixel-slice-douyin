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

    var ink = '#442B24';
    var muted = '#785750';
    var cream = '#FFFAEF';
    var berry = '#BB3042';

    function rect(ctx, x, y, w, h, radius, color) {
      roundRect(ctx, x, y, w, h, radius);
      ctx.fillStyle = color;
      ctx.fill();
    }

    function disk(ctx, x, y, r, color) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    function label(ctx, text, x, y, size, color, weight, align, maxWidth) {
      ctx.font = (weight || 600) + ' ' + size + 'px ' + FONT;
      ctx.fillStyle = color;
      ctx.textAlign = align || 'center';
      ctx.textBaseline = 'middle';
      if (maxWidth && ctx.measureText(text).width > maxWidth) {
        while (text.length && ctx.measureText(text + '…').width > maxWidth) text = text.slice(0, -1);
        text += '…';
      }
      ctx.fillText(text, x, y);
    }

    function raised(ctx, x, y, w, h, r, fill) {
      ctx.save();
      ctx.shadowColor = 'rgba(70,30,11,.21)';
      ctx.shadowOffsetY = 4;
      ctx.shadowBlur = 11;
      rect(ctx, x, y + 2, w, h, r, '#E3C6A5');
      ctx.restore();
      rect(ctx, x, y, w, h, r, fill || cream);
    }

    function line(ctx, pts, fill) {
      ctx.beginPath();
      ctx.moveTo(pts[0], pts[1]);
      for (var i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
      if (fill) {
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
      }
      ctx.stroke();
    }

    // One 24-unit drawing grid shared by the game, drawer and completion controls.
    function icon(ctx, id, x, y, size, color) {
      ctx.save();
      ctx.translate(x - size / 2, y - size / 2);
      ctx.scale(size / 24, size / 24);
      ctx.lineJoin = ctx.lineCap = 'round';
      ctx.strokeStyle = color || ink;
      ctx.lineWidth = 2.15;
      switch (id) {
        case 'reset':
          ctx.beginPath();
          ctx.arc(12, 12.5, 8, -2.48, 2.45);
          ctx.stroke();
          line(ctx, [5.4, 2.5, 5.4, 8.3, 11, 8.3]);
          break;
        case 'mute':
        case 'sound':
          line(ctx, [2.5, 9, 6, 9, 11, 5, 11, 19, 6, 15, 2.5, 15], color || ink);
          if (id === 'mute') {
            line(ctx, [16, 9, 22, 15]);
            line(ctx, [16, 15, 22, 9]);
          } else {
            for (var r = 5; r <= 9; r += 4) {
              ctx.beginPath();
              ctx.arc(12, 12, r, -.72, .72);
              ctx.stroke();
            }
          }
          break;
        case 'record':
          roundRect(ctx, 2, 5, 13, 14, 3);
          ctx.stroke();
          line(ctx, [15, 10, 21.5, 6, 21.5, 18, 15, 14]);
          break;
        case 'stop': rect(ctx, 5, 5, 14, 14, 3, berry); break;
        case 'down': line(ctx, [6, 9, 12, 15, 18, 9]); break;
        case 'next': line(ctx, [9, 5, 16, 12, 9, 19]); break;
        case 'close':
          line(ctx, [6, 6, 18, 18]);
          line(ctx, [18, 6, 6, 18]);
          break;
        case 'check': line(ctx, [4, 12, 10, 18, 20, 6]); break;
        case 'lock':
          ctx.beginPath();
          ctx.arc(12, 9, 5, Math.PI, 2 * Math.PI);
          ctx.stroke();
          roundRect(ctx, 4, 9, 16, 12, 3);
          ctx.stroke();
          line(ctx, [12, 14, 12, 16]);
          break;
        case 'bolt':
          ctx.lineWidth = 1.6;
          line(ctx, [14, 1.8, 3.5, 14, 10.5, 14, 9, 22, 20.6, 9, 13, 9], color);
          break;
        case 'share':
          line(ctx, [7, 11, 17, 5]);
          line(ctx, [7, 13, 17, 19]);
          disk(ctx, 5, 12, 3.6, ink);
          disk(ctx, 18.5, 5, 3.6, ink);
          disk(ctx, 18.5, 19, 3.6, ink);
          break;
        case 'grid':
          ctx.lineWidth = 1.5;
          for (var i = 0; i < 4; i++) {
            var gx = i % 2 ? 13.2 : 2;
            var gy = i < 2 ? 2 : 13.2;
            rect(ctx, gx, gy, 8.6, 8.6, 2.6, ['#FF8779','#FFCB5C','#87D9C7','#FFAF74'][i]);
            ctx.stroke();
            rect(ctx, gx + 1.8, gy + 1.5, 3.3, 1.3, .65, 'rgba(255,255,255,.8)');
          }
          break;
        case 'photo':
          ctx.lineWidth = 1.6;
          rect(ctx, 2, 3.6, 19.8, 17, 3.8, '#9CDBEF');
          ctx.stroke();
          disk(ctx, 8, 9, 2.3, '#FFF8CD');
          line(ctx, [3, 17, 8, 12.8, 11, 15, 16, 9.7, 21.5, 15, 21.5, 18, 19, 20.6, 5, 20.6, 3, 19], '#98D6A3');
          break;
        case 'knife':
          ctx.lineWidth = 1.55;
          ctx.translate(12, 12);
          ctx.rotate(-.76);
          ctx.beginPath();
          ctx.moveTo(-13, 3.8);
          ctx.quadraticCurveTo(-11, -4.6, -6, -4.6);
          ctx.lineTo(4, -4.6);
          ctx.lineTo(4, 4.7);
          ctx.quadraticCurveTo(-7, 5.6, -13, 3.8);
          ctx.fillStyle = '#C5D6E2';
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = '#FFF';
          line(ctx, [-9.5, 2.5, 2, 2.5]);
          ctx.strokeStyle = ink;
          rect(ctx, 4, -4.7, 10, 5.8, 2, '#FF9979');
          ctx.stroke();
          disk(ctx, 7.2, -1.8, .82, ink);
          break;
        case 'swipe':
          line(ctx, [2, 12, 22, 12]);
          line(ctx, [6, 8, 2, 12, 6, 16]);
          line(ctx, [18, 8, 22, 12, 18, 16]);
          break;
      }
      ctx.restore();
    }

    function jellyMark(ctx, x, y) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-.105);
      raised(ctx, -19, -18, 38, 37, 13);
      var g = ctx.createLinearGradient(0, -14, 0, 15);
      g.addColorStop(0, '#FF967F');
      g.addColorStop(.7, '#FF6E75');
      g.addColorStop(1, '#EB425D');
      rect(ctx, -16, -15, 32, 31, 10, g);
      rect(ctx, -11, -11, 10, 3.2, 1.6, '#FFE7DB');
      disk(ctx, -7.2, 1, 1.8, ink);
      disk(ctx, 7.2, 1, 1.8, ink);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 2, 3.2, .18, Math.PI - .18);
      ctx.stroke();
      ctx.restore();
    }

    function action(ctx, x, y, w, h, title, symbol, pressed) {
      var depth = pressed ? 1 : 4;
      y += 4 - depth;
      rect(ctx, x, y + depth, w, h - 4, 18, '#AE293B');
      var grad = ctx.createLinearGradient(x, y, x + w * .17, y + h);
      grad.addColorStop(0, pressed ? '#E64C45' : '#FF7962');
      grad.addColorStop(.76, '#E63950');
      grad.addColorStop(1, '#DA3044');
      rect(ctx, x, y, w, h - 4, 18, grad);
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = 'rgba(255,255,255,.45)';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x + 9, y + 8);
      ctx.quadraticCurveTo(x + 12, y + 4, x + 19, y + 4);
      ctx.lineTo(x + w * .32, y + 4);
      ctx.stroke();
      ctx.restore();
      var fs = Math.min(17, Math.floor((w - 35) / title.length));
      var cx = x + w * .5;
      var cy = y + (h - 4) * .5;
      var suffix = symbol === 'next';
      icon(ctx, symbol, cx + (suffix ? 1 : -1) * (title.length * fs * .5 + 4), cy, 21, '#FFFADE');
      ctx.save();
      ctx.shadowColor = 'rgba(119,21,29,.45)';
      ctx.shadowOffsetY = 1.5;
      label(ctx, title, cx + (suffix ? -12 : 12), cy + 1, fs, '#FFFFFF', 800);
      ctx.restore();
    }

    function render(ctx, p) {
      hitRegions = [];
      var w = p.width, h = p.height;
      var st = p.engine.state;
      var uiW = Math.min(w - 32, 508);
      var left = Math.round((w - uiW) / 2);
      var right = left + uiW;
      var top = p.safeTop + 7;
      var inkOnBoard = p.currentTheme.uiText;
      var narrow = uiW < 310;
      var controls = p.canRecord ? 3 : 2;
      var headerW = uiW - controls * 46;
      var level = p.currentLevel;
      var pen = left + 51;
      ctx.save();
      jellyMark(ctx, left + 21, top + 21);
      var title = p.isCustom ? '我的照片' : '第 ' + level.id + ' 关';
      label(ctx, title, pen, top + 11, 19, inkOnBoard, 800, 'left');
      icon(ctx, 'down', pen + ctx.measureText(title).width + 11, top + 12, 17, inkOnBoard);
      label(ctx, p.isCustom ? p.customName : level.title, pen, top + 34, 13, inkOnBoard, 500, 'left', headerW - 54);
      addHit('open_levels', left, top - 3, headerW, 48);

      var buttons = [p.muted ? 'mute' : 'sound', 'reset', p.isRecording ? 'stop' : 'record'];
      var ids = ['toggle_mute', 'reset_board', 'toggle_record'];
      for (var n = 0; n < controls; n++) {
        var cx = right - 20 - n * 46;
        raised(ctx, cx - 19, top + 2, 38, 38, 19);
        icon(ctx, buttons[n], cx, top + 21, 22);
        addHit(ids[n], cx - 22, top - 1, 44, 44);
      }

      var progress = p.engine.getProgress();
      var pct = st.completed ? 100 : Math.min(99, Math.round(progress * 100));
      label(ctx, '清晰度  ' + pct + '%', left + 2, top + 69, 13, inkOnBoard, 700, 'left');
      label(ctx, p.engine.getResolutionLabel() + '  /  ' + p.engine.getTargetResolutionLabel(), right - 2,
        top + 69, 13, inkOnBoard, 600, 'right');
      if (!st.completed && st.combo >= 3) {
        var bump = 1 + .08 * Math.exp(-Math.max(0, p.now - st.lastCutAt) / 90);
        var accent = p.currentTheme.id === 'walnut' ? '#FFD98B' : '#9B2631';
        ctx.save();
        ctx.translate(w * .5 - 12, top + 69);
        ctx.scale(bump, bump);
        icon(ctx, 'bolt', -27, -1, 15, accent);
        label(ctx, '× ' + st.combo, 5, 0, 14, accent, 800);
        ctx.restore();
      }
      var trackY = top + 82;
      rect(ctx, left, trackY + 1, uiW, 10, 5, 'rgba(255,255,255,.58)');
      rect(ctx, left, trackY, uiW, 10, 5, 'rgba(69,35,16,.26)');
      rect(ctx, left + 1, trackY + 1.7, uiW - 2, 7.3, 4, '#FFFAEC');
      if (progress > 0) {
        var fillW = Math.max(8, (uiW - 2) * progress);
        var fill = ctx.createLinearGradient(left, 0, left + fillW, 0);
        fill.addColorStop(0, '#FF9B58');
        fill.addColorStop(1, '#EE3958');
        rect(ctx, left + 1, trackY + 1, fillW, 8, 4, fill);
        rect(ctx, left + 4, trackY + 2, fillW - 6, 2, 1, 'rgba(255,255,255,.45)');
      }

      var dockH = p.dock.h;
      var dockY = p.dock.y;
      var edge = p.slabRect.y + p.slabRect.h;
      var hintY = edge + (dockY - edge) * .54 + 4;
      if (dockY - edge >= 34 && !p.activeModal && !(toastMsg && p.now < toastUntil)) {
        if (st.completed) {
          icon(ctx, 'check', w * .5 - 40, hintY, 20, inkOnBoard);
          label(ctx, '切割完成', w * .5 + 12, hintY + 1, 16, inkOnBoard, 700);
        } else if (p.showGuide) {
          // Leave room for the parked knife's grip on shorter screens.
          var hintX = w * .5;
          if (st.totalCutsDone === 0) hintX -= Math.max(0, 99 - p.slabRect.w * .33);
          icon(ctx, 'swipe', hintX - 87, hintY, 19, inkOnBoard);
          label(ctx, '横划或竖划切开，长按连切', hintX + 12, hintY + 1, 13, inkOnBoard);
        }
      }

      raised(ctx, left - 4, dockY, uiW + 8, dockH, 25);
      var items = st.completed
        ? [['toggle_hd', p.isPeekingHD ? 'grid' : 'photo', p.isPeekingHD ? '切回拼豆' : '看原图'], ['share_result', 'share', '分享']]
        : [['open_levels', 'grid', '选关'], ['upload_photo', 'photo', '传图'], ['open_styles', 'knife', '装扮']];
      var mainW = Math.round(uiW * (st.completed ? .44 : .4));
      var cellW = (uiW - mainW - 10) / items.length;
      for (var k = 0; k < items.length; k++) {
        var x = left + k * cellW;
        icon(ctx, items[k][1], x + cellW * .5, dockY + dockH * .5 - 10, narrow ? 24 : 26);
        label(ctx, items[k][2], x + cellW * .5, dockY + dockH * .5 + 17, 12, ink, 600);
        addHit(items[k][0], x, dockY, cellW, dockH);
      }
      var primaryX = right - mainW - 5;
      var next = p.isCustom ? '再传一张' : p.hasNextLevel ? '下一关' : '重温关卡';
      action(ctx, primaryX, dockY + 9, mainW, dockH - 18,
        st.completed ? next : p.isHoldingRapid ? '连切中' : '按住连切', st.completed ? 'next' : 'bolt', p.isHoldingRapid);
      addHit(st.completed ? 'next_level' : 'hold_rapid', primaryX - 3, dockY + 3, mainW + 7, dockH - 6);

      if (p.activeModal === 'levels') renderLevelsModal(ctx, p);
      if (p.activeModal === 'styles') renderStylesModal(ctx, p);
      if (toastMsg && p.now < toastUntil) {
        ctx.globalAlpha = Math.min(1, (toastUntil - p.now) / 230);
        ctx.font = '600 13px ' + FONT;
        var tw = Math.min(w - 28, ctx.measureText(toastMsg).width + 34);
        var ty = p.activeModal ? Math.max(p.safeTop + 15, h * .12) : dockY - edge < 44 ? top + 69 : hintY;
        rect(ctx, (w - tw) / 2, ty - 17, tw, 34, 17, 'rgba(55,32,25,.94)');
        label(ctx, toastMsg, w * .5, ty + 1, 13, cream, 600, 'center', tw - 22);
      }
      ctx.restore();
    }

    function sheet(ctx, p, title, preferredH) {
      var w = Math.min(p.width, 500);
      var h = Math.min(p.height - p.safeTop - 8, preferredH + p.safeBottom);
      var x = (p.width - w) / 2, y = p.height - h;
      rect(ctx, 0, 0, p.width, p.height, 0, 'rgba(39,19,13,.49)');
      addHit('close_modal', 0, 0, p.width, p.height);
      rect(ctx, x, y, w, h + 32, 28, cream);
      addHit('modal_body', x, y, w, h);
      label(ctx, title, x + 20, y + 33, 20, ink, 800, 'left');
      disk(ctx, x + w - 34, y + 32, 16, '#F2E6D6');
      icon(ctx, 'close', x + w - 34, y + 32, 20);
      addHit('close_modal', x + w - 56, y + 10, 44, 44);
      return { x: x + 16, y: y + 65, w: w - 32, h: h - 65 - p.safeBottom, col: (w - 52) / 3 };
    }

    function selectedBorder(ctx, x, y, w, h) {
      roundRect(ctx, x, y, w, h, 15);
      ctx.strokeStyle = '#DD3947';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      disk(ctx, x + w - 13, y + 13, 9.5, '#DD3947');
      icon(ctx, 'check', x + w - 13, y + 13, 14, cream);
    }

    function renderLevelsModal(ctx, p) {
      var box = sheet(ctx, p, '选择关卡', Math.min(536, 178 + p.width * .88));
      var cw = box.col, ch = (box.h - 86) / 2;
      for (var i = 0; i < p.levels.length; i++) {
        var level = p.levels[i];
        var x = box.x + (i % 3) * (cw + 10);
        var y = box.y + Math.floor(i / 3) * (ch + 12);
        var cleared = !!p.clearedIds[level.id];
        var unlocked = level.id <= p.unlockedMaxId || cleared;
        var current = !p.isCustom && p.currentLevel.id === level.id;
        var thumb = p.thumbnails[level.id];
        var ih = ch - 47;
        ctx.save();
        rect(ctx, x, y, cw, ch, 15, current ? '#FFE5DA' : '#F1E4D2');
        ctx.clip();
        var image = thumb && ((cleared && thumb.crisp) || thumb.mosaic);
        if (image) {
          var zoom = Math.max(cw / image.width, ih / image.height);
          ctx.drawImage(image, (image.width - cw / zoom) / 2, (image.height - ih / zoom) / 2,
            cw / zoom, ih / zoom, x, y, cw, ih);
        }
        if (!unlocked) {
          rect(ctx, x, y, cw, ih, 0, 'rgba(32,18,13,.44)');
          icon(ctx, 'lock', x + cw / 2, y + ih / 2, 23, cream);
        }
        var caption = '第 ' + level.id + ' 关' + (cleared ? ' · 已完成' : unlocked ? '' : ' · 解锁');
        label(ctx, level.title, x + cw / 2, y + ih + 14, 13, ink, 700);
        label(ctx, caption, x + cw / 2, y + ih + 33, 11, current ? berry : muted);
        ctx.restore();
        if (current) selectedBorder(ctx, x, y, cw, ch);
        addHit('select_level', x, y, cw, ch, { levelId: level.id, unlocked: unlocked });
      }
      var ctaY = box.y + box.h - 58;
      action(ctx, box.x, ctaY, box.w, 50, '上传自己的照片', 'photo', false);
      addHit('upload_photo', box.x, ctaY, box.w, 50);
    }

    function renderStylesModal(ctx, p) {
      var box = sheet(ctx, p, '刀具与案板', 363);
      var cw = box.col;
      label(ctx, '切豆刀具', box.x + 2, box.y + 9, 14, muted, 600, 'left');
      label(ctx, '案板材质', box.x + 2, box.y + 152, 14, muted, 600, 'left');
      for (var i = 0; i < p.knifeSkins.length; i++) {
        var skin = p.knifeSkins[i];
        var x = box.x + i * (cw + 10);
        var y = box.y + 27;
        var active = p.currentSkin.id === skin.id;
        var owned = skin.free || !!p.unlockedSkins[skin.id];
        rect(ctx, x, y, cw, 103, 15, active ? '#FFE5DA' : '#F0E3D3');
        ctx.save();
        ctx.translate(x + cw * .39, y + 39);
        ctx.rotate(-.24);
        Renderer.drawChefKnifeVisual(ctx, cw * .49, cw * .13, skin, .38, 0, true);
        ctx.restore();
        label(ctx, skin.name, x + cw / 2, y + 65, 12.5, ink, 700);
        label(ctx, active ? '使用中' : owned ? '点击切换' : '点击解锁', x + cw / 2, y + 85, 11, active ? berry : muted);
        if (active) selectedBorder(ctx, x, y, cw, 103);
        addHit('select_skin', x, y, cw, 103, { skinId: skin.id, owned: owned });
      }
      for (var j = 0; j < p.boardThemes.length; j++) {
        var th = p.boardThemes[j];
        var tx = box.x + j * (cw + 10);
        var ty = box.y + 172;
        var selected = p.currentTheme.id === th.id;
        rect(ctx, tx, ty, cw, 96, 15, selected ? '#FFE5DA' : '#F0E3D3');
        var sample = ctx.createLinearGradient(tx, ty, tx + cw, ty + 54);
        sample.addColorStop(0, th.baseLight);
        sample.addColorStop(1, th.baseDark);
        ctx.save();
        rect(ctx, tx + 11, ty + 11, cw - 22, 50, 10, sample);
        ctx.clip();
        for (var k = 0; k < 15; k++) {
          var u = tx + k * cw / 15;
          ctx.strokeStyle = th.grainColor;
          ctx.lineWidth = 1.5;
          line(ctx, [u, ty, u + 2, ty + 22, u - 1, ty + 41, u + 2, ty + 65]);
        }
        ctx.restore();
        label(ctx, th.name, tx + cw / 2, ty + 78, 12.5, ink);
        if (selected) selectedBorder(ctx, tx, ty, cw, 96);
        addHit('select_theme', tx, ty, cw, 96, { themeId: th.id });
      }
    }

    function dockBounds(height, safeBottom) {
      var h = height < 620 ? 70 : 78;
      return { h: h, y: height - safeBottom - h - (height < 620 ? 2 : 10) };
    }

    return { render: render, hitTest: hitTest, showToast: showToast, dockBounds: dockBounds };
  }

  return { createUI: createUI };
});
