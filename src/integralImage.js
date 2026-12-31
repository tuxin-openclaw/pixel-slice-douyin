(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./platform'));
  } else {
    root.PixelSlice = root.PixelSlice || {};
    root.PixelSlice.IntegralImage = factory(root.PixelSlice.Platform);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Platform) {
  'use strict';

  // Pure-JS base64 decoder (works identically on Douyin native JS runtime & all browsers)
  var B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  var B64_LUT = new Int16Array(128);
  for (var i = 0; i < 128; i++) B64_LUT[i] = -1;
  for (var j = 0; j < B64_CHARS.length; j++) B64_LUT[B64_CHARS.charCodeAt(j)] = j;

  function decodeBase64(str) {
    var len = str.length;
    var pad = 0;
    if (len > 0 && str.charCodeAt(len - 1) === 61) pad++;
    if (len > 1 && str.charCodeAt(len - 2) === 61) pad++;
    var outLen = ((len * 3) >> 2) - pad;
    var bytes = new Uint8Array(outLen);
    var p = 0;
    for (var k = 0; k < len; k += 4) {
      var a = B64_LUT[str.charCodeAt(k)] || 0;
      var b = B64_LUT[str.charCodeAt(k + 1)] || 0;
      var c = k + 2 < len ? (B64_LUT[str.charCodeAt(k + 2)] || 0) : 0;
      var d = k + 3 < len ? (B64_LUT[str.charCodeAt(k + 3)] || 0) : 0;
      var n = (a << 18) | (b << 12) | (c << 6) | d;
      if (p < outLen) bytes[p++] = (n >> 16) & 255;
      if (p < outLen) bytes[p++] = (n >> 8) & 255;
      if (p < outLen) bytes[p++] = n & 255;
    }
    return bytes;
  }

  function buildFromRGBArray(rgbBytes, sw, sh, channels, hdCanvas, isMicro) {
    var stride = sw + 1;
    var len = stride * (sh + 1);
    var sumR = new Uint32Array(len);
    var sumG = new Uint32Array(len);
    var sumB = new Uint32Array(len);

    for (var y = 1; y <= sh; y++) {
      var rowSumR = 0;
      var rowSumG = 0;
      var rowSumB = 0;
      var imgRowOffset = (y - 1) * sw * channels;
      var curRow = y * stride;
      var prevRow = (y - 1) * stride;
      for (var x = 1; x <= sw; x++) {
        var p = imgRowOffset + (x - 1) * channels;
        rowSumR += rgbBytes[p];
        rowSumG += rgbBytes[p + 1];
        rowSumB += rgbBytes[p + 2];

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
      isMicro: !!isMicro,
      hdCanvas: hdCanvas || null,
      getAverageRGB: getAverageRGB
    };
  }

  /**
   * 0ms synchronous instant IntegralImage from an embedded 16x16 base64 RGB micro-grid!
   * Produces mathematically exact colors for 1x1, 2x2, 4x4, 8x8, 16x16 while HD image streams silently!
   */
  function createFromMicroGrid(base64Str, gridSize) {
    var n = gridSize || 16;
    var rgb = decodeBase64(base64Str);
    return buildFromRGBArray(rgb, n, n, 3, null, true);
  }

  /**
   * Precomputes a 2D Summed-Area Table (Integral Image) from a full HD image,
   * center-cropped ("cover") to the target slab aspect ratio.
   */
  function createFromImage(img, sampleW, sampleH) {
    var sw = sampleW || 384;
    var sh = sampleH || 512;

    var sampleCanvas = Platform.createOffscreenCanvas(sw, sh);
    var sctx = sampleCanvas.getContext('2d');

    var iw = img.naturalWidth || img.width || sw;
    var ih = img.naturalHeight || img.height || sh;

    var targetRatio = sw / sh;
    var srcRatio = iw / ih;
    var sx = 0, sy = 0, cw = iw, ch = ih;
    if (srcRatio > targetRatio) {
      cw = ih * targetRatio;
      sx = (iw - cw) * 0.5;
    } else {
      ch = iw / targetRatio;
      sy = (ih - ch) * 0.35;
    }

    sctx.drawImage(img, sx, sy, cw, ch, 0, 0, sw, sh);
    var imgData = sctx.getImageData(0, 0, sw, sh).data;

    var hdW = Math.min(600, Math.max(420, iw));
    var hdH = Math.round(hdW / targetRatio);
    // The bundled 3:4 photos are already at display size.
    var hdCanvas = img;
    if (iw !== hdW || ih !== hdH || sx || sy) {
      hdCanvas = Platform.createOffscreenCanvas(hdW, hdH);
      hdCanvas.getContext('2d').drawImage(img, sx, sy, cw, ch, 0, 0, hdW, hdH);
    }

    return buildFromRGBArray(imgData, sw, sh, 4, hdCanvas, false);
  }

  /**
   * Builds a 6x8 mystery mosaic thumbnail canvas synchronously from a micro IntegralImage (0ms!).
   */
  function buildMosaicThumbFromIntegral(integral, tw, th) {
    var c = Platform.createOffscreenCanvas(tw, th);
    var ctx = c.getContext('2d');
    var cols = 6;
    var rows = 8;
    var cw = tw / cols;
    var ch = th / rows;
    for (var r = 0; r < rows; r++) {
      for (var col = 0; col < cols; col++) {
        var rgb = integral.getAverageRGB(col / cols, r / rows, (col + 1) / cols, (r + 1) / rows);
        ctx.fillStyle = 'rgb(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ')';
        ctx.fillRect(col * cw, r * ch, cw + 0.5, ch + 0.5);
      }
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 1;
    for (var c2 = 1; c2 < cols; c2++) {
      ctx.beginPath();
      ctx.moveTo(c2 * cw, 0);
      ctx.lineTo(c2 * cw, th);
      ctx.stroke();
    }
    for (var r2 = 1; r2 < rows; r2++) {
      ctx.beginPath();
      ctx.moveTo(0, r2 * ch);
      ctx.lineTo(tw, r2 * ch);
      ctx.stroke();
    }
    return c;
  }

  return {
    createFromImage: createFromImage,
    createFromMicroGrid: createFromMicroGrid,
    buildMosaicThumbFromIntegral: buildMosaicThumbFromIntegral
  };
});
