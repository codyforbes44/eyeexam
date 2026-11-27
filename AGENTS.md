<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Face tracking runs in the browser with MediaPipe Face Landmarker (src/hooks/use-face-tracker.ts); camera video never leaves the device, only numbers are saved. Why: privacy for medical data.
- Iris diameter (11.7 mm) is the ruler for viewing distance and pupil distance; a credit-card calibration gives screen px/mm. Why: no extra hardware needed.
- Clinical rules (acuity scoring, PD averaging, warning-sign stops, Rx expiry) live in src/lib/exam-logic.ts with tests in src/test/exam-logic.test.ts. Why: keep medical logic pure and tested.
- Roles (patient/doctor/admin) live in user_roles; signup trigger makes everyone a patient; only admins grant doctor via src/lib/admin.functions.ts. Why: prevent self-promotion.
- Exam/prescription access is enforced by RLS; app reads use the browser client. Why: one source of truth for who can see medical data.
- Prescription PDFs are generated client-side with jsPDF from the signed prescription row. Why: no server runtime cost.
- Patient AI questions use an authenticated server function with RLS and explicit ownership/review checks; only minimal recorded results are sent to AI Gateway after consent. Why: prevent cross-patient disclosures and keep explanations separate from medical decisions.
- Question conversations remain in component memory, and AI requests use generated SDK contracts with the workspace default zero-retention text model. Why: avoid persisting sensitive chat and maintain typed gateway compatibility.
- Action analytics emit directly from successful existing handlers through window.__lovableEvents?.track?. with empty properties; email sign-ups exclude existing identities, exam starts follow eligibility, reviews follow saved decisions, and downloads follow PDF save. Why: avoid counting clicks/failures or sending medical and identifying data; OAuth callbacks do not expose a reliable new-account signal and are not counted as sign-ups.
