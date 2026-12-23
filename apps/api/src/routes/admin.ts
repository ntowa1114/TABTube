import { zValidator } from '@hono/zod-validator';
import {
  addChannelSchema,
  adminUpdateVideoSchema,
  channelIdSchema,
  adminVideosQuerySchema,
  mergeArtistsSchema,
  ulidSchema,
  updateArtistSchema,
  updateChannelSchema,
} from '@tabtube/shared';
import { Hono } from 'hono';
import { z } from 'zod';
import { requireAdmin, type AppEnv } from '../auth';
import { HttpError } from '../errors';
import * as admin from '../services/admin';
import * as channels from '../services/channels';
import { updateVideo } from '../services/library';
import { closeReport, listOpenReports } from '../services/reports';
import { body, query, youtubeIdParam } from '../validate';

const artistIdParam = zValidator('param', z.object({ artistId: ulidSchema }), (r) => {
  if (!r.success) throw new HttpError('not_found', 'アーティストが見つかりません');
});

const channelIdParam = zValidator('param', z.object({ channelId: channelIdSchema }), (r) => {
  if (!r.success) throw new HttpError('not_found', 'チャンネルが見つかりません');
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
  })
  // チャンネルからの取り込み
  .get('/channels', async (c) => c.json({ items: await channels.listChannels(c.var.deps) }))
  .post('/channels', body(addChannelSchema), async (c) => {
    return c.json(await channels.addChannel(c.var.deps, c.req.valid('json')), 201);
  })
  .patch('/channels/:channelId', channelIdParam, body(updateChannelSchema), async (c) => {
    const { channelId } = c.req.valid('param');
    return c.json(await channels.updateChannel(c.var.deps, channelId, c.req.valid('json')));
  })
  .get('/ingest/review', async (c) => c.json({ items: await channels.listReview(c.var.deps) }))
  .delete('/ingest/review/:youtubeId', youtubeIdParam, async (c) => {
    await channels.deleteReview(c.var.deps, c.req.valid('param').youtubeId);
    return c.body(null, 204);
  });
