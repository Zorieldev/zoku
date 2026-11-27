import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import PropTypes from 'prop-types';
import { CloseIcon, MoreHorizontalIcon, SettingsIcon, BellOffIcon } from '../icons';
import { resolveToastDurationToken } from './toastDuration';
import styles from './HudToastCard.module.css';

function DefaultImageIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <polyline points="21 15 16 10 5 21" />
    </svg>
  );
}

export function HudToastCard({
  type = 'notification',
  tone = 'success',
  kicker,
  title,
  status,
  subtitle,
  poster,
  duration = 3500,
  action,
  actionDisabled = false,
  paused = false,
  progressRevision = 1,
  onAction,
  onClose,
  onMuteSeries,
  onNavigateSettings,
  onCountdownEnd,
  onMouseEnter,
  onMouseLeave,
  onFocus,
  onBlur,
  onMenuOpenChange,
  className = '',
}) {
  const { t } = useTranslation();
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const optionsBtnRef = useRef(null);

  useEffect(() => {
    onMenuOpenChange?.(isMenuOpen);
  }, [isMenuOpen, onMenuOpenChange]);

  const handleMouseEnter = (e) => {
    setIsHovered(true);
    onMouseEnter?.(e);
  };

  const handleMouseLeave = (e) => {
    setIsHovered(false);
    onMouseLeave?.(e);
  };

  const handleFocus = (e) => {
    setIsFocused(true);
    onFocus?.(e);
  };

  const handleBlur = (e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) {
      setIsFocused(false);
    }
    onBlur?.(e);
  };

  useEffect(() => {
    if (!isMenuOpen) return;
    const handlePointerDownOutside = (event) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(event.target) &&
        optionsBtnRef.current &&
        !optionsBtnRef.current.contains(event.target)
      ) {
        setIsMenuOpen(false);
      }
    };
    const handleGlobalKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsMenuOpen(false);
        optionsBtnRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', handlePointerDownOutside);
    document.addEventListener('keydown', handleGlobalKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDownOutside);
      document.removeEventListener('keydown', handleGlobalKeyDown);
    };
  }, [isMenuOpen]);

  const isRating = type === 'rating';
  const normalizedTone = isRating ? 'rating' : (['info', 'success', 'warn', 'error'].includes(tone) ? tone : 'success');
  const isError = normalizedTone === 'error';
  const cardTypeClass = isRating ? styles.cardRating : styles.cardNotification;
  const isPaused = isHovered || isFocused || isMenuOpen || paused;
  const durationToken = resolveToastDurationToken(duration, 3500);
  const resolvedKicker = isRating
    ? t('pages.hudToast.pendingRatingKicker')
    : (kicker || t('pages.hudToast.savedProgressKicker'));

  return (
    <aside
      className={`${styles.card} ${cardTypeClass} ${isPaused ? styles.isPaused : ''} ${className}`.trim()}
      data-tone={normalizedTone}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onFocus={handleFocus}
      onBlur={handleBlur}
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
    >
      {isRating && typeof onAction === 'function' && (
        <button
          type="button"
          className={styles.cardActionArea}
          onClick={onAction}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onAction(e);
            }
          }}
          aria-label={t('pages.hudToast.rateEpisodeAria', { title })}
        />
      )}

      <div className={styles.inner}>
        <div className={styles.posterWrapper}>
          {poster ? (
            <img src={poster} className={styles.poster} alt={t('pages.hudToast.posterAlt', { title })} />
          ) : (
            <div className={styles.thumbnailFallback} aria-hidden="true">
              <DefaultImageIcon />
            </div>
          )}
        </div>

        <div className={styles.info}>
          <div className={styles.topRow}>
            <span className={`${styles.kickerBadge} ${isRating ? styles.kickerPurple : styles.kickerGreen}`}>
              <span
                className={`${styles.kickerDot} ${isRating ? styles.kickerDotPurple : styles.kickerDotGreen}`}
                aria-hidden="true"
              />
              {resolvedKicker}
            </span>

            {(isRating || typeof onClose === 'function') && (
              <div className={styles.topControls}>
                {isRating && (
                  <button
                    ref={optionsBtnRef}
                    type="button"
                    className={`${styles.controlBtn} ${styles.btnOptions} ${isMenuOpen ? styles.btnOptionsActive : ''}`.trim()}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsMenuOpen((prev) => !prev);
                    }}
                    aria-label={t('pages.hudToast.optionsAria')}
                    aria-haspopup="menu"
                    aria-expanded={isMenuOpen}
                  >
                    <MoreHorizontalIcon />
                  </button>
                )}

                {typeof onClose === 'function' && (
                  <button
                    type="button"
                    className={`${styles.controlBtn} ${styles.btnClose}`}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onClose();
                    }}
                    aria-label={t('pages.hudToast.closeAria')}
                  >
                    <CloseIcon />
                  </button>
                )}
              </div>
            )}
          </div>

          <h4 className={styles.title}>
            {title}
          </h4>

          <div className={styles.bottomRow}>
            {isRating ? (
              <span className={styles.statusTextRating}>
                {status || subtitle || t('pages.hudToast.rateEpisodeFallback')}
              </span>
            ) : (
              <span className={styles.statusText}>
                {status || subtitle || t('pages.hudToast.watchedFallback')}
              </span>
            )}
          </div>
        </div>
      </div>

      {!isRating && action?.label && typeof action?.onClick === 'function' && (
        <div className={styles.splitSide}>
          <button
            type="button"
            className={styles.actionPillBtn}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              action.onClick(e);
            }}
            disabled={actionDisabled}
          >
            {action.label}
          </button>
        </div>
      )}

      {isRating && isMenuOpen && (
        <div
          ref={menuRef}
          className={styles.menuOptionsPopover}
          role="menu"
          aria-label={t('pages.hudToast.optionsAria')}
          tabIndex={-1}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              setIsMenuOpen(false);
            }
          }}
        >
          {typeof onNavigateSettings === 'function' && (
            <button
              type="button"
              className={styles.menuOption}
              onClick={(e) => {
                e.stopPropagation();
                setIsMenuOpen(false);
                onNavigateSettings();
              }}
              role="menuitem"
            >
              <SettingsIcon />
              {t('pages.hudToast.menuSettings')}
            </button>
          )}
          {typeof onMuteSeries === 'function' && (
            <button
              type="button"
              className={`${styles.menuOption} ${styles.menuOptionMute}`}
              onClick={(e) => {
                e.stopPropagation();
                setIsMenuOpen(false);
                onMuteSeries();
              }}
              role="menuitem"
            >
              <BellOffIcon />
              {t('pages.hudToast.menuMuteSeries')}
            </button>
          )}
        </div>
      )}

      <div
        className={`${styles.progressContainer} ${
          isRating ? styles.progressBgRating : styles.progressBgNotification
        }`}
      >
        <div
          key={progressRevision}
          data-testid="progress-bar"
          data-duration={durationToken}
          className={`${styles.progressBar} ${
            isRating ? styles.progressBarRating : styles.progressBarNotification
          }`}
          onAnimationEnd={onCountdownEnd}
        />
      </div>
    </aside>
  );
}

HudToastCard.propTypes = {
  type: PropTypes.oneOf(['notification', 'rating']),
  tone: PropTypes.oneOf(['info', 'success', 'warn', 'error']),
  kicker: PropTypes.string,
  title: PropTypes.string.isRequired,
  status: PropTypes.string,
  subtitle: PropTypes.string,
  poster: PropTypes.string,
  duration: PropTypes.number,
  action: PropTypes.shape({
    label: PropTypes.string.isRequired,
    onClick: PropTypes.func.isRequired,
  }),
  actionDisabled: PropTypes.bool,
  paused: PropTypes.bool,
  progressRevision: PropTypes.number,
  onAction: PropTypes.func,
  onClose: PropTypes.func,
  onMuteSeries: PropTypes.func,
  onNavigateSettings: PropTypes.func,
  onCountdownEnd: PropTypes.func,
  onMouseEnter: PropTypes.func,
  onMouseLeave: PropTypes.func,
  onFocus: PropTypes.func,
  onBlur: PropTypes.func,
  onMenuOpenChange: PropTypes.func,
  className: PropTypes.string,
};

export default HudToastCard;
