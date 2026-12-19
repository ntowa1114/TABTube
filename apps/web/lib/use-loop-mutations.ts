import type { InferResponseType } from 'hono/client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/Toast';
import { api, unwrap } from './api/client';
import { copy } from './copy';
import { player } from './player/controller';
import { meKeys } from './use-me';

export type Loop = InferResponseType<typeof api.me.loops.$get, 200>['items'][number];
type LoopPatch = Partial<Pick<Loop, 'name' | 'memo' | 'startSec' | 'endSec' | 'pos'>>;
type LoopInput = Pick<Loop, 'name' | 'memo' | 'startSec' | 'endSec'>;

const byPos = (a: Loop, b: Loop) => (a.pos < b.pos ? -1 : a.pos > b.pos ? 1 : 0);

/** 区間の保存・変更・削除。変更と削除は先に画面へ反映し、失敗したら読み直す */
export function useLoopMutations(youtubeId: string) {
  const client = useQueryClient();
  const toast = useToast();
  const queryKey = meKeys.loops(youtubeId);
  const edit = (change: (loops: Loop[]) => Loop[]) =>
    client.setQueryData<Loop[]>(queryKey, (loops) => change(loops ?? []).sort(byPos));
  const failed = (error: Error) => {
    toast({ message: 'code' in error ? error.message : copy.errors.saveFailed, tone: 'error' });
    void client.invalidateQueries({ queryKey });
  };
  const send = (loopId: string, json: LoopPatch) =>
    unwrap(api.me.loops[':loopId'].$patch({ param: { loopId }, json }));

  const create = useMutation({
    mutationFn: async ({ pos, ...input }: LoopInput & { pos?: string }) => {
      const loop = await unwrap(api.me.loops.$post({ json: { youtubeId, ...input } }));
      // 削除の取り消しでは、元の順番に戻す
      return pos ? send(loop.loopId, { pos }) : loop;
    },
    onSuccess: (loop) => edit((loops) => [...loops, loop]),
  });

  const update = useMutation({
    scope: { id: `loops-${youtubeId}` },
    mutationFn: ({ loopId, patch }: { loopId: string; patch: LoopPatch }) => send(loopId, patch),
    onMutate: async ({ loopId, patch }) => {
      await client.cancelQueries({ queryKey });
      edit((loops) => loops.map((l) => (l.loopId === loopId ? { ...l, ...patch } : l)));
    },
    onError: failed,
  });

  const remove = useMutation({
    scope: { id: `loops-${youtubeId}` },
    mutationFn: ({ loopId }: Loop) =>
      unwrap(api.me.loops[':loopId'].$delete({ param: { loopId } })),
    onMutate: async (loop) => {
      await client.cancelQueries({ queryKey });
      edit((loops) => loops.filter((l) => l.loopId !== loop.loopId));
      if (player.store.get().loopId === loop.loopId) player.setLoopId(null);
    },
    onSuccess: (_data, { name, memo, startSec, endSec, pos }) =>
      toast({
        message: copy.toast.deleted,
        tone: 'removed',
        onUndo: () => create.mutate({ name, memo, startSec, endSec, pos }, { onError: failed }),
      }),
    onError: failed,
  });

  return { create, update, remove };
}
