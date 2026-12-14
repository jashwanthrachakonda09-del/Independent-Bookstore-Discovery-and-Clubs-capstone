import { Component } from "react";

// If a screen crashes while drawing, show a friendly message instead of a blank page.
export class ErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div className="container">
          <div className="notice error">
            Something went wrong on this screen. <button onClick={() => window.location.reload()}>Reload</button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
