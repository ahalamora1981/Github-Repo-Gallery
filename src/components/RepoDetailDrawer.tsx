import React, { useEffect, useState } from 'react';
import type { GitHubRepo } from '../types/github';
import { RepoDetailPanel } from './RepoDetailPanel';

interface RepoDetailDrawerProps {
  repo: GitHubRepo | null;
  onClose: () => void;
  onRepoUpdated?: (repo: GitHubRepo) => void;
  onOpenSettings?: () => void;
  onOpenWatchRule?: (repoFullName: string) => void;
}

export const RepoDetailDrawer: React.FC<RepoDetailDrawerProps> = ({
  repo,
  onClose,
  onRepoUpdated,
  onOpenSettings,
  onOpenWatchRule,
}) => {
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (!repo) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !confirmOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [repo, onClose, confirmOpen]);

  if (!repo) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center px-4 sm:px-6 py-3.5 sm:py-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[var(--bg-overlay)] backdrop-blur-[3px]"
        onClick={onClose}
      />

      {/* Centered Near-Full-Height Reading Panel */}
      <section
        role="dialog"
        aria-modal="true"
        aria-label={`${repo.full_name} 仓库详情`}
        className="relative z-10 w-full max-w-[1040px] h-full rounded-[16px] border border-[var(--border-strong)] overflow-hidden animate-modal-in"
        style={{ boxShadow: 'var(--shadow-modal)' }}
      >
        <RepoDetailPanel
          repo={repo}
          mode="drawer"
          onClose={onClose}
          onRepoUpdated={onRepoUpdated}
          onOpenSettings={onOpenSettings}
          onOpenWatchRule={onOpenWatchRule}
          onConfirmModalChange={setConfirmOpen}
        />
      </section>
    </div>
  );
};
