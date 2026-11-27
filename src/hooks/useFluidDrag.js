import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/**
 * Mapeo por defecto de proporción [0, 1] al rango 0.0 - 10.0 (pasos de 0.1).
 */
function defaultRatioToValue(ratio) {
  return Math.round(ratio * 100) / 10;
}

/**
 * Hook personalizado para arrastre horizontal continuo en sliders.
 * Gestiona gestos de ratón/táctiles, calcula la proporción con getBoundingClientRect,
 * ignora clics secundarios y garantiza la limpieza de listeners globales.
 *
 * @param {Object} options
 * @param {React.RefObject} options.trackRef - Referencia al elemento riel del slider
 * @param {Function} options.onValueChange - Callback invocado con (value, ratio, event)
 * @param {Function} [options.getValueFromRatio] - Función que mapea proporción [0, 1] al valor deseado
 * @param {Function} [options.onDragStart] - Callback opcional al iniciar el arrastre
 * @param {Function} [options.onDragEnd] - Callback opcional al finalizar el arrastre
 * @param {boolean} [options.disabled=false] - Si la interacción está deshabilitada
 * @returns {{ isDragging: boolean, handlePointerDown: Function, finishDrag: Function }}
 */
export function useFluidDrag({
  trackRef,
  onValueChange,
  getValueFromRatio = defaultRatioToValue,
  onDragStart,
  onDragEnd,
  disabled = false,
}) {
  const [isDragging, setIsDragging] = useState(false);
  const cleanupDragRef = useRef(null);

  // Mantener referencias recientes de los callbacks sin reenlazar listeners globales durante el arrastre.
  const onValueChangeRef = useRef(onValueChange);
  const getValueFromRatioRef = useRef(getValueFromRatio);
  const onDragStartRef = useRef(onDragStart);
  const onDragEndRef = useRef(onDragEnd);
  const disabledRef = useRef(disabled);

  useIsomorphicLayoutEffect(() => {
    onValueChangeRef.current = onValueChange;
    getValueFromRatioRef.current = getValueFromRatio;
    onDragStartRef.current = onDragStart;
    onDragEndRef.current = onDragEnd;
    disabledRef.current = disabled;
  }, [onValueChange, getValueFromRatio, onDragStart, onDragEnd, disabled]);

  const updateFromClientX = useCallback(
    (clientX, event) => {
      const track = trackRef?.current;
      if (!track) return;
      const rect = track.getBoundingClientRect();
      if (rect.width <= 0) return;

      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const value = getValueFromRatioRef.current
        ? getValueFromRatioRef.current(ratio)
        : defaultRatioToValue(ratio);

      onValueChangeRef.current?.(value, ratio, event);
    },
    [trackRef],
  );

  const finishDrag = useCallback((event) => {
    if (!cleanupDragRef.current) return;
    const cleanup = cleanupDragRef.current;
    cleanupDragRef.current = null;
    cleanup();
    setIsDragging(false);
    onDragEndRef.current?.(event);
  }, []);

  useIsomorphicLayoutEffect(() => { if (disabled) finishDrag(); }, [disabled, finishDrag]);

  const handlePointerDown = useCallback(
    (e) => {
      if (disabledRef.current || e.button !== 0) return;

      const track = trackRef?.current;
      if (!track) return;

      if (typeof track.focus === 'function' && document.activeElement !== track) {
        track.focus();
      }

      e.preventDefault();
      e.stopPropagation();

      if (cleanupDragRef.current) {
        finishDrag(e);
      }

      const activePointerId = e.pointerId;
      const pointerType = e.pointerType;
      setIsDragging(true);

      const handlePointerMove = (moveEvent) => {
        if (moveEvent.pointerId !== activePointerId) return;
        const type = moveEvent.pointerType || pointerType;
        if (disabledRef.current || (type === 'mouse' || type === 'pen') && (moveEvent.buttons & 1) === 0) {
          finishDrag(moveEvent);
          return;
        }
        updateFromClientX(moveEvent.clientX, moveEvent);
      };

      const handleVisibility = (event) => { if (document.hidden) finishDrag(event); };

      const handlePointerUp = (upEvent) => {
        if (upEvent.pointerId != null && upEvent.pointerId !== activePointerId) return;
        finishDrag(upEvent);
      };

      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', handlePointerUp);
      window.addEventListener('pointercancel', handlePointerUp);
      window.addEventListener('blur', finishDrag);
      document.addEventListener('visibilitychange', handleVisibility);
      track.addEventListener('lostpointercapture', handlePointerUp);

      cleanupDragRef.current = () => {
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('pointerup', handlePointerUp);
        window.removeEventListener('pointercancel', handlePointerUp);
        window.removeEventListener('blur', finishDrag);
        document.removeEventListener('visibilitychange', handleVisibility);
        track.removeEventListener('lostpointercapture', handlePointerUp);
      };
      // Instala la cancelación antes de que los callbacks puedan bloquear el formulario síncronamente.
      onDragStartRef.current?.(e);
      if (cleanupDragRef.current && !disabledRef.current) updateFromClientX(e.clientX, e);
    },
    [trackRef, updateFromClientX, finishDrag],
  );

  // Garantiza limpieza si el componente se desmonta durante un arrastre activo.
  useEffect(() => {
    return () => {
      if (cleanupDragRef.current) {
        const cleanup = cleanupDragRef.current;
        cleanupDragRef.current = null;
        cleanup();
        onDragEndRef.current?.();
      }
    };
  }, []);

  return {
    isDragging,
    handlePointerDown,
    finishDrag,
  };
}

export default useFluidDrag;
