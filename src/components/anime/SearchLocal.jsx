import { useRef, useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { SearchIcon, CloseIcon } from '../icons';
import styles from './SearchLocal.module.css';

const SearchLocal = ({
  onSearch,
  placeholder,
  ariaLabel,
  initialValue = '',
  inputRef: externalInputRef,
}) => {
  const { t } = useTranslation();
  const resolvedPlaceholder = placeholder ?? t('pages.searchLocal.defaultPlaceholder');
  const [value, setValue] = useState(initialValue);
  // Permite que la pantalla que lo usa devuelva el foco al buscador.
  const localInputRef = useRef(null);
  const inputRef = externalInputRef || localInputRef;
  const debounceTimeout = useRef(null);

  useEffect(() => {
    // Con una escritura en vuelo manda el input; si el valor llega de fuera
    // (una limpieza, un enlace) se refleja aunque el input tenga el foco.
    if (debounceTimeout.current) return;
    setValue(initialValue);
  }, [initialValue]);

  useEffect(() => {
    return () => {
      if (debounceTimeout.current) {
        clearTimeout(debounceTimeout.current);
      }
    };
  }, []);

  const handleChange = (event) => {
    const newValue = event.target.value;
    setValue(newValue);

    if (debounceTimeout.current) {
      clearTimeout(debounceTimeout.current);
    }

    debounceTimeout.current = setTimeout(() => {
      debounceTimeout.current = null;
      onSearch(newValue);
    }, 300);
  };

  const handleClear = () => {
    setValue('');
    if (debounceTimeout.current) clearTimeout(debounceTimeout.current);
    onSearch('');
    inputRef.current?.focus();
  };

  return (
    <div className={styles.searchContainer} role="search">
      <div className={styles.searchIconWrapper} aria-hidden="true">
        <SearchIcon size={14} />
      </div>
      <input
        ref={inputRef}
        type="search"
        className={styles.searchInput}
        placeholder={resolvedPlaceholder}
        value={value}
        onChange={handleChange}
        aria-label={ariaLabel || resolvedPlaceholder}
      />
      {value && (
        <button
          type="button"
          className={styles.clearButton}
          onClick={handleClear}
          aria-label={t('pages.searchLocal.clearAria')}
        >
          <CloseIcon size={14} />
        </button>
      )}
    </div>
  );
};

export default SearchLocal;
