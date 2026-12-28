import { notFound } from "next/navigation";

/** `/demo` 底下其他打錯的網址:交給示範自己的 404(不然會落到全站的 404,它連回要登入的首頁) */
export default function DemoUnknownPage() {
  notFound();
}
