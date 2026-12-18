import { serve } from '@hono/node-server';
import { createApp } from './app';
import { loadConfig } from './env';

const port = Number(process.env.PORT ?? 8787);
serve({ fetch: createApp(loadConfig()).fetch, port }, (info) => {
  console.log(`API: http://localhost:${info.port}/api/v1/health`);
});
