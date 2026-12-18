import { serve } from '@hono/node-server';
import { createApp } from './app';
import { loadConfig } from './env';
import { createRuntimeDeps } from './runtime';

const config = loadConfig();
const port = Number(process.env.PORT ?? 8787);
serve({ fetch: createApp(config, createRuntimeDeps(config)).fetch, port }, (info) => {
  console.log(`API: http://localhost:${info.port}/api/v1/health`);
});
