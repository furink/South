import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, ChevronDown, Loader2, RefreshCw } from 'lucide-react';
import { filterComboboxOptions } from '../utils/comboboxUtils';
import { Tooltip } from './Tooltip';

interface SearchableComboboxProps {
  value: string;
  options: readonly string[];
  placeholder?: string;
  ariaLabel: string;
  isLoading?: boolean;
  error?: string | null;
  canRefresh?: boolean;
  refreshTooltip?: string;
  toggleTooltip?: string;
  emptyMessage?: string;
  onChange: (value: string) => void;
  onRefresh?: () => void;
  onOpen?: () => void;
}

export function SearchableCombobox({
  value,
  options,
  placeholder,
  ariaLabel,
  isLoading = false,
  error = null,
  canRefresh = true,
  refreshTooltip = 'Buscar opções no servidor',
  toggleTooltip = 'Exibir opções disponíveis',
  emptyMessage = 'Nenhuma opção disponível. Você pode digitar manualmente.',
  onChange,
  onRefresh,
  onOpen,
}: SearchableComboboxProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isFiltering, setIsFiltering] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const listboxId = useId();

  const filteredOptions = useMemo(() => {
    return isFiltering ? filterComboboxOptions(options, value) : [...options];
  }, [options, value, isFiltering]);

  useEffect(() => {
    if (!isOpen) return;

    const handleMouseDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        event.target instanceof Node &&
        !containerRef.current.contains(event.target)
      ) {
        setIsOpen(false);
        setIsFiltering(false);
        setHighlightedIndex(-1);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    return () => document.removeEventListener('mousedown', handleMouseDown);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      setHighlightedIndex(-1);
      return;
    }
    if (filteredOptions.length === 0) {
      setHighlightedIndex(-1);
      return;
    }
    const selectedIndex = filteredOptions.indexOf(value);
    setHighlightedIndex(selectedIndex >= 0 ? selectedIndex : 0);
  }, [isOpen, filteredOptions, value]);

  const openDropdown = (filtering: boolean) => {
    setIsOpen(true);
    setIsFiltering(filtering);
    onOpen?.();
  };

  const closeDropdown = () => {
    setIsOpen(false);
    setIsFiltering(false);
    setHighlightedIndex(-1);
  };

  const handleSelectOption = (option: string) => {
    onChange(option);
    closeDropdown();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      if (isOpen) {
        event.preventDefault();
        event.stopPropagation();
        closeDropdown();
      }
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!isOpen) {
        openDropdown(false);
        return;
      }
      if (filteredOptions.length > 0) {
        setHighlightedIndex((prev) => (prev + 1) % filteredOptions.length);
      }
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!isOpen) {
        openDropdown(false);
        return;
      }
      if (filteredOptions.length > 0) {
        setHighlightedIndex((prev) =>
          prev <= 0 ? filteredOptions.length - 1 : prev - 1,
        );
      }
      return;
    }

    if (event.key === 'Enter' && isOpen && highlightedIndex >= 0) {
      const chosen = filteredOptions[highlightedIndex];
      if (chosen !== undefined) {
        event.preventDefault();
        handleSelectOption(chosen);
      }
    }
  };

  return (
    <div className="south-combobox" ref={containerRef}>
      <div className="south-combobox-input-wrap">
        <input
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-label={ariaLabel}
          value={value}
          placeholder={placeholder}
          onChange={(e) => {
            onChange(e.target.value);
            if (!isOpen) {
              setIsOpen(true);
              onOpen?.();
            }
            setIsFiltering(true);
          }}
          onFocus={() => {
            if (!isOpen && options.length > 0) {
              setIsOpen(true);
              setIsFiltering(false);
            }
          }}
          onKeyDown={handleKeyDown}
        />

        <div className="south-combobox-actions">
          {onRefresh && (
            <Tooltip content={refreshTooltip} placement="top">
              <button
                type="button"
                className="south-combobox-action-btn"
                onClick={() => {
                  setIsOpen(true);
                  setIsFiltering(false);
                  onRefresh();
                }}
                disabled={!canRefresh || isLoading}
                aria-label={refreshTooltip}
              >
                <RefreshCw size={13} className={isLoading ? 'south-spin' : ''} />
              </button>
            </Tooltip>
          )}

          <Tooltip content={toggleTooltip} placement="top">
            <button
              type="button"
              className="south-combobox-action-btn"
              onClick={() => {
                if (isOpen) {
                  closeDropdown();
                } else {
                  openDropdown(false);
                }
              }}
              aria-label={toggleTooltip}
              aria-expanded={isOpen}
            >
              <ChevronDown size={14} />
            </button>
          </Tooltip>
        </div>
      </div>

      {isOpen && (
        <div className="south-combobox-dropdown" id={listboxId} role="listbox" aria-label={ariaLabel}>
          {isLoading ? (
            <div className="south-combobox-state">
              <Loader2 size={14} className="south-spin" />
              <span>Buscando bancos disponíveis...</span>
            </div>
          ) : error ? (
            <div className="south-combobox-error" role="status">
              <AlertCircle size={14} />
              <span>{error}</span>
            </div>
          ) : filteredOptions.length === 0 ? (
            <div className="south-combobox-state">
              <span>
                {options.length > 0 && isFiltering && value.trim()
                  ? 'Nenhum banco corresponde à busca. Você pode manter o nome digitado.'
                  : emptyMessage}
              </span>
            </div>
          ) : (
            <div className="south-combobox-list">
              {filteredOptions.map((option, index) => {
                const isSelected = option === value;
                const isActive = index === highlightedIndex;
                return (
                  <button
                    key={option}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`south-combobox-option ${isActive ? 'is-active' : ''} ${
                      isSelected ? 'is-selected' : ''
                    }`}
                    onMouseEnter={() => setHighlightedIndex(index)}
                    onClick={() => handleSelectOption(option)}
                  >
                    <span className="south-combobox-option-label">{option}</span>
                    {isSelected && <Check size={13} />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
