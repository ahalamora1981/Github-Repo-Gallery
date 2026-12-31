import React, { useEffect, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';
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
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setName(editingCategory?.name ?? '');
      setColor(editingCategory?.color ?? 'sage');
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open, editingCategory]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (editingCategory) {
      updateCategory(editingCategory.id, name, color);
    } else {
      addCategory(name, color);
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
        className="relative z-10 w-full max-w-[400px] rounded-[16px] bg-[var(--bg-surface)] border border-[var(--border-strong)] p-6 animate-modal-in"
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
