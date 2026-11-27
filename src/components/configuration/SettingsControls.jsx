import styles from './SettingsControls.module.css';

export function SettingsGroup({
  id,
  headingId,
  title,
  description,
  statusText,
  statusTone = 'default',
  headerAction,
  children,
}) {
  return (
    <section
      id={id}
      aria-labelledby={headingId || undefined}
      data-tone={statusTone !== 'default' ? statusTone : undefined}
      className={styles.group}
    >
      {(title || description || statusText || headerAction) && (
        <div className={styles.groupHeader}>
          <div className={styles.groupHeaderCopy}>
            {(title || statusText) && (
              <div className={styles.groupTitleRow}>
                {title && (
                  <h3
                    id={headingId || undefined}
                    tabIndex={headingId ? -1 : undefined}
                    className={styles.groupTitle}
                  >
                    {title}
                  </h3>
                )}
                {statusText && (
                  <span className={styles.groupStatus} data-tone={statusTone}>
                    {statusText}
                  </span>
                )}
              </div>
            )}
            {description && <p className={styles.groupDesc}>{description}</p>}
          </div>
          {headerAction && <div className={styles.groupAction}>{headerAction}</div>}
        </div>
      )}
      <div className={styles.groupBody}>{children}</div>
    </section>
  );
}

export function SettingRow({
  id,
  labelId,
  title,
  description,
  descriptionTone = 'default',
  note,
  children,
}) {
  const describedBy = description ? `${id}-description` : undefined;
  const isGroup = Boolean(labelId);

  return (
    <div className={styles.row}>
      <div className={styles.rowLayout}>
        <div className={styles.rowCopy}>
          {isGroup ? (
            <span id={labelId} className={styles.rowTitle}>
              {title}
            </span>
          ) : (
            <label htmlFor={id} className={styles.rowTitle}>
              {title}
            </label>
          )}
          {description && (
            <p id={describedBy} className={styles.rowDesc} data-tone={descriptionTone}>
              {description}
            </p>
          )}
        </div>
        <div className={styles.rowControl}>{children}</div>
      </div>
      {note && <div className={styles.rowNote}>{note}</div>}
    </div>
  );
}

export function SettingsSwitch({
  id,
  title,
  description,
  descriptionTone = 'default',
  checked,
  onChange,
}) {
  const describedBy = description ? `${id}-description` : undefined;

  return (
    <div className={styles.row}>
      <div className={styles.rowLayout} data-kind="switch">
        <div className={styles.rowCopy}>
          <label htmlFor={id} className={styles.rowTitle}>
            {title}
          </label>
          {description && (
            <p id={describedBy} className={styles.rowDesc} data-tone={descriptionTone}>
              {description}
            </p>
          )}
        </div>
        <div className={styles.switchControl}>
          <input
            id={id}
            type="checkbox"
            role="switch"
            className={styles.switchInput}
            checked={Boolean(checked)}
            aria-describedby={describedBy}
            onChange={(event) => onChange(event.target.checked)}
          />
        </div>
      </div>
    </div>
  );
}

export function SettingsSegmented({
  id,
  name,
  value,
  options,
  onChange,
  ariaDescribedBy,
  compact = false,
}) {
  const describedBy = ariaDescribedBy || `${id}-description`;

  return (
    <div
      role="radiogroup"
      aria-labelledby={`${id}-label`}
      aria-describedby={describedBy}
      className={styles.segmented}
      data-compact={compact ? 'true' : 'false'}
    >
      {options.map((opt) => {
        const isActive = opt.value === value;
        return (
          <label
            key={String(opt.value)}
            className={styles.segOption}
            data-active={isActive ? 'true' : 'false'}
          >
            <input
              type="radio"
              name={name || id}
              value={String(opt.value)}
              checked={isActive}
              onChange={() => onChange(opt.value)}
              className={styles.segInput}
            />
            <span className={styles.segLabel}>{opt.label}</span>
            {opt.recommended && <span className={styles.segRecDot} aria-hidden="true" />}
          </label>
        );
      })}
    </div>
  );
}
