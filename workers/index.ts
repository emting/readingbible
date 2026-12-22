import app from './app';
import type { EnvBindings } from './types';

// Cloudflare Workers + Static Assets 統一入口：
// - /api/* 交由 Hono API 處理
// - 其他靜態資源與 SPA 路由交由 Cloudflare Edge ASSETS 服務
export default {
  async fetch(
    request: Request,
    env: EnvBindings,
    ctx: Parameters<typeof app.fetch>[2]
  ): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/') || !env.ASSETS) {
      return app.fetch(request, env, ctx);
    }
    return env.ASSETS.fetch(request);
  },
};
