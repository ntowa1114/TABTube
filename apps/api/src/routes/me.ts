import { Hono } from 'hono';
import { requireUser, type AppEnv } from '../auth';

/**
 * 名前とアイコンはアクセストークンに入っていないので、フロントが IDトークンから読む（90 の A-04）。
 * ここではサーバーが知っている情報（sub と管理者かどうか）だけを返す。
 */
export const meRoutes = new Hono<AppEnv>().get('/', requireUser, (c) => {
  const user = c.var.user!;
  return c.json({ sub: user.sub, isAdmin: user.isAdmin });
});
