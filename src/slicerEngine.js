(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PixelSlice = root.PixelSlice || {};
    root.PixelSlice.SlicerEngine = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /**
   * Core subdivision grid engine.
   * Maintains independent normalized interval arrays `cols` and `rows`.
   * Slicing a row/col splits that interval in half (doubling local pixel density),
   * exactly producing the viral "#切豆" progressive high-resolution effect.
   */
  function safeNow() {
    return typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
  }

  function createEngine(maxLevel) {
    var state = {
      maxLevel: maxLevel || 7, // 2^7 = 128 => 128x128 (16,384 ultra-sharp beads)
      cols: [],
      rows: [],
      totalCutsDone: 0,
      totalCutsTarget: 0,
      completed: false,
      completedAt: 0,
      preferredAxis: 'h',
      autoCursor: 0,
      combo: 0,
      lastCutAt: 0,
      activeCuts: [], // Active blade + physical half-separation animations
      pendingQueue: [], // Queued multi-cut bursts from fast swipes
      gridVersion: 0 // Incremented whenever intervals change (for renderer cache)
    };

    function reset(newMaxLevel) {
      if (typeof newMaxLevel === 'number') {
        state.maxLevel = newMaxLevel;
      }
      var targetPerAxis = Math.pow(2, state.maxLevel);
      state.cols = [{ a: 0, b: 1, level: 0, birth: 0 }];
      state.rows = [{ a: 0, b: 1, level: 0, birth: 0 }];
      state.totalCutsDone = 0;
      state.totalCutsTarget = (targetPerAxis - 1) * 2;
      state.completed = false;
      state.completedAt = 0;
      state.preferredAxis = 'v'; // First cut vertical or horizontal — freely overridden by swipe
      state.autoCursor = 0;
      state.combo = 0;
      state.lastCutAt = 0;
      state.activeCuts = [];
      state.pendingQueue = [];
      state.gridVersion++;
    }

    function getMinLevel(intervals) {
      var minL = state.maxLevel;
      for (var i = 0; i < intervals.length; i++) {
        if (intervals[i].level < minL) minL = intervals[i].level;
      }
      return minL;
    }

    function hasUncutOnAxis(axis) {
      var list = axis === 'h' ? state.rows : state.cols;
      return getMinLevel(list) < state.maxLevel;
    }

    function getSuggestedAxis() {
      var minCol = getMinLevel(state.cols);
      var minRow = getMinLevel(state.rows);
      if (minCol >= state.maxLevel && minRow >= state.maxLevel) return null;
      if (minRow >= state.maxLevel) return 'v';
      if (minCol >= state.maxLevel) return 'h';
      // Keep H and V nicely balanced, finishing whichever pass is currently in-progress
      var colsInProgress = hasPartialPass(state.cols, minCol);
      var rowsInProgress = hasPartialPass(state.rows, minRow);
      if (rowsInProgress && !colsInProgress) return 'h';
      if (colsInProgress && !rowsInProgress) return 'v';
      if (minCol < minRow) return 'v';
      if (minRow < minCol) return 'h';
      return state.preferredAxis;
    }

    function hasPartialPass(intervals, minLvl) {
      if (minLvl >= state.maxLevel) return false;
      var hasHigher = false;
      for (var i = 0; i < intervals.length; i++) {
        if (intervals[i].level > minLvl) {
          hasHigher = true;
          break;
        }
      }
      return hasHigher;
    }

    /**
     * Returns the next suggested cut guide line { axis, pos, index } for subtle UI hint.
     */
    function getNextGuide() {
      if (state.completed) return null;
      var axis = getSuggestedAxis();
      if (!axis) return null;
      var list = axis === 'h' ? state.rows : state.cols;
      var minLvl = getMinLevel(list);
      // Pick first uncut interval (or center-most when very early)
      for (var i = 0; i < list.length; i++) {
        if (list[i].level === minLvl) {
          return {
            axis: axis,
            pos: (list[i].a + list[i].b) * 0.5,
            level: minLvl
          };
        }
      }
      return null;
    }

    /**
     * Performs ONE crisp subdivision cut along `requestedAxis` ('h' or 'v').
     * If `normPos` is provided (from manual swipe), picks the coarsest interval nearest `normPos`.
     * If `sequential` is true (from hold-to-auto-slice), marches smoothly strip-by-strip.
     */
    function performSingleCut(requestedAxis, normPos, opts) {
      if (state.completed) return null;
      opts = opts || {};
      var now = opts.now || safeNow();

      var axis = requestedAxis;
      if (!axis || !hasUncutOnAxis(axis)) {
        axis = getSuggestedAxis();
      }
      if (!axis) return null;

      // Prevent extreme aspect skew (> 2 levels ahead) unless the other axis is maxed
      var otherAxis = axis === 'h' ? 'v' : 'h';
      var myMin = getMinLevel(axis === 'h' ? state.rows : state.cols);
      var otherMin = getMinLevel(otherAxis === 'h' ? state.rows : state.cols);
      if (myMin >= otherMin + 2 && otherMin < state.maxLevel) {
        axis = otherAxis;
        myMin = otherMin;
      }

      var list = axis === 'h' ? state.rows : state.cols;
      var minLvlBefore = getMinLevel(list);
      if (minLvlBefore >= state.maxLevel) return null;

      var targetIdx = -1;
      if (opts.sequential) {
        // March cleanly from bottom-to-top or top-to-bottom (just like reference image 2!)
        if (opts.reverse) {
          for (var j = list.length - 1; j >= 0; j--) {
            if (list[j].level === minLvlBefore) {
              targetIdx = j;
              break;
            }
          }
        } else {
          for (var i = 0; i < list.length; i++) {
            if (list[i].level === minLvlBefore) {
              targetIdx = i;
              break;
            }
          }
        }
      } else {
        // Pick coarsest interval closest to player's swipe position
        var bestDist = Infinity;
        var p = typeof normPos === 'number' ? normPos : 0.5;
        for (var k = 0; k < list.length; k++) {
          if (list[k].level !== minLvlBefore) continue;
          var midK = (list[k].a + list[k].b) * 0.5;
          var dist = Math.abs(midK - p);
          if (dist < bestDist) {
            bestDist = dist;
            targetIdx = k;
          }
        }
      }

      if (targetIdx === -1) return null;

      var item = list[targetIdx];
      var mid = (item.a + item.b) * 0.5;
      var nextLvl = item.level + 1;

      list.splice(
        targetIdx,
        1,
        { a: item.a, b: mid, level: nextLvl, birth: now },
        { a: mid, b: item.b, level: nextLvl, birth: now }
      );

      state.totalCutsDone++;
      state.gridVersion++;

      // Combo tracking
      if (now - state.lastCutAt < 950) {
        state.combo++;
      } else {
        state.combo = 1;
      }
      state.lastCutAt = now;

      // Check if this pass just finished (stage up!)
      var minLvlAfter = getMinLevel(list);
      var stageUp = minLvlAfter > minLvlBefore;
      if (stageUp) {
        state.preferredAxis = axis === 'h' ? 'v' : 'h';
      }

      // Check full completion
      var doneCols = getMinLevel(state.cols) >= state.maxLevel;
      var doneRows = getMinLevel(state.rows) >= state.maxLevel;
      var justCompleted = false;
      if (doneCols && doneRows) {
        state.completed = true;
        state.completedAt = now;
        state.pendingQueue = [];
        justCompleted = true;
      }

      // Separate crisp 3D knife chop duration vs lingering spring "duang-duang" jelly wobble duration!
      var bladeDuration = minLvlBefore <= 1 ? 300 : minLvlBefore <= 3 ? 240 : 185;
      var wobbleDuration = minLvlBefore <= 1 ? 780 : minLvlBefore <= 3 ? 680 : 580;
      var spreadPx = minLvlBefore === 0 ? 22 : minLvlBefore === 1 ? 17 : minLvlBefore === 2 ? 14 : minLvlBefore === 3 ? 11.5 : minLvlBefore === 4 ? 9.5 : 7.5;

      var cutEffect = {
        axis: axis,
        pos: mid,
        dir: opts.dir || 1,
        level: minLvlBefore,
        time: now,
        duration: wobbleDuration,
        bladeDuration: bladeDuration,
        spreadPx: spreadPx
      };
      state.activeCuts.push(cutEffect);
      if (state.activeCuts.length > 8) {
        state.activeCuts.shift();
      }

      return {
        axis: axis,
        pos: mid,
        level: minLvlBefore,
        combo: state.combo,
        stageUp: stageUp,
        justCompleted: justCompleted,
        densityRatio: getProgress(),
        cutEffect: cutEffect
      };
    }

    /**
     * Triggered by a player's manual swipe.
     * In early levels: 1 exact tactile cut right where they swiped.
     * In dense stages: 1 crisp cut immediately + rapid follow-through burst so swiping stays exhilarating!
     */
    function triggerSwipe(axis, normPos, dir, now) {
      if (state.completed) return [];
      now = now || safeNow();

      var list = axis === 'h' ? state.rows : state.cols;
      var curLvl = getMinLevel(list);
      if (curLvl >= state.maxLevel) {
        axis = axis === 'h' ? 'v' : 'h';
        list = axis === 'h' ? state.rows : state.cols;
        curLvl = getMinLevel(list);
      }

      var first = performSingleCut(axis, normPos, { dir: dir, now: now, sequential: false });
      if (!first) return [];

      // Determine satisfying burst follow-up cuts at high density
      // Levels 5 (32->64) & 6 (64->128) fire brisk multi-strip waves so 128x128 feels super snappy!
      var extraCount = 0;
      var spacingMs = 45;
      var batchSize = 1;
      if (curLvl === 3) {
        extraCount = 2; // 8 -> 16: 3 rapid cuts per swipe
        spacingMs = 44;
      } else if (curLvl === 4) {
        extraCount = 4; // 16 -> 32: 5 rapid cuts per swipe
        spacingMs = 34;
      } else if (curLvl === 5) {
        extraCount = 6; // 32 -> 64: 14 strips in brisk waves
        spacingMs = 26;
        batchSize = 2;
      } else if (curLvl >= 6) {
        extraCount = 7; // 64 -> 128: ultra-sharp fine pass in razor-fast waves
        spacingMs = 22;
        batchSize = 4;
      }

      for (var i = 1; i <= extraCount; i++) {
        state.pendingQueue.push({
          dueAt: now + i * spacingMs,
          axis: axis,
          normPos: normPos,
          dir: i % 2 === 0 ? dir : -dir,
          sequential: false,
          batchSize: batchSize
        });
      }

      return [first];
    }

    /**
     * Performs a wave of `count` adjacent cuts in a single frame (for silky 64->128 ASMR passes).
     */
    function performWaveCut(axis, normPos, count, opts) {
      var lastRes = null;
      var stageUp = false;
      var justCompleted = false;
      var n = Math.max(1, count || 1);
      for (var i = 0; i < n; i++) {
        if (state.completed) break;
        var res = performSingleCut(axis, normPos, opts);
        if (!res) break;
        lastRes = res;
        if (res.stageUp) {
          stageUp = true;
          break; // Stop cleanly at pass boundary so H/V switch feels crisp
        }
        if (res.justCompleted) {
          justCompleted = true;
          break;
        }
      }
      if (lastRes) {
        lastRes.stageUp = stageUp;
        lastRes.justCompleted = justCompleted;
      }
      return lastRes;
    }

    /**
     * Drains queued burst cuts & prunes finished blade animations.
     */
    function update(now) {
      var results = [];
      if (state.pendingQueue.length > 0 && !state.completed) {
        while (state.pendingQueue.length > 0 && state.pendingQueue[0].dueAt <= now) {
          var item = state.pendingQueue.shift();
          var res = item.batchSize > 1
            ? performWaveCut(item.axis, item.normPos, item.batchSize, {
                dir: item.dir,
                now: now,
                sequential: item.sequential
              })
            : performSingleCut(item.axis, item.normPos, {
                dir: item.dir,
                now: now,
                sequential: item.sequential
              });
          if (res) results.push(res);
          if (state.completed) break;
        }
      }

      // Decay combo if idle
      if (state.combo > 0 && now - state.lastCutAt > 1200) {
        state.combo = 0;
      }

      // Prune expired cut animations
      for (var i = state.activeCuts.length - 1; i >= 0; i--) {
        if (now - state.activeCuts[i].time > state.activeCuts[i].duration + 90) {
          state.activeCuts.splice(i, 1);
        }
      }

      return results;
    }

    /**
     * Auto-slice interval (ms) & batch size when holding down for ASMR rapid slice mode.
     * Starts deliberate on big chunky slabs, accelerates smoothly to rhythmic "哒哒哒哒" all the way to 128x128!
     */
    function getHoldStepConfig() {
      var axis = getSuggestedAxis() || 'h';
      var lvl = getMinLevel(axis === 'h' ? state.rows : state.cols);
      if (lvl === 0) return { intervalMs: 250, batch: 1 };
      if (lvl === 1) return { intervalMs: 195, batch: 1 };
      if (lvl === 2) return { intervalMs: 135, batch: 1 };
      if (lvl === 3) return { intervalMs: 82, batch: 1 };
      if (lvl === 4) return { intervalMs: 48, batch: 1 };
      if (lvl === 5) return { intervalMs: 32, batch: 2 };
      return { intervalMs: 26, batch: 4 }; // Level 6 (64->128): 16 razor-crisp waves per axis
    }

    function getHoldIntervalMs() {
      return getHoldStepConfig().intervalMs;
    }

    /**
     * Perceptual clarity progress in [0, 1] combining log-density & linear cut ratio
     * so early cuts feel meaningfully rewarding and final cut hits exact 1.0.
     */
    function getProgress() {
      if (state.completed) return 1;
      if (state.totalCutsTarget <= 0) return 0;
      var linear = state.totalCutsDone / state.totalCutsTarget;
      var logProg =
        Math.log(Math.max(1, state.cols.length * state.rows.length)) /
        Math.log(Math.pow(2, state.maxLevel * 2));
      return Math.min(0.999, logProg * 0.55 + linear * 0.45);
    }

    function getResolutionLabel() {
      return state.cols.length + '×' + state.rows.length;
    }

    function getTargetResolutionLabel() {
      var n = Math.pow(2, state.maxLevel);
      return n + '×' + n;
    }

    reset(maxLevel || 6);

    return {
      state: state,
      reset: reset,
      performSingleCut: performSingleCut,
      performWaveCut: performWaveCut,
      triggerSwipe: triggerSwipe,
      update: update,
      getSuggestedAxis: getSuggestedAxis,
      getNextGuide: getNextGuide,
      getHoldIntervalMs: getHoldIntervalMs,
      getHoldStepConfig: getHoldStepConfig,
      getProgress: getProgress,
      getResolutionLabel: getResolutionLabel,
      getTargetResolutionLabel: getTargetResolutionLabel
    };
  }

  return {
    createEngine: createEngine
  };
});
