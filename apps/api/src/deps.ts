import { ulid } from 'ulid';
import type { Db } from './db/client';
import type { YouTubeClient } from './youtube/client';

/** ルートが使う外部とのつなぎ。テストでは差し替える */
/** 管理者への通知（SNS → メール） */
export interface Notifier {
  notify(subject: string, message: string): Promise<void>;
}

/** Cognito のユーザーの操作 */
export interface UserDirectory {
  /** ユーザーを消す。すでにいなければ何もしない */
  deleteUser(user: { sub: string; username?: string }): Promise<void>;
}

export interface Deps {
  db: Db;
  youtube: YouTubeClient;
  notifier: Notifier;
  users: UserDirectory;
  now: () => Date;
  newId: () => string;
}

/** 定期処理でも使う部分（通知と Cognito はなくてよい） */
export type DataDeps = Pick<Deps, 'db' | 'youtube' | 'now' | 'newId'>;

export const defaultClock = {
  now: () => new Date(),
  newId: () => ulid(),
};
