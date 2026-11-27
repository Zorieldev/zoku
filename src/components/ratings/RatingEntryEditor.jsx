import { useEffect, useRef, useState } from 'react';
import { useEpisodeRating, useEpisodeComment } from '../../hooks/useEpisodeRating';
import EpisodeRatingEditor from './EpisodeRatingEditor';
import RatingDraftActions from './RatingDraftActions';
import RatingScore from './RatingScore';
import styles from './SeriesRatingPanel.module.css';
import { useFocusOwnership } from '../../hooks/useFocusOwnership';
export default function RatingEntryEditor({
  animeId,
  target,
  value,
  headerContent,
  integrated = false,
  active = true
}) {
  const rating = useEpisodeRating({
    animeId,
    episode: target,
    value,
    active
  });
  const comment = useEpisodeComment(animeId, target, value, active);
  const [commentEditing, setCommentEditing] = useState(false);
  const root = useRef(null),
    ownsFocus = useFocusOwnership(root),
    previousMode = useRef(rating.mode),
    previousComment = useRef(comment.resolution?.id || 0);
  const [reset, setReset] = useState(0);
  const focusOnEdit = useRef(false);
  const focusAfterEdit = useRef(false);
  useEffect(() => {
    if (!rating.editable || !focusOnEdit.current) return;
    focusOnEdit.current = false;
    if (ownsFocus.current && !root.current?.closest('[hidden]')) root.current.querySelector('[role="slider"]')?.focus();
  }, [rating.editable, rating.mode, ownsFocus]);
  const commentDirty = Boolean(comment.record && !comment.record.recovered);
  useEffect(() => {
    if (rating.record?.recovered) setReset(v => v + 1);
  }, [rating.record?.recovered]);
  useEffect(() => {
    if (rating.mode === previousMode.current) return;
    if (previousMode.current === 'manual' && rating.mode !== 'manual') {
      setReset(v => v + 1);
      focusAfterEdit.current = true;
    }
    previousMode.current = rating.mode;
  }, [rating.mode, ownsFocus]);
  useEffect(() => {
    if (rating.busy || !focusAfterEdit.current) return;
    focusAfterEdit.current = false;
    if (rating.mode === 'read' && ownsFocus.current && !root.current?.closest('[hidden]')) root.current.querySelector('[data-edit-rating-trigger]')?.focus();
  }, [rating.mode, rating.busy, ownsFocus]);
  useEffect(() => {
    const id = comment.resolution?.id || 0;
    if (id !== previousComment.current && !comment.record && !comment.busy) {
      previousComment.current = id;
      setCommentEditing(false);
    }
  }, [comment.resolution, comment.record, comment.busy]);
  useEffect(() => {
    if (commentDirty) setCommentEditing(true);
  }, [commentDirty]);
  const beginEdit = () => {
    focusOnEdit.current = true;
    rating.beginEdit();
  };
  const composed = {
    ...rating.value,
    ...comment.value
  };
  const feedback = {
    ...rating,
    save: rating.mode === 'automatic' ? rating.retryAutomatic : rating.save
  };
  return <div className={styles.entryEditor} ref={root}>
    <EpisodeRatingEditor
      integrated={integrated}
      episode={target}
      value={composed}
      confirmedValue={value}
      disabled={rating.mode === 'read' ? !rating.ready || rating.resetting || rating.closing : !rating.editable}
      ratingReadOnly={rating.mode === 'read'}
      commentReadOnly={!commentEditing}
      commentDisabled={!comment.editable}
      onBeginEdit={beginEdit}
      onEditComment={() => setCommentEditing(true)}
      resetToken={reset}
      commentResetToken={comment.resolution?.id || 0}
      showCommentDraft={commentDirty}
      showRadarAverage={false}
      onInteractionStart={rating.onInteractionStart}
      onInteractionEnd={rating.onInteractionEnd}
      onInlineEditing={rating.onInlineEditing}
      onDiscardRating={rating.discard}
      canDiscardRating={rating.mode === 'manual' && Boolean(rating.record && !rating.record.recovered)}
      commentActions={commentEditing && <RatingDraftActions session={comment} presentation="icons" editing
        onSaved={() => setCommentEditing(false)} onCancelled={() => setCommentEditing(false)} />}
      headerContent={<div className={styles.entryHeading}>
        {headerContent}
        <span className={styles.entryScore}>
          <RatingScore variant="summary" score={rating.value.score} preview={Boolean(rating.record && !rating.record.recovered)} />
        </span>
      </div>}
      headerActions={<RatingDraftActions session={rating} presentation="entry" editingMode={rating.mode} onEdit={beginEdit} />}
      onDraftChange={(_snapshot, patch) => {
        const text = {}, numeric = {};
        Object.entries(patch).forEach(([key, val]) => {
          if (['comment', 'sentiment'].includes(key)) text[key] = val;
          else numeric[key] = val;
        });
        if (Object.keys(numeric).length) rating.update(numeric);
        if (Object.keys(text).length && comment.editable) comment.update(text);
      }}
    />
    <RatingDraftActions session={feedback} presentation={rating.mode === 'automatic' ? 'autosave' : 'feedback'} />
    {comment.ready && <RatingDraftActions session={{ ...comment, persistenceError: '', unavailable: '' }} presentation="feedback" />}
  </div>;
}
