"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ComponentProps, MouseEvent } from "react";

type Props = Omit<ComponentProps<typeof Link>, "href" | "onClick"> & {
  href: string;
  /**
   * 要「長成票根」的那個東西:CSS 選擇器(整份文件裡找),沒給就是連結裡的票根(找不到就是連結自己)。
   * 首頁的說明牌用它指到被點亮的那顆星。
   */
  from?: string;
};

type TransitionDocument = Document & { startViewTransition?: (update: () => Promise<void>) => { ready: Promise<void>; skipTransition: () => void } };

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/**
 * 打開一場的連結。支援 View Transitions 的瀏覽器裡,被點的那顆星(或那張票根)會長成單場頁上的票根;
 * 不支援、要求減少動態、或用新分頁開(Ctrl／⌘ 點、中鍵)時,就是一般的連結。
 *
 * 全部發生在使用者按下去的那一刻,所以寫在 onClick:先替來源標上名字,請瀏覽器拍下舊畫面,換頁,
 * 等單場頁的票根出現(最多等 1.5 秒,等不到就照常顯示;這一場已經不在、或被轉去登入頁時不等),瀏覽器再把兩邊接起來。沒有 Effect。
 */
export function ShowLink({ href, from, children, ...rest }: Props) {
  const router = useRouter();
  const open = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const doc = document as TransitionDocument;
    if (!doc.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const source = from ? document.querySelector<HTMLElement>(from) : (e.currentTarget.querySelector<HTMLElement>(".tk") ?? e.currentTarget);
    if (!source) return;
    e.preventDefault();
    source.style.viewTransitionName = "show-ticket";
    const transition = doc.startViewTransition(async () => {
      const fromPath = window.location.pathname;
      router.push(href);
      const giveUp = performance.now() + 1500;
      // 換到單場頁時,等票根(或「找不到」的畫面)出現;被轉去別頁(例如登入過期)就不用等
      const arrived = () => {
        const path = window.location.pathname;
        if (path === fromPath) return false;
        return path !== href || document.querySelector(".show-ticket > .tk, .empty-state") !== null;
      };
      while (performance.now() < giveUp && !arrived()) await wait(16);
      // 等不到(網路慢):不演動畫,畫面馬上解凍,新頁到了照常換上
      if (!arrived()) transition.skipTransition();
      // 換頁沒成功時來源還在畫面上:把名字拿掉,不然下一次會有兩個同名的東西
      source.style.viewTransitionName = "";
    });
    // 略過動畫時瀏覽器會讓 ready 失敗:那是預期中的事,接住它,不要變成沒人處理的錯誤
    transition.ready.catch(() => {});
  };
  return <Link href={href} onClick={open} {...rest}>{children}</Link>;
}
