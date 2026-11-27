import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRatingDraft } from '../../hooks/useRatingDraft';
import { useSeriesScore } from '../../hooks/useSeriesScore';
import { useRatingAnimePreview } from '../../hooks/useRatingAnimePreview';
import { ratingDraftValue } from '../../services/ratingDrafts';
import { useOptionalEditGuard } from '../core/SettingsExitGuard';
import RatingDraftActions from './RatingDraftActions';
import SeriesScoreEditor from './SeriesScoreEditor';
import Tooltip from '../ui/Tooltip';
import { ChevronDownIcon } from '../icons/ChevronDownIcon';
import { useFocusOwnership } from '../../hooks/useFocusOwnership';
import styles from './SeriesReview.module.css';

export default function SeriesReview({ animeId, anime, integrated = false, active = true }) {
  const { t } = useTranslation();
  const session = useRatingDraft(animeId, 'series', 'review', ratingDraftValue(anime, 'series', 'review'), undefined, active);
  const score = useSeriesScore(animeId, anime, active);
  const previewAnime = useRatingAnimePreview(anime);
  const guard = useOptionalEditGuard();
  const [open, setOpen] = useState(false);
  const [intent, setIntent] = useState(null);
  const [scoreOpen, setScoreOpen] = useState(false);
  const [focusRequest, setFocusRequest] = useState(0);
  const focusedRequest = useRef(0);
  const trigger = useRef(null), textarea = useRef(null);
  const scoreBody = useRef(null), focusScore = useRef(false);
  const root = useRef(null);
  const ownsFocus = useFocusOwnership(root);
  const id = useId();
  const resolution = session.resolution?.id || 0;
  const previousResolution = useRef(resolution);
  const review = session.value.review;
  const hasDraft = Boolean(session.record);
  const recovered = Boolean(session.record?.recovered);
  const editingRecord = session.record ?? session.operation?.draft;
  const reviewDirty = Boolean(editingRecord && editingRecord.baseline.review !== editingRecord.snapshot.review);
  const editing = intent === resolution || Boolean(reviewDirty && !editingRecord.recovered);
  const showActions = editing || hasDraft || session.busy;
  useEffect(() => {
    if (previousResolution.current === resolution || hasDraft || session.busy) return;
    previousResolution.current = resolution;
    setIntent(null);
    if (ownsFocus.current) setFocusRequest(value => value + 1);
    if (session.resolution?.type === 'discarded' && !anime.seriesReview?.trim()) setOpen(false);
  }, [resolution, hasDraft, session.busy, session.resolution?.type, anime.seriesReview, ownsFocus]);
  useEffect(() => { if (reviewDirty) setOpen(true); }, [reviewDirty, recovered]);
  useEffect(() => { if (score.record?.recovered) setScoreOpen(true); }, [score.record?.recovered]);
  useEffect(() => {
    if (open && !editing && !hasDraft && !session.busy && !review.trim()) setOpen(false);
  }, [open, editing, hasDraft, session.busy, review]);
  useEffect(() => {
    if (open && editing && session.editable && ownsFocus.current && !textarea.current?.closest('[hidden], [aria-hidden="true"], [inert]')) textarea.current?.focus();
  }, [open, editing, session.editable, ownsFocus]);
  useEffect(() => {
    if (focusRequest !== focusedRequest.current && !editing && !session.busy && !guard?.transitionPending) {
      focusedRequest.current = focusRequest;
      if (ownsFocus.current && !trigger.current?.closest('[hidden], [aria-hidden="true"], [inert]')) trigger.current?.focus();
    }
  }, [focusRequest, editing, session.busy, guard?.transitionPending, ownsFocus]);
  useEffect(() => {
    if (!focusScore.current || !scoreOpen || !score.editable || guard?.transitionPending) return;
    focusScore.current = false;
    if (ownsFocus.current && !root.current?.closest('[hidden], [aria-hidden="true"], [inert]')) scoreBody.current?.querySelector('input:checked')?.focus({ preventScroll: true });
  }, [scoreOpen, score.editable, guard?.transitionPending, ownsFocus]);
  const finish = () => { setIntent(null); if (ownsFocus.current) setFocusRequest(value => value + 1); };
  const cancel = () => { finish(); if (!anime.seriesReview?.trim()) setOpen(false); };
  const toggle = () => {
    if (open) { setOpen(false); if (!editingRecord) setIntent(null); }
    else { setOpen(true); if (!review.trim() && !session.record?.recovered) setIntent(resolution); }
  };
  return <section ref={root} className={`${styles.review} ${integrated ? styles.integrated : ''}`} aria-label={t('pages.ratings.review.aria')}>
    <div className={styles.bar}>
      {integrated && <h2 className={styles.heading}>{t('pages.ratings.panel.aria')}</h2>}
      <div className={styles.tools} role="group" aria-label={t('pages.ratings.review.toolsAria')}>
        <button type="button" className={styles.trigger} aria-expanded={scoreOpen} aria-controls={`${id}-score`} disabled={!score.ready || !score.available || score.resetting || score.closing} onClick={() => { focusScore.current = !scoreOpen; setScoreOpen(current => !current); }}>
          <ChevronDownIcon size={12} className={styles.chevron} />{t('pages.ratings.review.rateSeriesAs', { defaultValue: 'Valorar serie como' })}
        </button>
        <button type="button" ref={trigger} className={`${styles.trigger} ${styles.reviewTrigger}`} aria-expanded={open} aria-controls={id} disabled={!session.ready || !session.available || session.busy || session.resetting || session.closing} onClick={toggle}>
          <ChevronDownIcon size={12} className={styles.chevron} />{open || review.trim() ? t('pages.ratings.review.reviewTab') : t('pages.ratings.review.addReview')}{review.trim() && <span className={styles.dot} aria-label={t('pages.ratings.review.hasReviewAria')} />}
        </button>
      </div>
    </div>
    <div className={styles.editorSurface} hidden={!scoreOpen && !open}>
      <div id={`${id}-score`} ref={scoreBody} className={styles.body} hidden={!scoreOpen}>
        {scoreOpen && <SeriesScoreEditor anime={previewAnime} session={score} preview={Boolean(score.record && !score.record.recovered)} />}
      </div>
      <div id={id} className={styles.body} hidden={!open}>
        <div className={styles.reviewEditor}>
          <div className={styles.body}>
            {editing ? <textarea ref={textarea} aria-label={t('pages.ratings.review.textareaAria')} placeholder={t('pages.ratings.review.placeholder')} maxLength={1000} rows={3} readOnly={!session.editable} value={review} onChange={event => { if (session.editable) session.update({ review: event.target.value }); }} />
              : review.trim() && <div className={styles.readReview}>
                <p className={styles.text} data-drag-scroll-ignore>{review}</p>
                <Tooltip content={t('pages.ratings.review.editAria')}><button type="button" className={styles.edit} disabled={!session.editable} aria-label={t('pages.ratings.review.editAria')} onClick={() => setIntent(resolution)}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m16 3 5 5L8 21H3v-5L16 3ZM13 6l5 5" /></svg></button></Tooltip>
              </div>}
            {editing && <div className={styles.counter}>{review.length}/1000</div>}
          </div>
          <div className={styles.actions} hidden={!showActions} role="group" aria-label={t('pages.ratings.review.changesAria')}>
            <RatingDraftActions session={session} presentation="stacked" editing completionToken={intent} onSaved={finish} onCancelled={cancel} />
          </div>
        </div>
      </div>
    </div>
    <RatingDraftActions session={{ ...score, resume: () => { focusScore.current = true; score.resume(); } }} presentation="autosave" />
    {session.ready && <RatingDraftActions session={{ ...session, persistenceError: '', unavailable: '' }} presentation="feedback" onSaved={finish} onCancelled={cancel} />}
  </section>;
}
