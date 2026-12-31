(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./platform'));
  } else {
    root.PixelSlice = root.PixelSlice || {};
    root.PixelSlice.Audio = factory(root.PixelSlice.Platform);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Platform) {
  'use strict';

  var muted = false;
  var webCtx = null;
  var buffers = {};
  var douyinPools = {};
  var initialized = false;
  var lastSliceSoundAt = 0;

  var SOUND_FILES = {
    slice_1: 'assets/audio/slice_1.wav',
    slice_2: 'assets/audio/slice_2.wav',
    slice_3: 'assets/audio/slice_3.wav',
    stage_up: 'assets/audio/stage_up.wav',
    complete: 'assets/audio/complete.wav'
  };

  function init() {
    if (initialized) return;
    initialized = true;

    if (Platform.isDouyin) {
      // Create pooled InnerAudioContext instances for crisp overlapping ASMR chops
      ['slice_1', 'slice_2', 'slice_3'].forEach(function (key) {
        douyinPools[key] = [];
        for (var i = 0; i < 3; i++) {
          var ctx = tt.createInnerAudioContext();
          ctx.src = SOUND_FILES[key];
          ctx.volume = 0.72;
          douyinPools[key].push(ctx);
        }
      });
      ['stage_up', 'complete'].forEach(function (key) {
        var ctx = tt.createInnerAudioContext();
        ctx.src = SOUND_FILES[key];
        ctx.volume = 0.8;
        douyinPools[key] = [ctx];
      });
      return;
    }

    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      try {
        webCtx = new AudioCtx();
      } catch (e) {
        webCtx = null;
      }
    }

    // Defer WAV buffer preload slightly so Level 1 image gets 100% network priority on boot!
    // (Real-time procedural WebAudio synth covers any early slices with 0ms latency.)
    if (webCtx && typeof fetch === 'function' && window.location.protocol !== 'file:') {
      setTimeout(function () {
        Object.keys(SOUND_FILES).forEach(function (key) {
          fetch(SOUND_FILES[key])
            .then(function (r) { return r.ok ? r.arrayBuffer() : null; })
            .then(function (ab) {
              if (!ab) return;
              webCtx.decodeAudioData(ab, function (decoded) {
                buffers[key] = decoded;
              }, function () {});
            })
            .catch(function () {});
        });
      }, 650);
    }
  }

  function unlock() {
    if (!initialized) init();
    if (webCtx && webCtx.state === 'suspended') {
      webCtx.resume().catch(function () {});
    }
  }

  function setMuted(val) {
    muted = !!val;
  }

  function isMuted() {
    return muted;
  }

  // Fallback real-time procedural ASMR "Duang + Chop" synthesis for browser (0ms instant!)
  function synthSliceWeb(pitchRate, crispness, duangAmt) {
    if (!webCtx) return;
    var now = webCtx.currentTime;
    var osc = webCtx.createOscillator();
    var gain = webCtx.createGain();
    var baseFreq = (duangAmt > 0.5 ? 230 : 320) * pitchRate;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseFreq * 1.85, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(85, baseFreq * 0.78), now + 0.042);

    // Playful "DUANG" jelly pitch bounce on large/medium slabs!
    if (duangAmt > 0.35) {
      osc.frequency.linearRampToValueAtTime(baseFreq * 1.16, now + 0.075);
      osc.frequency.linearRampToValueAtTime(baseFreq * 0.88, now + 0.112);
      osc.frequency.linearRampToValueAtTime(baseFreq * 1.04, now + 0.145);
    }

    var decayDur = duangAmt > 0.35 ? 0.165 : 0.08;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + decayDur);

    osc.connect(gain);
    gain.connect(webCtx.destination);
    osc.start(now);
    osc.stop(now + decayDur + 0.01);

    // Crisp forged steel blade slice transient
    var len = Math.floor(webCtx.sampleRate * 0.045);
    var noiseBuf = webCtx.createBuffer(1, len, webCtx.sampleRate);
    var data = noiseBuf.getChannelData(0);
    for (var i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
    }
    var src = webCtx.createBufferSource();
    src.buffer = noiseBuf;
    var filter = webCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2100 * pitchRate;
    filter.Q.value = 1.6;
    var nGain = webCtx.createGain();
    nGain.gain.setValueAtTime(0.20 * crispness, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(webCtx.destination);
    src.start(now);
  }

  function synthChimeWeb(notes) {
    if (!webCtx) return;
    var now = webCtx.currentTime;
    notes.forEach(function (n) {
      var osc = webCtx.createOscillator();
      var gain = webCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.f, now + n.t);
      gain.gain.setValueAtTime(0.0001, now + n.t);
      gain.gain.linearRampToValueAtTime(0.16, now + n.t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + n.t + n.d);
      osc.connect(gain);
      gain.connect(webCtx.destination);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.02);
    });
  }

  var poolCursor = 0;

  function playSlice(combo, densityRatio) {
    if (muted) return;
    unlock();
    var now = Date.now();
    if (now - lastSliceSoundAt < 26) return;
    lastSliceSoundAt = now;

    // Higher resolution & higher combo subtly raise ASMR crispness & pitch
    var clampedCombo = Math.min(combo || 1, 24);
    var pitch = 0.90 + (densityRatio || 0) * 0.25 + (clampedCombo - 1) * 0.015;
    var key = densityRatio > 0.62 ? 'slice_3' : densityRatio > 0.28 ? 'slice_2' : 'slice_1';

    if (Platform.isDouyin) {
      var pool = douyinPools[key];
      if (!pool || !pool.length) return;
      var ctx = pool[poolCursor % pool.length];
      poolCursor++;
      try {
        ctx.stop();
        if (typeof ctx.playbackRate === 'number') {
          ctx.playbackRate = Math.min(1.5, Math.max(0.85, pitch));
        }
        ctx.play();
      } catch (e) {}
      return;
    }

    if (webCtx && buffers[key]) {
      var src = webCtx.createBufferSource();
      src.buffer = buffers[key];
      src.playbackRate.value = Math.min(1.55, Math.max(0.85, pitch));
      var g = webCtx.createGain();
      g.gain.value = 0.58;
      src.connect(g);
      g.connect(webCtx.destination);
      src.start(0);
    } else if (webCtx) {
      var duangAmt = densityRatio < 0.35 ? 1.0 : densityRatio < 0.65 ? 0.55 : 0.15;
      synthSliceWeb(pitch, 0.85 + (densityRatio || 0) * 0.4, duangAmt);
    }
  }

  function playStageUp() {
    if (muted) return;
    unlock();
    if (Platform.isDouyin) {
      var ctx = douyinPools.stage_up && douyinPools.stage_up[0];
      if (ctx) {
        try { ctx.stop(); ctx.play(); } catch (e) {}
      }
      return;
    }
    if (webCtx && buffers.stage_up) {
      var src = webCtx.createBufferSource();
      src.buffer = buffers.stage_up;
      var g = webCtx.createGain();
      g.gain.value = 0.5;
      src.connect(g);
      g.connect(webCtx.destination);
      src.start(0);
    } else if (webCtx) {
      synthChimeWeb([
        { f: 587.33, t: 0, d: 0.16 },
        { f: 880.0, t: 0.055, d: 0.22 }
      ]);
    }
  }

  function playComplete() {
    if (muted) return;
    unlock();
    if (Platform.isDouyin) {
      var ctx = douyinPools.complete && douyinPools.complete[0];
      if (ctx) {
        try { ctx.stop(); ctx.play(); } catch (e) {}
      }
      return;
    }
    if (webCtx && buffers.complete) {
      var src = webCtx.createBufferSource();
      src.buffer = buffers.complete;
      var g = webCtx.createGain();
      g.gain.value = 0.65;
      src.connect(g);
      g.connect(webCtx.destination);
      src.start(0);
    } else if (webCtx) {
      synthChimeWeb([
        { f: 523.25, t: 0.0, d: 0.35 },
        { f: 659.25, t: 0.08, d: 0.35 },
        { f: 783.99, t: 0.16, d: 0.38 },
        { f: 1046.5, t: 0.25, d: 0.45 },
        { f: 1318.5, t: 0.35, d: 0.55 }
      ]);
    }
  }

  return {
    init: init,
    unlock: unlock,
    setMuted: setMuted,
    isMuted: isMuted,
    playSlice: playSlice,
    playStageUp: playStageUp,
    playComplete: playComplete
  };
});
