import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import i18n from '../../i18n';
import { CloseIcon } from '../icons';
import styles from './Modal.module.css';

const MODAL_DRAG_THRESHOLD = 8;

const isIgnoredDragTarget = (target) => {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      "input, textarea, select, button, a, [contenteditable='true'], [role='slider'], [data-drag-scroll-ignore], [data-no-drag]",
    ),
  );
};

const getScrollableTarget = (target, fallback) => {
  if (!(target instanceof Element) || !fallback) return fallback;

  let current = target;
  while (current && current !== fallback.parentElement) {
    if (current instanceof HTMLElement && current.scrollHeight > current.clientHeight) {
      const overflowY = window.getComputedStyle(current).overflowY;
      if (overflowY === 'auto' || overflowY === 'scroll') return current;
    }
    if (current === fallback) break;
    current = current.parentElement;
  }

  return fallback;
};

function Modal({
  isOpen,
  onClose,
  kicker,
  topDockRight = null,
  title,
  subtitle,
  truncateSubtitle = false,
  children,
  footer,
  size = 'md',
  hideClose = false,
  closeOnBackdrop = true,
  ariaDescribedBy,
  noPadding = false,
}) {
  const modalRef = useRef(null);
  const contentRef = useRef(null);
  const dragStateRef = useRef(null);
  const suppressClickRef = useRef(false);
  const suppressClickTimeoutRef = useRef(null);
  const titleId = useId();
  const subtitleId = useId();

  // Auto-detectar kicker si title contiene ' // ' y no se pasó kicker explícito
  const hasDivider = typeof title === 'string' && title.includes(' // ');
  const resolvedKicker = kicker || (hasDivider ? title.split(' // ')[1] : null);
  const resolvedTitle = hasDivider && !kicker ? title.split(' // ')[0] : title;

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (e.defaultPrevented) return;
        onClose();
        return;
      }

      if (e.key === 'Tab' && modalRef.current) {
        const focusableElementsString =
          'a[href], area[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), [tabindex="0"]';
        const focusableElements = modalRef.current.querySelectorAll(focusableElementsString);
        if (focusableElements.length === 0) return;

        const firstElement = focusableElements[0];
        const lastElement = focusableElements[focusableElements.length - 1];

        if (e.shiftKey) {
          if (
            document.activeElement === firstElement ||
            document.activeElement === modalRef.current
          ) {
            lastElement.focus();
            e.preventDefault();
          }
        } else {
          if (document.activeElement === lastElement) {
            firstElement.focus();
            e.preventDefault();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || !modalRef.current) return;
    const previousFocus = document.activeElement;
    const focusable = modalRef.current.querySelector(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]',
    );
    if (focusable) {
      focusable.focus();
    } else {
      modalRef.current.focus();
    }
    return () => {
      if (previousFocus && previousFocus !== document.body && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const contentEl = contentRef.current;
    if (!contentEl) return;

    const stopDrag = (event) => {
      const state = dragStateRef.current;
      if (!state || state.pointerId !== event.pointerId) return;
      if (state.didDrag) {
        state.scrollEl.releasePointerCapture?.(event.pointerId);
        state.scrollEl.classList.remove(styles.contentDragging);
        suppressClickRef.current = true;
        if (suppressClickTimeoutRef.current) {
          window.clearTimeout(suppressClickTimeoutRef.current);
        }
        suppressClickTimeoutRef.current = window.setTimeout(() => {
          suppressClickRef.current = false;
          suppressClickTimeoutRef.current = null;
        }, 150);
        event.preventDefault();
        event.stopPropagation();
      }
      dragStateRef.current = null;
    };

    const handlePointerDown = (event) => {
      if (event.button !== 0 || event.pointerType !== 'mouse') return;
      if (isIgnoredDragTarget(event.target)) return;

      dragStateRef.current = {
        pointerId: event.pointerId,
        startY: event.clientY,
        scrollEl: getScrollableTarget(event.target, contentEl),
        didDrag: false,
      };
      dragStateRef.current.startScrollTop = dragStateRef.current.scrollEl.scrollTop;
    };

    const handlePointerMove = (event) => {
      const state = dragStateRef.current;
      if (!state || state.pointerId !== event.pointerId) return;
      if ((event.buttons & 1) !== 1) {
        dragStateRef.current = null;
        return;
      }

      const deltaY = event.clientY - state.startY;
      if (!state.didDrag && Math.abs(deltaY) < MODAL_DRAG_THRESHOLD) return;

      if (!state.didDrag) {
        state.didDrag = true;
        state.scrollEl.setPointerCapture?.(event.pointerId);
        state.scrollEl.classList.add(styles.contentDragging);
      }

      state.scrollEl.scrollTop = state.startScrollTop - deltaY;
      event.preventDefault();
      event.stopPropagation();
    };

    const handleClick = (event) => {
      if (!suppressClickRef.current) return;
      suppressClickRef.current = false;
      event.preventDefault();
      event.stopPropagation();
    };

    const handleDragStart = (event) => {
      if (!dragStateRef.current?.didDrag) return;
      event.preventDefault();
      event.stopPropagation();
    };

    contentEl.addEventListener('pointerdown', handlePointerDown);
    contentEl.addEventListener('pointermove', handlePointerMove);
    contentEl.addEventListener('pointerup', stopDrag);
    contentEl.addEventListener('pointercancel', stopDrag);
    contentEl.addEventListener('click', handleClick, true);
    contentEl.addEventListener('dragstart', handleDragStart, true);

    return () => {
      contentEl.removeEventListener('pointerdown', handlePointerDown);
      contentEl.removeEventListener('pointermove', handlePointerMove);
      contentEl.removeEventListener('pointerup', stopDrag);
      contentEl.removeEventListener('pointercancel', stopDrag);
      contentEl.removeEventListener('click', handleClick, true);
      contentEl.removeEventListener('dragstart', handleDragStart, true);
      contentEl.classList.remove(styles.contentDragging);
      dragStateRef.current?.scrollEl?.classList?.remove(styles.contentDragging);
      if (suppressClickTimeoutRef.current) {
        window.clearTimeout(suppressClickTimeoutRef.current);
        suppressClickTimeoutRef.current = null;
      }
      suppressClickRef.current = false;
      dragStateRef.current = null;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleBackdropClick = (e) => {
    if (closeOnBackdrop && e.target === e.currentTarget) onClose();
  };

  const modalElement = (
    /* El backdrop es un area de cierre, no un elemento interactivo: hacerlo
       focusable empeoraria la navegacion por tab (el dialog interno ya maneja
       foco y Escape). Los handlers solo cierran cuando el click es en el
       backdrop mismo (e.target === e.currentTarget). */
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events -- backdrop de modal
    <div className={styles.overlay} data-drag-scroll-ignore onClick={handleBackdropClick}>
      <div
        className={`${styles.modal} ${styles[`size-${size}`]}`}
        tabIndex="-1"
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={resolvedTitle ? titleId : undefined}
        aria-describedby={ariaDescribedBy || (subtitle ? subtitleId : undefined)}
      >
        {(resolvedKicker || resolvedTitle || subtitle || !hideClose || topDockRight) && (
          <div className={styles.header}>
            <div className={styles.topDock}>
              {resolvedKicker ? (
                <span className={styles.kicker}>{resolvedKicker}</span>
              ) : resolvedTitle ? (
                <h2 id={titleId} className={styles.title}>{resolvedTitle}</h2>
              ) : (
                <div />
              )}
              {(topDockRight || !hideClose) && (
                <div className={styles.topDockActions}>
                  {topDockRight}
                  {!hideClose && (
                    <button
                      type="button"
                      className={styles.closeBtn}
                      onClick={onClose}
                      aria-label={i18n.t('pages.modals.confirm.closeAria')}
                    >
                      <CloseIcon size={14} />
                    </button>
                  )}
                </div>
              )}
            </div>
            {((resolvedKicker && resolvedTitle) || subtitle) && (
              <div className={styles.titleArea}>
                {resolvedKicker && resolvedTitle && <h2 id={titleId} className={styles.title}>{resolvedTitle}</h2>}
                {subtitle && (
                  <p
                    id={subtitleId}
                    className={`${styles.subtitle} ${truncateSubtitle ? styles.subtitleTruncated : ''}`}
                  >
                    {subtitle}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <div ref={contentRef} className={`${styles.content} ${noPadding ? styles.noPadding : ''}`}>
          {children}
        </div>

        {footer && <div className={styles.footer}>{footer}</div>}
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(modalElement, document.body);
  }

  return modalElement;
}

export default Modal;
