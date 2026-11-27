import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useOptionalRatings } from '../context/RatingContext';
import { normalizeRatingScore } from '../utils/ratings';
import { useRatingDraft } from './useRatingDraft';
export function useEpisodeRating({
  animeId,
  episode,
  value,
  active = true,
  quick = false
}) {
  const canonical = useMemo(() => Object.fromEntries(Object.entries(value || {}).filter(([key]) => !['comment', 'sentiment'].includes(key))), [value]);
  const session = useRatingDraft(animeId, 'episode', episode, canonical, 'rating', active);
  const ratings = useOptionalRatings(),
    owner = useId();
  const identity = useMemo(() => ({
    animeId,
    kind: 'episode',
    target: episode,
    scope: 'rating'
  }), [animeId, episode]);
  const mode = useRef('read'),
    inline = useRef(false),
    current = useRef(null),
    activation = useRef(null);
  const saving = useRef(null);
  const [submitting, setSubmitting] = useState(false);
  const [, redraw] = useState(0);
  current.current = {
    session,
    canonical
  };
  if (activation.current?.active !== active || activation.current?.key !== session.key) {
    activation.current = {
      active,
      key: session.key
    };
    mode.current = 'read';
  }
  const setMode = next => {
    mode.current = next;
    redraw(v => v + 1);
  };
  const enter = (edit = false, policy) => {
    const rated = normalizeRatingScore(current.current.canonical.score) !== null;
    const next = ratings?.entrySessions?.enter(session.key, owner, {
      rated,
      edit,
      policy
    }) || policy || (rated && !edit ? 'read' : rated ? 'manual' : 'automatic');
    setMode(next);
  };
  useEffect(() => {
    if (!active || !session.ready) return;
    if (current.current.session.record?.recovered) {
      setMode('read');
    } else {
      const record = current.current.session.record;
      enter(quick || record?.savePolicy === 'manual', record?.savePolicy === 'manual' ? 'manual' : undefined);
    }
    return () => {
      const remaining = ratings?.entrySessions?.leave(session.key, owner);
      if (!remaining && session.service.get(session.key)?.incomplete) session.service.requireRecovery(session.key);
    };
    // Los cambios de puntuación canónica no deben reclasificar una sesión de creación activa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, session.key, session.ready, ratings?.entrySessions, owner, quick]);
  const previousResolution = useRef(session.resolution?.id || 0);
  const finish = () => {
    ratings?.entrySessions?.leave(session.key, owner);
    inline.current = false;
    const note = normalizeRatingScore(current.current.canonical.score);
    if (note === null && active) enter(false, 'automatic');else setMode('read');
  };
  useEffect(() => {
    const resolution = session.resolution;
    if (!resolution || resolution.id === previousResolution.current || session.record || session.busy) return;
    previousResolution.current = resolution.id;
    if (resolution.savePolicy !== 'automatic') finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.resolution, session.record, session.busy]);
  const available = session.ready && session.available && !session.record?.recovered && !session.resetting && !session.closing && !session.discarding;
  const editable = active && available && (mode.current === 'automatic' || !session.busy && !submitting) && mode.current !== 'read';
  return {
    ...session,
    busy: session.busy || submitting,
    mode: active ? mode.current : 'read',
    editable,
    beginEdit: () => enter(true, 'manual'),
    update: patch => {
      if (!active || !available || mode.current === 'read' || mode.current === 'manual' && (saving.current || session.busy)) return;
      if (mode.current === 'automatic') ratings?.ratingAutosave?.update(identity, patch);else session.service.stage(animeId, 'episode', episode, patch, undefined, {
        scope: 'rating',
        savePolicy: 'manual',
        incomplete: inline.current
      });
    },
    onInteractionStart: source => {
      if (mode.current === 'automatic') ratings?.ratingAutosave?.begin(identity, source);
    },
    onInteractionEnd: source => ratings?.ratingAutosave?.end(identity, source),
    onInlineEditing: editing => {
      inline.current = editing;
      if (mode.current === 'automatic') ratings?.ratingAutosave?.block(identity, editing);
      if (available && mode.current !== 'read') session.service.stage(animeId, 'episode', episode, {}, undefined, {
        scope: 'rating',
        savePolicy: mode.current === 'automatic' ? 'automatic' : 'manual',
        incomplete: editing
      });
    },
    save: () => {
      if (saving.current) return saving.current;
      if (session.record?.incomplete) return Promise.resolve(false);
      setSubmitting(true);
      saving.current = Promise.resolve().then(async () => {
        if (ratings?.ratingAutosave && !(await ratings.ratingAutosave.flush([session.key]))) return false;
        const saved = await session.save();
        if (saved && !session.service.get(session.key)) finish();
        return saved;
      }).finally(() => {
        saving.current = null;
        setSubmitting(false);
      });
      return saving.current;
    },
    discard: () => {
      if (saving.current) return saving.current;
      setSubmitting(true);
      saving.current = Promise.resolve().then(async () => {
        await ratings?.ratingAutosave?.flush([session.key]);
        const discarded = await session.discard();
        if (discarded) finish();
        return discarded;
      }).finally(() => {
        saving.current = null;
        setSubmitting(false);
      });
      return saving.current;
    },
    resume: () => {
      const record = session.service.get(session.key);
      if (!record) return;
      const policy = record.incomplete ? 'manual' : record.savePolicy || 'manual';
      enter(true, policy);
      if (policy === 'automatic') ratings?.ratingAutosave?.resume(identity);else {
        session.resume();
        if (record.incomplete) session.service.stage(animeId, 'episode', episode, {}, undefined, {
          scope: 'rating',
          savePolicy: 'manual',
          incomplete: false
        });
      }
    },
    reviewConflict: () => {
      session.reviewConflict();
      if (mode.current === 'automatic') void ratings?.ratingAutosave?.retry(identity);
    },
    retryAutomatic: () => session.persistenceError && (!session.record || session.record.incomplete) ? session.service.flush().then(() => true).catch(() => false) : ratings?.ratingAutosave?.retry(identity) ?? Promise.resolve(false)
  };
}
export function useEpisodeComment(animeId, episode, value, active = true) {
  return useRatingDraft(animeId, 'episode', episode, {
    comment: value?.comment || '',
    sentiment: value?.sentiment || ''
  }, 'comment', active);
}
