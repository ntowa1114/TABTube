import { putSettingsSchema } from '@tabtube/shared';
import { Hono } from 'hono';
import { requireUser, type AppEnv } from '../auth';
import { deleteAccount } from '../services/account';
import { listUploads } from '../services/library';
import { findVideoInPlaylists, listMyPlaylists } from '../services/playlists';
import { getSettings, putSettings } from '../services/settings';
import { body, youtubeIdParam } from '../validate';

/**
 * 名前とアイコンはアクセストークンに入っていないので、フロントが IDトークンから読む（90 の A-04）。
 * ここではサーバーが知っている情報（sub と管理者かどうか）だけを返す。
 */
export const meRoutes = new Hono<AppEnv>()
  .get('/', requireUser, (c) => {
    const user = c.var.user!;
    return c.json({ sub: user.sub, isAdmin: user.isAdmin });
  })
  .delete('/', requireUser, async (c) => {
    await deleteAccount(c.var.deps, c.var.user!);
    return c.body(null, 204);
  })
  .get('/playlists', requireUser, async (c) => {
    return c.json({ items: await listMyPlaylists(c.var.deps, c.var.user!) });
  })
  .get('/playlists/with/:youtubeId', requireUser, youtubeIdParam, async (c) => {
    const { youtubeId } = c.req.valid('param');
    return c.json({ items: await findVideoInPlaylists(c.var.deps, c.var.user!, youtubeId) });
  })
  .get('/uploads', requireUser, async (c) => {
    return c.json({ items: await listUploads(c.var.deps, c.var.user!) });
  })
  // 設定（ログイン中だけアカウントに置く。ゲストはブラウザだけ）
  .get('/settings', requireUser, async (c) => {
    return c.json(await getSettings(c.var.deps, c.var.user!));
  })
  .put('/settings', requireUser, body(putSettingsSchema), async (c) => {
    const { settings } = c.req.valid('json');
    return c.json(await putSettings(c.var.deps, c.var.user!, settings));
  });
