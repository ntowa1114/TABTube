import { describe, expect, it } from 'vitest';
import { extractYoutubeId, thumbnailUrl } from '../src';

const ID = 'dQw4w9WgXcQ';

describe('extractYoutubeId', () => {
  it.each([
    ID,
    `https://www.youtube.com/watch?v=${ID}`,
    `https://youtube.com/watch?v=${ID}&t=42s`,
    `https://m.youtube.com/watch?v=${ID}`,
    `https://music.youtube.com/watch?v=${ID}&list=RD`,
    `https://youtu.be/${ID}`,
    `https://youtu.be/${ID}?si=abc`,
    `https://www.youtube.com/embed/${ID}`,
    `https://www.youtube.com/shorts/${ID}`,
    `https://www.youtube.com/live/${ID}?feature=share`,
    `https://www.youtube-nocookie.com/embed/${ID}`,
    `youtube.com/watch?v=${ID}`,
    `  ${ID}  `,
  ])('%s', (input) => {
    expect(extractYoutubeId(input)).toBe(ID);
  });

  it.each([
    '',
    'abc',
    'https://example.com/watch?v=dQw4w9WgXcQ',
    'https://www.youtube.com/watch?v=short',
    'https://www.youtube.com/channel/UC1234567890',
    'https://www.youtube.com/@handle',
  ])('%s は null', (input) => {
    expect(extractYoutubeId(input)).toBeNull();
  });
});

it('thumbnailUrl', () => {
  expect(thumbnailUrl(ID)).toBe(`https://i.ytimg.com/vi/${ID}/hqdefault.jpg`);
});
