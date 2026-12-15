# FreelanceHub Testing Suite

Automated test suite built with Node's native `node:test` runner and Vite's module loader (no extra test dependencies required).

## Test Files

- `helpers/testEnv.mjs`: In-memory Web Storage (`localStorage` / `sessionStorage`) and `/api/*` `fetch` mocks seeded from `data/*.json`, isolated Redux test store factory, and data file snapshot/restore helpers.
- `auth.test.mjs`: `authService` and `authSlice` tests covering login/logout, credential & suspended-account rejection, client/freelancer signup validation, admin user provisioning without session hijack, profile updates, and user deletion.
- `jobsProposalsTalent.test.mjs`: `jobsSlice`, `proposalsSlice`, and `talentSlice` CRUD tests, proposal submission counter sync across slices, and freelancer lookup/blending (`usr-` ID handling).
- `blueprintAndPdf.test.mjs`: `blueprintSlice`, `aiBlueprintService`, PDF generation (`pdfExportService`), API key validation/clearing, and `.env` / `.gitignore` checks.
- `apiServer.test.mjs`: Live HTTP integration test against `server.js` on an ephemeral port (`GET`, `POST`, `PUT`, `DELETE`, `OPTIONS`, and `404`), with full snapshot restore of `data/*.json` and `src/data/*.json`.
- `uiRenderAndRouting.test.mjs`: React SSR verification for public pages, `Navbar` role states, `ProtectedRoute` RBAC redirects, and Redux-connected dashboards (`ClientDashboard`, `FreelancerDashboard`, `AdminDashboard`).

## Commands

```bash
npm test
npm run lint
npm run build
```
