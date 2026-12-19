import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';
import {
  computeSelectDropdownPosition,
  filterSelectOptions,
  type SearchableSelectOption,
  type SelectDropdownPosition,
} from '../utils/searchableSelectUtils';

export type { SearchableSelectOption };

export interface SearchableSelectProps<T extends string = string> {
  value: T;
  options: readonly SearchableSelectOption<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  disabled?: boolean;
  variant?: 'field' | 'settings' | 'compact';
  leadingIcon?: ReactNode;
  className?: string;
  dropdownMinWidth?: number;
}

function findNextEnabledIndex<T extends string>(
  list: readonly SearchableSelectOption<T>[],
  startIndex: number,
  direction: 1 | -1,
): number {
  if (list.length === 0) return -1;
  for (let step = 1; step <= list.length; step++) {
    const idx = (startIndex + step * direction + list.length) % list.length;
    if (!list[idx]?.disabled) {
      return idx;
    }
  }
  return -1;
}

export function SearchableSelect<T extends string = string>({
  value,
  options,
  onChange,
  ariaLabel,
  placeholder = 'Selecione...',
  searchPlaceholder = 'Selecione ou digite para filtrar...',
  emptyMessage = 'Nenhuma opção encontrada.',
  disabled = false,
  variant = 'field',
  leadingIcon,
  className,
  dropdownMinWidth,
}: SearchableSelectProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [dropdownPos, setDropdownPos] = useState<SelectDropdownPosition | null>(null);

  const triggerRef = useRef<HTMLDivElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const inlineInputRef = useRef<HTMLInputElement | null>(null);
  const compactSearchInputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const listboxId = useId();

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value],
  );

  const filteredOptions = useMemo(
    () => filterSelectOptions(options, searchQuery),
    [options, searchQuery],
  );

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    if (!triggerEl) return;
    const rect = triggerEl.getBoundingClientRect();
    const minWidth = dropdownMinWidth ?? (variant === 'compact' ? 210 : undefined);
    const pos = computeSelectDropdownPosition(
      rect,
      { width: window.innerWidth, height: window.innerHeight },
      { minWidth },
    );
    setDropdownPos(pos);
  }, [dropdownMinWidth, variant]);

  const closeDropdown = useCallback(() => {
    setIsOpen(false);
    setSearchQuery('');
    setHighlightedIndex(-1);
  }, []);

  const openDropdown = useCallback(() => {
    if (disabled) return;
    setIsOpen(true);
    setSearchQuery('');
    updatePosition();
  }, [disabled, updatePosition]);

  useEffect(() => {
    if (disabled && isOpen) {
      closeDropdown();
    }
  }, [disabled, isOpen, closeDropdown]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePosition();

    const handleScrollOrResize = (event: Event) => {
      if (
        dropdownRef.current &&
        event.target instanceof Node &&
        dropdownRef.current.contains(event.target)
      ) {
        return;
      }
      updatePosition();
    };

    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    return () => {
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;

    const handleMouseDown = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (triggerRef.current?.contains(target) || dropdownRef.current?.contains(target)) {
        return;
      }
      closeDropdown();
    };

    document.addEventListener('mousedown', handleMouseDown);
    return () => document.removeEventListener('mousedown', handleMouseDown);
  }, [isOpen, closeDropdown]);

  useEffect(() => {
    if (!isOpen) return;
    if (variant === 'compact') {
      compactSearchInputRef.current?.focus();
    } else {
      inlineInputRef.current?.focus();
    }
  }, [isOpen, variant]);

  useEffect(() => {
    if (!isOpen) {
      setHighlightedIndex(-1);
      return;
    }
    if (filteredOptions.length === 0) {
      setHighlightedIndex(-1);
      return;
    }
    const selectedIdx = filteredOptions.findIndex((opt) => opt.value === value && !opt.disabled);
    if (selectedIdx >= 0) {
      setHighlightedIndex(selectedIdx);
      return;
    }
    const firstEnabledIdx = filteredOptions.findIndex((opt) => !opt.disabled);
    setHighlightedIndex(firstEnabledIdx);
  }, [isOpen, filteredOptions, value]);

  useEffect(() => {
    if (!isOpen || highlightedIndex < 0 || !listRef.current) return;
    const activeEl = listRef.current.children[highlightedIndex];
    if (activeEl instanceof HTMLElement) {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [isOpen, highlightedIndex]);

  const handleSelectOption = (option: SearchableSelectOption<T>) => {
    if (option.disabled) return;
    onChange(option.value);
    closeDropdown();
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (disabled) return;

    if (event.key === 'Escape') {
      if (isOpen) {
        event.preventDefault();
        event.stopPropagation();
        closeDropdown();
      }
      return;
    }

    if (event.key === 'Tab') {
      if (isOpen) {
        closeDropdown();
      }
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!isOpen) {
        openDropdown();
        return;
      }
      const nextIdx = findNextEnabledIndex(
        filteredOptions,
        highlightedIndex < 0 ? -1 : highlightedIndex,
        1,
      );
      if (nextIdx >= 0) setHighlightedIndex(nextIdx);
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!isOpen) {
        openDropdown();
        return;
      }
      const prevIdx = findNextEnabledIndex(
        filteredOptions,
        highlightedIndex < 0 ? 0 : highlightedIndex,
        -1,
      );
      if (prevIdx >= 0) setHighlightedIndex(prevIdx);
      return;
    }

    if (event.key === 'Enter') {
      if (!isOpen) {
        event.preventDefault();
        openDropdown();
        return;
      }
      const chosen = highlightedIndex >= 0 ? filteredOptions[highlightedIndex] : undefined;
      if (chosen && !chosen.disabled) {
        event.preventDefault();
        handleSelectOption(chosen);
      }
    }
  };

  const displayLabel = selectedOption?.label ?? placeholder;
  const variantClass = `south-select--${variant}`;

  const renderDropdownList = () => (
    <>
      {filteredOptions.length === 0 ? (
        <div className="south-select-empty">{emptyMessage}</div>
      ) : (
        <div className="south-select-list" ref={listRef}>
          {filteredOptions.map((option, index) => {
            const isSelected = option.value === value;
            const isActive = index === highlightedIndex;
            return (
              <button
                key={option.value || '__empty__'}
                type="button"
                role="option"
                aria-selected={isSelected}
                disabled={option.disabled}
                className={`south-select-option ${isActive ? 'is-active' : ''} ${
                  isSelected ? 'is-selected' : ''
                } ${option.disabled ? 'is-disabled' : ''}`}
                onMouseEnter={() => {
                  if (!option.disabled) setHighlightedIndex(index);
                }}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleSelectOption(option)}
              >
                <span className="south-select-option-label">{option.label}</span>
                {isSelected && <Check size={13} className="south-select-option-check" />}
              </button>
            );
          })}
        </div>
      )}
    </>
  );

  return (
    <div
      className={`south-select ${variantClass} ${className ?? ''}`.trim()}
      ref={triggerRef}
    >
      {variant === 'compact' ? (
        <button
          type="button"
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-haspopup="listbox"
          aria-label={ariaLabel}
          disabled={disabled}
          className={`south-select-trigger ${isOpen ? 'is-open' : ''} ${
            disabled ? 'is-disabled' : ''
          }`}
          onClick={() => {
            if (isOpen) {
              closeDropdown();
            } else {
              openDropdown();
            }
          }}
          onKeyDown={handleKeyDown}
        >
          {leadingIcon && (
            <span className="south-select-icon" aria-hidden="true">
              {leadingIcon}
            </span>
          )}
          <span className="south-select-value">{displayLabel}</span>
          <ChevronDown size={13} className="south-select-chevron" aria-hidden="true" />
        </button>
      ) : (
        <div
          className={`south-select-trigger ${isOpen ? 'is-open' : ''} ${
            disabled ? 'is-disabled' : ''
          }`}
          onMouseDown={(event) => {
            if (disabled) return;
            if (event.target !== inlineInputRef.current) {
              event.preventDefault();
              if (isOpen) {
                closeDropdown();
              } else {
                openDropdown();
              }
            }
          }}
        >
          {leadingIcon && (
            <span className="south-select-icon" aria-hidden="true">
              {leadingIcon}
            </span>
          )}
          <input
            ref={inlineInputRef}
            type="text"
            role="combobox"
            aria-expanded={isOpen}
            aria-controls={listboxId}
            aria-autocomplete="list"
            aria-label={ariaLabel}
            disabled={disabled}
            className="south-select-input"
            value={isOpen ? searchQuery : displayLabel}
            placeholder={isOpen ? (selectedOption?.label ?? searchPlaceholder) : placeholder}
            onFocus={() => {
              if (!isOpen && !disabled) {
                openDropdown();
              }
            }}
            onChange={(event) => {
              if (!isOpen) {
                setIsOpen(true);
                updatePosition();
              }
              setSearchQuery(event.target.value);
            }}
            onKeyDown={handleKeyDown}
          />
          <ChevronDown size={14} className="south-select-chevron" aria-hidden="true" />
        </div>
      )}

      {isOpen &&
        dropdownPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={dropdownRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            className={`south-select-dropdown south-select-dropdown--${variant}`}
            style={{
              left: `${dropdownPos.left}px`,
              width: `${dropdownPos.width}px`,
              maxHeight: `${dropdownPos.maxHeight}px`,
              ...(dropdownPos.placement === 'top'
                ? { bottom: `${dropdownPos.bottom}px` }
                : { top: `${dropdownPos.top}px` }),
            }}
          >
            {variant === 'compact' && (
              <div className="south-select-search">
                <Search size={13} aria-hidden="true" />
                <input
                  ref={compactSearchInputRef}
                  type="text"
                  aria-label={`Filtrar ${ariaLabel}`}
                  placeholder={searchPlaceholder}
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  onKeyDown={handleKeyDown}
                />
              </div>
            )}
            {renderDropdownList()}
          </div>,
          document.body,
        )}
    </div>
  );
}
