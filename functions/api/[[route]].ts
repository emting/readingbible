import app from '../../workers/app';
import type { EnvBindings } from '../../workers/types';

// Cloudflare Pages Functions 入口（攔截所有 /api/* 請求並轉交 Hono App）
interface PagesFunctionContext {
  request: Request;
  env: EnvBindings;
  waitUntil: (promise: Promise<unknown>) => void;
  passThroughOnException: () => void;
}

export const onRequest = (context: PagesFunctionContext): Response | Promise<Response> => {
  return app.fetch(context.request, context.env, {
    waitUntil: context.waitUntil,
    passThroughOnException: context.passThroughOnException,
    props: {},
  });
};
