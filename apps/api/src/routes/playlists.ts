import { zValidator } from '@hono/zod-validator';
import {
  addPlaylistItemSchema,
  createPlaylistSchema,
  ulidSchema,
  updatePlaylistItemSchema,
  updatePlaylistSchema,
} from '@tabtube/shared';
import { Hono } from 'hono';
import { z } from 'zod';
import { requireUser, type AppEnv } from '../auth';
import { HttpError } from '../errors';
import * as playlists from '../services/playlists';
import { body } from '../validate';

const idParam = zValidator('param', z.object({ id: ulidSchema }), (r) => {
  if (!r.success) throw new HttpError('not_found', 'プレイリストが見つかりません');
});
const itemParam = zValidator('param', z.object({ id: ulidSchema, itemId: ulidSchema }), (r) => {
  if (!r.success) throw new HttpError('not_found', '曲が見つかりません');
});

export const playlistRoutes = new Hono<AppEnv>()
  .post('/', requireUser, body(createPlaylistSchema), async (c) => {
    return c.json(
      await playlists.createPlaylist(c.var.deps, c.var.user!, c.req.valid('json')),
      201,
    );
  })
  // 認証は任意（共有リンクはログインなしで見られる）。API Gateway でもオーソライザーを付けない
  .get('/:id', idParam, async (c) => {
    return c.json(await playlists.getPlaylist(c.var.deps, c.var.user, c.req.valid('param').id));
  })
  .patch('/:id', requireUser, idParam, body(updatePlaylistSchema), async (c) => {
    const { id } = c.req.valid('param');
    return c.json(await playlists.updatePlaylist(c.var.deps, c.var.user!, id, c.req.valid('json')));
  })
  .delete('/:id', requireUser, idParam, async (c) => {
    await playlists.deletePlaylist(c.var.deps, c.var.user!, c.req.valid('param').id);
    return c.body(null, 204);
  })
  .post('/:id/items', requireUser, idParam, body(addPlaylistItemSchema), async (c) => {
    const { id } = c.req.valid('param');
    return c.json(await playlists.addItem(c.var.deps, c.var.user!, id, c.req.valid('json')), 201);
  })
  .patch(
    '/:id/items/:itemId',
    requireUser,
    itemParam,
    body(updatePlaylistItemSchema),
    async (c) => {
      const { id, itemId } = c.req.valid('param');
      return c.json(
        await playlists.updateItem(c.var.deps, c.var.user!, id, itemId, c.req.valid('json')),
      );
    },
  )
  .delete('/:id/items/:itemId', requireUser, itemParam, async (c) => {
    const { id, itemId } = c.req.valid('param');
    await playlists.deleteItem(c.var.deps, c.var.user!, id, itemId);
    return c.body(null, 204);
  })
  .post('/:id/copy', requireUser, idParam, async (c) => {
    return c.json(
      await playlists.copyPlaylist(c.var.deps, c.var.user!, c.req.valid('param').id),
      201,
    );
  });
