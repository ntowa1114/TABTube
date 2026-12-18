export const STAGES = ['dev', 'prod'] as const;
export type Stage = (typeof STAGES)[number];

/** 東京リージョン。CloudFront 用の証明書だけ us-east-1（WebStack で扱う） */
export const REGION = 'ap-northeast-1';

export function isStage(value: unknown): value is Stage {
  return typeof value === 'string' && (STAGES as readonly string[]).includes(value);
}

/** リソース名はすべて tabtube-{stage}-* */
export function resourceName(stage: Stage, name: string): string {
  return `tabtube-${stage}-${name}`;
}

/** YouTube の API キー（SSM の SecureString。ユーザーが登録する） */
export const youtubeKeyParamName = (stage: Stage) => `/tabtube/${stage}/youtube-api-key`;
