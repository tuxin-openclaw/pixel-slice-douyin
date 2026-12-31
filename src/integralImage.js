(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./platform'));
  } else {
    root.PixelSlice = root.PixelSlice || {};
    root.PixelSlice.IntegralImage = factory(root.PixelSlice.Platform);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Platform) {
  'use strict';

  /**
   * Precomputes a 2D Summed-Area Table (Integral Image) from any source image,
   * center-cropped ("cover") to the target slab aspect ratio.
   * Allows exact O(1) average RGB queries for any rectangular tile [u0,u1] x [v0,v1].
   */
  function createFromImage(img, sampleW, sampleH) {
    var sw = sampleW || 512;
    var sh = sampleH || 640;

    // 1. Sample canvas for integral table
    var sampleCanvas = Platform.createOffscreenCanvas(sw, sh);
    var sctx = sampleCanvas.getContext('2d');

    var iw = img.naturalWidth || img.width || sw;
    var ih = img.naturalHeight || img.height || sh;

    // Center-crop ("cover") preserving portrait composition (slight upward bias for portraits)
    var targetRatio = sw / sh;
    var srcRatio = iw / ih;
    var sx = 0, sy = 0, cw = iw, ch = ih;
    if (srcRatio > targetRatio) {
      cw = ih * targetRatio;
      sx = (iw - cw) * 0.5;
    } else {
      ch = iw / targetRatio;
      sy = (ih - ch) * 0.35; // Keep upper torso/face well-framed
    }

    sctx.drawImage(img, sx, sy, cw, ch, 0, 0, sw, sh);
    var imgData = sctx.getImageData(0, 0, sw, sh).data;

    // 2. Also keep an ultra-crisp HD cropped preview canvas for "peek/toggle original"
    var hdW = Math.min(720, Math.max(540, sw));
    var hdH = Math.round(hdW / targetRatio);
    var hdCanvas = Platform.createOffscreenCanvas(hdW, hdH);
    var hctx = hdCanvas.getContext('2d');
    hctx.drawImage(img, sx, sy, cw, ch, 0, 0, hdW, hdH);

    // 3. Build Uint32 prefix sum tables (W+1) x (H+1)
    var stride = sw + 1;
    var len = stride * (sh + 1);
    var sumR = new Uint32Array(len);
    var sumG = new Uint32Array(len);
    var sumB = new Uint32Array(len);

    for (var y = 1; y <= sh; y++) {
      var rowSumR = 0;
      var rowSumG = 0;
      var rowSumB = 0;
      var imgRowOffset = (y - 1) * sw * 4;
      var curRow = y * stride;
      var prevRow = (y - 1) * stride;
      for (var x = 1; x <= sw; x++) {
        var p = imgRowOffset + (x - 1) * 4;
        rowSumR += imgData[p];
        rowSumG += imgData[p + 1];
        rowSumB += imgData[p + 2];

        sumR[curRow + x] = sumR[prevRow + x] + rowSumR;
        sumG[curRow + x] = sumG[prevRow + x] + rowSumG;
        sumB[curRow + x] = sumB[prevRow + x] + rowSumB;
      }
    }

    function getAverageRGB(u0, v0, u1, v1) {
      var x0 = Math.floor(u0 * sw);
      var x1 = Math.ceil(u1 * sw);
      var y0 = Math.floor(v0 * sh);
      var y1 = Math.ceil(v1 * sh);

      if (x0 < 0) x0 = 0;
      if (y0 < 0) y0 = 0;
      if (x1 > sw) x1 = sw;
      if (y1 > sh) y1 = sh;
      if (x1 <= x0) x1 = Math.min(sw, x0 + 1);
      if (y1 <= y0) y1 = Math.min(sh, y0 + 1);

      var area = (x1 - x0) * (y1 - y0);
      var i11 = y1 * stride + x1;
      var i01 = y1 * stride + x0;
      var i10 = y0 * stride + x1;
      var i00 = y0 * stride + x0;

      var r = (sumR[i11] - sumR[i01] - sumR[i10] + sumR[i00]) / area;
      var g = (sumG[i11] - sumG[i01] - sumG[i10] + sumG[i00]) / area;
      var b = (sumB[i11] - sumB[i01] - sumB[i10] + sumB[i00]) / area;

      return {
        r: Math.round(r),
        g: Math.round(g),
        b: Math.round(b)
      };
    }

    return {
      width: sw,
      height: sh,
      hdCanvas: hdCanvas,
      getAverageRGB: getAverageRGB
    };
  }

  return {
    createFromImage: createFromImage
  };
});
