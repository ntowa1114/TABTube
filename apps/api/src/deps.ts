import { ulid } from 'ulid';
import type { Db } from './db/client';
import type { YouTubeClient } from './youtube/client';

/** ルートが使う外部とのつなぎ。テストでは差し替える */
export interface Deps {
  db: Db;
  youtube: YouTubeClient;
  now: () => Date;
  newId: () => string;
}

export const defaultClock = {
  now: () => new Date(),
  newId: () => ulid(),
};
