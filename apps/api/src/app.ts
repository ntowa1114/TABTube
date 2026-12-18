import { Hono } from 'hono';
import { identify, type AppEnv } from './auth';
import type { Config } from './env';
import { HttpError } from './errors';
import { meRoutes } from './routes/me';

export function createApp(config: Config) {
  const app = new Hono<AppEnv>().basePath('/api/v1');

  app.use(async (c, next) => {
    c.set('config', config);
    await next();
    c.header('Cache-Control', 'no-store');
  });

  app.onError((err, c) => {
    if (err instanceof HttpError) return c.json(err.toBody(), err.status);
    console.error(err);
    return c.json(new HttpError('internal', 'サーバーでエラーが起きました').toBody(), 500);
  });
  app.notFound((c) => c.json(new HttpError('not_found', '見つかりません').toBody(), 404));

  const routes = app
    .get('/health', (c) => c.json({ ok: true, stage: config.stage }))
    .use(identify)
    .route('/me', meRoutes);

  return routes;
}

/** フロントの Hono RPC（hc<AppType>）用 */
export type AppType = ReturnType<typeof createApp>;
