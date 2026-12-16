// assets + 子域 302（原 assets-only，2026-12-16 迁主站工具区后加逻辑层）：
// canonical = onemac.fun/tools/pageful/（one-mac 工具区语义，子域是 landing 专属——用户裁决）；
// pageful.onemac.fun 仅保旧链，整域 301 到主域路径。
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname === "pageful.onemac.fun") {
      return Response.redirect(`https://onemac.fun/tools/pageful${url.pathname}${url.search}`, 301);
    }
    return env.ASSETS.fetch(request);
  },
};
