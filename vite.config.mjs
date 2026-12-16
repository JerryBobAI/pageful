import { defineConfig } from "vite";

// 线上 canonical 是主站工具区 onemac.fun/tools/pageful/（worker 路径路由接管）：
// base 带前缀出正确的资产引用，产物也落在 dist/tools/pageful/ 下——
// ASSETS 键与请求路径完全对齐（剥前缀方案会让 worker 逻辑变厚且 SPA fallback 语义混乱）；
// 子域 pageful.onemac.fun 由 worker 302 过去（仅保旧链）
export default defineConfig({
  base: "/tools/pageful/",
  build: {
    outDir: "dist/tools/pageful",
    emptyOutDir: true,
  },
});
