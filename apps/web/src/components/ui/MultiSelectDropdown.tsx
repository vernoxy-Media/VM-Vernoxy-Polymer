import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, X } from 'lucide-react';
import { SelectOption } from './SearchableSelect';

interface MultiSelectDropdownProps {
  label: string;
  options: SelectOption[];
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
  disabled?: boolean;
  emptyText?: string;
}

/** A searchable dropdown where several options can be chosen. Styled like SearchableSelect. */
export const MultiSelectDropdown: React.FC<MultiSelectDropdownProps> = ({
  label,
  options,
  values,
  onChange,
  placeholder = 'Select...',
  disabled = false,
  emptyText = 'No results found'
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!isOpen) setSearchTerm('');
  }, [isOpen]);

  const selected = options.filter((o) => values.includes(o.value));
  const term = searchTerm.toLowerCase();
  const filtered = options.filter(
    (o) => o.label.toLowerCase().includes(term) || (o.sublabel || '').toLowerCase().includes(term)
  );
  const toggle = (value: string) =>
    onChange(values.includes(value) ? values.filter((v) => v !== value) : [...values, value]);

  return (
    <div className="relative" ref={containerRef}>
      <label className="block text-sm font-medium text-slate-700 mb-1.5">{label}</label>

      <div
        onClick={() => {
          if (!disabled) {
            setIsOpen(true);
            inputRef.current?.focus();
          }
        }}
        className={`w-full flex items-center gap-2 px-3 py-1 min-h-[36px] text-sm border rounded-lg transition-colors ${
          disabled ? 'bg-slate-100 cursor-not-allowed border-slate-200' : 'bg-white cursor-text hover:border-slate-300'
        } ${isOpen ? 'ring-2 ring-brand-500/20 border-brand-500' : 'border-slate-300'}`}
      >
        <div className="flex-1 min-w-0 flex flex-wrap items-center gap-1.5">
          {selected.map((o) => (
            <span
              key={o.value}
              className="inline-flex items-center gap-1 bg-slate-100 text-slate-700 pl-2 pr-1 py-0.5 rounded-md text-xs font-medium"
            >
              {o.label}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggle(o.value);
                }}
                className="rounded p-0.5 hover:bg-slate-200 hover:text-slate-950 cursor-pointer"
                aria-label={`Remove ${o.label}`}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
          <input
            ref={inputRef}
            type="text"
            aria-label={label}
            disabled={disabled}
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setIsOpen(true);
            }}
            onFocus={() => setIsOpen(true)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.preventDefault(); // Enter must not save the whole form
              if (e.key === 'Tab') setIsOpen(false);
            }}
            placeholder={selected.length === 0 ? placeholder : ''}
            className="flex-1 min-w-[80px] bg-transparent border-0 outline-none text-sm text-slate-800 placeholder-slate-400 disabled:cursor-not-allowed"
          />
        </div>
        <ChevronDown className={`w-4 h-4 shrink-0 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </div>

      {isOpen && !disabled && (
        <div className="absolute z-50 w-full mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
          <div className="max-h-56 overflow-y-auto py-1 touch-scroll" role="listbox" aria-multiselectable="true">
            {filtered.length === 0 ? (
              <div className="px-4 py-4 text-xs font-medium text-slate-400 text-center">{emptyText}</div>
            ) : (
              filtered.map((o) => {
                const isSelected = values.includes(o.value);
                return (
                  <button
                    key={o.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggle(o.value);
                    }}
                    className="w-full text-left px-3.5 py-2.5 min-h-[40px] text-sm flex items-center justify-between text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    <span className="flex flex-col min-w-0 pr-2">
                      <span className="truncate">{o.label}</span>
                      {o.sublabel && <span className="text-xs text-slate-500 mt-0.5">{o.sublabel}</span>}
                    </span>
                    {isSelected && <Check className="w-4 h-4 text-brand-700 shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
