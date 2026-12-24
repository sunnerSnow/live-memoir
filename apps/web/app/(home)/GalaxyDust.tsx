"use client";

import { useEffect, useRef } from "react";

const COLORS = ["120,150,255", "90,120,240", "170,120,255", "225,150,255", "150,200,255", "255,255,255"];
const ARMS = 3;

/**
 * 首頁背景的星系:幾百片小方塊排成三條旋臂,開場從四周聚攏,之後慢慢轉。純裝飾。
 * 場次的星星不畫在這裡 —— 它們是蓋在上面的真按鈕(Galaxy.tsx),位置固定,才點得到。
 *
 * 這個 useEffect 同步的外部系統是 canvas 的繪圖迴圈與視窗狀態(大小、指標位置、
 * 分頁是否可見、是否要求減少動態)。cleanup 取消動畫影格並移除三個事件監聽。
 */
export function GalaxyDust() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;

    let seed = 20261223;
    const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    const dust = Array.from({ length: window.innerWidth < 700 ? 650 : 1400 }, (_, i) => {
      const t = Math.pow(rnd(), 0.7);
      return {
        a: (i % ARMS) * ((Math.PI * 2) / ARMS) + t * 4.2 + (rnd() - 0.5) * (0.9 - t * 0.35),
        r: 0.12 + t * 1.25,
        y: (rnd() - 0.5) * 0.22 * (1.3 - t),
        s: rnd() < 0.06 ? 7 + rnd() * 13 : 1.6 + rnd() * 3.4,
        c: COLORS[Math.floor(rnd() * COLORS.length)] ?? "255,255,255",
        spin: rnd() * 6.3, w: 0.5 + rnd() * 1.2, ox: (rnd() - 0.5) * 5, oy: (rnd() - 0.5) * 5, d: rnd() * 0.6,
      };
    });
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
    let W = 0, H = 0, D = 1, frame = 0;
    // 開場動畫從這個元件第一次畫的時候起算,不是從整頁載入起算:從回憶錄點 Logo 回來也會再聚攏一次
    let t0 = -1;
    let mx = 0, my = 0, tx = 0, ty = 0;

    const draw = (ms: number) => {
      frame = 0;
      if (t0 < 0) t0 = ms;
      const t = still ? 99 : (ms - t0) / 1000;
      mx += (tx - mx) * 0.04;
      my += (ty - my) * 0.04;
      g.setTransform(D, 0, 0, D, 0, 0);
      g.clearRect(0, 0, W, H);
      // 手機:星系縮小、放在上半部,下半部留給標題和按鈕
      const small = W < 700;
      const cx = W * (small ? 0.5 : 0.68), cy = H * (small ? 0.3 : 0.5);
      const R = small ? Math.min(W, H) * 0.95 : Math.max(W, H) * 0.52;
      const tilt = 1.02 + my * 0.25, ct = Math.cos(tilt), st = Math.sin(tilt);
      const roll = -0.42 + mx * 0.25, cr = Math.cos(roll), sr = Math.sin(roll);
      g.globalCompositeOperation = "lighter";
      for (const p of dust) {
        const ang = p.a + (t * 0.045) / (0.35 + p.r * 0.6); // 內圈轉得快、外圈慢
        const x0 = Math.cos(ang) * p.r, z0 = Math.sin(ang) * p.r, y0 = p.y + Math.sin(t * p.w + p.spin) * 0.012;
        const y2 = y0 * ct - z0 * st, z2 = y0 * st + z0 * ct;
        const k = 1.9 / (1.9 + z2);
        const e = ease((t - p.d) / 2.6); // 開場從四周聚攏
        const x = cx + (x0 * cr - y2 * sr) * R * k + p.ox * R * (1 - e);
        const y = cy + (x0 * sr + y2 * cr) * R * k + p.oy * R * (1 - e);
        const s = p.s * k * k * (small ? 0.8 : 1.1);
        if (x < -40 || x > W + 40 || y < -40 || y > H + 40) continue;
        const al = Math.min(1, (0.45 + 0.55 * (0.55 + 0.45 * Math.sin(t * p.w * 1.7 + p.spin))) * e * Math.min(1, k * 1.1));
        if (s <= 3) {
          // 小的不轉,省掉大部分的矩陣運算
          g.fillStyle = `rgba(${p.c},${al})`;
          g.fillRect(x - s / 2, y - s * 0.38, s, s * 0.76);
          continue;
        }
        const turn = p.spin + t * p.w * 0.35, c = Math.cos(turn) * D, sn = Math.sin(turn) * D;
        g.setTransform(c, sn, -sn, c, x * D, y * D);
        g.fillStyle = `rgba(${p.c},${al * 0.2})`;
        g.fillRect(-s * 1.4, -s * 1.4, s * 2.8, s * 2.8);
        g.fillStyle = `rgba(${p.c},${al})`;
        g.fillRect(-s / 2, -s * 0.38, s, s * 0.76);
        g.setTransform(D, 0, 0, D, 0, 0);
      }
      if (!still && !document.hidden) frame = requestAnimationFrame(draw);
    };

    const fit = () => {
      D = Math.min(1.5, window.devicePixelRatio || 1);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = W * D;
      canvas.height = H * D;
      if (still) draw(0);
    };
    const resume = () => {
      if (!document.hidden && !still && frame === 0) frame = requestAnimationFrame(draw);
    };
    const follow = (e: PointerEvent) => {
      tx = e.clientX / W - 0.5;
      ty = e.clientY / H - 0.5;
    };

    window.addEventListener("resize", fit);
    window.addEventListener("pointermove", follow);
    document.addEventListener("visibilitychange", resume);
    fit();
    resume();

    return () => {
      window.removeEventListener("resize", fit);
      window.removeEventListener("pointermove", follow);
      document.removeEventListener("visibilitychange", resume);
      if (frame !== 0) cancelAnimationFrame(frame);
    };
  }, []);

  return <canvas ref={ref} className="sky" aria-hidden="true" />;
}
