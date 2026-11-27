import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import styles from './RatingDraftActions.module.css';
import Tooltip from '../ui/Tooltip';
import { CloseIcon, RevertIcon, SaveIcon } from '../icons';
export default function RatingDraftActions({
  session,
  onSaved,
  onCancelled,
  saveLabel,
  summary,
  presentation = 'full',
  completionToken,
  saveBlockedReason = '',
  editingMode = 'read',
  editing = false,
  onEdit,
  onCloseEdit
}) {
  const { t } = useTranslation();
  const resolvedSaveLabel = saveLabel ?? t('common.save', { defaultValue: 'Guardar' });
  const {
    record,
    busy,
    ready,
    error,
    persistenceError
  } = session;
  const blocked = busy || session.resetting;
  const [reviewing, setReviewing] = useState(false);
  const mounted = useRef(true);
  const latest = useRef({ session, onSaved, onCancelled, completionToken });
  latest.current = { session, onSaved, onCancelled, completionToken };
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const fieldName = path => path[0] === 'criteria' ? `${record.snapshot.criteria?.[path[1]]?.name || path[1]} · ${{
    score: t('pages.ratings.draftActions.score'),
    name: t('pages.ratings.draftActions.name', { defaultValue: 'Nombre' }),
    notes: t('pages.ratings.draftActions.comments', { defaultValue: 'Comentarios' })
  }[path[2]] || t('pages.ratings.draftActions.criterion', { defaultValue: 'Criterio' })}` : {
    score: t('pages.ratings.draftActions.score'),
    comment: t('pages.ratings.draftActions.comment', { defaultValue: 'Comentario' }),
    review: t('pages.ratings.draftActions.review'),
    mode: t('pages.ratings.draftActions.mode'),
    evaluationMode: t('pages.ratings.draftActions.evaluationMode'),
    directScore: t('pages.ratings.draftActions.directScore'),
    criteriaOrder: t('pages.ratings.draftActions.criteriaOrder')
  }[path[0]] || t('pages.ratings.draftActions.fallback');
  const fieldValue = (source, path) => {
    const value = path.reduce((item, key) => item?.[key], source);
    if (value === null || value === undefined) return t('pages.ratings.draftActions.noValue', { defaultValue: 'Sin valor' });
    if (typeof value === 'boolean') return value ? t('pages.ratings.draftActions.yes') : t('pages.ratings.draftActions.no');
    if (path[0] === 'mode') return value === 'manual' ? t('pages.ratings.draftActions.modeManual', { defaultValue: 'Manual' }) : t('pages.ratings.draftActions.modeAvg', { defaultValue: 'Promedio' });
    if (path[0] === 'evaluationMode') return value === 'simple' ? t('pages.ratings.options.simple') : t('pages.ratings.options.criteria');
    if (path[0] === 'criteriaOrder') return value.map((id) => source.criteria?.[id]?.name || id).join(', ');
    if (Array.isArray(value)) return value.map(entry => typeof entry === 'string' ? entry : entry?.text || '').filter(Boolean).join('\n') || t('pages.ratings.draftActions.empty');
    if (typeof value === 'object') return t('pages.ratings.draftActions.modifiedCriteria', { defaultValue: 'Criterios modificados' });
    if (typeof value === 'number') return value.toFixed(1);
    return value.trim() ? value : t('pages.ratings.draftActions.empty');
  };
  const save = async () => {
    const key = session.key;
    const generation = record?.generation;
    if ((await session.save()) && mounted.current && latest.current.session.key === key && latest.current.completionToken === completionToken &&
      !latest.current.session.service?.get(key) &&
      (generation === undefined || !session.service || session.service.getResolution(key)?.generation === generation)) latest.current.onSaved?.();
  };
  const discard = async () => {
    const key = session.key;
    const generation = record?.generation;
    if ((await session.discard()) && mounted.current && latest.current.session.key === key && latest.current.completionToken === completionToken &&
      !latest.current.session.service?.get(key) &&
      (generation === undefined || !session.service || session.service.getResolution(key)?.generation === generation)) latest.current.onCancelled?.();
  };
  const conflictPaths = record?.conflicts?.filter((path) => !(path[0] === 'directScore' && record.conflicts.some((other) => other[0] === 'score') && record.canonical?.directScore === record.canonical?.score && record.snapshot.directScore === record.snapshot.score));
  if (presentation === 'entry') {
    if (editingMode === 'automatic') return null;
    const manual = editingMode === 'manual';
    return <button type="button" data-edit-rating-trigger className={styles.editButton} disabled={!ready || !session.available || blocked || record?.recovered || manual && (record?.incomplete || record?.status === 'conflict')}
      aria-label={manual ? t('pages.ratings.draftActions.saveAria') : t('pages.ratings.draftActions.editAria')} aria-busy={manual && busy}
      onClick={manual ? () => void save() : onEdit}>{manual && busy ? <span className={styles.spinner} aria-hidden="true" /> : manual ? resolvedSaveLabel : t('pages.ratings.draftActions.editBtn')}</button>;
  }
  const stacked = presentation === 'stacked';
  if (presentation === 'icons' || stacked) return <div className={`${styles.iconActions} ${stacked ? styles.stackedActions : ''}`}>
    {!editing && !record ? <button type="button" data-edit-rating-trigger className={styles.editButton} disabled={!ready || !session.available || blocked} onClick={onEdit} aria-label={t('pages.ratings.draftActions.editAria')}>{t('pages.ratings.draftActions.editBtn')}</button> : <>
      {onCloseEdit && <Tooltip content={t('pages.ratings.draftActions.closeEdit')}><button type="button" className={styles.iconButton} disabled={blocked || !ready} onClick={onCloseEdit} aria-label={t('pages.ratings.draftActions.closeEdit')}><CloseIcon size={16} /></button></Tooltip>}
      <Tooltip content={t('pages.ratings.draftActions.cancelChanges')}><button type="button" className={styles.iconButton} disabled={!record || blocked || record?.recovered || !ready} onClick={() => void discard()} aria-label={t('pages.ratings.draftActions.cancelChanges')}><RevertIcon />{stacked && <span className={styles.stackedLabel}>{t('pages.ratings.draftActions.cancelBtn')}</span>}</button></Tooltip>
      <Tooltip content={saveBlockedReason || (record?.status === 'failed' ? t('pages.ratings.draftActions.retry') : t('pages.ratings.draftActions.saveChanges'))}><button type="button" className={`${styles.iconButton} ${record && !busy ? styles.savePending : ''}`} disabled={!record || blocked || record.recovered || !ready || !session.available || record.status === 'conflict' || Boolean(saveBlockedReason)} onClick={() => void save()} aria-label={record?.status === 'failed' ? t('pages.ratings.draftActions.retry') : t('pages.ratings.draftActions.saveChanges')} aria-busy={busy}>
        {busy ? <span className={styles.spinner} /> : <SaveIcon />}
        {stacked && <span className={styles.stackedLabel}>{busy && !session.discarding ? t('pages.ratings.draftActions.savingShort', { defaultValue: 'Guardando' }) : record?.status === 'failed' ? t('pages.ratings.draftActions.retry') : resolvedSaveLabel}</span>}
      </button></Tooltip>
    </>}
  </div>;
  if (!ready) return <div className={styles.notice} role="status">
    {error ? t('pages.ratings.draftActions.loadError', { defaultValue: 'No se pudieron cargar los borradores. Tus datos se conservan.' }) : t('pages.ratings.draftActions.loading', { defaultValue: 'Cargando borradores…' })}
    {error && <button type="button" onClick={() => void session.retry()}>{t('pages.ratings.draftActions.retry')}</button>}
  </div>;
  if (record?.recovered) return <div className={styles.notice} role="status" aria-busy={busy} aria-label={record.kind === 'series' ? record.target === 'score' ? t('pages.ratings.draftActions.recoveredScoreAria') : t('pages.ratings.draftActions.recoveredReviewAria') : record.scope === 'comment' ? t('pages.ratings.draftActions.recoveredCommentAria') : t('pages.ratings.draftActions.recoveredRatingAria')}>
    {busy ? t('pages.ratings.draftActions.discarding') : record.kind === 'series' ? record.target === 'score' ? t('pages.ratings.draftActions.recoveredScoreMsg') : t('pages.ratings.draftActions.recoveredReviewMsg') : t('pages.ratings.draftActions.recoveredDraftMsg')}
    {session.unavailable && <span>{session.unavailable}</span>}
    <div className={styles.buttons}>
      <button type="button" disabled={blocked} onClick={() => void discard()}>{t('pages.ratings.draftActions.discardBtn', { defaultValue: 'Descartar' })}</button>
      <button type="button" className={styles.primary} disabled={blocked} onClick={session.resume}>{t('pages.ratings.draftActions.resumeBtn', { defaultValue: 'Retomar borrador' })}</button>
    </div>
  </div>;
  if (['feedback', 'autosave'].includes(presentation) && !session.unavailable && !persistenceError && !record?.message && record?.status !== 'conflict') return null;
  return <div className={styles.footer}>
    {summary && <div className={styles.summary}>{summary}</div>}
    <div className={styles.status} aria-live="polite">
      {presentation === 'full' && <span>{session.discarding ? t('pages.ratings.draftActions.discarding') : busy ? t('pages.ratings.draftActions.saving', { defaultValue: 'Guardando…' }) : record ? t('pages.ratings.draftActions.unsaved', { defaultValue: 'Cambios sin guardar' }) : session.saved ? t('pages.ratings.draftActions.saved', { defaultValue: 'Guardado' }) : t('pages.ratings.draftActions.noChanges', { defaultValue: 'Sin cambios' })}</span>}
      {session.unavailable && <span className={styles.error}>{session.unavailable}</span>}
      {persistenceError && <span className={styles.error}>{persistenceError}</span>}
      {record?.message && <span className={styles.error} role="alert">{record.message}</span>}
      {presentation === 'autosave' && (record?.status === 'failed' || persistenceError && record?.status !== 'conflict') && <button type="button" disabled={blocked || !ready || !session.available || record?.incomplete && !persistenceError} onClick={() => void save()}>{t('pages.ratings.draftActions.retry')}</button>}
      {record?.status === 'conflict' && (!reviewing ? <button type="button" onClick={() => setReviewing(true)}>{t('pages.ratings.draftActions.reviewChanges', { defaultValue: 'Revisar cambios' })}</button> : <div className={styles.comparison}>
          <p>{presentation === 'autosave' ? t('pages.ratings.draftActions.conflictAutosave') : t('pages.ratings.draftActions.conflictManual')}</p>
          <table><thead><tr><th>{t('pages.ratings.draftActions.colField', { defaultValue: 'Campo' })}</th><th>{t('pages.ratings.draftActions.colSaved', { defaultValue: 'Guardado' })}</th><th>{t('pages.ratings.draftActions.colDraft', { defaultValue: 'Tu borrador' })}</th></tr></thead>
            <tbody>{conflictPaths?.map(path => <tr key={path.join('.')}>
              <th>{fieldName(path)}</th><td>{fieldValue(record.canonical, path)}</td><td>{fieldValue(record.snapshot, path)}</td>
            </tr>)}</tbody></table>
          <button type="button" onClick={() => {
          session.reviewConflict();
          setReviewing(false);
        }}>{t('pages.ratings.draftActions.keepMine', { defaultValue: 'Conservar mis cambios para guardar' })}</button>
          {presentation === 'autosave' && <button type="button" disabled={blocked} onClick={() => void discard()}>{t('pages.ratings.draftActions.useSaved', { defaultValue: 'Usar nota guardada' })}</button>}
        </div>)}
    </div>
    {presentation === 'full' && <div className={styles.buttons}>
      <button type="button" disabled={!record || blocked} onClick={() => void discard()}>{session.discarding ? t('pages.ratings.draftActions.discarding') : t('pages.ratings.draftActions.cancelBtn')}</button>
      <button type="button" className={styles.primary} disabled={!record || blocked || !session.available || record.status === 'conflict'} onClick={() => void save()}>
        {busy && !session.discarding ? t('pages.ratings.draftActions.saving') : record?.status === 'failed' ? t('pages.ratings.draftActions.retry') : resolvedSaveLabel}
      </button>
    </div>}
  </div>;
}
