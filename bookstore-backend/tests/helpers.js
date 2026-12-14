// Test helpers: an HTTP client that remembers cookies and the csrf token (like a browser).
export function createClient(baseUrl) {
  let cookie = "";
  let csrf = "";
  return {
    async request(method, path, body, { raw } = {}) {
      const headers = {};
      if (cookie) headers.cookie = cookie;
      if (csrf) headers["x-csrf-token"] = csrf;
      let payload;
      if (raw) payload = raw;
      else if (body !== undefined) {
        headers["content-type"] = "application/json";
        payload = JSON.stringify(body);
      }
      const res = await fetch(baseUrl + path, { method, headers, body: payload });
      const setCookie = res.headers.getSetCookie?.() || [];
      for (const c of setCookie) {
        const pair = c.split(";")[0];
        if (c.includes("Expires=Thu, 01 Jan 1970")) cookie = "";
        else cookie = pair;
      }
      const json = await res.json().catch(() => ({}));
      return { status: res.status, json };
    },
    setCsrf(token) { csrf = token; },
    clearCsrf() { csrf = ""; },
  };
}

export async function login(client, email, password = "Demo@12345") {
  const r = await client.request("POST", "/api/auth/login", { email, password });
  if (r.status !== 200) throw new Error(`login failed for ${email}: ${JSON.stringify(r.json)}`);
  client.setCsrf(r.json.csrfToken);
  return r.json;
}
