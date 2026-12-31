(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./platform'),
      require('./audio'),
      require('./levels'),
      require('./integralImage'),
      require('./slicerEngine'),
      require('./renderer'),
      require('./ui')
    );
  } else {
    root.PixelSlice = root.PixelSlice || {};
    root.PixelSlice.Main = factory(
      root.PixelSlice.Platform,
      root.PixelSlice.Audio,
      root.PixelSlice.Levels,
      root.PixelSlice.IntegralImage,
      root.PixelSlice.SlicerEngine,
      root.PixelSlice.Renderer,
      root.PixelSlice.UI
    );
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (
  Platform,
  Audio,
  Levels,
  IntegralImage,
  SlicerEngine,
  Renderer,
  UI
) {
  'use strict';

  var STORAGE_KEY = 'pixel_slice_save_v1';

  function start() {
    var canvas = Platform.getMainCanvas();
    var ctx = canvas.getContext('2d');

    var renderer = Renderer.createRenderer();
    var ui = UI.createUI();
    var engine = SlicerEngine.createEngine(7);

    var save = Platform.storageGet(STORAGE_KEY, null) || {
      unlockedMaxId: 2, // Level 1 & 2 ready to play out of the box!
      clearedIds: {},
      skinId: 'steel',
      themeId: 'maple',
      unlockedSkins: {},
      muted: false
    };

    Audio.init();
    Audio.setMuted(!!save.muted);

    var sys = Platform.getSystemInfo();
    var width = sys.width;
    var height = sys.height;
    var dpr = sys.dpr;
    var safeTop = sys.safeTop;
    var safeBottom = sys.safeBottom;

    var slabRect = { x: 0, y: 0, w: 0, h: 0 };

    function resize() {
      sys = Platform.getSystemInfo();
      width = sys.width;
      height = sys.height;
      dpr = sys.dpr;
      safeTop = sys.safeTop;
      safeBottom = sys.safeBottom;

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      if (!Platform.isDouyin && canvas.style) {
        canvas.style.width = width + 'px';
        canvas.style.height = height + 'px';
      }

      // Compute generous centered 3:4 / 4:5 portrait slab matching reference screenshots
      var topReserve = safeTop + 96;
      var botReserve = safeBottom + 94;
      var availH = Math.max(200, height - topReserve - botReserve);
      var availW = width - 40;
      var slabAspect = 0.78; // Sleek vertical portrait proportion matching reference screenshots

      var sw = availW;
      var sh = sw / slabAspect;
      if (sh > availH) {
        sh = availH;
        sw = sh * slabAspect;
      }
      slabRect = {
        x: Math.round((width - sw) * 0.5),
        y: Math.round(topReserve + (availH - sh) * 0.48),
        w: Math.round(sw),
        h: Math.round(sh)
      };
      renderer.invalidateCache();
    }

    resize();
    if (!Platform.isDouyin && typeof window !== 'undefined') {
      window.addEventListener('resize', resize);
    }

    // State
    var currentLevelIndex = 0;
    var isCustom = false;
    var customName = '';
    var currentIntegral = null;
    var activeModal = null; // null | 'levels' | 'styles'
    var isPeekingHD = false;
    var hdToggleLocked = false;
    var hdRevealAlpha = 0;
    var isRecording = false;

    // Precomputed thumbnails (crisp + 6x8 mystery mosaic) for level gallery
    var thumbnails = {};

    function saveProgress() {
      Platform.storageSet(STORAGE_KEY, save);
    }

    function getSkin() {
      for (var i = 0; i < Levels.KNIFE_SKINS.length; i++) {
        if (Levels.KNIFE_SKINS[i].id === save.skinId) return Levels.KNIFE_SKINS[i];
      }
      return Levels.KNIFE_SKINS[0];
    }

    function getTheme() {
      for (var i = 0; i < Levels.BOARD_THEMES.length; i++) {
        if (Levels.BOARD_THEMES[i].id === save.themeId) return Levels.BOARD_THEMES[i];
      }
      return Levels.BOARD_THEMES[0];
    }

    function buildThumbnailPair(img) {
      var tw = 120;
      var th = 148;
      var crisp = Platform.createOffscreenCanvas(tw, th);
      var cctx = crisp.getContext('2d');
      var iw = img.naturalWidth || img.width || tw;
      var ih = img.naturalHeight || img.height || th;
      var tr = tw / th;
      var sr = iw / ih;
      var sx = 0, sy = 0, cw = iw, ch = ih;
      if (sr > tr) {
        cw = ih * tr;
        sx = (iw - cw) * 0.5;
      } else {
        ch = iw / tr;
        sy = (ih - ch) * 0.35;
      }
      cctx.drawImage(img, sx, sy, cw, ch, 0, 0, tw, th);

      // 6x8 mystery pixel preview
      var tiny = Platform.createOffscreenCanvas(6, 8);
      var tctx = tiny.getContext('2d');
      tctx.drawImage(crisp, 0, 0, 6, 8);

      var mosaic = Platform.createOffscreenCanvas(tw, th);
      var mctx = mosaic.getContext('2d');
      mctx.imageSmoothingEnabled = false;
      mctx.drawImage(tiny, 0, 0, tw, th);
      // Subtle bead grid lines on mystery thumbnail
      mctx.strokeStyle = 'rgba(0,0,0,0.22)';
      mctx.lineWidth = 1;
      for (var c = 1; c < 6; c++) {
        mctx.beginPath();
        mctx.moveTo((c / 6) * tw, 0);
        mctx.lineTo((c / 6) * tw, th);
        mctx.stroke();
      }
      for (var r = 1; r < 8; r++) {
        mctx.beginPath();
        mctx.moveTo(0, (r / 8) * th);
        mctx.lineTo(tw, (r / 8) * th);
        mctx.stroke();
      }
      return { crisp: crisp, mosaic: mosaic };
    }

    function preloadAllThumbnails() {
      Levels.LEVELS.forEach(function (lvl) {
        Platform.loadImage(lvl.src)
          .then(function (img) {
            thumbnails[lvl.id] = buildThumbnailPair(img);
          })
          .catch(function () {});
      });
    }

    function loadLevelByIndex(idx) {
      idx = Math.max(0, Math.min(Levels.LEVELS.length - 1, idx));
      currentLevelIndex = idx;
      isCustom = false;
      var lvl = Levels.LEVELS[idx];
      isPeekingHD = false;
      hdToggleLocked = false;
      hdRevealAlpha = 0;
      renderer.clearEffects();
      renderer.invalidateCache();
      engine.reset(lvl.targetLevel);
      currentIntegral = null;

      Platform.loadImage(lvl.src)
        .then(function (img) {
          currentIntegral = IntegralImage.createFromImage(img, 512, 640);
          if (!thumbnails[lvl.id]) {
            thumbnails[lvl.id] = buildThumbnailPair(img);
          }
          renderer.invalidateCache();
        })
        .catch(function () {
          ui.showToast('关卡图片加载失败，请重试');
        });
    }

    function loadCustomPhoto() {
      Platform.chooseImage()
        .then(function (res) {
          return Platform.loadImage(res.src).then(function (img) {
            isCustom = true;
            customName = res.name || '我的照片';
            activeModal = null;
            isPeekingHD = false;
            hdToggleLocked = false;
            hdRevealAlpha = 0;
            renderer.clearEffects();
            renderer.invalidateCache();
            engine.reset(7); // Ultra-sharp 128x128 for user photos!
            currentIntegral = IntegralImage.createFromImage(img, 512, 640);
            ui.showToast('照片已就绪，开始切出高清大图！');
          });
        })
        .catch(function () {
          // User cancelled picker — stay silent
        });
    }

    // Cut feedback handler (Audio + Haptics + Sparks + Level Progress)
    function handleCutResult(res) {
      if (!res) return;
      var skin = getSkin();
      Audio.playSlice(res.combo, res.densityRatio);
      Platform.vibrate(res.level <= 1 ? 'medium' : 'light');
      renderer.spawnCutSparks(res, slabRect, skin, currentIntegral);

      if (res.stageUp && !res.justCompleted) {
        Audio.playStageUp();
        renderer.spawnFloatingText(
          engine.getResolutionLabel() + ' 像素',
          slabRect.x + slabRect.w * 0.5,
          slabRect.y + slabRect.h * 0.34,
          '#FFF4D2',
          22
        );
      }

      if (res.justCompleted) {
        stopRapidHold();
        Audio.playComplete();
        Platform.vibrate('heavy');
        renderer.spawnCompletionConfetti(slabRect);

        if (!isCustom) {
          var lvl = Levels.LEVELS[currentLevelIndex];
          save.clearedIds[lvl.id] = true;
          if (lvl.id + 1 > save.unlockedMaxId && lvl.id < Levels.LEVELS.length) {
            save.unlockedMaxId = lvl.id + 1;
          }
          saveProgress();
        }
      }
    }

    // Pointer / Gesture Controller (Free Swipe + Tap + Hold-to-ASMR-Rapid-Slice)
    var pointerDown = false;
    var pointerMode = null; // 'board' | 'rapid_btn' | 'peek_btn' | 'ui'
    var downX = 0;
    var downY = 0;
    var downAt = 0;
    var lastSliceDragX = 0;
    var lastSliceDragY = 0;
    var swipeTriggeredCount = 0;
    var swipeTrail = [];
    var isHoldingRapid = false;
    var nextRapidAt = 0;
    var rapidDirToggle = 1;
    var lastUserActionAt = Platform.now();

    function stopRapidHold() {
      isHoldingRapid = false;
    }

    function isInsideSlabArea(x, y) {
      var margin = 32;
      return (
        x >= slabRect.x - margin &&
        x <= slabRect.x + slabRect.w + margin &&
        y >= slabRect.y - margin &&
        y <= slabRect.y + slabRect.h + margin
      );
    }

    function executeUIAction(hit) {
      Audio.unlock();
      var id = hit.id;
      if (id === 'close_modal') {
        activeModal = null;
      } else if (id === 'open_levels') {
        activeModal = 'levels';
      } else if (id === 'open_styles') {
        activeModal = 'styles';
      } else if (id === 'upload_photo') {
        loadCustomPhoto();
      } else if (id === 'toggle_mute') {
        save.muted = !save.muted;
        Audio.setMuted(save.muted);
        saveProgress();
        ui.showToast(save.muted ? '已关闭音效' : '已开启 ASMR 音效', 1200);
      } else if (id === 'toggle_hd') {
        hdToggleLocked = !hdToggleLocked;
        isPeekingHD = hdToggleLocked;
      } else if (id === 'reset_board') {
        if (currentIntegral) {
          isPeekingHD = false;
          hdToggleLocked = false;
          hdRevealAlpha = 0;
          renderer.clearEffects();
          renderer.invalidateCache();
          engine.reset(engine.state.maxLevel);
          ui.showToast('已重置为整块色块', 1100);
        }
      } else if (id === 'toggle_record') {
        Platform.toggleRecording();
      } else if (id === 'next_level') {
        if (isCustom) {
          loadCustomPhoto();
        } else if (currentLevelIndex < Levels.LEVELS.length - 1) {
          loadLevelByIndex(currentLevelIndex + 1);
        } else {
          activeModal = 'levels';
        }
      } else if (id === 'share_result') {
        var lvl = Levels.LEVELS[currentLevelIndex];
        var ok = Platform.share({
          title: isCustom
            ? '我把照片切成了16384颗超清拼豆！你也来试试'
            : '第' + lvl.id + '关「' + lvl.title + '」已切出128×128超清大图！太解压了'
        });
        if (!ok) {
          ui.showToast('在抖音小游戏中可直接分享视频/好友哦！', 2000);
        }
      } else if (id === 'select_level') {
        var lvlId = hit.payload.levelId;
        var targetIdx = lvlId - 1;
        if (hit.payload.unlocked) {
          activeModal = null;
          loadLevelByIndex(targetIdx);
        } else {
          // Showcase Douyin rewarded video ad unlock hook
          Platform.showRewardedAd('', function () {
            save.unlockedMaxId = Math.max(save.unlockedMaxId, lvlId);
            saveProgress();
            activeModal = null;
            loadLevelByIndex(targetIdx);
            ui.showToast('已解锁第 ' + lvlId + ' 关！', 1400);
          });
        }
      } else if (id === 'select_skin') {
        var skinId = hit.payload.skinId;
        if (hit.payload.owned) {
          save.skinId = skinId;
          saveProgress();
          ui.showToast('已切换刀具皮肤', 1100);
        } else {
          Platform.showRewardedAd('', function () {
            save.unlockedSkins[skinId] = true;
            save.skinId = skinId;
            saveProgress();
            ui.showToast('已解锁霓虹极光刃！', 1500);
          });
        }
      } else if (id === 'select_theme') {
        save.themeId = hit.payload.themeId;
        saveProgress();
        ui.showToast('已切换案板材质', 1100);
      }
    }

    Platform.bindInput(canvas, {
      onStart: function (x, y) {
        Audio.unlock();
        lastUserActionAt = Platform.now();
        pointerDown = true;
        downX = x;
        downY = y;
        lastSliceDragX = x;
        lastSliceDragY = y;
        downAt = lastUserActionAt;
        swipeTriggeredCount = 0;
        swipeTrail = [{ x: x, y: y, t: lastUserActionAt }];

        var hit = ui.hitTest(x, y);
        if (hit) {
          if (hit.id === 'hold_rapid') {
            pointerMode = 'rapid_btn';
            if (!engine.state.completed) {
              isHoldingRapid = true;
              nextRapidAt = lastUserActionAt;
            }
            return;
          }
          if (hit.id === 'peek_hd') {
            pointerMode = 'peek_btn';
            isPeekingHD = true;
            return;
          }
          pointerMode = 'ui';
          executeUIAction(hit);
          return;
        }

        if (activeModal) {
          pointerMode = 'ui';
          return;
        }

        // Completed artwork: pressing directly on slab peeks HD original!
        if (engine.state.completed && isInsideSlabArea(x, y)) {
          pointerMode = 'peek_btn';
          isPeekingHD = true;
          return;
        }

        pointerMode = 'board';
      },

      onMove: function (x, y) {
        if (!pointerDown || pointerMode !== 'board') return;
        var now = Platform.now();
        lastUserActionAt = now;

        swipeTrail.push({ x: x, y: y, t: now });
        if (swipeTrail.length > 18) swipeTrail.shift();

        if (engine.state.completed) return;

        var dx = x - lastSliceDragX;
        var dy = y - lastSliceDragY;
        var dist = Math.sqrt(dx * dx + dy * dy);
        var threshold = swipeTriggeredCount === 0 ? 22 : 44;

        if (dist >= threshold && !isHoldingRapid) {
          var axis = Math.abs(dx) >= Math.abs(dy) ? 'h' : 'v';
          var dir = axis === 'h' ? (dx >= 0 ? 1 : -1) : (dy >= 0 ? 1 : -1);
          var midX = (x + lastSliceDragX) * 0.5;
          var midY = (y + lastSliceDragY) * 0.5;
          var normPos = axis === 'h'
            ? (midY - slabRect.y) / slabRect.h
            : (midX - slabRect.x) / slabRect.w;
          normPos = Math.max(0.02, Math.min(0.98, normPos));

          var results = engine.triggerSwipe(axis, normPos, dir, now);
          results.forEach(handleCutResult);

          swipeTriggeredCount++;
          lastSliceDragX = x;
          lastSliceDragY = y;
        }
      },

      onEnd: function (x, y) {
        var now = Platform.now();
        if (pointerMode === 'peek_btn') {
          isPeekingHD = hdToggleLocked;
        } else if (pointerMode === 'rapid_btn') {
          stopRapidHold();
        } else if (pointerMode === 'board') {
          var totalMove = Math.hypot(x - downX, y - downY);
          // Quick tap on slab performs one crisp cut along suggested axis
          if (!isHoldingRapid && swipeTriggeredCount === 0 && totalMove < 18 && now - downAt < 250) {
            if (!engine.state.completed && isInsideSlabArea(x, y)) {
              var axis = engine.getSuggestedAxis() || 'h';
              var normPos = axis === 'h'
                ? (y - slabRect.y) / slabRect.h
                : (x - slabRect.x) / slabRect.w;
              normPos = Math.max(0.02, Math.min(0.98, normPos));
              var res = engine.performSingleCut(axis, normPos, { dir: 1, now: now });
              handleCutResult(res);
            }
          }
          stopRapidHold();
        }
        pointerDown = false;
        pointerMode = null;
      }
    });

    // Browser keyboard convenience shortcuts for desktop playtesting
    if (!Platform.isDouyin && typeof window !== 'undefined') {
      var spaceHeld = false;
      window.addEventListener('keydown', function (e) {
        if (e.code === 'Space' && !activeModal && !engine.state.completed) {
          e.preventDefault();
          Audio.unlock();
          if (!spaceHeld) {
            spaceHeld = true;
            isHoldingRapid = true;
            nextRapidAt = Platform.now();
          }
        } else if (e.key === 'r' || e.key === 'R') {
          executeUIAction({ id: 'reset_board' });
        }
      });
      window.addEventListener('keyup', function (e) {
        if (e.code === 'Space') {
          spaceHeld = false;
          stopRapidHold();
        }
      });
    }

    // Initialize Douyin screen recorder if available
    Platform.initRecorder(function (rec, videoPath) {
      isRecording = rec;
      if (rec) {
        ui.showToast('开始录屏，切完即可发抖音！', 1600);
      } else if (videoPath) {
        ui.showToast('录屏已保存，点“炫耀一下”即可发布！', 2200);
      }
    });

    // Boot Level 1 and preload thumbnails in background
    loadLevelByIndex(0);
    preloadAllThumbnails();

    // Main 60 FPS requestAnimationFrame Loop
    function tick() {
      var now = Platform.now();

      // Long-press on slab engages ASMR rapid slice after 220ms hold
      if (
        pointerDown &&
        pointerMode === 'board' &&
        !isHoldingRapid &&
        swipeTriggeredCount === 0 &&
        !engine.state.completed &&
        now - downAt >= 220 &&
        isInsideSlabArea(downX, downY)
      ) {
        isHoldingRapid = true;
        nextRapidAt = now;
      }

      // Drive ASMR rapid-slice sequential march (exact Reference Image 2 vibe, brisk all the way to 128x128!)
      if (isHoldingRapid && !engine.state.completed && currentIntegral) {
        if (now >= nextRapidAt) {
          var axis = engine.getSuggestedAxis();
          if (axis) {
            rapidDirToggle = -rapidDirToggle;
            var stepCfg = engine.getHoldStepConfig();
            var cutOpts = {
              sequential: true,
              reverse: axis === 'h', // Bottom-to-top horizontal march matches Reference Image 2!
              dir: rapidDirToggle,
              now: now
            };
            var res = stepCfg.batch > 1
              ? engine.performWaveCut(axis, 0.5, stepCfg.batch, cutOpts)
              : engine.performSingleCut(axis, 0.5, cutOpts);
            handleCutResult(res);
            nextRapidAt = now + stepCfg.intervalMs;
          } else {
            stopRapidHold();
          }
        }
      }

      // Update queued swipe bursts
      var queuedResults = engine.update(now);
      for (var q = 0; q < queuedResults.length; q++) {
        handleCutResult(queuedResults[q]);
      }

      // Smoothly prune expired swipe trail points
      while (swipeTrail.length > 0 && now - swipeTrail[0].t > 190) {
        swipeTrail.shift();
      }

      // Smooth HD reveal crossfade
      var targetHD = isPeekingHD && engine.state.completed ? 1 : 0;
      hdRevealAlpha += (targetHD - hdRevealAlpha) * 0.22;
      if (Math.abs(hdRevealAlpha - targetHD) < 0.005) hdRevealAlpha = targetHD;

      // Render Frame
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(dpr, dpr);

      var showGuide =
        !activeModal &&
        !engine.state.completed &&
        (engine.state.totalCutsDone === 0 || now - lastUserActionAt > 2600);

      renderer.render(ctx, {
        width: width,
        height: height,
        dpr: dpr,
        now: now,
        theme: getTheme(),
        skin: getSkin(),
        slabRect: slabRect,
        engine: engine,
        integral: currentIntegral,
        swipeTrail: swipeTrail,
        showGuide: showGuide,
        hdRevealAlpha: hdRevealAlpha,
        isHoldingRapid: isHoldingRapid
      });

      ui.render(ctx, {
        width: width,
        height: height,
        safeTop: safeTop,
        safeBottom: safeBottom,
        now: now,
        engine: engine,
        currentLevel: Levels.LEVELS[currentLevelIndex],
        levels: Levels.LEVELS,
        isCustom: isCustom,
        customName: customName,
        muted: save.muted,
        canRecord: Platform.isDouyin,
        isRecording: isRecording,
        isPeekingHD: isPeekingHD,
        isHoldingRapid: isHoldingRapid,
        hasNextLevel: currentLevelIndex < Levels.LEVELS.length - 1,
        activeModal: activeModal,
        clearedIds: save.clearedIds,
        unlockedMaxId: save.unlockedMaxId,
        thumbnails: thumbnails,
        knifeSkins: Levels.KNIFE_SKINS,
        boardThemes: Levels.BOARD_THEMES,
        currentSkin: getSkin(),
        currentTheme: getTheme(),
        unlockedSkins: save.unlockedSkins
      });

      requestAnimationFrame(tick);
    }

    requestAnimationFrame(tick);
  }

  return {
    start: start
  };
});
