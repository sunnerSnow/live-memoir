/**
 * 首頁星空的排法(純函式):每一場是一顆星,最早的一場在中心,越近的越外圈。
 *
 * 用葉序(向日葵種子)的排法:第 i 顆的角度是 i × 黃金角、半徑是 √(i/n)。
 * 這樣不論有 3 場還是 300 場,星星都均勻鋪滿整個圓、彼此間距幾乎相等 ——
 * 原型把星星排在旋臂上,場次少的時候全部擠在一小段弧線上,手機上尤其難點。
 */

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

export type StarPoint = { x: number; y: number };

/** 回傳單位圓內的座標(x、y 都在 -1 到 1 之間),第 0 顆最靠近中心 */
export function starLayout(count: number): StarPoint[] {
  return Array.from({ length: count }, (_, i) => {
    const radius = count === 1 ? 0 : Math.sqrt((i + 0.5) / count);
    const angle = i * GOLDEN_ANGLE - Math.PI / 2;
    // + 0:把 -0 變回 0(半徑是 0 時乘出來可能是負零)
    return { x: radius * Math.cos(angle) + 0, y: radius * Math.sin(angle) + 0 };
  });
}

/** 一顆一顆亮起來的間隔(毫秒):場次再多,整片星空也在 3 秒左右亮完 */
export function starStagger(count: number): number {
  return Math.round(Math.min(140, 3000 / Math.max(1, count)));
}

/**
 * 星空可以放大到幾倍(第一個永遠是 1 = 不放大)。
 *
 * 星星的點擊範圍約是「舞台邊長 × 0.68 ÷ √場次」,場次一多就小於 44px。
 * 放大舞台就能把它撐回 44px:這裡算出在最小的舞台(小手機,約 250px)上需要幾倍,
 * 每一級放大 1.6 倍直到夠用為止。場次少到本來就有 44px 時只回傳 [1],畫面上不出現放大鈕。
 */
export function starZoomLevels(count: number, minStage = 250): number[] {
  const need = (44 * Math.sqrt(Math.max(1, count))) / (0.68 * minStage);
  const levels = [1];
  while (levels[levels.length - 1]! < need && levels.length < 7) levels.push(Math.round(levels[levels.length - 1]! * 160) / 100);
  return levels;
}
