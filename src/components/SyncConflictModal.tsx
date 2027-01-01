import React from 'react';
import { AlertTriangle, CloudDownload, CloudUpload, GitMerge, X } from 'lucide-react';
import { useGallery } from '../store/useGalleryStore';
import { formatRelativeTime } from '../utils/format';

export const SyncConflictModal: React.FC = () => {
  const { syncConflict, resolveSyncConflict, dismissSyncConflict } = useGallery();
  const [resolving, setResolving] = React.useState<'merge' | 'local' | 'remote' | null>(null);

  if (!syncConflict) return null;

  const handleChoose = async (strategy: 'merge' | 'local' | 'remote') => {
    setResolving(strategy);
    try {
      await resolveSyncConflict(strategy);
    } finally {
      setResolving(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-[var(--bg-overlay)] backdrop-blur-[2px]"
        onClick={dismissSyncConflict}
      />

      <div
        role="dialog"
        aria-label="私有 Gist 同步冲突提示"
        className="relative z-10 w-full max-w-[520px] rounded-[16px] bg-[var(--bg-surface)] border border-[var(--border-strong)] p-6 space-y-4 animate-modal-in"
        style={{ boxShadow: 'var(--shadow-modal)' }}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-[11px] bg-amber-500/12 text-amber-500 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 className="text-[16px] font-semibold text-[var(--ink-primary)]">
                检测到其他设备更新了私有 Gist
              </h2>
              <p className="text-[12.5px] text-[var(--ink-muted)] mt-0.5">
                为防止直接覆盖其他设备的改动，本次自动同步已暂停，请选择处理方式
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={dismissSyncConflict}
            aria-label="暂不处理"
            className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Timestamps */}
        <div className="grid grid-cols-2 gap-2.5 text-[12px]">
          <div className="p-3 rounded-[11px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
            <div className="text-[var(--ink-muted)]">本机最新修改</div>
            <div className="mt-1 font-medium text-[var(--ink-primary)]">
              {formatRelativeTime(syncConflict.localPayload.updatedAt)}
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
              {syncConflict.localPayload.categories.length} 分类 ·{' '}
              {(syncConflict.localPayload.favoriteRepos ?? []).length} 星标 ·{' '}
              {Object.keys(syncConflict.localPayload.repoNotes ?? {}).length} 备注
            </div>
          </div>
          <div className="p-3 rounded-[11px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
            <div className="text-[var(--ink-muted)]">云端 Gist 更新</div>
            <div className="mt-1 font-medium text-[var(--ink-primary)]">
              {formatRelativeTime(syncConflict.remoteUpdatedAt)}
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
              {syncConflict.remotePayload.categories.length} 分类 ·{' '}
              {(syncConflict.remotePayload.favoriteRepos ?? []).length} 星标 ·{' '}
              {Object.keys(syncConflict.remotePayload.repoNotes ?? {}).length} 备注
            </div>
          </div>
        </div>

        {/* Conflict details */}
        {syncConflict.conflictSummary.length > 0 && (
          <div className="p-3.5 rounded-[11px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] space-y-1.5">
            <div className="text-[12px] font-medium text-[var(--ink-primary)]">差异摘要</div>
            <ul className="space-y-1 text-[12px] text-[var(--ink-secondary)] list-disc pl-4">
              {syncConflict.conflictSummary.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Action buttons */}
        <div className="space-y-2 pt-1">
          <button
            type="button"
            disabled={resolving !== null}
            onClick={() => handleChoose('merge')}
            className="w-full h-10 px-4 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
          >
            <GitMerge className="w-4 h-4" />
            <span>
              {resolving === 'merge' ? '正在合并并同步…' : '智能合并双方改动并同步（推荐）'}
            </span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={resolving !== null}
              onClick={() => handleChoose('local')}
              className="h-9 px-3 rounded-[10px] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--ink-primary)] border border-[var(--border-hairline)] text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              <span>{resolving === 'local' ? '推送中…' : '以本机覆盖云端'}</span>
            </button>
            <button
              type="button"
              disabled={resolving !== null}
              onClick={() => handleChoose('remote')}
              className="h-9 px-3 rounded-[10px] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--ink-primary)] border border-[var(--border-hairline)] text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <CloudDownload className="w-3.5 h-3.5" />
              <span>{resolving === 'remote' ? '拉取中…' : '采用云端覆盖本机'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
