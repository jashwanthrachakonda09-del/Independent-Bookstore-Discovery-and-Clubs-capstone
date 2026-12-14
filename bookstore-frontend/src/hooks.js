import { useCallback, useEffect, useState } from "react";
import { api } from "./api.js";

// useFetch("/books") -> { data, loading, error, reload }
// Loads data when the page opens; reload() fetches again (used by "Retry" buttons).
export function useFetch(path) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!path) return;
    setLoading(true);
    setError("");
    try {
      setData(await api(path));
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  }, [path]);

  useEffect(() => {
    load();
  }, [load]);

  return { data, loading, error, reload: load };
}

// small helper to show money
export function money(value) {
  return value === undefined || value === null ? "-" : `Rs. ${value}`;
}

export function formatDate(value) {
  return value ? new Date(value).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "-";
}
