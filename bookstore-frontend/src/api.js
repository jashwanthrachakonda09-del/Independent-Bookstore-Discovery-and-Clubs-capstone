// ONE place that talks to the backend. Every page uses api(...).
//
// - credentials:"include" sends the login cookie with every request
// - for POST / PATCH / DELETE we add the "x-csrf-token" header (the backend requires it)

let csrfToken = "";
export function setCsrfToken(token) {
  csrfToken = token || "";
}

// an error that remembers the HTTP status (401, 403, 404 ...)
export class ApiError extends Error {
  constructor(message, status, errors) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

export async function api(path, { method = "GET", body, form } = {}) {
  const headers = {};
  if (csrfToken) headers["x-csrf-token"] = csrfToken;

  let payload;
  if (form) {
    payload = form; // FormData (file upload): the browser sets the content-type itself
  } else if (body !== undefined) {
    headers["content-type"] = "application/json";
    payload = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(`/api${path}`, { method, headers, body: payload, credentials: "include" });
  } catch {
    throw new ApiError("Cannot reach the server. Is the backend running?", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // the backend sends { message, errors:[...] }
    const detail = data.errors?.length ? `: ${data.errors.join(", ")}` : "";
    throw new ApiError((data.message || "Request failed") + detail, res.status, data.errors);
  }
  return data;
}
