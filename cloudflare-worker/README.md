# Gemini comment worker

This Cloudflare Worker keeps the Gemini API key on the server instead of exposing it in the GitHub Pages frontend.

## Deploy

1. Create a Worker in Cloudflare and paste the contents of `worker.js`.
2. In Worker Settings → Variables and Secrets, add these **secrets**:
   - `GEMINI_API_KEY`: a Gemini API key.
   - `APP_TOKEN`: a long random password used by the classroom app.
3. Add a plain-text variable `ALLOWED_ORIGIN` with your exact GitHub Pages origin, for example `https://yourname.github.io`. Do not include the repository path. For local testing, you can temporarily include `http://localhost:8000` as a second comma-separated origin.
4. Optional variable `GEMINI_MODEL`. The default is `gemini-3.1-flash-lite`.
5. Deploy and copy the Worker URL into the app's Settings page. Enter the same `APP_TOKEN` there.

Never put `GEMINI_API_KEY` in `firebase-config.js`, `app.js`, GitHub repository files, or a browser setting. Only the Worker should know that key.

The worker accepts a `POST` request with `x-app-token` and a list of student evaluation summaries. It returns `{ "comments": [{ "studentId": "...", "comment": "..." }] }`.
