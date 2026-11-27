import { useEffect, useRef } from 'react';

// Mantiene la propiedad del foco si el control enfocado se desmonta, pero la libera
// cuando el usuario enfoca o interactúa con otra superficie.
export function useFocusOwnership(rootRef) {
  const owned = useRef(false);
  useEffect(() => {
    owned.current = Boolean(rootRef.current?.contains(document.activeElement));
    const update = (event) => {
      if (event.type === 'focusin' && event.target === document.body) return;
      owned.current = Boolean(rootRef.current?.contains(event.target));
    };
    document.addEventListener('focusin', update, true);
    document.addEventListener('pointerdown', update, true);
    document.addEventListener('click', update, true);
    return () => {
      document.removeEventListener('focusin', update, true);
      document.removeEventListener('pointerdown', update, true);
      document.removeEventListener('click', update, true);
    };
  }, [rootRef]);
  return owned;
}
