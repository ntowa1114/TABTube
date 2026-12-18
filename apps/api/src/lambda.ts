import { handle } from '@hono/aws-lambda';
import { createApp } from './app';
import { loadConfig } from './env';

export const handler = handle(createApp(loadConfig()));
