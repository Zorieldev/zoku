import { useState, useEffect, useCallback } from "react";

const MAX_VISIBLE_TOASTS = 2;

let activeToasts = [];
const toastListeners = new Set();
let toastPaused = false;

function broadcastToasts() {
  const snapshot = [...activeToasts];
  toastListeners.forEach((listener) => listener(snapshot));
}

function clearItemTimeout(item) {
  if (item?.timeoutId) {
    clearTimeout(item.timeoutId);
    item.timeoutId = null;
  }
}

function scheduleItemTimeout(item) {
  clearItemTimeout(item);
  if (!item || toastPaused) return;
  item.startedAt = Date.now();
  item.timeoutId = setTimeout(() => {
    closeGlobalToast(item.id, "timeout");
  }, Math.max(0, item.remaining));
}

function resumeGlobalToast() {
  if (!toastPaused) return;
  toastPaused = false;
  for (const item of activeToasts) {
    scheduleItemTimeout(item);
  }
}

function pauseGlobalToast() {
  if (activeToasts.length === 0 || toastPaused) return;
  toastPaused = true;
  const now = Date.now();
  for (const item of activeToasts) {
    clearItemTimeout(item);
    item.remaining = Math.max(0, item.remaining - (now - item.startedAt));
  }
}

function isPriorityToast(item) {
  return Boolean(item?.options?.action) || item?.type === "error";
}

function resolveTriggerArgs(durationOrOptions, maybeOptions, fallbackDuration = 4000) {
  if (typeof durationOrOptions === "object" && durationOrOptions !== null) {
    const duration = Number.isFinite(durationOrOptions.duration)
      ? Math.max(0, durationOrOptions.duration)
      : fallbackDuration;
    return { duration, options: durationOrOptions };
  }
  const duration = Number.isFinite(durationOrOptions)
    ? Math.max(0, durationOrOptions)
    : fallbackDuration;
  const options = maybeOptions && typeof maybeOptions === "object" ? maybeOptions : {};
  return { duration, options };
}

function triggerGlobalToast(message, type = "info", durationOrOptions = 4000, maybeOptions = {}) {
  const { duration, options } = resolveTriggerArgs(durationOrOptions, maybeOptions, 4000);
  const dedupeKey = options.dedupeKey;

  const existingIndex = activeToasts.findIndex((item) => {
    if (dedupeKey != null) return item.options?.dedupeKey === dedupeKey;
    if (!options.action && !item.options?.action) {
      return item.message === message && item.type === type;
    }
    return false;
  });

  if (existingIndex !== -1) {
    const existing = activeToasts[existingIndex];
    clearItemTimeout(existing);
    const updated = {
      ...existing,
      revision: (existing.revision || 1) + 1,
      message,
      type,
      options,
      duration,
      remaining: duration,
      startedAt: Date.now(),
      timeoutId: null,
    };
    activeToasts = activeToasts.map((item, idx) => (idx === existingIndex ? updated : item));
    if (!toastPaused) {
      scheduleItemTimeout(updated);
    }
    broadcastToasts();
    return updated.id;
  }

  const nextToasts = [...activeToasts];
  const evictedToasts = [];
  while (nextToasts.length >= MAX_VISIBLE_TOASTS) {
    let evictIndex = nextToasts.findIndex((item) => !isPriorityToast(item));
    if (evictIndex === -1) evictIndex = 0;
    const [evicted] = nextToasts.splice(evictIndex, 1);
    clearItemTimeout(evicted);
    evictedToasts.push(evicted);
  }

  const newItem = {
    id: Symbol("toast"),
    revision: 1,
    message,
    type,
    options,
    duration,
    remaining: duration,
    startedAt: Date.now(),
    timeoutId: null,
  };

  nextToasts.push(newItem);
  activeToasts = nextToasts;
  if (!toastPaused) {
    scheduleItemTimeout(newItem);
  }
  broadcastToasts();
  for (const evicted of evictedToasts) {
    evicted.options?.onDismiss?.("evict");
  }
  return newItem.id;
}

function clearAllGlobalToasts() {
  const removed = [...activeToasts];
  for (const item of removed) {
    clearItemTimeout(item);
  }
  activeToasts = [];
  toastPaused = false;
  for (const item of removed) {
    item.options?.onDismiss?.("clear");
  }
}

function closeGlobalToast(targetId, reason = "close") {
  if (activeToasts.length === 0) return;

  let removed = null;
  if (typeof targetId === "symbol") {
    const targetIndex = activeToasts.findIndex((item) => item.id === targetId);
    if (targetIndex === -1) return;
    const next = [...activeToasts];
    [removed] = next.splice(targetIndex, 1);
    clearItemTimeout(removed);
    activeToasts = next;
  } else {
    const next = [...activeToasts];
    removed = next.pop();
    clearItemTimeout(removed);
    activeToasts = next;
  }

  if (activeToasts.length === 0) {
    toastPaused = false;
  }
  broadcastToasts();
  removed?.options?.onDismiss?.(reason);
}

export function useToast(defaultDuration = 4000) {
  const [toasts, setToasts] = useState(() => [...activeToasts]);

  useEffect(() => {
    const handleUpdate = (updatedToasts) => {
      setToasts(updatedToasts);
    };
    toastListeners.add(handleUpdate);
    setToasts([...activeToasts]);
    return () => {
      toastListeners.delete(handleUpdate);
      if (toastListeners.size === 0) {
        clearAllGlobalToasts();
      }
    };
  }, []);

  const showToast = useCallback(
    (message, type = "info", durationOrOptions = defaultDuration, maybeOptions = {}) => {
      const { duration, options } = resolveTriggerArgs(
        durationOrOptions,
        maybeOptions,
        defaultDuration,
      );
      return triggerGlobalToast(message, type, duration, options);
    },
    [defaultDuration],
  );

  const hideToast = useCallback((targetId, reason = "close") => {
    closeGlobalToast(targetId, reason);
  }, []);

  const toast = toasts.length > 0 ? toasts[toasts.length - 1] : null;

  return {
    toast,
    toasts,
    showToast,
    hideToast,
    closeToast: hideToast,
    pauseToast: pauseGlobalToast,
    resumeToast: resumeGlobalToast,
  };
}
