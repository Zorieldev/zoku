import { useContext, useEffect, useRef } from 'react';
import { StoreContext } from '../context/StoreContext';
import { incrementRating, normalizeRatingStep, ratingFromRatio } from '../utils/ratings';
import { useFluidDrag } from './useFluidDrag';

export function useRatingStep() {
  return normalizeRatingStep(useContext(StoreContext)?.data?.settings?.diaryConfig?.ratingStep);
}

export function useRatingInput({ trackRef, value, onChange, readOnly, onInteractionStart, onInteractionEnd }) {
  const step = useRatingStep();
  const activeStep = useRef(null);
  const keyboardActive = useRef(false);
  const keyboardKeys = useRef(new Set());
  const tracksInteraction = Boolean(onInteractionStart || onInteractionEnd);
  const endRef = useRef(onInteractionEnd);
  endRef.current = onInteractionEnd;
  const finishKeyboard = () => {
    if (!keyboardActive.current) return;
    keyboardActive.current = false;
    keyboardKeys.current.clear();
    endRef.current?.('keyboard');
  };
  const drag = useFluidDrag({
    trackRef,
    disabled: readOnly,
    onDragStart: () => { activeStep.current = step; onInteractionStart?.('pointer'); },
    onDragEnd: () => { activeStep.current = null; onInteractionEnd?.('pointer'); },
    getValueFromRatio: (ratio) => ratingFromRatio(ratio, activeStep.current ?? step),
    onValueChange: (next) => {
      const normalized = next === 0 ? null : next;
      if (!readOnly && normalized !== value) onChange(normalized);
    },
  });
  const { isDragging, finishDrag } = drag;
  useEffect(() => { if (readOnly && isDragging) finishDrag(); }, [readOnly, isDragging, finishDrag]);
  useEffect(() => {
    if (readOnly && keyboardActive.current) { keyboardActive.current = false; keyboardKeys.current.clear(); endRef.current?.('keyboard'); }
  }, [readOnly]);
  useEffect(() => {
    if (!tracksInteraction) return;
    const finish = () => { if (keyboardActive.current) { keyboardActive.current = false; keyboardKeys.current.clear(); endRef.current?.('keyboard'); } };
    const onVisibility = () => { if (document.hidden) finish(); };
    window.addEventListener('blur', finish);
    document.addEventListener('visibilitychange', onVisibility);
    return () => { window.removeEventListener('blur', finish); document.removeEventListener('visibilitychange', onVisibility); finish(); };
  }, [tracksInteraction]);
  return {
    ...drag,
    step,
    handleKeyUp: event => {
      keyboardKeys.current.delete(event.key);
      if (!keyboardKeys.current.size) finishKeyboard();
    },
    handleBlur: finishKeyboard,
    handleKeyDown: readOnly ? undefined : (event) => {
      if (['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'Delete', 'Backspace'].includes(event.key)) {
        keyboardKeys.current.add(event.key);
        if (!keyboardActive.current) { keyboardActive.current = true; onInteractionStart?.('keyboard'); }
      }
      if (['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown'].includes(event.key)) {
        event.preventDefault();
        const next = incrementRating(value, ['ArrowRight', 'ArrowUp'].includes(event.key) ? 1 : -1, step);
        onChange(next || null);
      } else if (['Delete', 'Backspace'].includes(event.key)) {
        event.preventDefault(); onChange(null);
      }
    },
  };
}
