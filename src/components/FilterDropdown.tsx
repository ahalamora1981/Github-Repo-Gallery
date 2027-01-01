import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface DropdownOption {
  value: string;
  label: string;
  dotColor?: string;
}

interface FilterDropdownProps {
  value: string;
  options: DropdownOption[];
  onChange: (value: string) => void;
  ariaLabel: string;
  icon?: React.ReactNode;
  fullWidth?: boolean;
}

export const FilterDropdown: React.FC<FilterDropdownProps> = ({
  value,
  options,
  onChange,
  ariaLabel,
  icon,
  fullWidth = false,
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const selected = options.find((opt) => opt.value === value) ?? options[0];

  return (
    <div ref={rootRef} className={`relative ${fullWidth ? 'block w-full' : 'inline-block'}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`${fullWidth ? 'w-full flex' : 'inline-flex'} items-center justify-between gap-2 h-8 px-3 rounded-[9px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-[12.5px] leading-none font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer`}
      >
        <span className="inline-flex items-center gap-1.5 min-w-0">
          {selected?.dotColor ? (
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: selected.dotColor }}
            />
          ) : (
            icon && <span className="inline-flex items-center text-[var(--ink-muted)] shrink-0">{icon}</span>
          )}
          <span className="truncate leading-normal">{selected?.label ?? value}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className={`absolute left-0 mt-1.5 ${fullWidth ? 'w-full' : 'min-w-[156px]'} max-h-[260px] overflow-y-auto rounded-[12px] bg-[var(--bg-surface)] border border-[var(--border-strong)] p-1 z-50 animate-modal-in`}
          style={{ boxShadow: 'var(--shadow-modal)' }}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[8px] text-[12.5px] text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                    : 'text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  {opt.dotColor && (
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: opt.dotColor }}
                    />
                  )}
                  <span className="truncate">{opt.label}</span>
                </span>
                {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
