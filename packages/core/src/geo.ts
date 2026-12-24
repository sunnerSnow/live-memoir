/**
 * 地圖用的計算(純函式):哪些城市放得上地圖、點亮的順序、光點怎麼錯開。
 * 城市名稱與座標在 city.ts。
 */
import { cityName, geoOf } from "./city";
import { tally } from "./memoir";
import type { Show } from "./show";

export type MapCity = { name: string; lat: number; lng: number; count: number };
export type MapStep = { date: string; city: string; label: string };
export type MapPlan = {
  /** 放得上地圖的城市,場次多的在前 */
  cities: MapCity[];
  /** 表裡沒有座標的城市名稱 */
  lost: string[];
  /** 點亮的順序:依日期一場一步(只含放得上地圖的) */
  steps: MapStep[];
};

/** 輸入的場次要已依日期由舊到新排好 */
export function mapPlan(shows: readonly Pick<Show, "date" | "city" | "artists">[]): MapPlan {
  const cities: MapCity[] = [];
  const lost: string[] = [];
  // 用標準名稱統計:「台北」和「臺北市」是同一顆光點
  for (const [name, count] of tally(shows.map((s) => cityName(s.city)))) {
    const at = geoOf(name);
    if (at) cities.push({ name, lat: at[0], lng: at[1], count });
    else lost.push(name);
  }
  const placed = new Set(cities.map((c) => c.name));
  const steps = shows
    .map((s) => ({ date: s.date, city: cityName(s.city), label: s.artists.join("、") }))
    .filter((s) => placed.has(s.city));
  return { cities, lost, steps };
}

/**
 * 這些經度要不要改用「以太平洋為中心」的排法。
 *
 * 台北(東經 121)和洛杉磯(西經 118)在一般地圖上分在左右兩端,中間隔著大西洋與歐洲;
 * 其實它們隔著太平洋,只差 121 度。把西半球的經度加 360 之後如果整體跨度變小,就該這樣排。
 */
export function crossesPacific(lngs: readonly number[]): boolean {
  if (lngs.length < 2) return false;
  const span = (xs: readonly number[]) => Math.max(...xs) - Math.min(...xs);
  return span(lngs.map((x) => (x < 0 ? x + 360 : x))) < span(lngs);
}

/** 每點亮一步隔多久(毫秒):場次少慢慢亮,多了加快,整段大約 12 秒內跑完 */
export function igniteInterval(steps: number): number {
  return Math.max(140, Math.min(520, Math.round(12000 / Math.max(1, steps))));
}

export type Circle = { x: number; y: number; r: number };

/**
 * 把互相重疊的圓推開(畫面座標)。台北和新北、東京和橫濱在地圖上只差幾個像素,
 * 光點不錯開就會一個蓋住一個、點不到。
 *
 * 做法:重疊的兩個圓沿連心線各退一步,小的退得多、大的幾乎不動(場次多的城市留在原位);
 * 同時每個圓都被輕輕拉回自己真正的位置,所以不會越漂越遠。反覆到沒有重疊為止。
 * 順序固定、沒有亂數,同樣的輸入永遠得到同樣的結果。
 */
export function spreadCircles(circles: readonly Circle[], gap = 4, rounds = 80): { x: number; y: number }[] {
  const at = circles.map((c) => ({ x: c.x, y: c.y }));
  for (let round = 0; round < rounds; round += 1) {
    let moved = false;
    for (let i = 0; i < at.length; i += 1) {
      for (let j = i + 1; j < at.length; j += 1) {
        const a = at[i] as { x: number; y: number };
        const b = at[j] as { x: number; y: number };
        const ra = (circles[i] as Circle).r;
        const rb = (circles[j] as Circle).r;
        const need = ra + rb + gap;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let dist = Math.hypot(dx, dy);
        if (dist >= need) continue;
        if (dist < 0.01) {
          // 完全同一點:固定往右下推開,不用亂數
          dx = 1;
          dy = 0.35 * (j - i);
          dist = Math.hypot(dx, dy);
        }
        const push = (need - dist) / dist;
        // 面積大的少動:權重用對方半徑的平方
        const wa = (rb * rb) / (ra * ra + rb * rb);
        a.x -= dx * push * wa;
        a.y -= dy * push * wa;
        b.x += dx * push * (1 - wa);
        b.y += dy * push * (1 - wa);
        moved = true;
      }
    }
    if (!moved) break;
    // 最後幾輪不再往回拉,確保結束時真的沒有重疊
    if (round < rounds - 20) {
      at.forEach((p, i) => {
        const home = circles[i] as Circle;
        p.x += (home.x - p.x) * 0.04;
        p.y += (home.y - p.y) * 0.04;
      });
    }
  }
  return at;
}
