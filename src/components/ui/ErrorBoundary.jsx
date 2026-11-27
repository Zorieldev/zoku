import { Component } from "react";
import i18n from "../../i18n";
import { AlertCircleIcon } from "../icons";
import styles from "./ErrorBoundary.module.css";

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error("[ErrorBoundary] Error capturado:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className={styles.container}>
          <div className={styles.card} role="alert">
            <div className={styles.iconWrap}>
              <AlertCircleIcon size={28} />
            </div>
            <h1 className={styles.title}>{i18n.t("pages.modals.errorBoundary.title")}</h1>
            <p className={styles.message}>{this.state.error?.message || i18n.t("pages.modals.errorBoundary.fallback")}</p>
            <button
              type="button"
              className={styles.button}
              onClick={() => this.setState({ hasError: false, error: null })}
            >
              {i18n.t("pages.modals.errorBoundary.retry")}
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
