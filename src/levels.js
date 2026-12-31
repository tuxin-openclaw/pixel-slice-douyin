(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PixelSlice = root.PixelSlice || {};
    root.PixelSlice.Levels = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // Target resolutions: maxLevel=7 => 128x128 (16,384 ultra-sharp micro-beads!)
  // Curated Xiaohongshu aesthetic progression: lean youthful V-taper, candid smartphone atmosphere!
  var LEVELS = [
    {
      id: 1,
      title: '晴天晒腹',
      tag: '薄肌日常',
      subtitle: '日光窗边 · 华夫格白T',
      src: 'assets/levels/level_1.jpg',
      targetLevel: 7,
      accent: '#E8A855'
    },
    {
      id: 2,
      title: '镜前微光',
      tag: '宽肩窄腰',
      subtitle: '冷调镜拍 · 极致倒三角',
      src: 'assets/levels/level_2.jpg',
      targetLevel: 7,
      accent: '#7EA5B8'
    },
    {
      id: 3,
      title: '天台逆光',
      tag: '少年氛围',
      subtitle: '晴空剪影 · 绝美侧颜',
      src: 'assets/levels/level_3.jpg',
      targetLevel: 7,
      accent: '#6E9BC5'
    },
    {
      id: 4,
      title: '深夜铁馆',
      tag: '氛围天花板',
      subtitle: '掀衣侧颜 · 少年薄肌',
      src: 'assets/levels/level_4.jpg',
      targetLevel: 7,
      accent: '#9E7BFF'
    },
    {
      id: 5,
      title: '慵懒小憩',
      tag: '神秘氛围',
      subtitle: '暗调卧推 · 黑T遮脸',
      src: 'assets/levels/level_5.jpg',
      targetLevel: 7,
      accent: '#C99B53'
    },
    {
      id: 6,
      title: '宽肩大厨',
      tag: '终极反差',
      subtitle: '男妈妈做饭 · 宽肩围裙',
      src: 'assets/levels/level_6.jpg',
      targetLevel: 7,
      accent: '#FF6B7A'
    }
  ];

  var KNIFE_SKINS = [
    {
      id: 'steel',
      name: '精钢切豆刀',
      desc: '经典冷冽银刃',
      free: true,
      spineColor: '#D6DBE0',
      bodyTop: '#F7F9FB',
      bodyMid: '#C5CCD4',
      bodyBot: '#8D96A0',
      edgeGlow: '#FFFFFF',
      sparkColors: ['#FFFFFF', '#E5EEF5', '#C2D0DC']
    },
    {
      id: 'gold',
      name: '流光鎏金刃',
      desc: '奢华金辉刀光',
      free: true,
      spineColor: '#FFF3C4',
      bodyTop: '#FFE58F',
      bodyMid: '#D4A13B',
      bodyBot: '#8F6218',
      edgeGlow: '#FFFBE6',
      sparkColors: ['#FFF6CC', '#FFD666', '#FFA940']
    },
    {
      id: 'neon',
      name: '霓虹极光刃',
      desc: '赛博流光切片',
      free: false, // Showcase Douyin rewarded-ad unlock hook (instant unlock in preview)
      adUnitId: '',
      spineColor: '#D3F9FF',
      bodyTop: '#5CE1E6',
      bodyMid: '#4A7BFF',
      bodyBot: '#A855F7',
      edgeGlow: '#B8FFFF',
      sparkColors: ['#5CE1E6', '#FF66C4', '#A855F7']
    }
  ];

  var BOARD_THEMES = [
    {
      id: 'maple',
      name: '原木案板',
      baseLight: '#E8CC9D',
      baseMid: '#DDBB86',
      baseDark: '#CEA66D',
      grainColor: 'rgba(138, 92, 38, 0.14)',
      highlightColor: 'rgba(255, 246, 224, 0.22)',
      vignette: 'rgba(72, 42, 12, 0.20)',
      uiText: '#3E2712'
    },
    {
      id: 'walnut',
      name: '黑胡桃木',
      baseLight: '#5C4030',
      baseMid: '#4A3224',
      baseDark: '#392418',
      grainColor: 'rgba(20, 10, 4, 0.26)',
      highlightColor: 'rgba(210, 170, 130, 0.08)',
      vignette: 'rgba(10, 5, 2, 0.36)',
      uiText: '#F5E6D3'
    },
    {
      id: 'marble',
      name: '冰川岩板',
      baseLight: '#EFEFF2',
      baseMid: '#E3E5EA',
      baseDark: '#D3D7DF',
      grainColor: 'rgba(110, 120, 138, 0.12)',
      highlightColor: 'rgba(255, 255, 255, 0.35)',
      vignette: 'rgba(40, 48, 66, 0.16)',
      uiText: '#242933'
    }
  ];

  return {
    LEVELS: LEVELS,
    KNIFE_SKINS: KNIFE_SKINS,
    BOARD_THEMES: BOARD_THEMES
  };
});
