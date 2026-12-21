'use client';

import { useRouter } from 'next/navigation';
import { useToast } from '@/components/ui/Toast';
import { copy } from '@/lib/copy';
import { player } from '@/lib/player/controller';
import { canShowSpeedHint, markSpeedHintShown, speedHintSetting } from '@/lib/player/speed-list';

/**
 * 速度を1段階動かす。選択肢の端でそれ以上動かせなかったら、
 * 「設定で選択肢を変えられます」と1回だけ案内する（動画には重ねず、トーストで出す）
 */
export function useStepRate(): (direction: -1 | 1) => void {
  const toast = useToast();
  const router = useRouter();
  return (direction) => {
    if (player.stepRate(direction) || !canShowSpeedHint()) return;
    markSpeedHintShown();
    toast({
      tone: 'info',
      message: direction === 1 ? copy.player.speedHintMax : copy.player.speedHintMin,
      actions: [
        { label: copy.player.speedHintOpen, onClick: () => router.push('/me/settings#speeds') },
        { label: copy.player.speedHintNever, onClick: () => speedHintSetting.set('off') },
      ],
    });
  };
}
