import { useTranslation } from "react-i18next";
import styles from "./Onboarding.module.css";

export function FieldLabel({ id, htmlFor, children }) {
  if (htmlFor) {
    return (
      <label id={id} htmlFor={htmlFor} className={styles.fieldLabel}>
        {children}
      </label>
    );
  }
  return (
    <span id={id} className={styles.fieldLabel}>
      {children}
    </span>
  );
}

export function Segmented({
  label,
  labelId,
  value,
  options,
  onChange,
  size = "md",
  fullWidth = false,
  disabled = false,
}) {
  const { t } = useTranslation();
  return (
    <div
      className={styles.segmented}
      role="radiogroup"
      aria-labelledby={labelId || undefined}
      aria-label={labelId ? undefined : label}
      data-size={size}
      data-full-width={fullWidth ? "true" : "false"}
    >
      {options.map((opt) => {
        const isActive = opt.value === value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            role="radio"
            aria-checked={isActive}
            data-active={isActive ? "true" : "false"}
            data-recommended={opt.recommended ? "true" : "false"}
            className={styles.segBtn}
            disabled={disabled}
            onClick={() => onChange(opt.value)}
          >
            <span className={styles.segBtnLabel}>{opt.label}</span>
            {opt.recommended && (
              <span className={styles.segRecTag}>
                {opt.recommendedLabel || opt.recommendedAria || t("common.recommended")}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function SwitchRow({
  id,
  title,
  help,
  helpTone = "default",
  checked,
  onChange,
  disabled = false,
  children,
}) {
  return (
    <div className={styles.switchRow}>
      <div className={styles.switchMain}>
        <div className={styles.switchCopy}>
          <span id={id} className={styles.switchTitle}>
            {title}
          </span>
          {help && (
            <p className={styles.switchHelp} data-tone={helpTone}>
              {help}
            </p>
          )}
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-labelledby={id}
          className={styles.switchBtn}
          disabled={disabled}
          onClick={() => onChange(!checked)}
        />
      </div>
      {children && <div className={styles.switchBody}>{children}</div>}
    </div>
  );
}

export function OnboardingHelp({ title, items }) {
  if (!Array.isArray(items) || items.length === 0) return null;
  return (
    <details className={styles.helpDisclosure}>
      <summary className={styles.helpSummary}>
        <span className={styles.helpChevron} aria-hidden="true">▸</span>
        <span>{title}</span>
      </summary>
      <dl className={styles.helpList}>
        {items.map((item) => (
          <div key={item.q} className={styles.helpItem}>
            <dt className={styles.helpQuestion}>{item.q}</dt>
            <dd className={styles.helpAnswer}>{item.a}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
