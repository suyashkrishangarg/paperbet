// Cloudflare Pages Function: /api/pass/config | order | verify | restore
import { handlePass, type PassEnv } from '../../../server/pass';

interface Ctx { request: Request; env: PassEnv; params: { action?: string | string[] } }

export const onRequest = (ctx: Ctx): Promise<Response> => {
  const action = Array.isArray(ctx.params.action) ? ctx.params.action[0] : ctx.params.action ?? '';
  return handlePass(action, ctx.request, ctx.env);
};
