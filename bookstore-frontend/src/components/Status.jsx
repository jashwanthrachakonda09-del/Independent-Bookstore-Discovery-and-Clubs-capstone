// Small building blocks for "loading / error / empty" states.
// Every list screen shows a spinner while loading, an error with a Retry button, or an empty message.

export function Spinner({ text = "Loading..." }) {
  return (
    <p className="muted">
      <span className="spinner" />
      {text}
    </p>
  );
}

export function Notice({ type = "info", children }) {
  if (!children) return null;
  return <div className={`notice ${type}`}>{children}</div>;
}

export function ErrorBox({ message, onRetry }) {
  if (!message) return null;
  return (
    <div className="notice error">
      {message}{" "}
      {onRetry && (
        <button className="small secondary" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

export function Empty({ children }) {
  return <div className="empty">{children}</div>;
}

// wraps a useFetch result: shows spinner / error / then your content
export function Loader({ state, children }) {
  if (state.loading && !state.data) return <Spinner />;
  if (state.error) return <ErrorBox message={state.error} onRetry={state.reload} />;
  if (!state.data) return null;
  return children(state.data);
}

export function Badge({ value }) {
  return <span className={`badge ${value}`}>{String(value).replaceAll("_", " ")}</span>;
}
