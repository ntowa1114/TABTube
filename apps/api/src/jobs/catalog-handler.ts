import { createDb } from '../db/client';
import { generateCatalog } from './catalog';
import { createS3CatalogStorage } from './s3-storage';

const tableName = process.env.TABLE_NAME!;
const bucket = process.env.CATALOG_BUCKET!;
const db = createDb(tableName);
const storage = createS3CatalogStorage(bucket);

/** DynamoDB Streams（動画・アーティストの変更）と1時間ごとのスケジュールから呼ばれる */
export async function handler() {
  const result = await generateCatalog(db, storage);
  console.log(JSON.stringify({ msg: 'catalog', ...result }));
  return result;
}
