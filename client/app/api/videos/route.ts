import { Pool } from 'pg';
import { NextRequest, NextResponse } from 'next/server';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const search = searchParams.get('search');
  const type = searchParams.get('type');
  const instrument = searchParams.get('instrument');

  try {
    let queryText = 'SELECT * FROM public.videos';
    const values: string[] = [];
    const conditions: string[] = [];

    if (search) {
      if (type === 'title') {
        conditions.push(`title ILIKE $${conditions.length + 1}`);
        values.push(`%${search}%`);
      } else if (type === 'artist') {
        conditions.push(`artist_name ILIKE $${conditions.length + 1}`);
        values.push(`%${search}%`);
      }
    }

    if (instrument && instrument !== 'all') {
      conditions.push(`instrument = $${conditions.length + 1}`);
      values.push(instrument);
    }

    if (conditions.length > 0) {
      queryText += ' WHERE ' + conditions.join(' AND ');
    }
    queryText += ' ORDER BY created_at DESC';

    const result = await pool.query(queryText, values);
    return NextResponse.json(result.rows);
  } catch (err) {
    console.error('クエリ実行エラー:', err);
    return NextResponse.json([], { status: 500 });
  }
}
