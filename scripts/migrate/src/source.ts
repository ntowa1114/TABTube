import pg from 'pg';
import type { SourceRow } from './transform';

/** Neon の public.videos を読む（読み取り専用のトランザクション） */
export async function readNeonVideos(connectionString: string): Promise<SourceRow[]> {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    await client.query('BEGIN READ ONLY');
    const res = await client.query<{
      id: number;
      youtube_id: string;
      title: string;
      artist_name: string | null;
      instrument: string | null;
      created_at: string;
    }>(
      // timestamp without time zone は UTC として扱う（Neon のタイムゾーンは GMT）
      `select id, youtube_id, title, artist_name, instrument,
              to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as created_at
         from public.videos order by id`,
    );
    await client.query('COMMIT');
    return res.rows.map((r) => ({
      id: r.id,
      youtube_id: r.youtube_id,
      title: r.title,
      artist_name: r.artist_name ?? '',
      instrument: r.instrument ?? '',
      created_at: r.created_at,
    }));
  } finally {
    await client.end();
  }
}
