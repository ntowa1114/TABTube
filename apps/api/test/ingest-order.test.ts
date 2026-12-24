import { describe, expect, it } from 'vitest';
import { arrange, roundRobin } from '../src/jobs/ingest-order';
import { parseChannelRef } from '../src/services/channels';

const item = (channelId: string, artistNorm: string, id = `${channelId}${artistNorm}`) => ({
  id,
  channelId,
  artistNorm,
});

describe('roundRobin（DB 不要）', () => {
  const queues = new Map([
    ['A', ['a1', 'a2', 'a3']],
    ['B', ['b1']],
    ['C', ['c1', 'c2']],
  ]);

  it('チャンネルを順に回して1本ずつ取り出す', () => {
    expect(roundRobin(queues, null, 10)).toEqual(['a1', 'b1', 'c1', 'a2', 'c2', 'a3']);
  });

  it('前回最後のチャンネルの次から回す', () => {
    expect(roundRobin(queues, 'A', 10)).toEqual(['b1', 'c1', 'a1', 'c2', 'a2', 'a3']);
    expect(roundRobin(queues, 'C', 3)).toEqual(['a1', 'b1', 'c1']);
  });
});

describe('arrange（DB 不要）', () => {
  it('直前と同じチャンネルは置かず、置けないものは次回に回す', () => {
    const items = [item('A', 'x'), item('A', 'y'), item('B', 'z'), item('A', 'w')];
    const { picked, deferred } = arrange(items, { channelId: null, artistNorm: null }, 10);
    expect(picked.map((p) => p.channelId)).toEqual(['A', 'B', 'A']);
    expect(deferred).toHaveLength(1);
  });

  it('前回の最後と同じチャンネルから始めない', () => {
    const items = [item('A', 'x'), item('B', 'y')];
    const { picked } = arrange(items, { channelId: 'A', artistNorm: null }, 10);
    expect(picked.map((p) => p.channelId)).toEqual(['B', 'A']);
  });

  it('同じアーティストは、ほかに置けるものがあれば続けない', () => {
    const items = [item('A', 'x', '1'), item('B', 'x', '2'), item('C', 'y', '3')];
    const { picked } = arrange(items, { channelId: null, artistNorm: null }, 10);
    expect(picked.map((p) => p.id)).toEqual(['1', '3', '2']);
  });

  it('ほかに置けなければ、別のチャンネルの同じアーティストは置く', () => {
    const items = [item('A', 'x', '1'), item('B', 'x', '2')];
    const { picked } = arrange(items, { channelId: null, artistNorm: null }, 10);
    expect(picked.map((p) => p.id)).toEqual(['1', '2']);
  });

  it('limit で止める', () => {
    const items = [item('A', 'x'), item('B', 'y'), item('C', 'z')];
    const { picked, deferred } = arrange(items, { channelId: null, artistNorm: null }, 2);
    expect(picked).toHaveLength(2);
    expect(deferred).toHaveLength(1);
  });
});

describe('parseChannelRef（DB 不要）', () => {
  const id = 'UCabcdefghijklmnopqrstuv';
  it.each([
    [id, { id }],
    [`https://www.youtube.com/channel/${id}`, { id }],
    [`https://www.youtube.com/channel/${id}/videos`, { id }],
    ['@tab_channel', { handle: 'tab_channel' }],
    ['https://www.youtube.com/@tab_channel/videos', { handle: 'tab_channel' }],
    ['https://youtube.com/@%E3%82%BFTAB', { handle: 'タTAB' }],
  ])('%s', (text, expected) => {
    expect(parseChannelRef(text)).toEqual(expected);
  });

  it.each(['tab_channel', 'https://example.com/foo', '@a'])('%s はわからない', (text) => {
    expect(parseChannelRef(text)).toBeNull();
  });
});
