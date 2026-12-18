import { Hono } from 'hono';
import { requireUser, type AppEnv } from '../auth';
import { lookupYouTube } from '../services/library';
import { youtubeIdParam } from '../validate';

export const youtubeRoutes = new Hono<AppEnv>().get(
  '/videos/:youtubeId',
  requireUser,
  youtubeIdParam,
  async (c) => {
    const { youtubeId } = c.req.valid('param');
    return c.json(await lookupYouTube(c.var.deps, youtubeId, c.var.user!));
  },
);
