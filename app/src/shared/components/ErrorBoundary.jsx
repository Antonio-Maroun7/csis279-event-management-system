import { Component } from "react";

/**
 * Catches an error thrown while rendering any page below it and shows a
 * friendly page instead of a blank screen.
 *
 * React only offers this as a class component (getDerivedStateFromError /
 * componentDidCatch). App.jsx gives it `key={location.pathname}`, so going to
 * another page mounts a fresh boundary and the error goes away.
 *
 *   <ErrorBoundary key={location.pathname}>
 *     <Routes>...</Routes>
 *   </ErrorBoundary>
 *
 * Errors in event handlers and promises are not render errors: they are shown
 * by the pages themselves (Alert, toast).
 */
class ErrorBoundary extends Component {
  /**
   * @param {{ children: React.ReactNode }} props the pages to protect
   */
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  /**
   * Called by React when a child throws while rendering.
   * @param {Error} error what was thrown
   * @returns {{ error: Error }} the new state: show the fallback page
   */
  static getDerivedStateFromError(error) {
    return { error };
  }

  /**
   * Logs the error for the developer (development only: in production the
   * user's console stays clean and nothing is sent anywhere).
   * @param {Error} error what was thrown
   * @param {{ componentStack: string }} info where in the component tree
   */
  componentDidCatch(error, info) {
    if (import.meta.env.DEV) {
      console.error("Page crashed:", error, info.componentStack);
    }
  }

  /**
   * @returns {React.ReactNode} the pages, or the fallback page after an error
   */
  render() {
    if (!this.state.error) {
      return this.props.children;
    }

    return (
      <div className="not-found" role="alert">
        <div className="card card-pad not-found-card">
          <div className="eyebrow">UNEXPECTED ERROR</div>
          <h1 className="page-title">Something went wrong</h1>
          <p className="subtitle">
            This page could not be displayed. Reload it, or go back to the home
            page. Your data is safe.
          </p>
          <div className="error-boundary-actions mt-3">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => window.location.reload()}
            >
              Reload the page
            </button>
            {/* a full page load: the router itself may be what broke */}
            <a href="/" className="btn btn-secondary">
              Go home
            </a>
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
