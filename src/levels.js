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
      subtitle: '厨房翻炒 · 深色围裙',
      src: 'assets/levels/level_1.jpg',
      targetLevel: 7,
      accent: '#FF6B7A',
      micro16: 'SURET0lJVk1LYk5CYU9DQzs2LCEcPCwfTzkpj21RnXpZW05CWFBIQjw1PjgxODMsTUdHU01NRzs0YEk4gm9hMy0ub1VGjWtXi2pUmHVcpYFoOjU2mYJyfGVWUklBcGVVNC8sNjEvNy0mQzMmaF5YX01ElnVem3dhj21XqYNsaldQcGZhqohxu5V9qoZsemtXKycjKyckNiohNiYdOzUzWUc8kXJclXVdjm9YnX1mPjo9sJR8qoNjoHxfqYVngHFaQj88RkI/NyceKBsUMSsoFBIWNzMxPDc1KSYpMzAzgnhvoH9jTTgojGtSqYNmiXhgODQyPzUuaU06MSQdMywkDw0QIR4gKicpIB8kISAnjXdihGhMRz8ycFNCrYJnkn9mLSopUT0yeltGLSUiHxkVFRITEhEUFRQZGxofOTU4q4xvU0g6SEA0YkY2mG5TlYRqLCYlb1JBW0c7KSYlLywqExETDg0RFBMXGhkdUEM7Yk07RkA2Ykw9sYNmnH5imItwOSsmjWRSimRSKiYkKSYlFBETERAUGBcdHh4kIiIpJCIlbldHtYhsfWNOjIBomItvLiIdYkQ4bEo9JiIeHxwbHBkaHBodMi8yGxsiQjQznHVhwJF1eWNQUUk9fXJef3ReHxgUJh4ablQ+VkczLikmIBwcMy8vQz8+HxkbVTw1q39rgGZUT0g7VU5Bl4lwlIdrGhQRGRYVDQsKcVg2bVUyGRMPEQ8PHRsbJiMkOC4uYlpWRT81TEY7W1NFlIZtkYNqDgwMCAcHBgQFJxsQa0smPigWDAkKCgkKODMzYVpXaWFdQjwzSUM5YFdJj4JqjH5mDwwMBgQFBgQFBgQFDgkICwcHCggJFhMUIiAjKCcrPjo8PjgwR0A2YVhGh3phhXlhCwgIDwsKCggICggJDQsLExAQKyclPTg2TkpJZF9dh395PTcwQz0zZ11MhXhigXVfEg0IFQ8JFhAKFhALJB4aNTAsLSglR0I+ZWBcgXp0gnlzNC8oOzUtal9OgXRefXBa'
    },
    {
      id: 2,
      title: '晴天晒腹',
      tag: '薄肌日常',
      subtitle: '日光窗边 · 华夫格白T',
      src: 'assets/levels/level_2.jpg',
      targetLevel: 7,
      accent: '#E8A855',
      micro16: 'qKOasKuip6KYop2RnpiMlY+DZFRHb1NBo3tkpoJrd3BlbWBRYU87iHlpinltr418pX5stqKWtbCntK+ltbCnt7GnqZ+Uno6By7OgyLWjsaictqygycG2zMO5fmpeiWlah2RXnIZ4uK+kvbarv7itv7itv7iuv7iuwruxxb60zMS71c7F29PL1s7FqJ2Se25imZCGnpaLrqiewLqyxL62yMO7y8a+zsnB0cvE1c/H29bO493W6OLb5+Lb0cm+npaLnJeOiYF3kIh+opuSvLewxsG7y8a/0s3G1tHK29bP4t3V5eDY6eTd4dzUysG1urKrgG1fb2ZcgHdtkIqBpJ+WurSrysS7zsi+zca908zC1s/F5uHZ5+Pc2NLIjoBzYU1AjGxXcmJVkouCc2pgeW9kgnFjmn9rh2lVlXRemXVenYBstqmc4d3Vr6SXd2BNZ1BAh3lsqqWdvLewmpOKW0c4cFM+qoFmlXFZvJF00qSE2KuKxZ1/qZuNbVtGhXBYNCoikYyCpqGZuLOrysa+kIF0blE8q4JllnBXvZByypl416iF27CQb11JaFQ+hG5XHhgUlpGJqaScuLOsy8a/pJWIcVM/qoFkm3Rbxpd5x5d44rOS1KuMZFA8Z1Q+jXZbLCQen5qTr6ulvbmzysjBkHZiiGVOuY1vnnZd1KSFuo9z3rSW6sKkbVdCZ1Q+knpfJyAbpqOdtLKswL65samhimtUkW5XrYVqsYhryp6AtIxyyZ6C5bWYj3BaV0Y1fWpVKiAYqaajtrSxvLq3jHlsoH5nn3pjnnhhrYVsu5J4sYpyxZuB4LCU2a6Ve2tbjHRaKCIepqShtbOwlJKQd3Z3iYWFhXt2loeApZGHq5SIrZWJsZyRuKigvbq6sKyphm5VPjUwoZ+cqaekfHt8fn6AX15fU1JTTk1Ojo+Slpeaj5CTkpOWoqSntLa5w8XIj3toWUk7nJqXj42LeHd4eHd5ZmVlaWlqY2JjqquumpueiImLjY2PlJSXury/v8HEq6KZgmpT'
    },
    {
      id: 3,
      title: '慵懒小憩',
      tag: '神秘氛围',
      subtitle: '训练间隙 · 深色衣物遮脸',
      src: 'assets/levels/level_3.jpg',
      targetLevel: 7,
      accent: '#C99B53',
      micro16: 'ta+vr6mpq6WlpqGhnpqcl5OUjIiKeHV2QkBBGBcXNTMyYFxbLSomXlhRcW5sgXx7trCwr6mpq6Slop2enJeXko6PhYGBYV5dMDAuJiQjPTk5Hx0cLSooHx8hSEVEdXBssqurqaOjo5ycnZeXko2Mgn59Y2BePj4/IiEfExEQJiIdOTUyMzAtKCYmXFhTa2ZgoZuahoF/amZkTktLODY0KCclISAfHR0dGRkZGRkYPzs0KyglNTErIR8eIR4cNzIuNzUzMjAvIiEoHh8rIyQwKCcoJiQjIiEgHBwbKygkOTUtMi8oGxkXJSMhKSYlKCYkNDIwIyIkFBQbFBQcIh8iV0tEPjk0TEQ9JSQiIiEfISAfOTUvKiglJSQjLCooMi8uNjMyKScmJiUmLyspg25a0K+R07KU0bKTUEY8JiUjJyUkKCcmLCopKCYlJyUkJSMjMi8uLy0sKykoln9noIdtqZB0xaeI0rWTr5R2VEk+LCopMC4tMjAuNDEwMjAvNDEwMC4tMjAvMC8ueWZSc19NVEQzjXRZvJ18yaiEo4ZqWU1CMjAvNTMxNjQzNzQzODQzJiUlISAgGBcWa1hHYFJEEhEQLycfi3FXwKKDnIdyYl1YfnVvPz08ODU1NjQzODU0KScnJiQjFhUVdWBNZlVGFhUVFhYWIB0aS0lGfXx6np6dkpKTlJSSbWtnOzg3ODY0MzEwMC4tJSQiU0Q3Xk5ADg4OFRQUFxcWWVhVgIB/np6ch4eHe3t7hoSAgn96Qj89MzAvNDEwJSQjPDIqV0g8EBAPEREQDw8PNjU0UlJRcXBtnZyWa2ppa2pog4J+kY6JNzQ0OTY1LisqJyMgeWJWHh0cExMSFRUUGBgYOjk5Tk1MeXd0mJWQPTw7SUhGYF9cOTU0Pzs6NjMyIh8dc1ZNOjQzKigoFxcXFxYWFhYWNDIySkhIe3l2ioeENzY1bm1qOTU1Pzs6Pjo5IR8eMSwqNzMzNjMyJiUkFRUVFRUVFRQUKikoTUxKg4B8dXNvMzIw'
    },
    {
      id: 4,
      title: '深夜铁馆',
      tag: '氛围天花板',
      subtitle: '掀衣侧颜 · 少年薄肌',
      src: 'assets/levels/level_4.jpg',
      targetLevel: 7,
      accent: '#9E7BFF',
      micro16: 'Oj0jEBELCAcGCQkHCwoICwoJCwoJDAsLCwsJCwsICwsIDQ0MFhUUFxYWEREPEA8NPT8kFBQOCwkICgkICgkICQkHCgkICwoLCwoJCwsJDAsLDw4OJCMlZWNlHBsbDw8NQEInEhINCgkJDAsKDg0MDg0LEhAPHhoZHhoZGxgXDAsLDQ0NFhUWHh0eGBcXExMRgn1wj4eDhn98ZWBfKSQiFxUVEg0NEw4NDQsLExEQFRIRDg0MDw4OGRkTKywcPz44Y19WY1xYa2NfXlZTVkI4SDUuJxsWTTQpNSQcGBEPDQsKCgoKCwoKJSUaSk0xLS0iXl9GSEQ/VE5JVk9KNjIwTDgvXUAvUTcqRS8lHBYSDw8LGBgVGBcXHh0aLC0hIR8cZWpGQ0E3TUdCVU5KjoSBp5yXiHhwY1NLdG1pQD80GBgYHRwbFxYWJyYfRUcvGhkYZWlGMi8mOzc1WVNOiH56n5aQlY2ImZGNp5+avbSwLCsqJCMfHx0cOzsuVlk8GhkYaW1JMzIpMC0sXlhUc2plWkU6ZEs/cWBYYE1DdGNaLiwrIyEfHRsaPz8wUlQ6FxUVbXBOKyoiFRMUNDAtXEQ1ak09YUY3c1RDeVhGWUc9Ozg3KygoFRQUIB8aQ0QxFhUVcHNRMC8mFRMUGRcXRDMpYkY3cVJAelhFd1dEaVFEZV5bJCIiEhERERAQLCwiExISbXFMNzcuJCIiJyUmLCgnVT4xb08+clE/d1ZDc1ZEf19QMyklEA8PExEQGhkXGBYXcHNSOzowMzAtPjo3QT47Qjcwc1NBimVPhF9KiWNObk4/ZkxBIyEgJCEgJSMhJSMibnFROzowQDw5MS0rMC0rMy8tYkY2elhFgV5Kf1xJblNFVD01TUA6OTUyPjs2Qz88bW9QNTMrNjMwPzs4RD89Pjk2STcuUj01VkI5OC0qGxkbMCcof19TQj07RUE/SkZEU1BDREA8Qz88RkE+SENALSsrFBMVFBMWFhUYFxYZEhETEhETWTo1SkRBTEdET0lH'
    },
    {
      id: 5,
      title: '天台逆光',
      tag: '少年氛围',
      subtitle: '海边逆光 · 侧身剪影',
      src: 'assets/levels/level_5.jpg',
      targetLevel: 7,
      accent: '#6E9BC5',
      micro16: '3OLs4eXs5Obt5eft5ujv5+nv5+nv6uvw7O3x6+3x6ezx5+rv4+fu4OXt3OPq2uDq3ePt3uTt4ubt5Oft5ujv5unv5uft6ezx6ezx6Ovw6Ovv5enu4OXs3eTs2+Lr2+Hr3ePt3uTs4OXs4+btrK2zUE9UNTQ4Xlxh4uXo5+rt5unu4+fs3+Ts3uXs2+Tt2+Tt3ePt3ePt3+Tst7nAHRwgGBYaKB8gGxkcrK2x5+rt5Ojt4ebs3+Xt3uXu3OXt3ebv3ePt3ePt3ePsyczUWlhdOC0rMiYkNCglXlVTvr3AycrOztLZ3uXt3uXt3ubu3ufw3OPt3OLs3eLs3uLr3uPro6GlZF1dWE5NNiomQjUxPDArPTEth4SF4Ofu4ejv4ejw3uTt3ePt3OLs2+Hq3OLp1dngi4SEV0tIQjUxNyolKR4bMiciPDEtubq/4ujv5erx3OLs2+Hr2+Hr3OHq3eLqwcHGRjk1QTQvMSQgLiMeKR8bLSIeNSgkRDk32Nzi4+nw3OLr3OHq3ODp3OHp3uPq3+PpV0xJPTArNCciMiUgNCUhe3JyXlVUNSglhYGD4unw3uLq3uLq3uHp3eLq3eLq3uHoT0M/Oy0oNCYhMyUgRzgz1djdfnh4MyckZV5f4ujv3eDo3ODo3ODo3uHp3uLpjoaHSDk0OywnNykjOSokmJOUu7u/NyonRTs6z9LZ4Obu3d/l3N/m3N/l3uDmrKaoXExIRDYyPC0oPC0oNygjpJ+hSDw5SD48xMfM3+Tr3+Ts29zi29zj3N3j19jdQjY1JR8hIh8gKCIjMCYlMignQDIwV01Lzc/U3uPp3ePp3+Tq19nf19nf19rfztDUNCorERAUEA8TDw4RJBsbNCUiOi4s0NHV3eHm3eHm3eHm3eLmys/Xys/Wx83Ux83USUlOERAUEA8SExASJxwbKx4cJyEi0NPX2d3h2d3i2d3i2d3iiYyPiY2Pi46RjJCTFRQYEA8SDg0QDg0QEA4QEQ8RERAUgYWJtLvBtLzEt8DJu8TN'
    },
    {
      id: 6,
      title: '镜前微光',
      tag: '宽肩窄腰',
      subtitle: '冷调镜拍 · 极致倒三角',
      src: 'assets/levels/level_6.jpg',
      targetLevel: 7,
      accent: '#7EA5B8',
      micro16: 'kYiBpaKbn5qToZ2Wo5+Yp6Ocmo+EblZHRDk0UEM+XU5Hj3hrsaujsKykrqumtLGsgXZup6OdmJSMpJuQt6eZwauZmn9qdV1NXkpBST03ZFFGim9eraCUq6eflZKSmZWWdWhgpZ6VqY53u52HxqePy6uVxKSRoYJwmXlokXRjj3RjemNSsZN6ya2SlpCOlJGTa11Umop7gWhUgWhVk3Zft5Z+vZuEtJF9q4p1lnhkrYt1jHBdhm1YrY5zo5OHko6QYFFIiHlrclxKaFNDWkY3hmxZnX9rpodxo4NshGlWknRgimtXcFtJlHhhqZF9jIeIWEg/jHRhfWRQdV5NSTguY04+YEs9blZFfmNPiGxXalE/U0A1bFxNeGBNjHFbnIl7TT0zgGtahmpWc1tLV0k/aVI/eWFLfWJNi25YhmpUfmJNa1pLcmphZFA/bldFe2dXRDMrgGxcfmNPZVNGcWxkZVNEdV1JeF9KiWxWj3FZg2dRbltKbGhgV05GXEk9ZFdORDUte2tfmHhhdGNUbmlhaWFXcVlFg2hQf2ROlnhfiGxVemJNeXFmcm1jaGNaZmJaQzgxe3Jph21YlHdhbGVcaWRcZ1JCiGxVjXBYi25XiWxVdl5KdWhae3ZseHNpfnlvQDMrenRtdGNUknVfdGZaZ2JbV0Y7eV1Kf2RQfWJQdl1LYU5BNjAuXFlUfXhugn1zOysic2xlb2hffmZUj3VjR0RCGxsfJCIkKiYnKCQmHBsfGBkcGhsfKCgtf3pwgXxyOyoia2RdbWhga2BVjXFdRD04HBwgGhshGxwiGRogGxwiFhcbGRofHh8kbmpjgHtxOiohYlpTbWlgZmFXS0I6h2xaY1FIGhkdFxgdGBofGRogFBUZFxgcHB0iWldSgHtwOSoiWVBJcGtiY15VZltRh2panHhoTDw4GhsgGhwhFxkcERIVGBkdHR4iTUpIfXhuTkM+YltVd3NsbWhgZF9ZbVxUd2JaZVVRQD9CQUBCOTg6NDM1OTg6PDw+TkxMg352'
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
