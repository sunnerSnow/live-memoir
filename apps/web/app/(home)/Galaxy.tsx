"use client";

import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ShowLink } from "../_components/ShowLink";

export type Star = {
  id: string;
  /** 2024.02.24 */
  when: string;
  year: string;
  /** 演出名稱,沒有就是藝人 */
  name: string;
  /** 第二行:藝人或場館 */
  detail: string;
  color: string;
  /** 單位圓內的座標,-1 到 1 */
  x: number;
  y: number;
};

/** 星星在舞台上的位置(0 到 1):單位圓的座標縮到舞台中間的 92% */
const at = (v: number) => 0.5 + v * 0.46;

/**
 * 場次的星星。每一顆是真的按鈕,所以滑鼠、觸控、鍵盤、螢幕閱讀器走的是同一條路:
 * 按一顆星 → 旁邊出現說明牌 → 牌上的連結打開那一場(那顆星會長成單場頁的票根,見 ShowLink)。
 *
 * 位置由伺服器算好(core 的 starLayout)用百分比擺放,一顆一顆亮起來靠 CSS 的
 * animation-delay。
 *
 * 場次多到星星擠在一起時(zooms 不只一級)可以放大:舞台變大、外框變成可以捲動的視窗,
 * 觸控直接用手指拖、滑鼠可以按住拖或用滾輪,鍵盤 Tab 到視窗外的星星時瀏覽器會自己捲過去。
 * 捲動位置交給瀏覽器管,這裡的狀態只有「打開哪一顆」和「放大到第幾級」,沒有 Effect。
 */
export function Galaxy({ stars, stagger, zooms, base = "" }: { stars: Star[]; stagger: number; zooms: number[]; base?: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const [level, setLevel] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLOListElement>(null);
  // 滑鼠拖曳:起點與當時的捲動位置;moved 用來分辨「拖」和「點」
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null);
  const last = stars.length - 1;
  const zoom = zooms[level] ?? 1;
  const zoomed = zoom > 1;

  /** 把舞台上的某一點(0 到 1)捲到視窗裡放說明牌的位置。舞台四周留了邊,所以捲動量剛好是 比例 × 舞台邊長 */
  const bring = (fx: number, fy: number, smooth: boolean) => {
    const size = stage.current?.clientWidth ?? 0;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    scroller.current?.scrollTo({ left: fx * size, top: fy * size, behavior: smooth && !calm ? "smooth" : "auto" });
  };

  const zoomTo = (next: number) => {
    // 到頂或到底的按鈕只標成 aria-disabled(真的 disabled 會讓鍵盤焦點掉到頁面上),所以這裡自己擋
    if (next < 0 || next >= zooms.length) return;
    const el = scroller.current;
    const size = stage.current?.clientWidth ?? 0;
    const picked = stars.find((s) => s.id === open);
    // 放大縮小時盯著同一個地方:有打開的星就盯著它,不然盯著目前視窗對著的那一點
    const fx = picked ? at(picked.x) : zoomed && size > 0 && el ? el.scrollLeft / size : 0.5;
    const fy = picked ? at(picked.y) : zoomed && size > 0 && el ? el.scrollTop / size : 0.5;
    // 要等新的舞台大小畫出來才能捲,所以這一次更新要同步完成
    flushSync(() => setLevel(next));
    if ((zooms[next] ?? 1) > 1) bring(fx, fy, false);
    else el?.scrollTo(0, 0);
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = scroller.current;
    if (!zoomed || !el || e.pointerType !== "mouse" || e.button !== 0) return;
    drag.current = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop, moved: false };
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const el = scroller.current;
    if (!d || !el) return;
    if ((e.buttons & 1) === 0) { drag.current = null; return; }
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 6) return;
    d.moved = true;
    el.scrollLeft = d.left - dx;
    el.scrollTop = d.top - dy;
  };

  return (
    <div
      className={zoomed ? "galaxy zoomed" : "galaxy"}
      style={{ "--k": 1 / Math.sqrt(Math.max(1, stars.length)), "--z": zoom } as CSSProperties}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || open === null) return;
        // 先把焦點放回星星,再收起牌子:不然焦點會跟著牌子一起消失。焦點在放大鈕上時也收得起來
        e.currentTarget.querySelector<HTMLButtonElement>("li.on .star")?.focus();
        setOpen(null);
      }}
    >
      {/* 說明牌打開時,鋪一層看不見的底:點星星以外的任何地方都會收起來 */}
      {open !== null ? <button type="button" className="star-backdrop" tabIndex={-1} aria-label="收起說明牌" onClick={() => setOpen(null)} /> : null}
      <div
        ref={scroller}
        className="sky-scroll"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onClickCapture={(e) => {
          // 剛拖完放開的那一下不算點擊。只擋真的滑鼠點擊(detail > 0):在視窗外放開時這個記號會留著,
          // 不能讓它吃掉之後鍵盤按下的 Enter
          if (drag.current?.moved && e.detail > 0) { e.stopPropagation(); e.preventDefault(); }
          drag.current = null;
        }}
        onClick={(e) => {
          // 放大時這個視窗蓋在底層上面,點到空的夜空要自己收起說明牌
          if (!(e.target as HTMLElement).closest(".star, .starcard")) setOpen(null);
        }}
      >
        <ol ref={stage} aria-label="所有場次，從最早到最近">
          {stars.map((s, i) => {
            const active = open === s.id;
            const side = `${s.x > 0.15 ? "to-left" : "to-right"} ${s.y < -0.2 ? "to-down" : "to-up"}`;
            return (
              <li
                key={s.id}
                className={`${active ? "on " : ""}${side}`}
                // --fx:這顆星在舞台寬度的幾分之幾,說明牌靠它算出不超出舞台的位置
                style={{ left: `${at(s.x) * 100}%`, top: `${at(s.y) * 100}%`, "--fx": at(s.x), "--c": s.color, "--d": `${1200 + i * stagger}ms` } as CSSProperties}
              >
                <button
                  type="button"
                  className="star"
                  aria-expanded={active}
                  aria-label={`${s.when} ${s.name}`}
                  // 鍵盤走到只露出一點邊的星星時,瀏覽器不一定會捲,這裡補上:整顆帶進視窗(已經看得到就不動)
                  onFocus={(e) => { if (zoomed) e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" }); }}
                  onClick={() => {
                    setOpen(active ? null : s.id);
                    // 放大時把這顆星帶到視窗中間偏下,說明牌在它上方才放得下
                    if (!active && zoomed) bring(at(s.x), at(s.y), true);
                  }}
                >
                  <i aria-hidden="true" />
                </button>
                {(i === 0 || i === last) && !active ? (
                  <span className="tag" aria-hidden="true">{i === 0 ? "第一場" : "最近一場"}　{s.year}</span>
                ) : null}
                {active ? (
                  <div className="starcard">
                    <b>{s.name}</b>
                    <span>{s.when}{s.detail ? `　${s.detail}` : ""}</span>
                    <ShowLink href={`${base}/shows/${s.id}`} from=".galaxy li.on .star i">打開這一場</ShowLink>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
      </div>
      {zooms.length > 1 ? (
        <div className="sky-zoom" role="group" aria-label="星空的大小">
          <button type="button" aria-label="縮小星空" aria-disabled={level === 0} onClick={() => zoomTo(level - 1)}>－</button>
          <button type="button" aria-label="放大星空" aria-disabled={level === zooms.length - 1} onClick={() => zoomTo(level + 1)}>＋</button>
        </div>
      ) : null}
    </div>
  );
}
