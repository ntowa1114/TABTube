import {
  createLoopSchema,
  importHistorySchema,
  putHistorySchema,
  updateLoopSchema,
  youtubeIdSchema,
} from '@tabtube/shared';
import { Hono } from 'hono';
import { z } from 'zod';
import { requireUser, type AppEnv } from '../auth';
import * as userData from '../services/user-data';
import { body, query, youtubeIdParam } from '../validate';
import { zValidator } from '@hono/zod-validator';
import { HttpError } from '../errors';

const loopIdParam = zValidator('param', z.object({ loopId: z.string().min(1).max(64) }), (r) => {
  if (!r.success) throw new HttpError('not_found', '区間が見つかりません');
});

/** /me 以下の本人のデータ。すべてログイン必須 */
export const userDataRoutes = new Hono<AppEnv>()
  .use(requireUser)
  // お気に入り
  .get('/favorites', async (c) => {
    return c.json({ youtubeIds: await userData.listFavorites(c.var.deps, c.var.user!) });
  })
  .put('/favorites/:youtubeId', youtubeIdParam, async (c) => {
    await userData.addFavorite(c.var.deps, c.var.user!, c.req.valid('param').youtubeId);
    return c.body(null, 204);
  })
  .delete('/favorites/:youtubeId', youtubeIdParam, async (c) => {
    await userData.removeFavorite(c.var.deps, c.var.user!, c.req.valid('param').youtubeId);
    return c.body(null, 204);
  })
  // 再生履歴
  .get('/history', async (c) => {
    return c.json({ items: await userData.listHistory(c.var.deps, c.var.user!) });
  })
  .post('/history/import', body(importHistorySchema), async (c) => {
    const { items } = c.req.valid('json');
    return c.json(await userData.importHistory(c.var.deps, c.var.user!, items));
  })
  .put('/history/:youtubeId', youtubeIdParam, body(putHistorySchema), async (c) => {
    const { youtubeId } = c.req.valid('param');
    return c.json(
      await userData.putHistory(c.var.deps, c.var.user!, youtubeId, c.req.valid('json')),
    );
  })
  .delete('/history/:youtubeId', youtubeIdParam, async (c) => {
    await userData.deleteHistory(c.var.deps, c.var.user!, c.req.valid('param').youtubeId);
    return c.body(null, 204);
  })
  .delete('/history', async (c) => {
    await userData.clearHistory(c.var.deps, c.var.user!);
    return c.body(null, 204);
  })
  // 区間
  .get('/loops', query(z.object({ v: youtubeIdSchema })), async (c) => {
    return c.json({
      items: await userData.listLoops(c.var.deps, c.var.user!, c.req.valid('query').v),
    });
  })
  .post('/loops', body(createLoopSchema), async (c) => {
    return c.json(await userData.createLoop(c.var.deps, c.var.user!, c.req.valid('json')), 201);
  })
  .patch('/loops/:loopId', loopIdParam, body(updateLoopSchema), async (c) => {
    const { loopId } = c.req.valid('param');
    return c.json(await userData.updateLoop(c.var.deps, c.var.user!, loopId, c.req.valid('json')));
  })
  .delete('/loops/:loopId', loopIdParam, async (c) => {
    await userData.deleteLoop(c.var.deps, c.var.user!, c.req.valid('param').loopId);
    return c.body(null, 204);
  });
