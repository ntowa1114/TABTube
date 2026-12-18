import { handle } from '@hono/aws-lambda';
import { createApp } from './app';
import { loadConfig } from './env';
import { createRuntimeDeps } from './runtime';

const config = loadConfig();
export const handler = handle(createApp(config, createRuntimeDeps(config)));
