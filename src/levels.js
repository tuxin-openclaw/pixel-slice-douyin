(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PixelSlice = root.PixelSlice || {};
    root.PixelSlice.Levels = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // Target resolutions escalate with level:
  // maxLevel=5 => 32x32 (1024 tiles), maxLevel=6 => 64x64 (4096 tiles)
  var LEVELS = [
    {
      id: 1,
      title: '晨光力量',
      tag: '热身关',
      subtitle: '暖金晨光 · 臂膀线条',
      src: 'assets/levels/level_1.jpg',
      targetLevel: 5, // 32x32 crisp warm-up for quick dopamine win
      accent: '#E8A855'
    },
    {
      id: 2,
      title: '腹肌初现',
      tag: '爆款同款',
      subtitle: '冷调柔光 · 经典切豆',
      src: 'assets/levels/level_2.jpg',
      targetLevel: 6, // 64x64 authentic reference density
      accent: '#7EA5B8'
    },
    {
      id: 3,
      title: '铁馆微光',
      tag: '高能进阶',
      subtitle: '暗调健身房 · 雕塑轮廓',
      src: 'assets/levels/level_3.jpg',
      targetLevel: 6,
      accent: '#D98A4E'
    },
    {
      id: 4,
      title: '落日泳池',
      tag: '氛围拉满',
      subtitle: '盛夏水光 · 暖金与碧蓝',
      src: 'assets/levels/level_4.jpg',
      targetLevel: 6,
      accent: '#38B6C9'
    },
    {
      id: 5,
      title: '暗影雕塑',
      tag: '极致光影',
      subtitle: '黑金轮廓 · 倒三角背影',
      src: 'assets/levels/level_5.jpg',
      targetLevel: 6,
      accent: '#C99B53'
    },
    {
      id: 6,
      title: '霓虹巅峰',
      tag: '终极隐藏',
      subtitle: '青橙双色光 · 巅峰颜值',
      src: 'assets/levels/level_6.jpg',
      targetLevel: 6,
      accent: '#FF6B4A'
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
