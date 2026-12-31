(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./platform'));
  } else {
    root.PixelSlice = root.PixelSlice || {};
    root.PixelSlice.Jelly = factory(root.PixelSlice.Platform);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Platform) {
  'use strict';

  function unit(x) {
    return Math.min(1, Math.max(x, 0));
  }

  function face(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // Rectangular light reflected in a curved surface. The highlights taper off
  // toward the flat part of the slab and bend around the corners.
  function reflections(ctx, w, h, r) {
    ctx.save();
    ctx.lineCap = 'round';
    var fade = ctx.createLinearGradient(0, 0, w, h);
    fade.addColorStop(0, 'rgba(255,255,255,.84)');
    fade.addColorStop(.32, 'rgba(255,255,255,.06)');
    fade.addColorStop(.64, 'rgba(255,255,255,0)');
    fade.addColorStop(1, 'rgba(255,252,228,.66)');
    var inset = r * .1;
    face(ctx, inset, inset, w - 2 * inset, h - 2 * inset, r - inset);
    ctx.strokeStyle = fade;
    ctx.lineWidth = r * .046;
    ctx.stroke();

    function streak(width, alpha, start, end, y) {
      var g = ctx.createLinearGradient(start, 0, end, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(.25, 'rgba(255,255,255,' + alpha + ')');
      g.addColorStop(.77, 'rgba(255,255,255,' + alpha * .82 + ')');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(start, y + .18 * r);
      ctx.bezierCurveTo(start + r * .35, y - r * .08, end - r * .44, y, end, y + .02 * r);
      ctx.stroke();
    }
    streak(.22 * r, .16, r * .46, w * .76, r * .46);
    streak(.068 * r, .95, r * .55, Math.max(r * 1.8, w * .47), r * .35);
    ctx.strokeStyle = 'rgba(255,255,255,.9)';
    ctx.lineWidth = r * .102;
    ctx.beginPath();
    ctx.arc(r, r, r * .66, Math.PI * 1.06, Math.PI * 1.34);
    ctx.stroke();
    ctx.lineWidth = r * .057;
    ctx.strokeStyle = 'rgba(255,255,255,.7)';
    ctx.beginPath();
    ctx.moveTo(r * .32, r * 1.16);
    ctx.quadraticCurveTo(r * .29, r * 1.48, r * .32, Math.max(r * 1.61, h * .38));
    ctx.stroke();
    // The reflected window on the opposite edge is broken by the meniscus.
    ctx.strokeStyle = 'rgba(255,255,252,.82)';
    ctx.lineWidth = r * .049;
    ctx.beginPath();
    ctx.arc(w - r, h - r, r * .78, .08, 1.12);
    ctx.stroke();
    ctx.lineWidth = r * .083;
    ctx.beginPath();
    ctx.arc(w - r, h - r, r * .76, 1.31, 1.5);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    ctx.beginPath();
    ctx.ellipse(w - r * .26, r * 1.3, .036 * r, r * .27, .03, 0, 2 * Math.PI);
    ctx.fill();
    ctx.restore();
  }

  // One light map per aspect ratio. The distance to the rounded perimeter
  // controls transmission, the dark inner rim and the lower caustic.
  function makeLens(w, h) {
    var lens = Platform.createOffscreenCanvas(w, h);
    var ctx = lens.getContext('2d');
    var img = ctx.createImageData(w, h);
    var pixels = img.data;
    var r = Math.min(w, h) * .21;
    for (var y = 0; y < h; y++) {
      var v = (y + .5) / h;
      var dy = Math.abs(y + .5 - h * .5) - h * .5 + r;
      for (var x = 0; x < w; x++) {
        var u = (x + .5) / w;
        var dx = Math.abs(x + .5 - w * .5) - w * .5 + r;
        var px = Math.max(dx, 0);
        var py = Math.max(dy, 0);
        var dist = r - Math.sqrt(px * px + py * py) - Math.min(0, Math.max(dx, dy));
        if (dist < 0) continue;
        var d = dist / r;
        var edge = unit(1 - d);
        var bevel = edge * edge;
        var sun = unit(1.12 - u * .62 - v * .84);
        var ripple = .045 * Math.sin(13 * u + v * 7) + .032 * Math.sin(16 * v - 9 * u);
        var focus = (d - .32 - ripple) * 8;
        var rim = (d - .12) * 13;
        var window = unit(1 - (v + .18 * u + .03 * ripple) * 3.9);
        var bounce = unit(1 - 1.7 * Math.abs(u + .54 * v - 1.16));
        var light = (.1 + .31 * sun) * bevel + .22 * window + .1 * sun * sun;
        var glow = (.04 + .41 * v * v) / (1 + focus * focus) + .24 * v * v * bounce;
        var dark = .24 / (1 + rim * rim) + .08 * edge + .09 * (1 - v);
        // Keep the body colour visible through the rim, including at grazing angles.
        var a = light + glow + dark;
        var i = (y * w + x) * 4;
        pixels[i] = (255 * light + 255 * glow + 81 * dark) / a;
        pixels[i + 1] = (255 * light + 233 * glow + 1 * dark) / a;
        pixels[i + 2] = (255 * light + 196 * glow + 48 * dark) / a;
        pixels[i + 3] = 255 * unit(a) * unit(dist);
      }
    }
    ctx.putImageData(img, 0, 0);
    reflections(ctx, w, h, r);
    return lens;
  }

  function makeBubbles() {
    var bubbles = Platform.createOffscreenCanvas(510, 654);
    var ctx = bubbles.getContext('2d');
    var seed = 1907;
    function random() {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    }
    // Positions are in photo space so bubbles stay inside their original piece.
    for (var i = 0; i < 166; i++) {
      var x = (random() * .92 + .04) * bubbles.width;
      var y = (random() * .92 + .04) * bubbles.height;
      var radius = .75 + Math.pow(random(), 6) * 8.5;
      var g = ctx.createRadialGradient(x, y, radius * .18, x, y, radius);
      g.addColorStop(0, 'rgba(255,232,219,.04)');
      g.addColorStop(.76, 'rgba(105,14,29,.18)');
      g.addColorStop(1, 'rgba(255,250,214,.5)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.89)';
      ctx.beginPath();
      ctx.arc(x - .32 * radius, y - .44 * radius, radius * .25, 0, Math.PI * 2);
      ctx.fill();
    }
    return bubbles;
  }

  function createMaterial() {
    var lenses = {};
    var bubbles;
    var micro;

    function lensFor(aspect) {
      // Subdivision only changes aspect by powers of two.
      var key = Math.round(Math.log(aspect / .78) / Math.LN2);
      if (!lenses[key]) {
        var longSide = key === 0 ? 512 : Math.abs(key) === 1 ? 408 : 256;
        lenses[key] = makeLens(Math.round(longSide * Math.min(1, aspect)),
          Math.round(longSide * Math.min(1, 1 / aspect)));
      }
      return lenses[key];
    }

    function beadTexture() {
      if (micro) return micro;
      micro = Platform.createOffscreenCanvas(40, 40);
      var ctx = micro.getContext('2d');
      ctx.fillStyle = 'rgba(24,8,14,.49)';
      ctx.fillRect(0, 0, 40, 40);
      ctx.globalCompositeOperation = 'destination-out';
      face(ctx, 1.2, 1.2, 37.6, 37.6, 8);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = .74;
      ctx.drawImage(lensFor(.78), 1, 1, 38, 38);
      return micro;
    }

    function drawTile(ctx, w, h, rgb, tint, col, row, now) {
      var size = Math.min(w, h);
      var depth = Math.min(size * .105, 14);
      var r = size * .21;
      var level = (col.level + row.level) * .5;
      var strength = unit(1 - level / 4.5);
      var lightness = (rgb.r * .3 + rgb.g * .55 + rgb.b * .15 - 128) * .65;
      var red = Math.round(rgb.r + (tint[0] + lightness - rgb.r) * strength);
      var green = Math.round(rgb.g + (tint[1] + lightness - rgb.g) * strength);
      var blue = Math.round(rgb.b + (tint[2] + lightness - rgb.b) * strength);
      var lens = lensFor(.78 * Math.pow(2, row.level - col.level));

      // Keep the skirt translucent and concentrate light just above the board.
      if (size > 36) {
        ctx.shadowColor = 'rgba(51,21,8,.24)';
        ctx.shadowBlur = depth * 1.15;
        ctx.shadowOffsetX = depth * .34;
        ctx.shadowOffsetY = depth * .74;
      }
      var base = 'rgb(' + red + ',' + green + ',' + blue + ')';
      var side = ctx.createLinearGradient(0, h - depth, 0, h + depth);
      side.addColorStop(0, 'rgba(' + red + ',' + green + ',' + blue + ',.38)');
      side.addColorStop(.48, base);
      side.addColorStop(.77, 'rgb(' + Math.round(red * .83 + 38) + ',' +
        Math.round(green * .83 + 18) + ',' + Math.round(blue * .83 + 14) + ')');
      side.addColorStop(.91, base);
      side.addColorStop(1, 'rgb(' + Math.round(red * .59) + ',' + Math.round(green * .43) + ',' + Math.round(blue * .55) + ')');
      ctx.fillStyle = side;
      face(ctx, 0, depth, w, h, r);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.shadowOffsetX = ctx.shadowOffsetY = ctx.shadowBlur = 0;

      ctx.globalAlpha = 1 - .31 * strength;
      ctx.fillStyle = base;
      if (size > 48) {
        var body = ctx.createRadialGradient(w * .65, h * .95, size * .028, w * .58, h * .84, h * .85);
        body.addColorStop(0, 'rgb(' + (red + 32) + ',' + (green + 68) + ',' + (blue + 14) + ')');
        body.addColorStop(.62, base);
        body.addColorStop(1, 'rgb(' + Math.round(red * .94) + ',' + Math.round(green * .77) +
          ',' + Math.round(blue * 1.08) + ')');
        ctx.fillStyle = body;
      }
      face(ctx, 0, 0, w, h, r);
      ctx.fill();
      ctx.globalAlpha = .59 + .41 * strength;
      ctx.drawImage(lens, 0, 0, w, h);
      if (size > 46) {
        if (!bubbles) bubbles = makeBubbles();
        ctx.clip();
        var drift = Math.sin(now * .0016) * 1.75;
        ctx.drawImage(bubbles, col.a * bubbles.width, row.a * bubbles.height,
          (col.b - col.a) * bubbles.width, (row.b - row.a) * bubbles.height, 0, drift, w, h);
      }
    }

    return { drawTile: drawTile, beadTexture: beadTexture };
  }

  return { createMaterial: createMaterial };
});
