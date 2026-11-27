import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useBlocker } from 'react-router-dom';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import i18n from '../../i18n';
import { useStore } from '../../hooks/useStore';
import { useOptionalRatings } from '../../context/RatingContext';
import { useToast } from '../../hooks/useToast';
import UnsavedSettingsDialog from '../ui/UnsavedSettingsDialog';
import { needsSeriesRatingScore } from '../../services/ratingDrafts';
const SettingsExitContext = createContext(null);
export const useOptionalEditGuard = () => useContext(SettingsExitContext);
export function useSettingsExitGuard() {
  const context = useOptionalEditGuard();
  if (!context) throw new Error(i18n.t('exitGuard.initError'));
  return context;
}

// Único bloqueador del router; el bloqueo nativo también funciona sin router.
export function UnsavedNavigationGuard() {
  const { hasDirtySessions, requestTransition } = useSettingsExitGuard();
  const blocker = useBlocker(({
    currentLocation,
    nextLocation
  }) => currentLocation.key !== nextLocation.key && hasDirtySessions(nextLocation));
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    void requestTransition(() => blocker.proceed(), {
      onCancel: () => blocker.reset(),
      nextLocation: blocker.location
    });
  }, [blocker, requestTransition]);
  return null;
}
export default function SettingsExitGuard({
  children
}) {
  const { t } = useTranslation();
  const {
    flushPendingWrites,
    beginActivityClose,
    resumeActivity,
    flushActivityForExit
  } = useStore();
  const ratings = useOptionalRatings();
  const draftService = ratings?.draftService;
  const autosave = ratings?.ratingAutosave || ratings?.seriesAutosave;
  const {
    showToast
  } = useToast();
  const guards = useRef(new Map());
  const pendingRef = useRef(null);
  const nativePendingRef = useRef(null);
  const handling = useRef(false);
  const mounted = useRef(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [exitError, setExitError] = useState('');
  const retry = useCallback(() => {
    setReady(false);
    setError('');
    setAttempt(value => value + 1);
  }, []);
  useEffect(() => {
    const onFailure = () => showToast(t('exitGuard.storeWriteFailed'), 'error');
    window.addEventListener('zoku:store-write-failed', onFailure);
    const onScoreFailure = event => showToast(event.detail?.message || t('exitGuard.ratingSaveFailed'), 'error');
    window.addEventListener('zoku:rating-save-failed', onScoreFailure);
    return () => { window.removeEventListener('zoku:store-write-failed', onFailure); window.removeEventListener('zoku:rating-save-failed', onScoreFailure); };
  }, [showToast, t]);
  const registerEditGuard = useCallback((id, guard) => {
    guards.current.set(id, guard);
    return () => {
      if (guards.current.get(id) === guard) guards.current.delete(id);
    };
  }, []);
  const registerConfigGuard = useCallback(guard => registerEditGuard('configuration', {
    label: t('exitGuard.configLabel'),
    ...guard
  }), [registerEditGuard, t]);
  const participants = useCallback(({
    exit = false,
    keys,
    nextLocation
  } = {}) => {
    const units = [...guards.current.entries()].map(([id, unit]) => ({
      id,
      ...unit
    })).filter(unit => unit.isDirty() && (!nextLocation || !unit.blocksNavigation || unit.blocksNavigation(nextLocation)));
    for (const [key, record] of draftService?.pending(!exit) || []) {
      const automatic = autosave?.owns(key);
      const needsAttention = ['failed', 'conflict'].includes(record.status) || draftService.getSnapshot().persistenceError;
      if (automatic && (!exit || !needsAttention)) continue;
      units.push({
        id: key,
        label: draftService.describe(key),
        isDirty: () => Boolean(draftService.get(key)),
        isBusy: () => ['saving', 'discarding'].includes(draftService.get(key)?.status),
        save: () => automatic && (record.incomplete || needsSeriesRatingScore(record)) && draftService.getSnapshot().persistenceError
          ? draftService.flush().then(() => true).catch(() => false)
          : automatic ? (ratings?.ratingAutosave ? autosave.retry({ animeId: record.animeId, kind: record.kind, target: record.target, scope: record.scope }) : autosave.retry(record.animeId)) : draftService.save(key),
        discard: () => draftService.discard(key)
      });
    }
    return keys ? units.filter(unit => keys.includes(unit.id)) : units;
  }, [draftService, autosave, ratings?.ratingAutosave]);
  const hasDirtySessions = useCallback(nextLocation => participants({
    nextLocation
  }).length > 0, [participants]);
  const resume = useCallback((reopenActivity = true) => {
    draftService?.resumeEditing();
    if (reopenActivity) resumeActivity?.();
    guards.current.forEach(guard => guard.setExitPending?.(false));
  }, [draftService, resumeActivity]);
  const drainBeforeExit = useCallback(async () => {
    draftService?.beginClose();
    if (autosave && !await autosave.flush()) throw new Error(t('exitGuard.pendingRatingError'));
    beginActivityClose?.();
    if (draftService?.getSnapshot().ready) await draftService.flush();
    const [, activity] = await Promise.all([flushPendingWrites(), Promise.resolve().then(() => flushActivityForExit?.()).catch(() => ({
      saved: false
    }))]);
    if (activity?.saved === false || activity?.timedOut) showToast(t('exitGuard.activityFlushWarning'), 'warn');
  }, [draftService, autosave, beginActivityClose, flushPendingWrites, flushActivityForExit, showToast, t]);
  const requestTransition = useCallback(async (action, options = {}) => {
    if (pendingRef.current) {
      const current = pendingRef.current;
      if (current.options.exit && options.nextLocation) {
        options.onCancel?.();
        return false;
      }
      if (options.nextLocation && !current.options.exit && !current.options.nextLocation) {
        const previousAction = current.action;
        current.action = async () => {
          await previousAction();
          await action();
        };
        current.options = options;
        current.units = participants(options);
        setPending({
          ...current
        });
      }
      return false;
    }
    const units = participants(options);
    if (units.some(unit => unit.isBusy?.())) {
      options.onCancel?.();
      return false;
    }
    if (!units.length) {
      await action();
      return true;
    }
    return new Promise(resolve => {
      const request = {
        action,
        options,
        units,
        resolve
      };
      pendingRef.current = request;
      guards.current.forEach(guard => guard.setExitPending?.(true));
      setExitError('');
      setPending(request);
    });
  }, [participants]);
  const handleRequest = useCallback(async requestId => {
    if (!Number.isSafeInteger(requestId) || requestId < 1 || nativePendingRef.current === requestId) return;
    if (pendingRef.current || nativePendingRef.current !== null) {
      await invoke('resolve_exit_request', {
        requestId,
        decision: 'cancel'
      }).catch(() => {});
      return;
    }
    nativePendingRef.current = requestId;
    try {
      const busy = [...guards.current.values()].some(guard => guard.isBusy?.()) || draftService?.isBusy({ ignore: key => autosave?.isWriting?.(key) || autosave?.owns(key) });
      if (busy) {
        await invoke('resolve_exit_request', {
          requestId,
          decision: 'cancel'
        });
        return;
      }
      guards.current.forEach(guard => guard.setExitPending?.(true));
      draftService?.beginClose();
      if (autosave) await autosave.flush();
      // Una escritura de recuperación fallida sigue siendo accionable, incluso con intención manual vacía.
      if (draftService?.getSnapshot().ready) await draftService.flush().catch(() => {});
      const exit = async () => {
        await drainBeforeExit();
        await invoke('resolve_exit_request', {
          requestId,
          decision: 'exit'
        });
      };
      await requestTransition(exit, {
        exit: true,
        onCancel: () => {
          void invoke('resolve_exit_request', {
            requestId,
            decision: 'cancel'
          }).catch(() => {});
        }
      });
    } catch (cause) {
      console.error('[EditGuard] No se pudo completar la salida:', cause);
      resume();
      await invoke('resolve_exit_request', {
        requestId,
        decision: 'cancel'
      }).catch(() => {});
      showToast(t('exitGuard.exitError'), 'error');
    } finally {
      nativePendingRef.current = null;
    }
  }, [draftService, autosave, drainBeforeExit, requestTransition, resume, showToast, t]);
  const requestHandler = useRef(handleRequest);
  requestHandler.current = handleRequest;
  useEffect(() => {
    mounted.current = true;
    let active = true;
    let unlisten;
    async function connect() {
      if (!isTauri()) {
        if (active) setReady(true);
        return;
      }
      try {
        const dispose = await listen('app-exit-requested', event => {
          if (active) void requestHandler.current(event.payload?.requestId);
        });
        if (!active) {
          dispose();
          return;
        }
        unlisten = dispose;
        const state = await invoke('set_exit_guard_ready');
        if (!active) return;
        setReady(true);
        if (state?.pendingRequestId != null) void requestHandler.current(state.pendingRequestId);
      } catch {
        unlisten?.();
        unlisten = undefined;
        if (active) {
          setReady(false);
          setError(i18n.t('exitGuard.guardSetupError'));
        }
      }
    }
    void connect();
    return () => {
      active = false;
      mounted.current = false;
      unlisten?.();
    };
  }, [attempt]);
  const finish = async decision => {
    const request = pendingRef.current;
    if (!request || handling.current) return;
    handling.current = true;
    setIsSaving(true);
    setExitError('');
    try {
      if (decision === 'cancel') {
        resume();
        request.options.onCancel?.();
        request.resolve(false);
      } else {
        draftService?.beginClose();
        for (const unit of request.units) {
          if (!unit.isDirty()) continue;
          const result = decision === 'save' ? await unit.save() : await unit.discard();
          if (result === false) {
            setExitError(t('exitGuard.unitResolutionError', { label: unit.label }));
            resume(false);
            return;
          }
        }
        if (!request.options.exit) resume(false);
        await request.action();
        request.resolve(true);
      }
      pendingRef.current = null;
      if (mounted.current) setPending(null);
    } catch (cause) {
      console.error('[EditGuard] No se pudo completar la operación:', cause);
      resume();
      setExitError(t('exitGuard.operationError'));
    } finally {
      handling.current = false;
      if (mounted.current) setIsSaving(false);
    }
  };
  const value = useMemo(() => ({
    ready,
    transitionPending: Boolean(pending),
    error,
    retry,
    registerConfigGuard,
    registerEditGuard,
    hasDirtySessions,
    requestTransition
  }), [ready, pending, error, retry, registerConfigGuard, registerEditGuard, hasDirtySessions, requestTransition]);
  return <SettingsExitContext.Provider value={value}>
    {children}
    {pending && <UnsavedSettingsDialog onSave={() => void finish('save')} onDiscard={() => void finish('discard')} onCancel={() => void finish('cancel')} description={t('unsavedDialog.pendingDescription', { items: pending.units.map(unit => unit.label).join(', ') })} isSaving={isSaving} error={exitError} />}
  </SettingsExitContext.Provider>;
}
