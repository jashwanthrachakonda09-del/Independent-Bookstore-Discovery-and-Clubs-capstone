# Frontend walkthrough (for beginners)

React builds a screen out of small functions called **components**. A component returns JSX (HTML-looking code).
When the data inside it changes, React draws the screen again by itself.

## 1. `src/main.jsx` - the starting point
```jsx
createRoot(document.getElementById("root")).render(
  <StrictMode><ErrorBoundary><BrowserRouter><AuthProvider><AppRoutes /></AuthProvider></BrowserRouter></ErrorBoundary></StrictMode>
);
```
`index.html` has an empty `<div id="root">`. This code puts the whole app inside it. The wrappers are like boxes around the app:
- `BrowserRouter` lets the app change pages without reloading (the address bar changes, the screen changes).
- `AuthProvider` remembers who is logged in, for every screen.
- `ErrorBoundary` shows a friendly message if a screen crashes instead of a white page.

## 2. `src/api.js` - the only place that talks to the server
```js
const res = await fetch(`/api${path}`, { method, headers, body: payload, credentials: "include" });
```
- `fetch` sends a request to the backend. `credentials: "include"` sends the login cookie along.
- For POST / PATCH / DELETE we add `headers["x-csrf-token"]`. The server gives us this secret at login. It proves the request comes from our own website (this is the CSRF protection).
- If the server answers with an error (`!res.ok`), we throw an `ApiError` with the server's message, so each screen can show it.
Every screen calls `api("/books")` or `api("/books", { method: "POST", body: {...} })`. Nothing else.

## 3. `src/auth.jsx` - who is logged in
```jsx
const [user, setUser] = useState(null);
useEffect(() => { /* ask the server GET /auth/me when the page opens */ }, []);
```
- `useState` is a memory box inside a component: `user` is the value, `setUser` changes it (and redraws the screen).
- `useEffect(..., [])` runs once when the app opens. We ask the server "am I already logged in?" so a refresh keeps you logged in.
- The context (`createContext`, `useAuth()`) lets any screen read `user` without passing it down by hand.
- The password is never stored in the browser. The browser only has the HttpOnly cookie, which JavaScript cannot read.

## 4. `src/hooks.js` - `useFetch`
```js
const { data, loading, error, reload } = useFetch("/clubs");
```
Loads data when the screen opens and gives you four things. The `Loader` component then shows a spinner while loading, an error with a **Retry** button (it calls `reload`), or your content. This is why every list has loading, error and empty states.

## 5. `src/App.jsx` - the map of the website
```jsx
<Route path="/staff/books" element={seller(<StaffBooks />)} />
```
Each `Route` says "this address shows this screen". `RequireAuth` wraps the screens that need a login or a role. **Important:** this only hides the page. The real protection is on the server, which checks the role on every request.

## 6. A typical screen - `pages/Reservations.jsx`
1. `const state = useFetch("/reservations/mine")` loads the data.
2. `<Loader state={state}>{({ reservations }) => ...}</Loader>` draws it (table, or an empty message).
3. The **Cancel** button calls `api(".../cancellation", { method: "POST" })`, then `state.reload()` refreshes the table.
All the other list screens follow the same three steps.

## 7. The chat panel - `components/ChatPanel.jsx`
It keeps the list of messages in `useState`. When you press Send it calls `POST /api/book-chat`, adds the answer, and shows the **sources** under it. The "I have read up to chapter" box is sent as `declaredChapter`, so the server never reveals the story beyond that chapter.

## 8. The agent screen - `pages/Assistant.jsx`
The agent only **proposes**. The screen shows its answer, the checks it ran (tool name, status, time), and the proposed books. Pressing **Confirm** calls `POST /api/agent-runs/:id/confirm`; only then does the server reserve a book or set the club book, after checking everything again.

## 9. Upload with status - `pages/Documents.jsx`
Files are sent with `FormData` (not JSON). A document goes through the states *uploaded -> extracting -> embedding -> ready* (or *failed*). While any document is still working, a `setInterval` asks the server again every 2 seconds, so you see the status change live. A failed embedding has a **Retry** button.
