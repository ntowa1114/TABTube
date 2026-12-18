import {
  GetObjectCommand,
  NoSuchKey,
  PutObjectCommand,
  PutObjectTaggingCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { catalogManifestSchema } from '@tabtube/shared';
import type { CatalogStorage } from './catalog';

const MANIFEST_KEY = 'catalog/manifest.json';

export function createS3CatalogStorage(bucket: string, s3 = new S3Client({})): CatalogStorage {
  return {
    async readManifest() {
      try {
        const res = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: MANIFEST_KEY }));
        return catalogManifestSchema.parse(JSON.parse(await res.Body!.transformToString()));
      } catch (err) {
        if (err instanceof NoSuchKey) return null;
        throw err;
      }
    },
    async putCatalog(key, gz) {
      await s3.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: gz,
          ContentType: 'application/json; charset=utf-8',
          ContentEncoding: 'gzip',
          CacheControl: 'public, max-age=31536000, immutable',
        }),
      );
    },
    async putManifest(manifest) {
      await s3.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: MANIFEST_KEY,
          Body: JSON.stringify(manifest),
          ContentType: 'application/json; charset=utf-8',
          CacheControl: 'public, max-age=60',
        }),
      );
    },
    async markSuperseded(key) {
      await s3.send(
        new PutObjectTaggingCommand({
          Bucket: bucket,
          Key: key,
          Tagging: { TagSet: [{ Key: 'superseded', Value: 'true' }] },
        }),
      );
    },
  };
}
