import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 要在 `next dev` 開著的時候並行跑 build 驗證,用 NEXT_DIST_DIR=.next-verify 開另一個目錄,
  // 不然 dev server 會找不到自己的 chunk
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  // monorepo 根目錄(避免 Next 誤把家目錄的雜散 lockfile 當成 workspace root)
  outputFileTracingRoot: path.join(__dirname, "..", ".."),
  transpilePackages: ["@live-memoir/auth", "@live-memoir/config", "@live-memoir/core", "@live-memoir/db"],
  experimental: {
    // 匯入備份是把整份 JSON 當參數送進 server action;預設上限 1MB,兩千場加歌單會超過
    serverActions: { bodySizeLimit: "4mb" },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
