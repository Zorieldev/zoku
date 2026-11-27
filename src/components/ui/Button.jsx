import styles from "./Button.module.css";

function Button({ children, onClick, className = "", disabled = false, variant = "primary", type = "button" }) {
  return (
    <div className={`${styles.wrap} ${className}`}>
      <button type={type} className={styles.btn} data-variant={variant} onClick={onClick} disabled={disabled}>
        {children}
      </button>
    </div>
  );
}

export default Button;
