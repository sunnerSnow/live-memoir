"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Map as LeafletMap, Marker } from "leaflet";
import { crossesPacific, dotted, hue, igniteInterval, spreadCircles, ticketColors, type MapCity, type MapStep } from "@live-memoir/core";

type Props = {
  cities: MapCity[];
  steps: MapStep[];
  /** 城市名稱 → 「只看這個城市」的網址(伺服器算好帶進來) */
  hrefs: Record<string, string>;
};

const GRID = 24;
const WAVE_LIFE = 1700;

/**
 * 地圖:燈暗的場館。去過的城市依日期一場一場點亮,每亮一次,底下的網點從那裡盪開一圈。
 *
 * 底圖不用圖磚服務,只畫一份放在自己網站上的海岸線(Natural Earth,公有領域)。
 *
 * 這個 useEffect 同步的外部系統是 Leaflet(第三方 DOM 函式庫)、點亮用的計時器、
 * 網點的繪圖迴圈與海岸線的下載。資料或「再點亮一次」改變時整張地圖重建。
 * cleanup:中止下載、清計時器、取消動畫影格、`map.remove()`(會一併解除 Leaflet 自己的監聽)。
 */
export function MapView({ cities, steps, hrefs }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const caption = useRef<HTMLParagraphElement>(null);
  const replay = useRef<HTMLButtonElement>(null);
  // 按「再點亮一次」就加一,讓下面的 Effect 重跑
  const [round, setRound] = useState(0);
  const router = useRouter();

  useEffect(() => {
    const abort = new AbortController();
    let cancelled = false;
    let map: LeafletMap | undefined;
    let timer = 0;
    let raf = 0;

    const say = (small: string, text: string) => {
      const el = caption.current;
      if (!el) return;
      // 用 DOM API 組,不用 innerHTML:藝人與城市名稱是使用者輸入
      const s = document.createElement("small");
      s.textContent = small;
      el.replaceChildren(s, document.createTextNode(text));
    };

    void (async () => {
      const L = (await import("leaflet")).default;
      const el = box.current;
      if (cancelled || !el || cities.length === 0) return;
      if (replay.current) {
        // 按鈕要藏起來了:焦點還在它身上的話先移到說明文字,不然鍵盤使用者會被丟回頁面開頭
        if (document.activeElement === replay.current) caption.current?.focus();
        replay.current.hidden = true;
      }
      caption.current?.replaceChildren();

      // minZoom 0、zoomSnap 0.5:手機寬度要縮到整個世界那麼小,才裝得下跨洲的組合(台北加洛杉磯)
      const m = (map = L.map(el, { scrollWheelZoom: false, minZoom: 0, maxZoom: 9, zoomSnap: 0.5 }));
      m.attributionControl.setPrefix("Leaflet");
      m.attributionControl.addAttribution("海岸線：Natural Earth");
      m.createPane("land").style.zIndex = "300";

      const compactMap = el.clientWidth < 520;
      // 去過的城市隔著太平洋(台北加洛杉磯)時,西半球往右移一圈,地圖就以太平洋為中心
      const pacific = crossesPacific(cities.map((c) => c.lng));
      const points = cities.map((c) => L.latLng(c.lat, pacific && c.lng < 0 ? c.lng + 360 : c.lng));
      if (points.length > 1) m.fitBounds(L.latLngBounds(points), { padding: compactMap ? [40, 40] : [70, 70], maxZoom: 8, animate: false });
      else m.setView(points[0] as L.LatLng, 7, { animate: false });

      fetch("/land.json", { signal: abort.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((land) => {
          if (land && !cancelled) {
            // renderer 放在 style 裡:每個多邊形都用同一個 canvas 畫(一千多塊陸地用 SVG 會很慢)
            const renderer = L.canvas({ pane: "land" });
            const style = () => ({ renderer, fillColor: "#17227a", fillOpacity: 1, color: "rgba(170,185,255,.55)", weight: 1 });
            L.geoJSON(land, { pane: "land", interactive: false, style }).addTo(m);
            // 以太平洋為中心時,右邊再畫一份陸地,美洲才會出現在亞洲的東邊
            if (pacific) {
              L.geoJSON(land, { pane: "land", interactive: false, style, coordsToLatLng: (c) => L.latLng(c[1] ?? 0, (c[0] ?? 0) + 360) }).addTo(m);
            }
          }
        })
        .catch(() => undefined); // 沒有海岸線也還看得到光點,不用報錯

      // ── 網點:鋪在底圖上,點亮城市時從那裡盪開一圈 ──
      const canvas = L.DomUtil.create("canvas", "", m.createPane("dots"));
      const g = canvas.getContext("2d");
      const waves: { at: L.LatLng; color: string; t: number }[] = [];
      const drawDots = () => {
        // 可能是被 fitDots 直接叫的:先取消已經排好的那一格,不然每拖一下就多一條繪圖迴圈
        if (raf !== 0) cancelAnimationFrame(raf);
        raf = 0;
        if (!g || cancelled) return;
        const w = el.clientWidth, h = el.clientHeight, now = performance.now();
        for (let k = waves.length - 1; k >= 0; k -= 1) if (now - (waves[k] as { t: number }).t > WAVE_LIFE) waves.splice(k, 1);
        const live = waves.map((v) => {
          const p = m.latLngToContainerPoint(v.at), age = (now - v.t) / WAVE_LIFE;
          return { x: p.x, y: p.y, R: age * 560, f: 1 - age, c: v.color };
        });
        g.clearRect(0, 0, w, h);
        for (let y = GRID / 2; y < h; y += GRID) {
          for (let x = GRID / 2; x < w; x += GRID) {
            let best = 0, color = "#fff";
            for (const v of live) {
              const d = Math.hypot(x - v.x, y - v.y) - v.R, k = Math.exp((-d * d) / 2600) * v.f;
              if (k > best) { best = k; color = v.c; }
            }
            const on = best > 0.04;
            g.fillStyle = on ? color : "#fff";
            g.globalAlpha = on ? Math.min(1, 0.15 + best) : 0.1;
            g.beginPath();
            g.arc(x, y, 1.1 + (on ? best * 7 : 0), 0, 6.3);
            g.fill();
          }
        }
        if (live.length > 0) raf = requestAnimationFrame(drawDots);
      };
      const fitDots = () => {
        if (!g) return;
        const d = window.devicePixelRatio || 1, w = el.clientWidth, h = el.clientHeight;
        // 重設 width/height 會重新配置畫布,只在大小真的變了才做(拖曳時每一格都會進來)
        if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) {
          canvas.width = Math.round(w * d);
          canvas.height = Math.round(h * d);
          canvas.style.width = `${w}px`;
          canvas.style.height = `${h}px`;
        }
        g.setTransform(d, 0, 0, d, 0, 0);
        L.DomUtil.setPosition(canvas, m.containerPointToLayerPoint([0, 0]));
        drawDots();
      };
      const pulse = (at: L.LatLng, color: string) => {
        waves.push({ at, color, t: performance.now() });
        if (raf === 0) raf = requestAnimationFrame(drawDots);
      };
      m.on("move zoom resize", fitDots);
      fitDots();

      // ── 城市的光點:場次越多越大;手機上整體小一號 ──
      const compact = compactMap;
      const max = cities[0]?.count ?? 1;
      const pins = new Map<string, { el: HTMLButtonElement; count: HTMLElement; marker: Marker; size: number; total: number; lit: number; color: string }>();
      cities.forEach((c, i) => {
        const size = Math.round((compact ? 44 : 54) + (compact ? 26 : 46) * (c.count / max));
        const button = document.createElement("button");
        button.type = "button";
        button.className = "pin";
        button.style.setProperty("--a", ticketColors(c.name).a);
        const name = document.createElement("span");
        name.textContent = c.name;
        const count = document.createElement("b");
        name.append(count);
        button.append(name);
        button.setAttribute("aria-label", `${c.name}，${c.count} 場。只看這個城市`);
        // 從光點上開始拖地圖,放開時瀏覽器還是會送 click:指標移動超過幾個像素就不算點擊
        let downX = 0, downY = 0;
        button.addEventListener("pointerdown", (e) => { downX = e.clientX; downY = e.clientY; });
        button.addEventListener("click", (e) => {
          if (e.detail > 0 && Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
          const href = hrefs[c.name];
          if (href) router.push(href, { scroll: false });
        });
        const marker = L.marker(points[i] as L.LatLng, {
          icon: L.divIcon({ html: button, iconSize: [size, size], className: "pin-icon" }),
          keyboard: false, // 鍵盤焦點在裡面的按鈕上,不要外層再多一個停駐點
        }).addTo(m);
        pins.set(c.name, { el: button, count, marker, size, total: c.count, lit: 0, color: `hsl(${hue(c.name)} 90% 70%)` });
      });

      // 相鄰城市(台北與新北、東京與橫濱)在畫面上只差幾個像素:把重疊的光點推開
      const spread = () => {
        const at = spreadCircles(cities.map((c, i) => {
          const p = m.latLngToLayerPoint(points[i] as L.LatLng);
          return { x: p.x, y: p.y, r: (pins.get(c.name)?.size ?? 0) / 2 };
        }));
        cities.forEach((c, i) => {
          const p = at[i];
          if (p) pins.get(c.name)?.marker.setLatLng(m.layerPointToLatLng(L.point(p.x, p.y)));
        });
      };
      m.on("zoomend", spread);
      spread();

      // ── 依日期一場一場點亮;同一個城市再去一次,就再閃一次、數字加一 ──
      const finish = () => {
        window.clearInterval(timer);
        for (const p of pins.values()) {
          p.el.classList.add("lit");
          p.count.textContent = String(p.total);
        }
        const first = steps[0], last = steps[steps.length - 1];
        if (first && last) say(`${dotted(first.date)} – ${dotted(last.date)}`, `點亮了 ${pins.size} 個城市，${steps.length} 場`);
        if (replay.current) replay.current.hidden = false;
      };
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        finish();
        // 沒有動畫可以重播,就不放「再點亮一次」
        if (replay.current) replay.current.hidden = true;
        return;
      }
      let i = 0;
      timer = window.setInterval(() => {
        const step = steps[i];
        const pin = step ? pins.get(step.city) : undefined;
        if (!step || !pin) {
          finish();
          return;
        }
        i += 1;
        pin.lit += 1;
        pin.count.textContent = String(pin.lit);
        pin.el.classList.add("lit");
        pin.el.classList.remove("flash");
        void pin.el.offsetWidth; // 強制重排,同一顆連閃兩次時動畫才會重播
        pin.el.classList.add("flash");
        const ring = document.createElement("i");
        ring.className = "ring";
        ring.addEventListener("animationend", () => ring.remove());
        pin.el.append(ring);
        pulse(pin.marker.getLatLng(), pin.color);
        say(dotted(step.date), `${step.label}　${step.city}`);
      }, igniteInterval(steps.length));
    })().catch(() => {
      // 換版後舊分頁可能載不到地圖的程式:留一句話,不要只剩一塊空白
      if (!cancelled && caption.current) caption.current.textContent = "地圖載入不了，請重新整理頁面。";
    });

    return () => {
      cancelled = true;
      abort.abort();
      window.clearInterval(timer);
      if (raf !== 0) cancelAnimationFrame(raf);
      map?.remove();
    };
  }, [cities, steps, hrefs, round, router]);

  return (
    <div className="mapwrap">
      <div ref={box} className="map" />
      <p ref={caption} className="mapcap" aria-live="off" tabIndex={-1} />
      <button ref={replay} type="button" className="replay" hidden onClick={() => setRound((n) => n + 1)}>再點亮一次</button>
    </div>
  );
}
