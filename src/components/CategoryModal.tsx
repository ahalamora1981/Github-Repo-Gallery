import React, { useEffect, useRef, useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { useGallery } from '../store/useGalleryStore';
import type { Category, CategoryColor } from '../types/github';
import { CATEGORY_COLOR_KEYS, CATEGORY_PALETTE } from '../utils/format';

interface CategoryModalProps {
  open: boolean;
  editingCategory: Category | null;
  onClose: () => void;
}

export const CategoryModal: React.FC<CategoryModalProps> = ({
  open,
  editingCategory,
  onClose,
}) => {
  const { addCategory, updateCategory } = useGallery();
  const [name, setName] = useState('');
  const [color, setColor] = useState<CategoryColor>('sage');
  const [matchKeywords, setMatchKeywords] = useState<string[]>([]);
  const [keywordDraft, setKeywordDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setName(editingCategory?.name ?? '');
      setColor(editingCategory?.color ?? 'sage');
      setMatchKeywords(editingCategory?.matchKeywords ?? []);
      setKeywordDraft('');
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open, editingCategory]);

  if (!open) return null;

  const commitKeywordDraft = (raw: string) => {
    const parts = raw
      .split(/[,，\n]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (parts.length === 0) return;
    setMatchKeywords((prev) => Array.from(new Set([...prev, ...parts])));
    setKeywordDraft('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const finalKeywords = [...matchKeywords];
    if (keywordDraft.trim()) {
      for (const part of keywordDraft
        .split(/[,，\n]+/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)) {
        if (!finalKeywords.includes(part)) {
          finalKeywords.push(part);
        }
      }
    }

    if (editingCategory) {
      updateCategory(editingCategory.id, name, color, finalKeywords);
    } else {
      addCategory(name, color, finalKeywords);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-[var(--bg-overlay)] backdrop-blur-[2px]"
        onClick={onClose}
      />

      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full max-w-[440px] rounded-[16px] bg-[var(--bg-surface)] border border-[var(--border-strong)] p-6 animate-modal-in"
        style={{ boxShadow: 'var(--shadow-modal)' }}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-[17px] font-semibold text-[var(--ink-primary)]">
            {editingCategory ? '编辑分类' : '新建收藏分类'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4">
          <label className="block text-[12.5px] font-medium text-[var(--ink-secondary)] mb-1.5">
            分类名称
          </label>
          <input
            ref={inputRef}
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="例如：AI 工具、设计灵感、Rust 生态"
            maxLength={24}
            className="w-full h-10 px-3 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[var(--accent)] text-[13.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
            required
          />
        </div>

        <div className="mt-4">
          <label className="block text-[12.5px] font-medium text-[var(--ink-secondary)] mb-2">
            标签色调
          </label>
          <div className="grid grid-cols-4 gap-2">
            {CATEGORY_COLOR_KEYS.map((key) => {
              const token = CATEGORY_PALETTE[key];
              const selected = color === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setColor(key)}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-[10px] text-[12px] font-medium border transition-all cursor-pointer ${
                    selected ? 'ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--bg-surface)]' : ''
                  }`}
                  style={{
                    backgroundColor: token.softBg,
                    color: token.softText,
                    borderColor: token.softBorder,
                  }}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 flex items-center justify-center"
                    style={{ backgroundColor: token.dot }}
                  >
                    {selected && <Check className="w-2 h-2 text-white" strokeWidth={3} />}
                  </span>
                  <span>{token.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Auto-Classify Keywords */}
        <div className="mt-4 space-y-1.5">
          <label className="block text-[12.5px] font-medium text-[var(--ink-secondary)]">
            智能分类自定义关键词（可选）
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={keywordDraft}
              onChange={(e) => setKeywordDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ',') {
                  e.preventDefault();
                  commitKeywordDraft(keywordDraft);
                }
              }}
              placeholder="如 mcp、vllm、tauri，回车添加"
              className="flex-1 h-9 px-3 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[var(--accent)] text-[12.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => commitKeywordDraft(keywordDraft)}
              disabled={!keywordDraft.trim()}
              className="h-9 px-2.5 rounded-[10px] bg-[var(--bg-subtle)] hover:bg-[var(--accent-soft)] text-[var(--ink-primary)] hover:text-[var(--accent)] text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-45 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              添加
            </button>
          </div>
          {matchKeywords.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {matchKeywords.map((kw) => (
                <span
                  key={kw}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11.5px] bg-[var(--accent-soft)] text-[var(--accent)] font-medium"
                >
                  <span>{kw}</span>
                  <button
                    type="button"
                    onClick={() => setMatchKeywords((prev) => prev.filter((k) => k !== kw))}
                    aria-label={`移除关键词 ${kw}`}
                    className="hover:opacity-70 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-[var(--ink-muted)]">
              命中这些关键词的仓库在一键智能分类时会优先归入本分类，并随私有 Gist 同步。
            </p>
          )}
        </div>

        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-[10px] text-[13px] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={!name.trim()}
            className="h-9 px-4 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-[13px] font-medium cursor-pointer disabled:opacity-50"
          >
            {editingCategory ? '保存修改' : '创建分类'}
          </button>
        </div>
      </form>
    </div>
  );
};
