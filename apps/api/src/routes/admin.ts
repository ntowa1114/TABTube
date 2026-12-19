import { zValidator } from '@hono/zod-validator';
import {
  adminUpdateVideoSchema,
  adminVideosQuerySchema,
  mergeArtistsSchema,
  ulidSchema,
  updateArtistSchema,
} from '@tabtube/shared';
import { Hono } from 'hono';
import { z } from 'zod';
import { requireAdmin, type AppEnv } from '../auth';
import { HttpError } from '../errors';
import * as admin from '../services/admin';
import { updateVideo } from '../services/library';
import { closeReport, listOpenReports } from '../services/reports';
import { body, query, youtubeIdParam } from '../validate';

const artistIdParam = zValidator('param', z.object({ artistId: ulidSchema }), (r) => {
  if (!r.success) throw new HttpError('not_found', 'アーティストが見つかりません');
});

/** 管理者専用。管理者以外には 404 */
export const adminRoutes = new Hono<AppEnv>()
  .use(requireAdmin)
  .get('/reports', async (c) => c.json({ items: await listOpenReports(c.var.deps) }))
  .post('/reports/:youtubeId/close', youtubeIdParam, async (c) => {
    await closeReport(c.var.deps, c.req.valid('param').youtubeId);
    return c.body(null, 204);
  })
  .get('/videos', query(adminVideosQuerySchema), async (c) => {
    return c.json(await admin.listVideos(c.var.deps, c.req.valid('query')));
  })
  .patch('/videos/:youtubeId', youtubeIdParam, body(adminUpdateVideoSchema), async (c) => {
    const { youtubeId } = c.req.valid('param');
    return c.json(await updateVideo(c.var.deps, youtubeId, c.req.valid('json'), c.var.user!));
  })
  .delete('/videos/:youtubeId', youtubeIdParam, async (c) => {
    await admin.deleteVideo(c.var.deps, c.req.valid('param').youtubeId);
    return c.body(null, 204);
  })
  .get('/artists', async (c) => c.json({ items: await admin.listArtists(c.var.deps) }))
  .patch('/artists/:artistId', artistIdParam, body(updateArtistSchema), async (c) => {
    const { artistId } = c.req.valid('param');
    return c.json(await admin.updateArtist(c.var.deps, artistId, c.req.valid('json')));
  })
  .post('/artists/merge', body(mergeArtistsSchema), async (c) => {
    const { fromId, intoId } = c.req.valid('json');
    return c.json(await admin.mergeArtists(c.var.deps, fromId, intoId));
  });
