import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, BookmarkCheck, Link2, Loader2, X } from 'lucide-react';
import { useGallery } from '../store/useGalleryStore';
import { CATEGORY_PALETTE } from '../utils/format';

interface AddRepoModalProps {
  open: boolean;
  defaultCategoryId?: string | null;
  onClose: () => void;
}

export const AddRepoModal: React.FC<AddRepoModalProps> = ({
  open,
  defaultCategoryId,
  onClose,
}) => {
  const { token, categories, addRepoByInput } = useGallery();
  const [input, setInput] = useState('');
  const [selectedCats, setSelectedCats] = useState<string[]>([]);
  const [alsoStar, setAlsoStar] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setInput('');
      setError(null);
      setSelectedCats(
        defaultCategoryId && defaultCategoryId !== '__uncategorized__' ? [defaultCategoryId] : []
      );
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open, defaultCategoryId]);

  if (!open) return null;

  const toggleCat = (id: string) => {
    setSelectedCats((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      await addRepoByInput(input, selectedCats, Boolean(token) && alsoStar);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '添加仓库失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-[var(--bg-overlay)] backdrop-blur-[2px]"
        onClick={onClose}
      />

      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full max-w-[460px] rounded-[16px] bg-[var(--bg-surface)] border border-[var(--border-strong)] p-6 animate-modal-in"
        style={{ boxShadow: 'var(--shadow-modal)' }}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-[17px] font-semibold text-[var(--ink-primary)]">添加 GitHub 仓库</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="mt-1.5 text-[13px] text-[var(--ink-secondary)]">
          粘贴完整 GitHub 仓库网址，或直接输入 <span className="font-mono-code">owner/repo</span>。
        </p>

        <div className="mt-4">
          <label className="block text-[12.5px] font-medium text-[var(--ink-secondary)] mb-1.5">
            仓库地址
          </label>
          <div className="flex items-center gap-2 px-3 h-10 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus-within:border-[var(--accent)]">
            <Link2 className="w-4 h-4 text-[var(--ink-muted)] shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="例如 https://github.com/facebook/react 或 vercel/next.js"
              className="no-focus-ring flex-1 bg-transparent text-[13.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
              required
            />
          </div>
        </div>

        {categories.length > 0 && (
          <div className="mt-4">
            <label className="block text-[12.5px] font-medium text-[var(--ink-secondary)] mb-2">
              归入分类（可多选）
            </label>
            <div className="flex flex-wrap gap-1.5">
              {categories.map((cat) => {
                const selected = selectedCats.includes(cat.id);
                const palette = CATEGORY_PALETTE[cat.color] ?? CATEGORY_PALETTE.sage;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleCat(cat.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-medium border transition-all cursor-pointer ${
                      selected
                        ? ''
                        : 'bg-[var(--bg-canvas)] text-[var(--ink-secondary)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
                    }`}
                    style={
                      selected
                        ? {
                            backgroundColor: palette.softBg,
                            color: palette.softText,
                            borderColor: palette.softBorder,
                          }
                        : undefined
                    }
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: palette.dot }}
                    />
                    <span>{cat.name}</span>
                    {selected && <BookmarkCheck className="w-3 h-3" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {token && (
          <label className="mt-4 flex items-center gap-2 text-[13px] text-[var(--ink-secondary)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={alsoStar}
              onChange={(e) => setAlsoStar(e.target.checked)}
              className="rounded accent-[var(--accent)]"
            />
            <span>同时在我的 GitHub 账号上 Star 该仓库</span>
          </label>
        )}

        {error && (
          <div className="mt-4 p-3 rounded-[10px] bg-[var(--danger-soft)] text-[var(--danger)] text-[12.5px] flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-[10px] text-[13px] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={submitting || !input.trim()}
            className="h-9 px-4 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{submitting ? '正在拉取...' : '收进画廊'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
