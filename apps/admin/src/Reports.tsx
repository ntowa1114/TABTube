import { REPORT_REASONS, type ReportReason } from '@tabtube/shared';
import { useCloseReport, useReports, type Report } from './api';
import { Button, ErrorText, ListState, rowClass, StatusBadge, Thumb } from './ui';
import { VideoActions } from './VideoActions';

const REASONS: Record<ReportReason, string> = {
  unavailable: '動画が見られない',
  wrong_info: '曲名・アーティストが違う',
  wrong_instrument: '楽器が違う',
  inappropriate: '不適切な内容',
  other: 'その他',
};

const when = new Intl.DateTimeFormat('ja-JP', {
  month: 'long',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export function Reports() {
  const reports = useReports();
  return (
    <>
      <ListState query={reports} empty={reports.data?.length === 0 && '未処理の通報はありません'} />
      <ul>
        {reports.data?.map((report) => (
          <ReportRow key={report.youtubeId} report={report} />
        ))}
      </ul>
    </>
  );
}

function ReportRow({ report }: { report: Report }) {
  const { youtubeId, video, reasons } = report;
  const close = useCloseReport();
  return (
    <li className={rowClass}>
      <Thumb youtubeId={youtubeId} />
      <div className="min-w-0 flex-1 basis-60 text-body">
        <p className="flex flex-wrap items-center gap-2 text-item font-bold">
          {video ? video.songTitle : '（削除された動画）'}
          {video && <StatusBadge status={video.status} />}
        </p>
        {video && <p className="text-meta text-muted">{video.artist.name}</p>}
        {REPORT_REASONS.filter((r) => reasons[r]).map((r) => (
          <p key={r}>
            {REASONS[r]} · {reasons[r]}件
          </p>
        ))}
        <p className="text-meta text-muted">
          最初：{when.format(new Date(report.firstAt))} ／ 最新：
          {when.format(new Date(report.lastAt))}
        </p>
        <ul className="mt-1 flex flex-col gap-1">
          {report.reports
            .filter((r) => r.note)
            .map((r) => (
              <li key={r.createdAt} className="border-l-2 border-border pl-2 wrap-anywhere">
                {r.note}
              </li>
            ))}
        </ul>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {video && (
          // 非表示にしたら対応済みなので、通報も閉じる
          <VideoActions video={{ ...video, youtubeId }} onHide={() => close.mutate(youtubeId)} />
        )}
        <Button disabled={close.isPending} onClick={() => close.mutate(youtubeId)}>
          問題なしとして閉じる
        </Button>
        <ErrorText error={close.error} />
      </div>
    </li>
  );
}
