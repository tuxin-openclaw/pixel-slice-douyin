(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PixelSlice = root.PixelSlice || {};
    root.PixelSlice.Platform = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var isDouyin = typeof tt !== 'undefined' && typeof tt.createCanvas === 'function';
  var mainCanvas = null;
  var fileInput = null;
  var recorderManager = null;
  var isRecording = false;
  var recordedVideoPath = null;

  function getMainCanvas() {
    if (mainCanvas) return mainCanvas;
    if (isDouyin) {
      mainCanvas = tt.createCanvas();
    } else {
      mainCanvas = document.getElementById('game-canvas');
      if (!mainCanvas) {
        mainCanvas = document.createElement('canvas');
        mainCanvas.id = 'game-canvas';
        document.body.appendChild(mainCanvas);
      }
    }
    return mainCanvas;
  }

  function createOffscreenCanvas(w, h) {
    var c;
    if (isDouyin) {
      c = tt.createCanvas();
    } else {
      c = document.createElement('canvas');
    }
    c.width = Math.max(1, Math.round(w || 1));
    c.height = Math.max(1, Math.round(h || 1));
    return c;
  }

  function getSystemInfo() {
    if (isDouyin) {
      var info = tt.getSystemInfoSync();
      var dpr = Math.min(info.pixelRatio || 2, 3);
      var safeTop = 44;
      if (info.safeArea && typeof info.safeArea.top === 'number') {
        safeTop = Math.max(info.safeArea.top, 24);
      } else if (typeof info.statusBarHeight === 'number') {
        safeTop = Math.max(info.statusBarHeight, 24);
      }
      // Leave room for Douyin top-right capsule menu button
      var menuTop = safeTop;
      if (typeof tt.getMenuButtonBoundingClientRect === 'function') {
        try {
          var rect = tt.getMenuButtonBoundingClientRect();
          if (rect && rect.bottom) {
            menuTop = Math.max(menuTop, rect.bottom + 6);
          }
        } catch (e) {}
      }
      var safeBottom = 18;
      if (info.safeArea && typeof info.safeArea.bottom === 'number') {
        safeBottom = Math.max(12, info.windowHeight - info.safeArea.bottom);
      }
      return {
        width: info.windowWidth,
        height: info.windowHeight,
        dpr: dpr,
        safeTop: menuTop,
        safeBottom: safeBottom
      };
    } else {
      var w = Math.max(320, Math.round(window.innerWidth));
      var h = Math.max(480, Math.round(window.innerHeight));
      var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      return {
        width: w,
        height: h,
        dpr: dpr,
        safeTop: 14,
        safeBottom: 14
      };
    }
  }

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var img = isDouyin ? tt.createImage() : new Image();
      if (!isDouyin && /^https?:\/\//i.test(src)) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = function () {
        resolve(img);
      };
      img.onerror = function (err) {
        reject(err || new Error('Failed to load image: ' + src));
      };
      var resolvedSrc = !isDouyin && !/^(data|blob):/i.test(src) && src.indexOf('?') === -1
        ? src + '?v=16'
        : src;
      img.src = resolvedSrc;
    });
  }

  function chooseImage() {
    if (isDouyin && typeof tt.chooseImage === 'function') {
      return new Promise(function (resolve, reject) {
        tt.chooseImage({
          count: 1,
          sizeType: ['compressed'],
          sourceType: ['album', 'camera'],
          success: function (res) {
            var paths = res.tempFilePaths || [];
            if (paths.length > 0) {
              resolve({ src: paths[0], name: '自定义照片' });
            } else {
              reject(new Error('No image selected'));
            }
          },
          fail: function (err) {
            reject(err);
          }
        });
      });
    }

    // Browser file picker
    return new Promise(function (resolve, reject) {
      if (!fileInput) {
        fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = 'image/*';
        fileInput.tabIndex = -1;
        fileInput.setAttribute('aria-hidden', 'true');
        fileInput.style.position = 'fixed';
        fileInput.style.left = '0';
        fileInput.style.top = '0';
        fileInput.style.width = '1px';
        fileInput.style.height = '1px';
        fileInput.style.opacity = '0';
        fileInput.style.pointerEvents = 'none';
        document.body.appendChild(fileInput);
      }
      fileInput.value = '';
      var handled = false;
      fileInput.onchange = function () {
        if (handled) return;
        handled = true;
        var file = fileInput.files && fileInput.files[0];
        if (!file) {
          var cancelErr = new Error('Cancelled');
          cancelErr.cancelled = true;
          reject(cancelErr);
          return;
        }
        var name = (file.name || '自定义照片').replace(/\.[^.]+$/, '').slice(0, 12);
        if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
          var objUrl = URL.createObjectURL(file);
          resolve({
            src: objUrl,
            name: name,
            revoke: function () {
              try { URL.revokeObjectURL(objUrl); } catch (e) {}
            }
          });
          return;
        }
        var reader = new FileReader();
        reader.onload = function (ev) {
          resolve({
            src: ev.target.result,
            name: name
          });
        };
        reader.onerror = function (err) {
          reject(err);
        };
        reader.readAsDataURL(file);
      };
      fileInput.click();
    });
  }

  var lastVibrateAt = 0;
  function vibrate(type) {
    var now = Date.now();
    if (now - lastVibrateAt < 28) return;
    lastVibrateAt = now;
    if (isDouyin && typeof tt.vibrateShort === 'function') {
      try {
        tt.vibrateShort({ type: type || 'light' });
      } catch (e) {}
    } else if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        var ms = type === 'heavy' ? 28 : type === 'medium' ? 16 : 8;
        navigator.vibrate(ms);
      } catch (e) {}
    }
  }

  function storageGet(key, fallback) {
    try {
      if (isDouyin && typeof tt.getStorageSync === 'function') {
        var raw = tt.getStorageSync(key);
        if (raw !== '' && raw !== undefined && raw !== null) {
          return typeof raw === 'string' ? JSON.parse(raw) : raw;
        }
      } else if (typeof localStorage !== 'undefined') {
        var val = localStorage.getItem(key);
        if (val !== null) return JSON.parse(val);
      }
    } catch (e) {}
    return fallback;
  }

  function storageSet(key, value) {
    try {
      var str = JSON.stringify(value);
      if (isDouyin && typeof tt.setStorageSync === 'function') {
        tt.setStorageSync(key, str);
      } else if (typeof localStorage !== 'undefined') {
        localStorage.setItem(key, str);
      }
    } catch (e) {}
  }

  function share(options) {
    var title = (options && options.title) || '越切越上头！看看我切出了什么神仙画质';
    if (isDouyin && typeof tt.shareAppMessage === 'function') {
      var payload = {
        title: title,
        desc: (options && options.desc) || '解压切豆小游戏，一刀一刀切出高清大图！',
        success: options && options.onSuccess,
        fail: options && options.onFail
      };
      if (recordedVideoPath) {
        payload.channel = 'video';
        payload.extra = { videoPath: recordedVideoPath, videoTopics: ['切豆解压', '腹肌拼豆', '抖音小游戏'] };
      }
      tt.shareAppMessage(payload);
      return true;
    }
    if (typeof navigator !== 'undefined' && navigator.share) {
      navigator.share({ title: title, text: '快来体验切豆解压小游戏！' }).catch(function () {});
      return true;
    }
    return false;
  }

  function initRecorder(onStateChange) {
    if (!isDouyin || typeof tt.getGameRecorderManager !== 'function') return;
    try {
      recorderManager = tt.getGameRecorderManager();
      recorderManager.onStart(function () {
        isRecording = true;
        recordedVideoPath = null;
        if (onStateChange) onStateChange(true);
      });
      recorderManager.onStop(function (res) {
        isRecording = false;
        recordedVideoPath = res && res.videoPath ? res.videoPath : null;
        if (onStateChange) onStateChange(false, recordedVideoPath);
      });
      recorderManager.onError(function () {
        isRecording = false;
        if (onStateChange) onStateChange(false);
      });
    } catch (e) {}
  }

  function toggleRecording() {
    if (!recorderManager) return false;
    try {
      if (isRecording) {
        recorderManager.stop();
      } else {
        recorderManager.start({ duration: 60 });
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  // Rewarded video ad wrapper (configure real Douyin adUnitId before publishing)
  function showRewardedAd(adUnitId, onReward, onFail) {
    if (isDouyin && adUnitId && typeof tt.createRewardedVideoAd === 'function') {
      try {
        var ad = tt.createRewardedVideoAd({ adUnitId: adUnitId });
        var closeHandler = function (res) {
          ad.offClose(closeHandler);
          if (res && res.isEnded) {
            if (onReward) onReward();
          } else if (onFail) {
            onFail();
          }
        };
        ad.onClose(closeHandler);
        ad.show().catch(function () {
          ad.load().then(function () { return ad.show(); }).catch(function () {
            if (onReward) onReward();
          });
        });
        return;
      } catch (e) {}
    }
    // Dev/preview graceful unlock
    if (onReward) onReward();
  }

  function bindInput(canvas, handlers) {
    if (isDouyin) {
      tt.onTouchStart(function (e) {
        var t = e.touches && e.touches[0];
        if (t && handlers.onStart) handlers.onStart(t.clientX, t.clientY, t.identifier || 0);
      });
      tt.onTouchMove(function (e) {
        var t = e.touches && e.touches[0];
        if (t && handlers.onMove) handlers.onMove(t.clientX, t.clientY, t.identifier || 0);
      });
      tt.onTouchEnd(function (e) {
        var t = (e.changedTouches && e.changedTouches[0]) || (e.touches && e.touches[0]);
        if (handlers.onEnd) handlers.onEnd(t ? t.clientX : 0, t ? t.clientY : 0, t ? t.identifier || 0 : 0);
      });
      tt.onTouchCancel(function (e) {
        var t = e.changedTouches && e.changedTouches[0];
        if (handlers.onEnd) handlers.onEnd(t ? t.clientX : 0, t ? t.clientY : 0, t ? t.identifier || 0 : 0);
      });
      return;
    }

    var activePointerId = null;

    function toLocal(clientX, clientY) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: clientX - rect.left,
        y: clientY - rect.top
      };
    }

    if (window.PointerEvent) {
      canvas.addEventListener('pointerdown', function (e) {
        if (activePointerId !== null && activePointerId !== e.pointerId) return;
        activePointerId = e.pointerId;
        if (e.pointerType !== 'touch' && canvas.setPointerCapture) {
          try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
        }
        var pt = toLocal(e.clientX, e.clientY);
        if (handlers.onStart) handlers.onStart(pt.x, pt.y, e.pointerId);
      });
      canvas.addEventListener('pointermove', function (e) {
        if (activePointerId !== e.pointerId) return;
        var pt = toLocal(e.clientX, e.clientY);
        if (handlers.onMove) handlers.onMove(pt.x, pt.y, e.pointerId);
      });
      var endPointer = function (e) {
        if (activePointerId !== e.pointerId) return;
        activePointerId = null;
        var pt = toLocal(e.clientX, e.clientY);
        if (handlers.onEnd) handlers.onEnd(pt.x, pt.y, e.pointerId);
      };
      canvas.addEventListener('pointerup', endPointer);
      canvas.addEventListener('pointercancel', endPointer);
    } else {
      var mouseDown = false;
      canvas.addEventListener('mousedown', function (e) {
        mouseDown = true;
        var pt = toLocal(e.clientX, e.clientY);
        if (handlers.onStart) handlers.onStart(pt.x, pt.y, 0);
      });
      window.addEventListener('mousemove', function (e) {
        if (!mouseDown) return;
        var pt = toLocal(e.clientX, e.clientY);
        if (handlers.onMove) handlers.onMove(pt.x, pt.y, 0);
      });
      window.addEventListener('mouseup', function (e) {
        if (!mouseDown) return;
        mouseDown = false;
        var pt = toLocal(e.clientX, e.clientY);
        if (handlers.onEnd) handlers.onEnd(pt.x, pt.y, 0);
      });
    }

    if (handlers.onClick) {
      canvas.addEventListener('click', function (e) {
        var pt = toLocal(e.clientX, e.clientY);
        handlers.onClick(pt.x, pt.y);
      });
    }
  }

  function now() {
    return typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
  }

  return {
    isDouyin: isDouyin,
    now: now,
    getMainCanvas: getMainCanvas,
    createOffscreenCanvas: createOffscreenCanvas,
    getSystemInfo: getSystemInfo,
    loadImage: loadImage,
    chooseImage: chooseImage,
    vibrate: vibrate,
    storageGet: storageGet,
    storageSet: storageSet,
    share: share,
    initRecorder: initRecorder,
    toggleRecording: toggleRecording,
    isRecording: function () { return isRecording; },
    showRewardedAd: showRewardedAd,
    bindInput: bindInput
  };
});
