import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, MapPin, Search, X } from 'lucide-react';
import { useTranslation } from '../i18n/index.jsx';

export default function SearchableAreaSelect({
  id,
  options,
  value,
  onChange,
  placeholder,
  disabled = false,
  hasError = false,
  describedBy,
}) {
  const { t, formatLocality } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const containerRef = useRef(null);
  const searchInputRef = useRef(null);
  const triggerRef = useRef(null);
  const listboxId = useId();

  const effectivePlaceholder = placeholder || t('form.localityPlaceholder');

  const filteredOptions = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return options;

    const matches = options.filter((opt) => {
      const canonicalMatch = opt.toLowerCase().includes(trimmed);
      const localizedMatch = formatLocality(opt)
        .toLowerCase()
        .includes(trimmed);
      return canonicalMatch || localizedMatch;
    });

    if (options.includes('Other') && !matches.includes('Other')) {
      return [...matches, 'Other'];
    }
    return matches;
  }, [options, query, formatLocality]);

  useEffect(() => {
    setHighlightedIndex(0);
  }, [query, isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const focusTimer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 10);

    function handleClickOutside(event) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setIsOpen(false);
        setQuery('');
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [isOpen]);

  function selectOption(option) {
    onChange(option);
    setIsOpen(false);
    setQuery('');
    triggerRef.current?.focus();
  }

  function handleTriggerKeyDown(event) {
    if (disabled) return;
    if (
      event.key === 'Enter' ||
      event.key === ' ' ||
      event.key === 'ArrowDown'
    ) {
      event.preventDefault();
      setIsOpen(true);
    } else if (event.key === 'Escape' && isOpen) {
      event.preventDefault();
      setIsOpen(false);
      setQuery('');
    }
  }

  function handleSearchKeyDown(event) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length > 0 ? (prev + 1) % filteredOptions.length : 0
      );
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length > 0
          ? (prev - 1 + filteredOptions.length) % filteredOptions.length
          : 0
      );
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const chosen = filteredOptions[highlightedIndex];
      if (chosen) {
        selectOption(chosen);
      }
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setIsOpen(false);
      setQuery('');
      triggerRef.current?.focus();
    }
  }

  const trimmedQueryLower = query.trim().toLowerCase();
  const hasOnlyFallbackOther =
    trimmedQueryLower.length > 0 &&
    filteredOptions.length === 1 &&
    filteredOptions[0] === 'Other' &&
    !'other'.includes(trimmedQueryLower) &&
    !formatLocality('Other').toLowerCase().includes(trimmedQueryLower);

  const displaySelected = value ? formatLocality(value) : '';

  return (
    <div className="searchable-select" ref={containerRef}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-haspopup="listbox"
        aria-invalid={hasError}
        aria-describedby={describedBy}
        disabled={disabled}
        onClick={() => {
          if (!disabled) setIsOpen((prev) => !prev);
        }}
        onKeyDown={handleTriggerKeyDown}
        className={`form-control searchable-trigger ${
          hasError ? 'has-error' : ''
        } ${isOpen ? 'is-open' : ''}`}
      >
        <span className="searchable-trigger-content">
          <MapPin
            size={16}
            className="searchable-pin-icon"
            aria-hidden="true"
          />
          <span
            className={
              displaySelected ? 'searchable-value' : 'searchable-placeholder'
            }
          >
            {displaySelected || effectivePlaceholder}
          </span>
        </span>
        <ChevronDown
          size={18}
          className={`searchable-chevron ${isOpen ? 'is-rotated' : ''}`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div className="searchable-panel">
          <div className="searchable-search-wrap">
            <Search
              size={16}
              className="searchable-search-icon"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder={t('form.localitySearchPlaceholder')}
              aria-label={t('form.localitySearchAria')}
              className="searchable-input"
            />
            {query && (
              <button
                type="button"
                className="searchable-clear-btn"
                onClick={() => {
                  setQuery('');
                  searchInputRef.current?.focus();
                }}
                aria-label={t('form.localityClearSearchAria')}
              >
                <X size={15} aria-hidden="true" />
              </button>
            )}
          </div>

          {hasOnlyFallbackOther && (
            <p className="searchable-no-match">
              {t('form.localityNoMatch', { query: query.trim() })}
            </p>
          )}

          <ul
            id={listboxId}
            role="listbox"
            aria-label={t('form.localityListAria')}
            className="searchable-options"
          >
            {filteredOptions.map((option, index) => {
              const isSelected = value === option;
              const isHighlighted = index === highlightedIndex;
              const optionLabel =
                option === 'Other'
                  ? t('form.otherOptionLabel')
                  : formatLocality(option);
              return (
                <li key={option} role="presentation">
                  <button
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`searchable-option ${
                      isSelected ? 'is-selected' : ''
                    } ${isHighlighted ? 'is-highlighted' : ''}`}
                    onClick={() => selectOption(option)}
                    onMouseEnter={() => setHighlightedIndex(index)}
                  >
                    <span>{optionLabel}</span>
                    {isSelected && (
                      <Check
                        size={16}
                        className="searchable-check"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
