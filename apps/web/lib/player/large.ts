import { createStoredValue } from '../stored-value';

/** 動画を大きく表示する（05 §1）。高さの上限を外して、左の列の幅いっぱいまで広げる */
export const largeVideoSetting = createStoredValue('tabtube.player-large.v1', ['on', 'off'], 'off');
