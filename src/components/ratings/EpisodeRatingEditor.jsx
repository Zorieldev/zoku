import Tooltip from "../ui/Tooltip";
import { useContext, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import RatingSelector from './RatingSelector';
import RatingBadge from './RatingBadge';
import RatingEditorOptions from './RatingEditorOptions';
import ScoreSlider from './ScoreSlider';
import { StoreContext } from '../../context/StoreContext';
import {
  DEFAULT_DIARY_CONFIG,
  DEFAULT_DIARY_CRITERIA,
  calculateCriteriaAverage,
  getRatingCategoryId,
  ratingMetadata,
  normalizeRatingScore,
  normalizeSentiment,
} from '../../utils/ratings';
import styles from './EpisodeRatingEditor.module.css';

function getDraft(value) {
  return {
    ...ratingMetadata(value || {}, true),
    score: value?.score ?? null,
    sentiment: normalizeSentiment(value?.sentiment),
    comment: value?.comment || '',
    criteria: value?.criteria || {},
  };
}

function canonicalFingerprint(value) { return JSON.stringify(value); }

function resolveEpisodeCriteria(templateCriteria, savedCriteria = {}, order) {
  const templates = Array.isArray(templateCriteria) ? templateCriteria : DEFAULT_DIARY_CRITERIA;
  const ids = Array.isArray(order) ? [...order] : templates.map((entry) => entry.id);
  Object.keys(savedCriteria || {}).forEach((id) => { if (!ids.includes(id)) ids.push(id); });
  return ids.map((id) => ({ id, name: savedCriteria?.[id]?.name || templates.find((entry) => entry.id === id)?.name || id }));
}

function RadarChart({ criteria, scores, avg, showAverage = true, integrated = false }) {
  const { t } = useTranslation();
  const count = criteria.length;
  if (count < 3) return null;
  const hasScores = criteria.some((criterion) => scores[criterion.id] != null);
  const complete = criteria.every((criterion) => scores[criterion.id] != null);

  const cx = 100;
  const cy = 100;
  const r = 68;
  const rings = [0.25, 0.5, 0.75, 1.0];

  const angleFor = (i) => (Math.PI * 2 * i) / count - Math.PI / 2;

  const pointOnRing = (ringRadius, angle) => ({
    x: cx + ringRadius * Math.cos(angle),
    y: cy + ringRadius * Math.sin(angle),
  });

  const dataPoints = criteria.map((c, i) => {
    const score = scores[c.id];
    const val = score != null ? score / 10 : 0;
    const angle = angleFor(i);
    return pointOnRing(val * r, angle);
  });

  const dataPath =
    dataPoints
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ') + ' Z';

  return (
    <div className={styles.radarContainer} data-rating={getRatingCategoryId(avg)}>
      {!integrated && <span className={styles.radarTitle}>{t('pages.ratings.episodeEditor.radarTitle')}</span>}
      <Tooltip
        className={styles.radarTooltip}
        content={criteria.map((criterion) => (
          <div key={criterion.id}>
            {criterion.name}: {scores[criterion.id] != null ? scores[criterion.id].toFixed(1) : t('pages.ratings.notRated')}
          </div>
        ))}
      >
        <svg viewBox="-12 -12 224 224" className={styles.radarSvg} role="img" tabIndex={0} aria-label={t('pages.ratings.episodeEditor.radarAria')}>
          {rings.map((ring) => (
            <polygon
              key={ring}
              points={criteria
                .map((_, i) => {
                  const p = pointOnRing(ring * r, angleFor(i));
                  return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
                })
                .join(' ')}
              className={styles.radarRing}
            />
          ))}

          {criteria.map((criterion, i) => {
            const p = pointOnRing(r, angleFor(i));
            return (
              <line
                key={criterion.id}
                x1={cx}
                y1={cy}
                x2={p.x}
                y2={p.y}
                className={styles.radarAxis}
              />
            );
          })}

          {(!integrated || complete) && <path d={dataPath} className={styles.radarData} />}

          {dataPoints.map((p, i) => (!integrated || scores[criteria[i].id] != null) && (
            <circle data-rating={getRatingCategoryId(scores[criteria[i].id])} key={criteria[i].id} cx={p.x} cy={p.y} r="3" className={styles.radarDot} />
          ))}

          {criteria.map((c, i) => {
            const angle = angleFor(i);
            const sin = Math.sin(angle);
            const labelR = r + 16;
            const p = pointOnRing(labelR, angle);
            const anchor = 'middle';
            const baseline = sin < -0.5 ? 'auto' : sin > 0.5 ? 'hanging' : 'central';
            return (
              <text
                key={c.id}
                x={p.x}
                y={p.y}
                className={styles.radarLabel}
                textAnchor={anchor}
                dominantBaseline={baseline}
                aria-hidden="true"
              >
                {i + 1}
              </text>
            );
          })}
        </svg>
      </Tooltip>
      {integrated && !hasScores && <span className={styles.radarEmpty}>{t('pages.ratings.episodeEditor.noScores')}</span>}

      <ul className={styles.radarSrOnly}>
        {criteria.map((c, index) => (
          <li key={c.id}>
            {index + 1}. {c.name}: {scores[c.id] != null ? scores[c.id].toFixed(1) : t('pages.ratings.notRated')}
          </li>
        ))}
        <li>{t('pages.ratings.episodeEditor.avgSr', { value: avg != null ? avg.toFixed(1) : '—' })}</li>
      </ul>

      {showAverage && <div className={styles.radarAvg}>
        <span className={styles.radarAvgNum}>
          {avg != null ? avg.toFixed(1) : '—'}
        </span>
        <span className={styles.radarAvgLabel}>{t('pages.ratings.episodeEditor.avgLabel')}</span>
      </div>}
    </div>
  );
}

function OverflowMenu({
  onRename,
  onMoveUp,
  onMoveDown,
  onDelete,
  isFirst,
  isLast,
  criterionName,
  disabled = false,
}) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef(null);
  const triggerRef = useRef(null);
  useEffect(() => { if (disabled) setIsOpen(false); }, [disabled]);

  useEffect(() => {
    if (!isOpen) return undefined;
    menuRef.current?.querySelector('[role="menuitem"]:not(:disabled)')?.focus();
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  return (
    <div className={styles.overflowWrap} ref={menuRef}>
      <button
        type="button"
        className={styles.overflowBtn}
        ref={triggerRef}
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={t('pages.ratings.episodeEditor.criterionActionsAria', { name: criterionName })}
        aria-expanded={isOpen && !disabled}
        aria-haspopup="true"
        disabled={disabled}
      >
        ⋯
      </button>
      {isOpen && !disabled && (
        <div className={styles.overflowMenu} role="menu" tabIndex={-1} onKeyDown={(event) => {
          if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
          event.preventDefault();
          const items = [...event.currentTarget.querySelectorAll('[role="menuitem"]:not(:disabled)')];
          const index = items.indexOf(document.activeElement);
          items[event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
        }}>
          <button
            type="button"
            className={styles.overflowItem}
            role="menuitem"
            onClick={() => {
              onRename();
              setIsOpen(false);
            }}
          >
            {t('pages.ratings.episodeEditor.rename')}
          </button>
          <button
            type="button"
            className={styles.overflowItem}
            role="menuitem"
            disabled={isFirst}
            onClick={() => {
              onMoveUp();
              setIsOpen(false);
            }}
          >
            {t('pages.ratings.episodeEditor.moveUp')}
          </button>
          <button
            type="button"
            className={styles.overflowItem}
            role="menuitem"
            disabled={isLast}
            onClick={() => {
              onMoveDown();
              setIsOpen(false);
            }}
          >
            {t('pages.ratings.episodeEditor.moveDown')}
          </button>
          <div className={styles.overflowDivider} />
          <button
            type="button"
            className={`${styles.overflowItem} ${styles.overflowItemDanger}`}
            role="menuitem"
            onClick={() => {
              onDelete();
              setIsOpen(false);
            }}
          >
            {t('pages.ratings.episodeEditor.delete')}
          </button>
        </div>
      )}
    </div>
  );
}

function EpisodeRatingEditor({
  episode, value, onDraftChange, isClosing, headerContent, headerActions,
  disabled = false, ratingReadOnly = false, commentReadOnly = false, commentDisabled = false,
  onBeginEdit, onEditComment, resetToken = 0, commentResetToken = resetToken, showCommentDraft = false,
  onInteractionStart, onInteractionEnd, onInlineEditing, onDiscardRating, canDiscardRating, commentActions,
  defaultCriteria = DEFAULT_DIARY_CRITERIA,
  showRadarAverage = true, showComment = true, compact = false, confirmedValue = value, integrated = false, presentation = 'full',
}) {
  const { t } = useTranslation();
  const quick = presentation === 'quick';
  const store = useContext(StoreContext);
  const editorId = useId();
  const diaryConfig = store?.data?.settings?.diaryConfig || DEFAULT_DIARY_CONFIG;
  const criteriaList = Array.isArray(diaryConfig.criteria) ? diaryConfig.criteria : defaultCriteria;
  const [draft, setDraft] = useState(() => getDraft(value));
  const draftRef = useRef(draft);
  const canEdit = !disabled && !ratingReadOnly;
  const canEditComment = !disabled && !commentReadOnly && !commentDisabled;
  const editorMode = draft.evaluationMode || diaryConfig.mode || 'criteria';
  const [episodeCriteria, setEpisodeCriteria] = useState(() => resolveEpisodeCriteria(criteriaList, value?.criteria, value?.criteriaOrder));
  const [isAddingCriterion, setIsAddingCriterion] = useState(false);
  const [newCriterionName, setNewCriterionName] = useState('');
  const pendingCriterionId = useRef(null);
  const [editingCriterionId, setEditingCriterionId] = useState(null);
  const [renameValue, setRenameValue] = useState('');
  const originalName = useRef(null);
  const renameInput = useRef(null);
  useEffect(() => { if (editingCriterionId) renameInput.current?.focus(); }, [editingCriterionId]);
  const inlineCallback=useRef(onInlineEditing),wasInline=useRef(false);inlineCallback.current=onInlineEditing;
  useEffect(()=>{const open=isAddingCriterion||editingCriterionId!==null;if(open!==wasInline.current){wasInline.current=open;inlineCallback.current?.(open)}},[isAddingCriterion,editingCriterionId]);
  const [commentOpen, setCommentOpen] = useState(false);
  const editorRef = useRef(null), commentRef = useRef(null);
  const activeEpisode = useRef(episode);
  const commentTrigger = useRef(null);
  useEffect(() => {
    const next = getDraft(value);
    if (canonicalFingerprint(next) === canonicalFingerprint(draftRef.current)) return;
    draftRef.current = next; setDraft(next);
    setEpisodeCriteria(resolveEpisodeCriteria(criteriaList, next.criteria, next.criteriaOrder));
  }, [value, criteriaList]);
  useEffect(() => {
    setIsAddingCriterion(false); setNewCriterionName(''); pendingCriterionId.current = null; setEditingCriterionId(null); setRenameValue('');
  }, [resetToken, episode]);
  useEffect(()=>{if(!draftRef.current.comment||activeEpisode.current!==episode)setCommentOpen(false);activeEpisode.current=episode},[commentResetToken,episode]);
  useEffect(() => { if (showCommentDraft) setCommentOpen(true); }, [showCommentDraft]);
  useEffect(() => {
    const textarea = commentRef.current;
    if (!textarea) return;
    const resize = () => { textarea.style.height = 'auto'; textarea.style.height = `${Math.min(textarea.scrollHeight, 120)}px`; textarea.style.overflowY = textarea.scrollHeight > 120 ? 'auto' : 'hidden'; };
    resize();
    if (canEditComment && document.activeElement === commentTrigger.current) textarea.focus();
    if (typeof ResizeObserver === 'undefined') { window.addEventListener('resize', resize); return () => window.removeEventListener('resize', resize); }
    let width;
    const observer = new ResizeObserver((entries) => { if (entries[0]?.contentRect.width !== width) { width = entries[0]?.contentRect.width; resize(); } });
    observer.observe(textarea.parentElement);
    return () => observer.disconnect();
  }, [draft.comment, commentOpen, canEditComment]);
  const updateDraft = (changes, permitted = canEdit) => {
    if (disabled || !permitted) return;
    const next = { ...draftRef.current, ...changes };
    draftRef.current = next; setDraft(next); onDraftChange?.(next, changes);
  };
  const applyCriteria = (list, source = draftRef.current.criteria) => {
    const materialize = (entries, values) => Object.fromEntries(entries.map((entry) => [entry.id, { score: null, notes: [], ...values?.[entry.id], name: entry.name }]));
    const criteria = materialize(list, source);
    const baseline = getDraft(confirmedValue);
    const baselineList = resolveEpisodeCriteria(criteriaList, baseline.criteria, baseline.criteriaOrder);
    const restored = (baseline.evaluationMode || diaryConfig.mode || 'criteria') === 'criteria' &&
      JSON.stringify(criteria) === JSON.stringify(materialize(baselineList, baseline.criteria));
    setEpisodeCriteria(list);
    updateDraft(restored ? { criteria: baseline.criteria, criteriaOrder: baseline.criteriaOrder, evaluationMode: baseline.evaluationMode, score: baseline.score }
      : { criteria, criteriaOrder: list.map((entry) => entry.id), evaluationMode: 'criteria', score: calculateCriteriaAverage(criteria) });
  };
  const handleCriterionChange = (id, changes) => {
    if (!canEdit) return;
    applyCriteria(episodeCriteria, { ...draftRef.current.criteria, [id]: { ...draftRef.current.criteria?.[id], ...changes } });
  };
  const handleRemoveCriterion = (id) => { if (canEdit) applyCriteria(episodeCriteria.filter((entry) => entry.id !== id)); };
  const moveCriterion = (index, delta) => {
    if (!canEdit) return;
    const next = [...episodeCriteria]; const other = index + delta;
    if (other < 0 || other >= next.length) return;
    [next[index], next[other]] = [next[other], next[index]]; applyCriteria(next);
  };
  const handleMoveCriterionUp = (index) => moveCriterion(index, -1);
  const handleMoveCriterionDown = (index) => moveCriterion(index, 1);
  const changeNewCriterion = (name) => {
    setNewCriterionName(name);
    if (!canEdit) return;
    pendingCriterionId.current ??= `criterion_${globalThis.crypto?.randomUUID?.() || `${Date.now()}_${Math.random().toString(36).slice(2)}`}`;
    const list = episodeCriteria.filter((entry) => entry.id !== pendingCriterionId.current);
    if (name.trim()) applyCriteria([...list, { id: pendingCriterionId.current, name: name.trim() }]);
    else if (episodeCriteria.some((entry) => entry.id === pendingCriterionId.current)) applyCriteria(list);
  };
  const cancelAddCriterion = () => {
    if (pendingCriterionId.current && episodeCriteria.some((entry) => entry.id === pendingCriterionId.current)) applyCriteria(episodeCriteria.filter((entry) => entry.id !== pendingCriterionId.current));
    pendingCriterionId.current = null; setIsAddingCriterion(false); setNewCriterionName('');
  };
  const handleConfirmAddCriterion = () => {
    if (!canEdit || !newCriterionName.trim()) return;
    pendingCriterionId.current = null; setIsAddingCriterion(false); setNewCriterionName('');
  };
  const handleStartRename = (entry) => { if (canEdit) { originalName.current = entry.name; setEditingCriterionId(entry.id); setRenameValue(entry.name); } };
  const handleConfirmRename = (id) => {
    if (!canEdit || !renameValue.trim()) return;
    applyCriteria(episodeCriteria.map((entry) => entry.id === id ? { ...entry, name: renameValue.trim() } : entry));
    setEditingCriterionId(null); setRenameValue('');
  };
  const handleCancelRename = () => {
    if (canEdit && originalName.current !== null) applyCriteria(episodeCriteria.map((entry) => entry.id === editingCriterionId ? { ...entry, name: originalName.current } : entry));
    setEditingCriterionId(null); setRenameValue(''); originalName.current = null;
  };
  const handleModeToggle = (next) => {
    if (disabled || next === editorMode) return;
    onBeginEdit?.();
    if (next === 'simple') {
      const score = Object.hasOwn(draftRef.current, 'directScore') ? draftRef.current.directScore : draftRef.current.score;
      updateDraft({ evaluationMode: next, directScore: score, score }, true);
    } else {
      const criteria = Object.fromEntries(episodeCriteria.map((entry) => [entry.id, { score: null, notes: [], ...draftRef.current.criteria?.[entry.id], name: entry.name }]));
      updateDraft({ evaluationMode: next, criteria, criteriaOrder: episodeCriteria.map((entry) => entry.id), score: calculateCriteriaAverage(criteria) }, true);
    }
  };

  const criteriaScores = {};
  episodeCriteria.forEach((c) => {
    criteriaScores[c.id] = normalizeRatingScore(draft.criteria?.[c.id]?.score);
  });
  const avgScore = calculateCriteriaAverage(draft.criteria || {});
  const pendingAxis = episodeCriteria.findIndex((entry) => entry.id === pendingCriterionId.current) + 1;

  return (
    <div
      ref={editorRef}
      id={`episode-rating-editor-${episode}-${editorId}`}
      data-rating-mode={editorMode}
      className={`${styles.editor} ${integrated ? styles.integratedEditor : ''} ${compact ? styles.compactEditor : ''} ${quick ? styles.quickEditor : ''} ${isClosing ? styles.editorClosing : ''}`}
      aria-label={t('pages.ratings.episodeEditor.rateEpisodeAria', { ep: episode })}
    >
      {!quick && <div className={styles.editorHeader}>
        <div className={styles.headerContent}>{headerContent ?? <h4 className={styles.editorTitle}>{t('pages.ratings.episodeEditor.title')}</h4>}</div>
        <div className={styles.headerRight}>
          {headerActions}
          <RatingEditorOptions mode={editorMode} onModeChange={handleModeToggle} disabled={disabled} onDiscard={onDiscardRating} canDiscard={canDiscardRating} />
        </div>
      </div>}

      {editorMode === 'criteria' ? (
        <div
          className={`${styles.criteriaLayout} ${
            episodeCriteria.length < 3 ? styles.criteriaLayoutSingle : ''
          }`}
        >
          <div className={styles.criteriaCol}>
            <div className={styles.criteriaList} role="group" aria-label={t('pages.ratings.episodeEditor.criteriaListAria')}>
              {episodeCriteria.filter((entry) => quick || !isAddingCriterion || entry.id !== pendingCriterionId.current).map((criterion, index) => {
                const criterionData = draft.criteria?.[criterion.id] || { score: null };
                const scoreValue = normalizeRatingScore(criterionData.score);
                const categoryId = `${editorId}-category-${index}`;

                return (
                  <div key={criterion.id} className={styles.criterionRow}>
                    <div className={styles.sliderRow}>
                      <div className={styles.criterionLabel}>
                      {!compact && episodeCriteria.length >= 3 && <span className={styles.criterionAxis} aria-hidden="true">{index + 1}</span>}
                      {!quick && editingCriterionId === criterion.id ? (
                        <form
                          className={styles.renameForm}
                          onSubmit={(e) => {
                            e.preventDefault();
                            handleConfirmRename(criterion.id);
                          }}
                        >
                          <input
                            ref={renameInput}
                            type="text"
                            className={styles.renameInput}
                            disabled={!canEdit}
                            value={renameValue}
                            onChange={(e) => {
                              if (canEdit) { setRenameValue(e.target.value); applyCriteria(episodeCriteria.map((entry) => entry.id === criterion.id ? { ...entry, name: e.target.value } : entry)); }
                            }}
                            aria-label={t('pages.ratings.episodeEditor.editCriterionNameAria', { name: criterion.name })}
                          />
                          <Tooltip content={t('pages.ratings.episodeEditor.saveName')}>
                            <button
                              type="submit"
                              className={styles.renameConfirmBtn}
                              aria-label={t('pages.ratings.episodeEditor.saveName')}
                              disabled={!canEdit || !renameValue.trim()}
                            >
                              ✓
                            </button>
                          </Tooltip>
                          <Tooltip content={t('pages.ratings.episodeEditor.cancel')}>
                            <button
                              type="button"
                              className={styles.renameCancelBtn}
                              onClick={handleCancelRename}
                              aria-label={t('pages.ratings.episodeEditor.cancel')}
                              disabled={!canEdit}
                            >
                              ✕
                            </button>
                          </Tooltip>
                        </form>
                      ) : (
                        <Tooltip content={criterion.name} onlyWhenTruncated className={styles.critTooltip}>
                          <span className={styles.critName}>{criterion.name}</span>
                        </Tooltip>
                      )}
                      </div>

                      <ScoreSlider
                        value={scoreValue}
                        onChange={(val) =>
                          handleCriterionChange(criterion.id, { score: val }, criterion)
                        }
                        label={criterion.name}
                        descriptionId={scoreValue === null ? undefined : categoryId}
                        className={styles.customSlider}
                        onInteractionStart={onInteractionStart} onInteractionEnd={onInteractionEnd}
                        readOnly={ratingReadOnly}
                        disabled={disabled}
                      />

                      <span className={styles.criterionValue} aria-hidden="true">
                        <span data-rating={getRatingCategoryId(scoreValue)} className={styles.scoreNum}>{scoreValue != null ? scoreValue.toFixed(1) : '—'}</span>
                        <span className={styles.categorySlot}><RatingBadge score={scoreValue} id={categoryId} /></span>
                      </span>

                      {!quick && (!ratingReadOnly ? (
                        <OverflowMenu
                          disabled={disabled}
                          criterionName={criterion.name}
                          isFirst={index === 0}
                          isLast={index === episodeCriteria.length - 1}
                          onRename={() => handleStartRename(criterion)}
                          onMoveUp={() => handleMoveCriterionUp(index)}
                          onMoveDown={() => handleMoveCriterionDown(index)}
                          onDelete={() => handleRemoveCriterion(criterion.id)}
                        />
                      ) : (
                        <div className={styles.overflowWrap} aria-hidden="true" />
                      ))}
                    </div>

                  </div>
                );
              })}
            </div>

            {!quick && !ratingReadOnly && <div className={styles.criteriaFooter}>
              <div className={styles.addCriterionSection}>
                {isAddingCriterion ? (
                  <form
                    className={styles.addCriterionForm}
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleConfirmAddCriterion();
                    }}
                  >
                    {!compact && pendingAxis > 0 && episodeCriteria.length >= 3 && <span className={styles.criterionAxis} aria-hidden="true">{pendingAxis}</span>}
                    <input
                      type="text"
                      className={styles.addCriterionInput}
                      placeholder={t('pages.ratings.episodeEditor.newCriterionPlaceholder')}
                      aria-label={t('pages.ratings.episodeEditor.newCriterionAria')}
                      value={newCriterionName}
                      onChange={(e) => {
                        if (canEdit) changeNewCriterion(e.target.value);
                      }}
                      disabled={!canEdit}
                    />
                    <button
                      type="submit"
                      className={styles.addCriterionConfirmBtn}
                      disabled={!canEdit || !newCriterionName.trim()}
                    >
                      {t('pages.ratings.episodeEditor.addBtn')}
                    </button>
                    <button
                      type="button"
                      className={styles.addCriterionCancelBtn}
                      disabled={!canEdit}
                      onClick={() => {
                        if (!canEdit) return;
                        cancelAddCriterion();
                      }}
                    >
                      {t('pages.ratings.episodeEditor.cancel')}
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    className={styles.addCriterionBtn}
                    onClick={() => {
                      if (canEdit) setIsAddingCriterion(true);
                    }}
                    disabled={!canEdit}
                  >
                    {t('pages.ratings.episodeEditor.addCriterionBtn')}
                  </button>
                )}
              </div>

            </div>}
          </div>

          {!quick && !compact && episodeCriteria.length >= 3 && (
            <RadarChart
              criteria={episodeCriteria}
              scores={criteriaScores}
              avg={avgScore}
              showAverage={showRadarAverage}
              integrated={integrated}
            />
          )}
        </div>
      ) : (
        <div className={styles.simpleSection}>
          <RatingSelector
            value={draft.score}
            onChange={(score) => updateDraft({ score, directScore: score, evaluationMode: 'simple' })}
            label={t('pages.ratings.episodeEditor.generalScoreLabel')}
            onInteractionStart={onInteractionStart} onInteractionEnd={onInteractionEnd}
            readOnly={ratingReadOnly}
            disabled={disabled}
          />
        </div>
      )}

      {!quick && showComment && <div className={styles.commentDisclosure}>
        <div className={styles.commentBar}>
          <button ref={commentTrigger} type="button" className={styles.commentTrigger} aria-expanded={commentOpen} onClick={() => {
            const next = !commentOpen; setCommentOpen(next);
            if (next && !draft.comment) onEditComment?.();
          }}>
            <span aria-hidden="true">{commentOpen ? '⌄' : '›'}</span>
            {draft.comment ? t('pages.ratings.episodeEditor.commentTab') : t('pages.ratings.episodeEditor.addComment')}
            {draft.comment.trim() && <span className={styles.commentDot} aria-label={t('pages.ratings.episodeEditor.hasCommentAria')} />}
          </button>
          {commentOpen && draft.comment && commentReadOnly && <button type="button" className={styles.commentEdit} disabled={disabled || commentDisabled} onClick={() => { commentTrigger.current?.focus(); onEditComment?.(); }} aria-label={t('pages.ratings.episodeEditor.editCommentAria')}>✎</button>}
          {commentOpen && !commentReadOnly && commentActions}
          {commentOpen && !commentReadOnly && <span className={styles.counter}>{draft.comment.length}/1500</span>}
        </div>
        {commentOpen && (!commentReadOnly ? <textarea ref={commentRef} readOnly={disabled || commentDisabled} className={styles.commentInput} value={draft.comment} maxLength={1500} rows={2} aria-label={t('pages.ratings.episodeEditor.commentAria')} placeholder={t('pages.ratings.episodeEditor.commentPlaceholder')} onChange={(event) => updateDraft({ comment: event.target.value }, canEditComment)} />
          : <p className={styles.commentText} data-drag-scroll-ignore>{draft.comment}</p>)}
      </div>}

    </div>
  );
}

export default EpisodeRatingEditor;
