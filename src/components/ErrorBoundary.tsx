import React from "react";
import { type WithTranslation, withTranslation } from "react-i18next";

import InputButton from "./InputButton";
import { forgetLatestStyle } from "../libs/store/stylestore";

type ErrorBoundaryInternalProps = {
  children?: React.ReactNode
} & WithTranslation;

type ErrorBoundaryState = {
  error?: unknown
  hasError: boolean
};

/**
 * Shown in place of the app when rendering fails unexpectedly.
 *
 * The style that made it fail may already be saved, in which case reloading
 * fails again. So this also offers to start without the saved style.
 */
class ErrorBoundaryInternal extends React.Component<ErrorBoundaryInternalProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { hasError: true, error };
  }

  onOpenDefaultStyle = () => {
    forgetLatestStyle();
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const t = this.props.t;
    return <div className="maputnik-error-boundary" role="alert" data-wd-key="error-boundary">
      <h1>{t("Something went wrong")}</h1>
      <p>{t("The editor stopped because of an unexpected error. If reloading does not help, open the default style instead. The saved style stays in the browser storage.")}</p>
      <p className="maputnik-error-boundary__message">{String(this.state.error)}</p>
      <p className="maputnik-error-boundary__buttons">
        <InputButton data-wd-key="error-boundary:reload" onClick={() => window.location.reload()}>
          {t("Reload")}
        </InputButton>
        <InputButton data-wd-key="error-boundary:open-default" onClick={this.onOpenDefaultStyle}>
          {t("Open the default style")}
        </InputButton>
      </p>
    </div>;
  }
}

const ErrorBoundary = withTranslation()(ErrorBoundaryInternal);
export default ErrorBoundary;
