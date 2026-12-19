import {
  addInstrumentsSchema,
  createReportSchema,
  createVideoSchema,
  updateVideoSchema,
} from '@tabtube/shared';
import { Hono } from 'hono';
import { requireUser, type AppEnv } from '../auth';
import { addInstruments, createVideo, getVideo, updateVideo } from '../services/library';
import { createReport, hasReported } from '../services/reports';
import { body, youtubeIdParam } from '../validate';

export const videoRoutes = new Hono<AppEnv>()
  .post('/', requireUser, body(createVideoSchema), async (c) => {
    const video = await createVideo(c.var.deps, c.req.valid('json'), c.var.user!);
    return c.json(video, 201);
  })
  .get('/:youtubeId', requireUser, youtubeIdParam, async (c) => {
    return c.json(await getVideo(c.var.deps, c.req.valid('param').youtubeId, c.var.user));
  })
  .patch('/:youtubeId', requireUser, youtubeIdParam, body(updateVideoSchema), async (c) => {
    const { youtubeId } = c.req.valid('param');
    return c.json(await updateVideo(c.var.deps, youtubeId, c.req.valid('json'), c.var.user!));
  })
  .post(
    '/:youtubeId/instruments',
    requireUser,
    youtubeIdParam,
    body(addInstrumentsSchema),
    async (c) => {
      const { youtubeId } = c.req.valid('param');
      const { instruments } = c.req.valid('json');
      return c.json(await addInstruments(c.var.deps, youtubeId, instruments, c.var.user!));
    },
  )
  .get('/:youtubeId/reports/mine', requireUser, youtubeIdParam, async (c) => {
    const { youtubeId } = c.req.valid('param');
    return c.json({ reported: await hasReported(c.var.deps, c.var.user!, youtubeId) });
  })
  .post('/:youtubeId/reports', requireUser, youtubeIdParam, body(createReportSchema), async (c) => {
    const { youtubeId } = c.req.valid('param');
    await createReport(c.var.deps, c.var.user!, youtubeId, c.req.valid('json'));
    return c.body(null, 201);
  });
