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
  // Each level embeds a 16x16 (~1KB) inline RGB micro-grid for 0ms instant startup,
  // seamlessly hot-swapping to full HD JPEG in the background!
  var LEVELS = [
    {
      id: 1,
      jellyTint: [253, 67, 92],
      title: '晴天晒腹',
      tag: '薄肌日常',
      subtitle: '日光窗边 · 华夫格白T',
      src: 'assets/levels/level_1.jpg',
      targetLevel: 7,
      accent: '#E8A855',
      micro16: 'lI6CbGZaVk9DUkk+UEk+Ukk/a1FBnnNZ1aB7jntqYVlPVk9DODMrLS4nMTEqaWVZmZOHbmhcVU9DUUtAenZuoJyXrqObxbKn1se73NXN2dHKw7y1hYJ9OToyLzApaWVboJuPc25iYVxTvLizy8fDycXBz8rG0s3J1M7K1tDL3tjS1dDK497YcHBpLC4naGVbp6OXfHhteXVvs7Ctt6Se0MfBz8rE1M/JzsnDxbev0bKo3dTM2dLKm5mSLS4oaGVbr62ghoN3gX54lHpvy5B7pntsnoV4loJ2inlxbk1CtoFs2K2V2M3FtbKsLS4pa2ddtrSnj4p9gnJohmJSsoFvlWRPuYVom3Zig19NaEMzoHNfx5J43bKZ49zTREQ+b2phv7qsoJeHd1xNgFtKqpqRhFlCr35htYhsroFnkGNNmoqCiG9huYNm3a2Nb25odHBnzcSzuK2Xd2BSdldGfnRsf1lDsYFky5d13aN+5qqAx7Gihn1ydFhHsp2MTExFd3Nq0Mm30sascWtfU01DZllOlWxUs4NmxY9v5qyF7rSK1K6OYVlOMTArPkA6MDEreXZtxcGz18uyb2pcUEtBaVhMnHJasIBlzph46bGM6rGLzJ99YFhNNzYxPD84NTUufnpyu7qv1cuzb2lcTkpBcm9sjX51noZ5sZSEwqaVxLCgxb21gHlvNDQuOj02NDUvfnpxwL6yyb+pcWteV1ROd3h6hIWFdXZ4iYmIlZWTsLGstbWxr6ukNTQuODszMzUvfXlx1c69yr6ocmxeXlxXd3h6hYWFbW5wm5ubkZGQra6rtLWxw8K9NzcyNzgwLy8pe3hv0cy83NG5b2ZXV1RPd3h7foB/cHFymZqYk5ORnJyatbWyzc7JOTk0OjsyMDAoeXZtz8q62cyzblxHX1pTfoCAl5iUdXZ1eHh3ioqHjIyJt7i0zc7IPj05OjkwMTAoeHRqs6aSo450j3JTcWdbiImIo6Shf4B+Y2Ngfn98e3t5rq+qysvGNzIsLCsjMC8meHNq'
    },
    {
      id: 2,
      jellyTint: [74, 179, 238],
      title: '镜前微光',
      tag: '宽肩窄腰',
      subtitle: '冷调镜拍 · 极致倒三角',
      src: 'assets/levels/level_2.jpg',
      targetLevel: 7,
      accent: '#7EA5B8',
      micro16: 'b29mb29namphcXNugoJ6k46CgWNPbkYzfVQ+jH5zn5iSopuUb21vcG5vnJSNlo+IbW1jZ2dfb25lkoJzy66W2KmMsINnk2ZPMCglEREViXpuvamWVVNYWFlemZKKkYqDZ2Vbamphmn9o5LaT7sOk4bOY57Wb6ridWkY/YkY9u4938sKdzqGBUVFXlY6GkouEcG1ia2phl3VbvYxr16B77LiW7Lyd6beZi2JRnHBdsn1l1Jlz3KZ/X1ZVk42FjYZ/dnJoa2tiiGlTj2ZNmW9U3KaF6bWT36uLk25ZgVxJr35lwYxs5K6KWVBQe3dzhX94dHBna2pionhdrX5lWzwqjWNKtIRlzJh3rn9goHBUfFM+nHJa0px5gmlda2hnfnhxdnFnZ2Zep3hcsYBmalZGnG5Pw45ozZl1xY9tq3VWiGJMc1pLp3dapXldcWxlfHdvenRqZmNatYBkh2JQal9Rm21NxpJs0555uodlpHJSim5bZFVLg1xFh2JMg3x1eHNrfXZsZF9T0ZR0n3dibWNWsX5buYdjy5hyv4tpr3xbnntjVlVVT0I8ZFRKgXpydG5mg3txYFxSuIFkmHNdbl9Rw45rwYtpxY5rxI5qv4lnoXlfb2lgZmFZaGFaf3hxcWpjhX5zWllRp3Zdg2ZUPTUvf11Jn3Vbqnxfo3ZajmlSUT4yYl5YfndvdG1lfndvb2hghH10YmJalnNehWtbFBMXFRUZEhIWDw0RDg4REhIVFRQXQT48f3hxf3dwfHRsb2hfhH10UVJKSj43bFRKDw8TFRQYExIXDg0SEA8VFRQZGBYcIyEkd3BpdG1lcWpja2VciIB3RUY+dVtMzo11LiIiEA8UERAWCwoPEA8VERAWEhIYHx4hcWlhbmdfbGVdYltTjIN6S0xEXE1DjVlPPCgnDQwSDw4UExIVPjs5PDo6NDIyOTY2d3Boc2xjbWZec21kioF4UlJKTk5GUkU+GREWDAsRCgkPRkI/tKqdt66gsKicp6CUpJ6TpJ+Tsaqer6mf'
    },
    {
      id: 3,
      jellyTint: [247, 148, 28],
      title: '天台逆光',
      tag: '少年氛围',
      subtitle: '晴空剪影 · 绝美侧颜',
      src: 'assets/levels/level_3.jpg',
      targetLevel: 7,
      accent: '#6E9BC5',
      micro16: 'r8HUssTVuMjYvMrawM3bxc/cxM/dydLdx9Hdws/dv83cu8vbt8jZtMbYsMPWr8LWvMrbwM3bx9Dcz9Tg0tbh09bi09bj1NfjztTgzNPfydLexdHexdDexNDdvs3cucrbw9DextHdzNTf09fj3Nzl3t7l29zl29zl2dvk1tnk0tfj0tbi0tbizNTfxtLew9HfytTfzNTf0dbi1tjl2tzm39/m4uHn4+Lo4+Lo4eDm3d7m293l2Nrl1Njj0dfi0Nfi3N3l2tvk29zl3d7m4eDm5OPo5eTp5OLl5eTm5+bq5eTp4+Po4eHn3t/m3N7l2dzm4uHn5eTp5+bq5eXp5+bq4N7fV1hZGRsdNTU10M7N7Ovs6+rs5+bq4+Lo4ODm3N/n5uXq5uXp6unr7Ovs7+7t4t7bYVVLRDMoOyshvbq38vHu7evr6enr5uXp4+Lo4uLo4uLn5eTp6ejr7evs8e/u9PPwyr61dVQ9a08739rV9/by8/Lv8fDu7u3s6+rr6ejr5eTp5uXp6enr7Ovs8O/t8/Lw8e7rxLeudFpJhHNprqSd5+Xh8O7u6+rr6Ofq5ubq6Ojp6ejq6unq7ezr8O/t8/Lvq5+WiXhvg3BmemJTdFtHsqac7u3s7Orr6unq6ejq7Oro7uvp7+3r8O7r8e/s8vDuoZCCfGZVcVVDZ0k1Y0o5pZWJ8O7s7uzq7erp7Orp6efl7Ojm7uro8ezp8+/s9PDtk39wemNSdFZCbUo0e1tImIV68+/s8u3q8Ovo7uro6uXi7Ofj7unm7+vn8ezp4tvWdFdHb1VCbVE+iWhUnY2Cmol+8e7p7+zn7unm7ejl6uPf6+Tf7ebh7ujj7+rlvLGqTz81SjgsRDUrTz81aVBC2tLK7+rl7uji7OXg7OXh0czI087K29TO6uHa7OLceXJtDA4MCgsJCQsMPi0lopKJ7OPc6+La6N/X597Y597Za3h9doKFiZKTrrGxr7GyOTs6CQoHCQkHCAkIHBYQbG1tubm4uLi3maChlJydlp6f'
    },
    {
      id: 4,
      jellyTint: [162, 80, 228],
      title: '深夜铁馆',
      tag: '氛围天花板',
      subtitle: '掀衣侧颜 · 少年薄肌',
      src: 'assets/levels/level_4.jpg',
      targetLevel: 7,
      accent: '#9E7BFF',
      micro16: 'DQ0QEhEWGhkfHx4kFxcaDQ4QCgsOCAkKBwcIBQYGBAYFAwQEBAQEBAQEBwcHBgYFFhYZGhkbDw4TEA8UDw4SDAwPFxYXFhYVExISBwgIBAQFAwQEAwQDAwMDDw8OCwsKOzs8DAwQCAkMCAkMBgcLFBIRKiUhIx8bJSMfKCUhBwgHBgYGBwcHCQkJCwsLDg4OGxodEhMVDg4RDQwNNDMyUExHTjkugVxKimNNPywlDg4OEhERGBgWHBwYHBwZHR0bISIjJiYnR0VDpaCXoZmPVE1HSTkxkmVPo3RVV0QzHx4aGxsYHR0ZMC4pKiklKiklGhsbISIgQT87f3hvo5uReXFob2ZdgG5glXBWx6iMjomBRkQ/KigjLywnLy4pLSwoHR4bKSkmICAdISAcQ0A5YlxTkIh9vrWr1s/E39nO3NXK1M3CQkA8Hh4cNjUxJyYhHh4bFhcVFxcVGRkWGxwZISEdl5KGvLWoycO20cq+saqfxb2ycGxmHR0aJyckICAcNzY0GRkXHBwZHx8bFhYTGBgUWEU1jGtTgmlWfWtbm5GEx8C2d3JrEhIQKCgkGRkXMDEtLy8rLy4pLCwnMC4oLislXEg2roRht4lmpHlaemZVxb+0bGliCgoJHB0aHBwZKCgkNzcyOjk0Ojk0OTcyODUvimtQqoBesIJftoZiXFBEx8G1WlZPGRgUGxkWExMQNzcyPDw3PDw3Ojk0OTg0OzcxhGRLqn1euYpoonhaaGBXw72yTkhBLyslHhwYHhsWTEtGQ0M+Pj05Ozs2Ojo1Hx4dDQ0NFBIRHRsaGBgYcW1nrqeeNTAqMi0nJCIeHRsXSEdDREM/Pz46PDs3Ojk1FBQTCgoKDQ0NERIRFBQUlZGJhIB3LCsmLSsnKyolLCkkUU9KSUhDPz86Ojo1NjYyDQ0MBgYGCgoKDw8PQjEqspaFVlFLLCwoKiklKSklKiklT0xHSUhDPj45NzczMDAsCQkJBQUFCAgIDQ0NUzYtgFVFNTItLy4qLi0pLS0oLSwn'
    },
    {
      id: 5,
      jellyTint: [43, 201, 154],
      title: '慵懒小憩',
      tag: '神秘氛围',
      subtitle: '暗调卧推 · 黑T遮脸',
      src: 'assets/levels/level_5.jpg',
      targetLevel: 7,
      accent: '#C99B53',
      micro16: 'CwsJCQkHCgoJCwsICgkIBgYFCAgGCAkHFRUQEREMFxURFhYREBANHx4XHh0XHh0YKSUdJiMbJCEbHxwWGhgTEhENEREODAwKDQ0KCwsJCQkHBwcGCwsJDg4LEhIOGBcTLysjPTYuOzUsMi0lLykjMCojIiAaIB8YHx4XHhwWIR8cISAeFhYSEhIOHBsXJSQeFBMPKiYhMi4oNDApRDsyVEo/XFJGVEs/Rj4zLCkjKyonJSQiIiEfSUZBLiwoCwwJJCQfJSMfISAcIyAcMSwlNC4nNjEnNTAnKighGBgWGRkXGRkXFxcVWlZQMzApMS0mHBoWHBoVIyAbKychLSgiLSghdF1FzaN/l3VdOCogIhsVGRgWGhoYNjMuRDwzUUg+HBoWHRsXEhIODw8LGhkVNy8ls4Vf6bmO7b+Y8L+Z6ryWvJZ1U0g9Mi0nPTcuRj81GxoVExIOGBcSJiMdMi0ll29TpHRS2Kl/26uC2qqCtoZgxpZyXEY0MCwmMi0nNTAqHhwXKSYgLSkjNC4mroBgm2xNzpps3qt9yZRqiV1Ah19Fp3pbODEoMi4nNC8pNC8pMCwlMy8pNjEqk25TkXNdqoFd26Jz05psuIJZRS4frHxddlU+IiEbKygiNTEqNTAqNTAqPzozlG9Xl4BzfoeMS0xKcmFQknJWbk43ak88s31aHRcQEREOKykkOzYwNjErdHJroYx/nWdWdXZ4a3F1dX6Fc3l8ZWJcoHthoHJTJxwTDw8LLyslMy8pMCwmOTQtkZKObG9wTUpMTlVZbXR7m4V9vJV+tIRmRTIlDQwIDQ4JISAaOjUtPTgvPTgvPDcwQUZIMzY4IiQkJycmb2ViqHFblW9cSEdFDQ4JCwsHDg4KLislOjYuOzYvOjYuOzYvKSooIyIeQT86YWBchYqJkIyEjI+MMTMxDQ4JDA0IJiQePzszOzcwOjUvOTUuNzIsGx4cFBQQDw8MPD4+mJqTn5+Xa29uDQ0KCwsIKykhSUM5RD83PjkyOjUvODQtNC8p'
    },
    {
      id: 6,
      jellyTint: [237, 65, 136],
      title: '宽肩大厨',
      tag: '终极反差',
      subtitle: '男妈妈做饭 · 宽肩围裙',
      src: 'assets/levels/level_6.jpg',
      targetLevel: 7,
      accent: '#FF6B7A',
      micro16: 'uHM+25VZ25NU145Ow4FO1I9Y1ZhlzpJgiVMyjlo+yZNw3LKTsZJ40Z11mGtHUkk7sGo10ohL0YdG0IZFvnlDzJNnhHhstIVop29Sx4xu1qOIkIV8yK6b5bSSnXhdPS8ioF4twnk+w3k7xHs8rWo2wJV2g3dr0aCD1KCE16iNtZqHjHptzp5/y5d20J16f3BhZjkZfEojiVEkjlUmjlQqto5zWFFKioB1pJSGUk1HVVJNwaGMmWVJnGlNvYdkRDgrOSQRQSsWTjUfUjghdE0wqXxgSD01WVRPVE9JKCckSUQ/qYNtaT0quYNm0ZZzYVRFMCQXOCkYTj0oY0w1oWhIdEcyW0o+FhIPGxoYFxYURT44r4hweE04sXdb05Jvt5h7WEEyQzEkX1E4wY5tuX9hXEAuW0s+MCgiFBIPGRgWSkM9p3xjc2BKl2FIzYtopolufWdSgWFL4quHuYhrmn1lqJd+WEs+dGZbkIV7k4uDmJOMoJOHuoxq2Zd1tn9eoY11oopwxoBmvHplxaeIqItoZkImRDoxGRQTFxQTNDIwSDw2onVfy4xsoWVBhU0ojlMoi3JZjV5FmGtQaFQ9YUw0WTMXDAoHFREQYEQ5t4Zv05F0e1M/l3JYgkcfik8mjVElLCYfQjYqi2xKLCcfIBsUMiUZCwoIUjcvuHNeyIduSzQpEA8MmYNwgUYbkVIikVEgOTIqeF0/1pxdVUIqPTAgMSYaKiMcHxYRJBYQHBIODQ0LHh0as5qGgkcckFIkj1EilHZEonA8uoFDk29Gm3ZFXEgrNTEpNjApGhcTDAsIKiglmJCGu56Ggkgeik4hh0wiW0kzcFQxhWM4bFEuPy8bGhUPGxcSYVFCh3FdoZKBt6iW0cOysZiCaDoZZz0eUzAYDggFKx8bKiIeOTAtDQsJFBIQISEcU0o/g2tUgm1Yrp2Myrmnv6qSr49svJt4l3xiEg4LEA0KFRMPFxQQGhcTKyklLCwnR0M7o495n4ZtopB+zbypzLSZy6iBzqqCzKiB'
    }
  ];

  var KNIFE_SKINS = [
    {
      id: 'steel',
      name: '精钢主厨刀',
      desc: '德系锻钢 · 黑檀铆钉柄',
      free: true,
      spineColor: '#BAC3CD',
      bodyTop: '#F4F7FA',
      bodyMid: '#C9D2DC',
      bodyBot: '#8E99A6',
      edgeGlow: '#FFFFFF',
      bolsterTop: '#E8EDF2',
      bolsterBot: '#6C7580',
      handleTop: '#3C3633',
      handleMid: '#24201E',
      handleBot: '#12100F',
      rivetColor: '#DCE3EA',
      sparkColors: ['#FFFFFF', '#E5EEF5', '#C2D0DC']
    },
    {
      id: 'gold',
      name: '鎏金御厨刀',
      desc: '流光金刃 · 紫檀木柄',
      free: true,
      spineColor: '#FFF3C4',
      bodyTop: '#FFE999',
      bodyMid: '#D8A438',
      bodyBot: '#946616',
      edgeGlow: '#FFFDF0',
      bolsterTop: '#FFE799',
      bolsterBot: '#996A14',
      handleTop: '#6E3524',
      handleMid: '#4A2014',
      handleBot: '#291009',
      rivetColor: '#FFE082',
      sparkColors: ['#FFF6CC', '#FFD666', '#FFA940']
    },
    {
      id: 'neon',
      name: '霓虹武士刃',
      desc: '极光刃口 · 碳纤维柄',
      free: false,
      adUnitId: '',
      spineColor: '#415270',
      bodyTop: '#2E3A54',
      bodyMid: '#1C253B',
      bodyBot: '#36B8E6',
      edgeGlow: '#B8FFFF',
      bolsterTop: '#A855F7',
      bolsterBot: '#4A2C7A',
      handleTop: '#2B2D38',
      handleMid: '#181A22',
      handleBot: '#0D0E14',
      rivetColor: '#5CE1E6',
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
