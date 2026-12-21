import { createStoredValue } from '../stored-value';

/** ツールタブの「プリロール」（05 §2-10）。ループの頭で、A点の少し手前から再生する */
export const PREROLL_SECONDS = ['1', '2', '3', '4', '5'] as const;

export const prerollSetting = createStoredValue('tabtube.preroll.v1', ['on', 'off'], 'off');
export const prerollSecondsSetting = createStoredValue(
  'tabtube.preroll.sec.v1',
  PREROLL_SECONDS,
  '2',
);

/** 今の設定で、A点より何秒前から再生するか */
export function prerollSeconds(): number {
  return prerollSetting.get() === 'on' ? Number(prerollSecondsSetting.get()) : 0;
}
