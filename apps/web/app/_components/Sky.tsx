"use client";

import { useEffect, useRef } from "react";

const COLORS = ["120,150,255", "170,120,255", "225,150,255", "150,200,255", "255,255,255"];

/**
 * 背景星塵:稀疏、很慢的小方塊。純裝飾,所以 aria-hidden。
 *
 * 這裡的 useEffect 同步的外部系統是 canvas 的繪圖迴圈與視窗狀態(大小、分頁是否可見、
 * 使用者是否要求減少動態)。cleanup 會取消動畫影格並移除兩個事件監聽。
 */
export function Sky() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;

    // 固定種子:每次載入星星都在同一個位置,不會一重新整理就整片跳動
    let seed = 7;
    const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    const dots = Array.from({ length: window.innerWidth < 700 ? 70 : 150 }, () => ({
      x: rnd(), y: rnd(), s: rnd() < 0.08 ? 5 + rnd() * 7 : 1.2 + rnd() * 2.4,
      c: COLORS[Math.floor(rnd() * COLORS.length)] ?? "255,255,255", p: rnd() * 6.3, w: 0.3 + rnd() * 0.8,
    }));
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0;
    let height = 0;
    let last = -99;
    let frame = 0;

    const draw = (ms: number) => {
      frame = 0;
      // 每秒約 20 格就夠:星塵很慢,畫更多只是耗電
      if (still || ms - last >= 50) {
        last = ms;
        const t = ms / 1000;
        g.clearRect(0, 0, width, height);
        g.globalCompositeOperation = "lighter";
        for (const d of dots) {
          const x = ((d.x + t * 0.004 * d.w) % 1) * width;
          const y = ((d.y + Math.sin(t * 0.05 * d.w + d.p) * 0.01 + 1) % 1) * height;
          const a = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * d.w + d.p));
          g.save();
          g.translate(x, y);
          g.rotate(d.p + t * d.w * 0.2);
          if (d.s > 4) {
            g.fillStyle = `rgba(${d.c},${a * 0.18})`;
            g.fillRect(-d.s * 1.4, -d.s * 1.4, d.s * 2.8, d.s * 2.8);
          }
          g.fillStyle = `rgba(${d.c},${a})`;
          g.fillRect(-d.s / 2, -d.s * 0.38, d.s, d.s * 0.76);
          g.restore();
        }
      }
      if (!still && !document.hidden) frame = requestAnimationFrame(draw);
    };

    const fit = () => {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      if (still) draw(0);
    };
    const resume = () => {
      if (!document.hidden && !still && frame === 0) frame = requestAnimationFrame(draw);
    };

    window.addEventListener("resize", fit);
    document.addEventListener("visibilitychange", resume);
    fit();
    resume();

    return () => {
      window.removeEventListener("resize", fit);
      document.removeEventListener("visibilitychange", resume);
      if (frame !== 0) cancelAnimationFrame(frame);
    };
  }, []);

  return <canvas ref={ref} className="sky" aria-hidden="true" />;
}
