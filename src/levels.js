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
      title: '宽肩大厨',
      tag: '终极反差',
      subtitle: '男妈妈做饭 · 宽肩围裙',
      src: 'assets/levels/level_1.jpg',
      targetLevel: 7,
      accent: '#FF6B7A',
      micro16: 'GxYTIBwYKSIeZk1Bkn1xPTYzNyciOCYffVhFt4JkpHFTTzwvZ1hJVEY3RzouSj0xGhQSHxkXLiYkalFHm46DPDEtfVxNbE1AgV1MZUY5XkAzLiMfbFNHcVVDZ1E/U0U2GBMQHxoXKSIfV0lESURBiWxaimdTeFlJbVBDYUc9JRwYf2tfqIBs16mM3ayMaVVCGBQQHhoWKSIfLh8cHxkXeV9NqoRoblRGcFRHUT84SEI/2rmi6LCP57OR7ruZh2xVGRQRHhkVKR4ZJRUSIRgUGhcWb2dfGhYWLCUhJSEfloN19siksXlcvopt6rWRk3RaGxgUIBsXXkM1RzIlKyIbFhQTPDo2BAQECQkJHx0d3sSs8b+WsJR5mHBY3KN8p4BhHhoYLSMfh2FMTj0yJR8aGRURAQEBAgICBgYGNTAt6MWlxKiKrZ+Ic1NAr3dWnX5gIB0cTzoxiGJNIR0ZIRwYFRMPAQEBAQEBAwMDWUk+0bGPrqKNo413tH5fw5Nxi3tmLicmhFxNqnNdKSIdHhkWCgoLAQEBAQEBAgICEA4MeGtdqZB8ypR0v5d6hXVjg3VmIB0dSjUunm1YMighGRUUCQgJEA8PBwcHAQEBKBwYsX9p3qSEyKKEnY53g3Vhf3BcHhscFhEOMycffmVFMConBwcIWVVPExIRJiIgcFNKxpiAnoVsk4RsjH5nd2hUb2BNFw8QEA0NBgYGMiYYo3tHOikXBAMEDw4PJyUlSkZCmo57eWlTfW5YeGlTZlhFXlA+EQ0NAgICAQEBBAMCPikVLhsOAwICAwMDWlZQlY6CXlNFZVZCa1xHZVdDVkg4TkIzEQcHCAYGBwYGBAQEBQUFCQkJEhIREQ8OIR4eJCIihHdmVkc2Xk88Vkg2RzotPzQoEAsMDwkJDAcGDAgIGBYYHhscQkBAXlpVe3RqqaCRc2VUTz8wUkMySTwsOS4iMSgdCgcIEQsKFQwLFAwMLCksKyYoYWBfgn14u7Kl0cm5XlFERTYpQTQnNCofJRwUHRUO'
    },
    {
      id: 2,
      title: '晴天晒腹',
      tag: '薄肌日常',
      subtitle: '日光窗边 · 华夫格白T',
      src: 'assets/levels/level_2.jpg',
      targetLevel: 7,
      accent: '#E8A855',
      micro16: 'nqizkJmkj5igjpqeWmNoHCEnQTo4Z0g7tYBktJB2bnl0p66mwsjARUpPSDo8hV1Sn4F7lH99j5eZnaWjhYqIdndzlpGJsJ+Uy7aoxLaqvbiuycW6zsu/wL21f3h5XENBg1tRnnVorqSatbSqtrSouLSowbmuwbasycG51dHK2NbQ3tzW4d7V3NjNxcCzhn95g3pypp+VoJuRs6+lvLqxxsK6zcnB1dHK19PM2NbR3NvW4+Hb6ebb5OLV1dDCvLirVFZUubaqjIuEgoB7m5mTrKegt7Orwr21z8vD3NnQ4+HY6eXb6+nd3NnMwLywvrmucm5mcnFrl5SKYmFciIaCnJaQkIZ9jH91in1zs6qf4t3R7ure7OvfzMi8v7uwcW5olpKFWFlWamtmWlpVVlFLWkQ2i2ZPg2JNroRproRpxqKI1cWz7+7hwruuVlZVMzY5YmNdQUhGe4B6cHNrSkU9V0Izn3Vdf19Lxpd34q+J3aqF8L6Wz7ScmZSLCQsRJyswYmZZU1dNe4B5foN5W1tUUT4vqoFjdllEu41t3qqC466F9MKWrpV+QEZDCAsRIycrZGxfY2leeX12fH92U1dUSjksnHVZdlhEvY5u16N/7LmP98aaVFNLSEtFTEtFHyMnIywrOUM/dXpzd3pzY1hNZ0890Zx6gl5J1aGA1aOB2qyJ/NKoZ19SS0xFPzw1HiAjGyIhOT88c3hxb2xjc1hFa1A+uotunHVc1aGAwpR4xZl7+MmkdWdYQEZCKCkoGxsfHCIhP0NAd3p0hXNoh2pXhmRRmnFbqH1lyJt+tIx1xph+77iazKGJPEA+FRgdDxAVHyYkRUpGdnt4gYOAjIuInJGJm4l9o41+sJiIqJOFq5OF2L6u3c7Gg4aGFhsgCQsQKS4qTFJPgoaEf4F9a21rlZeUi42LmJmWkpWRk5aTp6mkvL650tXSuLy5Fx0iBQcMNDYuZWhlaW5tl5mVdXh2jZCOkJORlZiTjZCOmZyatbm2xcnHxcnHys3KICUpBAUK'
    },
    {
      id: 3,
      title: '慵懒小憩',
      tag: '神秘氛围',
      subtitle: '暗调卧推 · 黑T遮脸',
      src: 'assets/levels/level_3.jpg',
      targetLevel: 7,
      accent: '#C99B53',
      micro16: 'GQ8XGxEZHhQcIxchJxskKR4lKB4mLBsiJAwVpqGMTT4+UEM/WE9LRDs9NCctHhIcIBYeIhcfJhoiKx4mMCMqMiUtMycuXUY6VUI8ZldQQCsrUT86cWtgU0pJMyguWlNNLCIpLyYsNCoxNy01PDI5PzU7QDM4RywrTTk3Qi8yXUU6em1bmIttgm9VRDAvJxQcNy42PDM7QTc/RTtETEFGRzk9OygwLRgjLhwoMyQwQjU+QTA3a2RiW1JSUENDMiEnRzo9RDY6Oik1NSMyRTdDNSMxMyQuOi41UEVIfntzcWplQikvdXBrWk9TOCYwJQ8aJRMeOigzMhgmKQ0eNRomblRPbWJehoB2fXxyjI6AVkNHWUtMZl1bSjxDNiItJxUhMCIuOik2STlDVEFHo4969erE+PLL9O3EpKKPgIB2TT9DNSMvLhooKxMfJw4bKBIcPzA6TD5HV01VwrCNxrWVzL6d2cum6t2xr56AcmZgZl5cRDY9MCArJxYjJAwXIgkST0VMU0hRWE5VmIVteWJUX0hBj3pizLaO3Micn4pwRDI2Mh0nKRMgIxAcIQ4YHgwWT0RMOSQwJwoYfGJUfWZaKQ4cPCAlmYBl08Sfk4Z0jo+AXVVUJRMfIg8aIAwWHAsUXlZcUUVNKBEdeF9Sim9fKA0ZJw0bMhskbWlim6KPmqiTqrqgkJiESz8+HgwVGwsTZmVle3t2VUxPUz06hWtZJwkUJgoWKRIeU09Se4d7scGlhpGEbG5no6ePf3tsHg8WfX92jI6DYl1cMR8nfGBSJggVKQsXJw0aMB4pR0RLgod4ytGvU0tKT0lJgoNzg4JxiYt8kZKDeXhxJBQflnxsSTlDMBklJwkVJgkWLBgjR0JJh4l3sbOYKBYfPTM2WFdRdXZtfHxycG5rLh8pflpWWU1VQjZALBQhJwgWJwgVKRciSURHi4x5g31uIQ8YPzo7MyowZGRhaWdmOCw1NigzSj9HOio2LxwqIwgTIwYSIQcRJhQdQTs/hodzSTo3IBEX'
    },
    {
      id: 4,
      title: '深夜铁馆',
      tag: '氛围天花板',
      subtitle: '掀衣侧颜 · 少年薄肌',
      src: 'assets/levels/level_4.jpg',
      targetLevel: 7,
      accent: '#9E7BFF',
      micro16: 'DQ0ODw0OExAPEA0LDAoIDQsKEw8OFhIRExAPERARERAQDw8PEBAQKikpDw8PCgwMDAoLDQoJDgwKDQsKDAsKDAoIDAoJDw0MDw4NDAwMDAwMDg4NEhERIyEiFxUWFBMTIR8gDw4ODQwLDg0NEA4NEQ4NGhQTMSUjOC4tKiUkCgoJCQkIDw8NExMSHBwcFxUWPDk/bmdmenRyZWBeMSwqEQ8PFRAPGBAQEQ4PGxcYIhwbDAwKDQwKDQwMDxAOHR0dQj5EXlVTd25saWJiXUdARDErHhMSPichJhgVGhIRHhgWIyAeJyMiLCknMi4sLy0sMC4ySUNCWVJPVVBSRD5LQy4rTjUoSjAlRCokLyQiLCgmMy4rJiIhOzY0REA9UFBLMjAyOjc+S0ZDWFBNgXd1mY+MdmhhYU9HXVZUKigqIB4eJyIeMCgjMS4sTklGhIB6R0VIGR84QD5DU01KenJvj4eDjYWAgHh1npeTjIeGIR8gMy0pNC0rLSspW1ZTiomGKSo6HiEzMTRGXlhVX1dSTz84X09Hal9XW0pAcWNcIiAgMi4rODMyMC0tY15biIR/GRkaEhMXHilFST88SjgsWUM4UTwxXEU6XUQ5WE1KHBobLSkmLyowKCUlUk5Nh4R/FxYWGRwmGyZBKyo5RjUrVEA1XUQ5akxAYkg7aFtWQzw2OjAnNzEtIyEgIR8fZWFcExMUJys5Ki46MTA1QDIsSTgtVz80XEI3XUQ3clpPnIJxRzswMy4sQkBAXlpZa2dkNDIxSkZBU1BPZ2JgUk1KQjIpYUU4ZUc6d1RFpXplkWZUOzItMzEwSERCVlFQX1taaGRiYl5cVlNTQD0+Hh0eMCooXEE1cVJEbU9CiWVUfVxPhGRWPzk2RUA+TkhGUUxKMC4wNTQ1KyosKSgoJCMkKCQiSzYrZEY7gWBSUj01LCUkb1VOeWJaTUhFSkVDQj08GhgZISEhGRkYHh4eLSwsFhUVFxMTFxQUExIUEA8REA4RJBcXY0M/XFdTVE9MR0ND'
    },
    {
      id: 5,
      title: '天台逆光',
      tag: '少年氛围',
      subtitle: '晴空剪影 · 绝美侧颜',
      src: 'assets/levels/level_5.jpg',
      targetLevel: 7,
      accent: '#6E9BC5',
      micro16: 'vsbUv8nWw8zZxc7bxtDcyNHdy9PfzdXgz9bh0djj09rk1dvl193o2uHs3OXu3ufwwszYxM7cxtDcyNLey9PfzdXg0Nfi0tjj1drl193n2d/o2+Dp3eHr3+bv4ejw4+ryxc/bx9DcytLezdTgdXmAHBwfFRQXjY6V2t/o3OHp3eHq3uTs4ebu5Ojx5+vz6OvzyNHey9LfztXgh4uTCQkLDQsLHRIRPz0/3OHq3ePr3+Tt4ubu5ejv6Onv6uzx6+3zy9LdztTg0dfioaSrGhYXLR4ZKRsXJxoWZV5dp6Wpp6WqkY6Rz87S6erv6uzx7O/0z9Xg0dji1Nvk2d/nz9LZo56ia2JhRzw5IhcTKx8bLCAYKBwXQjcz6+zw7O/z7vH209ni1dzj2d7m3ODn3+Lp0tTafHZ4OS0qNigiJxsVHhIOKx4YKBwYrqmp7fDz7vL22dzl2t3m3N/m4OPp4uXqtLG0PTMvOCsmKxwXJRkTIRYRJxkUJRkWMCYk5eXn7/P329/l3eDm4ePo4+Xp5ebq4+PnSz04LyEbKBoUIxcRKhoUbFhRZ15bIRcUlpKR8PT33+Dl4uHm4+To5OXp5ufq6OvtWExILB8aJRgSIxYRSzky3NzbioWFHxUTYVpY8PT24ODj4eHk4uPm5OXo5ejroJycPS4qKBoWIhYQJhgSw7u3wL6/JBoXLCIf0tDQ8fP04N/g4eHi5OPk5+fnq6amQTEsMSYkJRkVIhYRPSwm4N3cNSsqIhkXtrGw8fDx8vLy4N/d4N/d4+Ph5uXjKiIhFxIRHRYVIBkXIhoXMCYjRj06KSEeure07u/s7+/t8vDw3t3Z3t7a4N/c4uLeODAuCgkJCQkJCgkJFQ4NGxEOHhUTu7ez7Ozn7ezo7e3o7u7q2tjU3NnV3dvX397aWVhXCgoKCgoKCwoKGBAOGhAPQDo36unj6unj6urk6urk6uvlpKWnsbKzvLu8ury+ICAgCgoKCgoKCgkJDQoKDQoKLCopysrJy8vKycrJtLe5zMzM'
    },
    {
      id: 6,
      title: '镜前微光',
      tag: '宽肩窄腰',
      subtitle: '冷调镜拍 · 极致倒三角',
      src: 'assets/levels/level_6.jpg',
      targetLevel: 7,
      accent: '#7EA5B8',
      micro16: 'PTs6ZWFbWVZPUk9JTktGbmplenBnYlJIPDQwOzMuYVBIfGZZc2xpgn16ubOot6+lPj08YV1XX1xVaGBXi3ttrpeFknxqYVJIWUtBUEM8bVtPb15SgHVvenZ4ampxa2xzQkA+X1pTmYNvtJuFuqGLvKCLr5WChG5fjndmmX9rhXBha1tQoIdzx6yRf3RuTE5XRkRBVkxDcWBScWFThHBfrZN9spaApIl0pIl0gGpam4BsiHJhe2dYpo12kn9vSkxVRkM/RT03a1xPYlRHWUk8e2haj3lon4Zxo4lzeGRVh3Ffh25da1pNjHZkq5R9T1BWR0VBXVFGcWBSbl9SQzcuXU5DX05FZ1ZLdmNUcV9QZFNGU0M5W1BHcmFUiHNghXRnT0xGWExBe2hZbFxQSj82W0s+ZVRGZ1dIfmlYi3RggGlWVkg+Q0FAY1RJcF5QfGlZVVJMS0E5cmBRYVJHVVBHVkxCZlVGcV9Pf2lXkXhihG1aZVdJTEpHUUxKXUxCbVtRUE1HSkI6kHZjZFJGWVZNW1hPXk9Cc2FQdWFRi3RgiXJefGhWYVtRWFRMW1VOZ2FZRkM/OjYygmtao4ZvZ1xQWlZNWlBFc2BPiXJegGpYjnVfeWVVdmhZaWRbcGpgeXJoPzw4NjQxUUY8i3Ngh3FgWFVLRz01c19PfWhXd2NTalhLT0I6NC4pVE9Je3RqfXdsKiknNzUxQDw3bl5Qmn5qSUI6FBMTDQ0ODg0PDQ0ODAwNDQ0NDg4OFxcWamRceXNoNDIvOzk1OTYxXVhNbFtOTEE6HRscDQ0NDQ0PDw8RCwsMDQ0ODAwOEBASOzk1e3RpLCkoQj86MS8rXFhNMzEtX05Ed2FTIRwaDAwMDAwMCgoMDAwNDQ0PDw8RISAfg3xvJSMjSEVALy0qW1dMWVRKaVhOkHNlV0I8DQwMDQ0OCgoLCgoLDw8RDw8RFBQWjYNza2VgcmxmamNfeHJqcWpkaV9ZbV9ZbF1XQT08PDk5NTMzLy0tMjAwLi0sNzUylot7'
    }
  ];

  var KNIFE_SKINS = [
    {
      id: 'steel',
      name: '精钢主厨刀',
      desc: '德系锻钢 · 黑檀铆钉柄',
      free: true,
      sparkColors: ['#FFFFFF', '#E5EEF5', '#C2D0DC']
    },
    {
      id: 'gold',
      name: '鎏金御厨刀',
      desc: '流光金刃 · 紫檀木柄',
      free: true,
      sparkColors: ['#FFF6CC', '#FFD666', '#FFA940']
    },
    {
      id: 'neon',
      name: '霓虹武士刃',
      desc: '极光刃口 · 碳纤维柄',
      free: false,
      adUnitId: '',
      sparkColors: ['#5CE1E6', '#FF66C4', '#A855F7']
    }
  ];

  var BOARD_THEMES = [
    {
      id: 'maple',
      name: '原木案板',
      baseLight: '#F5DBB4',
      baseMid: '#EDCDA1',
      baseDark: '#E4B983',
      grainColor: 'rgba(138, 92, 38, 0.14)',
      highlightColor: 'rgba(255, 246, 224, 0.22)',
      vignette: 'rgba(72, 42, 12, 0.20)',
      uiText: '#472B20'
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
