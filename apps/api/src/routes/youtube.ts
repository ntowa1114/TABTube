import { youtubeSearchQuerySchema } from '@tabtube/shared';
import { Hono } from 'hono';
import { requireUser, type AppEnv } from '../auth';
import { lookupYouTube } from '../services/library';
import { getQuota, searchYouTube } from '../services/youtube-search';
import { query, youtubeIdParam } from '../validate';

export const youtubeRoutes = new Hono<AppEnv>()
  .use(requireUser)
  .get('/videos/:youtubeId', youtubeIdParam, async (c) => {
    const { youtubeId } = c.req.valid('param');
    return c.json(await lookupYouTube(c.var.deps, youtubeId, c.var.user!));
  })
  .get('/search', query(youtubeSearchQuerySchema), async (c) => {
    return c.json(await searchYouTube(c.var.deps, c.var.user!, c.req.valid('query')));
  })
  .get('/quota', async (c) => c.json(await getQuota(c.var.deps, c.var.user!)));
