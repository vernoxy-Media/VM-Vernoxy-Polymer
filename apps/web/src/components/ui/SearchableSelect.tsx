import React, { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check, X } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
  sublabel?: string;
  badge?: string;
  disabled?: boolean;
}

interface SearchableSelectProps {
  options: SelectOption[];
  value?: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  required?: boolean;
  disabled?: boolean;
  error?: string;
  className?: string;
  allowCustom?: boolean; // lets the typed text be used when it is not in the list
  clearable?: boolean; // false for fields that must always keep a value
  ariaLabel?: string; // names the field for screen readers
  floating?: boolean; // draws the list over the page, for use inside tables that would cut it off
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  options,
  value,
  onChange,
  placeholder = 'Select an option...',
  label,
  required,
  disabled = false,
  error,
  className = '',
  allowCustom = false,
  clearable = true,
  ariaLabel,
  floating = false
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [floatStyle, setFloatStyle] = useState<React.CSSProperties>({});

  const selectedOption = options.find((opt) => opt.value === value || opt.label === value);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (containerRef.current && !containerRef.current.contains(target) && !listRef.current?.contains(target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setSearchTerm('');
    }
  }, [isOpen]);

  // A floating list follows its field while the page or table scrolls, and opens upwards when there is more room there
  useLayoutEffect(() => {
    if (!floating || !isOpen) return;
    const place = () => {
      const box = containerRef.current?.getBoundingClientRect();
      if (!box) return;
      const below = window.innerHeight - box.bottom - 12;
      const above = box.top - 12;
      const openUp = below < 240 && above > below;
      const width = Math.min(Math.max(box.width, 320), window.innerWidth - 16);
      setFloatStyle({
        position: 'fixed',
        width,
        left: Math.max(8, Math.min(box.left, window.innerWidth - width - 8)),
        ...(openUp ? { bottom: window.innerHeight - box.top + 6 } : { top: box.bottom + 6 }),
        ['--list-height' as string]: `${Math.max(120, Math.min(256, openUp ? above : below))}px`
      });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [floating, isOpen]);

  const filteredOptions = options.filter(
    (opt) =>
      opt.label.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (opt.sublabel && opt.sublabel.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const typed = searchTerm.trim();
  const canUseTyped =
    allowCustom && Boolean(typed) && !options.some((o) => o.label.toLowerCase() === typed.toLowerCase());

  const inPlaceOrFloating = (list: React.ReactElement) => (floating ? createPortal(list, document.body) : list);

  return (
    <div className={`relative ${className}`} ref={containerRef} data-searchable-select>
      {label && (
        <label className="block text-sm font-medium text-slate-700 mb-1.5">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}

      {/* Main Input / Trigger Field */}
      <div className="relative">
        <div
          onClick={() => {
            if (!disabled) {
              setIsOpen(true);
              searchInputRef.current?.focus();
            }
          }}
          className={`w-full flex items-center justify-between px-3 py-1 min-h-[36px] text-sm bg-white border rounded-lg transition-colors ${
            disabled ? 'bg-slate-100 text-slate-400 cursor-not-allowed border-slate-200' : 'cursor-text hover:border-slate-300'
          } ${isOpen ? 'ring-2 ring-brand-500/20 border-brand-500' : error ? 'border-rose-400 ring-2 ring-rose-500/20' : 'border-slate-300'}`}
        >
          <div className="flex-1 min-w-0 pr-2">
            <input
              ref={searchInputRef}
              type="text"
              aria-label={ariaLabel}
              disabled={disabled}
              value={isOpen ? searchTerm : selectedOption && selectedOption.value !== '' ? selectedOption.label : ''}
              onChange={(e) => {
                if (!isOpen) setIsOpen(true);
                setSearchTerm(e.target.value);
              }}
              onFocus={() => {
                setIsOpen(true);
              }}
              placeholder={selectedOption && selectedOption.value !== '' && isOpen ? selectedOption.label : placeholder}
              className={`w-full bg-transparent border-0 outline-none text-sm font-normal ${
                selectedOption && selectedOption.value !== '' && !isOpen ? 'text-slate-900' : 'text-slate-800'
              } placeholder-slate-400`}
            />
          </div>

          <div className="flex items-center gap-1.5 shrink-0 ml-1">
            {selectedOption && selectedOption.value !== '' && !disabled && clearable && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onChange('');
                  setSearchTerm('');
                }}
                className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-slate-100 transition cursor-pointer"
                title="Clear selection"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              tabIndex={-1}
              disabled={disabled}
              onClick={(e) => {
                e.stopPropagation();
                if (!disabled) {
                  if (isOpen) {
                    setIsOpen(false);
                  } else {
                    setIsOpen(true);
                    searchInputRef.current?.focus();
                  }
                }
              }}
              className="p-0.5 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <ChevronDown className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {error && <p className="text-xs font-medium text-rose-500 mt-1.5">{error}</p>}

      {/* Dropdown Content */}
      {isOpen && inPlaceOrFloating(
        <div ref={listRef} data-select-list style={floating ? floatStyle : undefined} className={`${floating ? 'z-[70]' : 'absolute z-50 w-full mt-1.5'} bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden animate-in fade-in-50 zoom-in-95`}>
          {/* Options List */}
          <div className={`${floating ? 'max-h-[var(--list-height)]' : 'max-h-60 sm:max-h-64'} overflow-y-auto py-1 touch-scroll`}>
            {canUseTyped && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.stopPropagation();
                  onChange(typed);
                  setIsOpen(false);
                }}
                className="w-full text-left px-3.5 py-3 sm:py-2.5 min-h-[44px] text-sm text-brand-700 hover:bg-slate-50 cursor-pointer"
              >
                Use &quot;{typed}&quot;
              </button>
            )}
            {filteredOptions.length === 0 ? (
              !canUseTyped && (
                <div className="px-4 py-4 text-xs font-medium text-slate-400 text-center">
                  No results found
                </div>
              )
            ) : (
              filteredOptions.map((option) => {
                const isSelected = option.value === value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    disabled={option.disabled}
                    onPointerDown={(e) => {
                      e.preventDefault();
                    }}
                    onMouseDown={(e) => {
                      e.preventDefault();
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!option.disabled) {
                        onChange(option.value);
                        setIsOpen(false);
                      }
                    }}
                    className={`w-full text-left px-3.5 py-3 sm:py-2.5 min-h-[44px] text-sm flex items-center justify-between transition-colors text-slate-800 hover:bg-slate-50 ${option.disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}
                  >
                    <div className="flex flex-col min-w-0 pr-2">
                      <span className="truncate">{option.label}</span>
                      {option.sublabel && (
                        <span className="text-xs text-slate-500 font-normal mt-0.5">{option.sublabel}</span>
                      )}
                    </div>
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
