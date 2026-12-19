import { Hono } from 'hono';
import { identify, type AppEnv } from './auth';
import { isThrottled } from './db/errors';
import type { Deps } from './deps';
import type { Config } from './env';
import { HttpError } from './errors';
import { adminRoutes } from './routes/admin';
import { meRoutes } from './routes/me';
import { playlistRoutes } from './routes/playlists';
import { userDataRoutes } from './routes/user-data';
import { videoRoutes } from './routes/videos';
import { youtubeRoutes } from './routes/youtube';

export function createApp(config: Config, deps: Deps) {
  const app = new Hono<AppEnv>().basePath('/api/v1');

  app.use(async (c, next) => {
    c.set('config', config);
    c.set('deps', deps);
    await next();
    c.header('Cache-Control', 'no-store');
  });

  app.onError((err, c) => {
    if (err instanceof HttpError) return c.json(err.toBody(), err.status);
    console.error(err);
    if (isThrottled(err)) {
      const busy = new HttpError(
        'service_unavailable',
        '混み合っています。1分ほど待ってから、もう一度お試しください',
      );
      return c.json(busy.toBody(), busy.status);
    }
    return c.json(new HttpError('internal', 'サーバーでエラーが起きました').toBody(), 500);
  });
  app.notFound((c) => c.json(new HttpError('not_found', '見つかりません').toBody(), 404));

  const routes = app
    .get('/health', (c) => c.json({ ok: true, stage: config.stage }))
    .use(identify)
    .route('/me', meRoutes)
    .route('/me', userDataRoutes)
    .route('/videos', videoRoutes)
    .route('/playlists', playlistRoutes)
    .route('/admin', adminRoutes)
    .route('/youtube', youtubeRoutes);

  return routes;
}

/** フロントの Hono RPC（hc<AppType>）用 */
export type AppType = ReturnType<typeof createApp>;
