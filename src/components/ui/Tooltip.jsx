import { Fragment, cloneElement, isValidElement, useState, useRef, useId, useCallback, useEffect, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import PropTypes from "prop-types";
import styles from "./Tooltip.module.css";

const tooltipDismissers = new Set();
let globalListenersInstalled = false;
let keyboardFocusIntent = false;

function installGlobalTooltipListeners() {
  if (globalListenersInstalled || typeof document === "undefined") return;
  globalListenersInstalled = true;
  const dismiss = () => {
    keyboardFocusIntent = false;
    tooltipDismissers.forEach((dismissTooltip) => dismissTooltip());
  };
  const onKeyDown = (event) => {
    if (["Tab", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
      keyboardFocusIntent = true;
    }
    if (event.key === "Escape") dismiss();
  };
  const onKeyUp = (event) => {
    if (["Tab", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
      keyboardFocusIntent = false;
    }
  };
  const onPointerDown = () => {
    keyboardFocusIntent = false;
    dismiss();
  };
  const onClick = () => dismiss();
  const onVisibilityChange = () => {
    if (document.hidden) dismiss();
  };
  document.addEventListener("keydown", onKeyDown, true);
  document.addEventListener("keyup", onKeyUp, true);
  document.addEventListener("pointerdown", onPointerDown, true);
  document.addEventListener("click", onClick, true);
  document.addEventListener("visibilitychange", onVisibilityChange);
  window.addEventListener("blur", dismiss);
  window.addEventListener("pagehide", dismiss);
  installGlobalTooltipListeners.cleanup = () => {
    document.removeEventListener("keydown", onKeyDown, true);
    document.removeEventListener("keyup", onKeyUp, true);
    document.removeEventListener("pointerdown", onPointerDown, true);
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    window.removeEventListener("blur", dismiss);
    window.removeEventListener("pagehide", dismiss);
    globalListenersInstalled = false;
  };
}

export function Tooltip({
  content,
  text,
  children,
  position = "top",
  align = "center",
  anchorRef,
  disabled = false,
  onlyWhenTruncated = false,
  className = "",
}) {
  const displayContent = content || text;
  const [isVisible, setIsVisible] = useState(false);
  const tooltipId = useId();
  const timeoutRef = useRef(null);
  const wrapperRef = useRef(null);
  const tooltipRef = useRef(null);
  const visible = isVisible && !disabled && Boolean(displayContent);

  const updatePosition = useCallback(() => {
    if (!wrapperRef.current || !tooltipRef.current) return;
    const trigger = wrapperRef.current.getBoundingClientRect();
    const anchor = anchorRef?.current?.getBoundingClientRect() || trigger;
    const tooltip = tooltipRef.current.getBoundingClientRect();
    const rootStyle = getComputedStyle(document.documentElement);
    const spacing = rootStyle.getPropertyValue("--space-2").trim();
    const gap = (Number.parseFloat(spacing) * (spacing.endsWith("rem") ? Number.parseFloat(rootStyle.fontSize) : 1)) || 8;
    let left = anchor.left + (anchor.width - tooltip.width) / 2;
    let top = position === "bottom" ? anchor.bottom + gap : anchor.top - tooltip.height - gap;

    if (position === "left" || position === "right") {
      left = position === "left" ? anchor.left - tooltip.width - gap : anchor.right + gap;
      top = trigger.top + (trigger.height - tooltip.height) / 2;
      if (anchorRef?.current && (left < gap || left + tooltip.width > window.innerWidth - gap)) {
        const opposite = position === "left" ? anchor.right + gap : anchor.left - tooltip.width - gap;
        if (opposite >= gap && opposite + tooltip.width <= window.innerWidth - gap) {
          left = opposite;
        } else {
          left = anchor.right - tooltip.width;
          top = anchor.top >= tooltip.height + gap ? anchor.top - tooltip.height - gap : anchor.bottom + gap;
        }
      }
    } else if (align === "start") {
      left = anchor.left;
    } else if (align === "end") {
      left = anchor.right - tooltip.width;
    }

    left = Math.max(gap, Math.min(left, window.innerWidth - tooltip.width - gap));
    top = Math.max(gap, Math.min(top, window.innerHeight - tooltip.height - gap));
    tooltipRef.current.style.left = `${left}px`;
    tooltipRef.current.style.top = `${top}px`;
  }, [position, align, anchorRef]);

  useLayoutEffect(() => {
    if (visible) updatePosition();
  }, [visible, displayContent, updatePosition]);

  useEffect(() => {
    if (!visible) return;
    let frame = null;
    const schedulePosition = () => {
      if (frame !== null) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        updatePosition();
      });
    };
    const visibilityObserver = new MutationObserver(() => {
      if (wrapperRef.current?.closest("[hidden], [inert]")) {
        setIsVisible(false);
      } else {
        schedulePosition();
      }
    });
    const dismissOnEscape = (event) => {
      if (event.key === "Escape") setIsVisible(false);
    };
    let ancestor = wrapperRef.current?.parentElement;
    while (ancestor) {
      visibilityObserver.observe(ancestor, { attributes: true, attributeFilter: ["hidden", "inert"] });
      ancestor = ancestor.parentElement;
    }
    window.addEventListener("resize", schedulePosition);
    document.addEventListener("scroll", schedulePosition, true);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      visibilityObserver.disconnect();
      if (frame !== null) cancelAnimationFrame(frame);
      window.removeEventListener("resize", schedulePosition);
      document.removeEventListener("scroll", schedulePosition, true);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [visible, updatePosition]);

  useEffect(() => {
    installGlobalTooltipListeners();
    const dismiss = () => {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
      setIsVisible(false);
    };
    tooltipDismissers.add(dismiss);
    return () => {
      tooltipDismissers.delete(dismiss);
      clearTimeout(timeoutRef.current);
      if (!tooltipDismissers.size) {
        keyboardFocusIntent = false;
        installGlobalTooltipListeners.cleanup?.();
      }
    };
  }, []);

  const show = useCallback(() => {
    if (disabled || !displayContent) return;
    clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      const trigger = wrapperRef.current?.firstElementChild?.firstElementChild;
      if (onlyWhenTruncated && (!trigger || (trigger.scrollWidth <= trigger.clientWidth && trigger.scrollHeight <= trigger.clientHeight))) return;
      if (!wrapperRef.current?.closest("[hidden], [inert]")) setIsVisible(true);
    }, 150);
  }, [disabled, displayContent, onlyWhenTruncated]);

  const hide = useCallback(() => {
    clearTimeout(timeoutRef.current);
    setIsVisible(false);
  }, []);

  const handleKeyDown = useCallback(
    (e) => {
      if (e.key === "Escape" && isVisible) {
        hide();
      }
    },
    [isVisible, hide]
  );

  if (!displayContent || disabled) {
    return children;
  }

  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- captura de escape para accesibilidad de tooltip
    <div
      ref={wrapperRef}
      className={[styles.wrapper, className].filter(Boolean).join(" ")}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={(event) => {
        const shouldShowForKeyboard = keyboardFocusIntent && event.target.matches?.(":focus-visible");
        keyboardFocusIntent = false;
        if (shouldShowForKeyboard) show();
      }}
      onBlur={hide}
      onKeyDown={handleKeyDown}
    >
      <div
        className={styles.trigger}
        aria-describedby={visible ? tooltipId : undefined}
      >
        {isValidElement(children) && children.type !== Fragment ? cloneElement(children, {
          "aria-describedby": visible
            ? [children.props["aria-describedby"], tooltipId].filter(Boolean).join(" ")
            : children.props["aria-describedby"],
        }) : children}
      </div>

      {visible && createPortal(
        <div
          ref={tooltipRef}
          id={tooltipId}
          role="tooltip"
          className={styles.tooltip}
        >
          {displayContent}
        </div>,
        document.body,
      )}
    </div>
  );
}

Tooltip.propTypes = {
  content: PropTypes.node,
  text: PropTypes.node,
  children: PropTypes.node.isRequired,
  position: PropTypes.oneOf(["top", "bottom", "left", "right"]),
  align: PropTypes.oneOf(["start", "center", "end"]),
  anchorRef: PropTypes.shape({ current: PropTypes.object }),
  disabled: PropTypes.bool,
  onlyWhenTruncated: PropTypes.bool,
  className: PropTypes.string,
};

export default Tooltip;
