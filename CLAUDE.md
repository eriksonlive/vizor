# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

An Express (ESM) server that proxies the Colombian Ministerio de Salud's FHIR IHCE/RDA sandbox API (`https://sandbox.ihcecol.gov.co/ihce`), and a static frontend ("Visor Nacional de Historia Clínica") that queries a patient's clinical history (RDA — Registro de Datos de Atención) and immunization records and renders 17 FHIR resource types.

## Commands

```bash
npm install     # install deps
npm run dev     # nodemon index.js — auto-reload dev server
npm start       # node index.js — plain start
```

Server listens on `http://localhost:3001` (override with `PORT` env var). There is no test suite (`npm test` just exits with an error) and no lint config — don't invent test/lint commands that don't exist.

## Architecture

This is a small proxy: the frontend never calls the Ministerio's FHIR API directly — it always goes through this Express server, which obtains an OAuth2 token and injects the APIM subscription key header.

**Request flow:** `src/public/consultas_rda.js` (browser) → `POST/GET /api/...` → route handler → `httpsAgent` (OAuth2 token + authenticated fetch) → `https://sandbox.ihcecol.gov.co/ihce`.

### `index.js`
Express entry point. Mounts CORS + JSON middleware, serves `src/public` as static root, serves `src/pages` under `/visor`, and serves `src/pages/visor.html` at `/`. Note it imports `src/routes/index.js` **twice** (once as `fhirRoutes`, once aliased as `inmunizacionRouter`) and mounts both under `/api` — redundant but harmless since both mounts point at the same router object. There's also a debug `/__routes` endpoint that dumps the registered route table.

### Routing is split across two files with misleading names/history — read both before assuming where logic lives:

- **`src/routes/documentReference.js`** — despite the name, this is actually the **primary** FHIR router and contains a full, working `FHIRService` class defined inline (not imported from `services/`). This is where the real logic lives:
  - `consultarRDAPaciente` / `consultarRDAEncuentros` / `consultarRDACompleto` — queries the `$consultar-rda-paciente` and `$consultar-rda-encuentros-clinicos` FHIR operations in parallel via `Promise.allSettled`.
  - `extractReferences` — walks a Composition/Encounter bundle pulling out every FHIR reference (subject, encounter, custodian, authors, attesters, section entries, diagnosis, participants).
  - `obtenerRecursosReferenciados` — indexes embedded bundle resources, fetches everything not already embedded, then categorizes/dedupes by `resourceType` + `id`.
  - `categorizeResource` — maps `resourceType` → one of 17 buckets (patients, encounters, practitioners, practitionerRoles, organizations, locations, conditions, allergyIntolerances, medicationStatements, medicationAdministrations, medicationRequests, familyMemberHistories, procedures, observations, riskAssessments, serviceRequests, documentReferences). Add new resource types by extending the `typeMap` here.
  - Endpoints actually used by the frontend: `GET /composition/:id`, `GET /composition/:id/document` ($document op), `GET /patient/:id`, **`POST /composition`** (the main dual-RDA query — combines both RDA sources, tags entries with `_source`/`_sourceLabel`, fetches referenced resources, returns `summary` counts), `POST /document-metadata`, `GET /pagina` (paginated `link.next`/`link.prev` traversal with an in-memory `recursosAcumulados` Map keyed by `patientId`/`sessionId` that accumulates referenced resources across pages), `GET /DocumentReference/:id/0/descargar-rda-epicrisis` (PDF proxy, streams `Content-Type`/`Content-Disposition` through).

- **`src/routes/index.js`** — secondary/legacy router. Only `POST /inmunizacion` (calls the `Immunization/$consultar-inmunizacion` operation, used by the frontend) and `GET /composition/pagina` are functional, since they call `httpsAgent` directly. The other endpoints here (`/fhir-summary`, `/query-patient`, `/patient-rda`, `/consulta-rda`, `/composition-document`) call methods (`getPatientSummary`, `queryPatient`, `getPatientRdas`, `enviarRDAConsulta`, `getCompositionDocument`) on the `fhirService` imported from `src/services/services.js` — **that class is a near-empty stub and does not implement any of these methods**, so those routes are dead/broken code that will throw at runtime if hit. The frontend never calls them. Don't assume they work; don't extend them without first giving them a real implementation (or ideally, consolidating them into `documentReference.js`'s `FHIRService`).

- **`src/services/services.js`** — a near-empty `FHIRService` stub (just holds `baseUrl`/`baseUrls` config for prod vs. dev IHCE environments). Not the "real" service despite the name — see above.

- **`src/services/httpsAgent.js`** — OAuth2 client-credentials flow against Azure AD (`login.microsoftonline.com/{tenantId}/oauth2/v2.0/token`) plus an authenticated-fetch wrapper that injects `Authorization: Bearer` and `Ocp-Apim-Subscription-Key` headers. **`getAccessToken()` takes no parameters and always uses hardcoded credentials in the constructor** — callers throughout the codebase pass `clientId`/`clientSecret` args to it, but those are silently ignored. The HTTPS agent also sets `rejectUnauthorized: false` (TLS verification disabled), matching the sandbox nature of this integration.

### Frontend (`src/pages/visor.html` + `src/public/`)
Single HTML page (Bootstrap 5, jQuery, DataTables, Boxicons, Notyf — all via CDN) driven by one large vanilla-JS file, `src/public/consultas_rda.js` (~4300 lines), organized as a set of module-like `const` objects rather than classes/ES modules:

`CONFIG` (API base + credentials) → `AppState` (holds the last fetched FHIR bundles) → `DOM` (element lookups/badge helpers) → `Utils` / `FHIRUtils` (safe-array, HTML escaping, FHIR coding/reference helpers) → `APIService` (fetch wrappers for `/composition`, `/inmunizacion`, `/pagina`, PDF download) → `DataMappers` (turns raw FHIR resources into view models — age calculation, participant/diagnosis extraction, observation typing, etc.) → `PractitionerService` / `OrganizationService` (resolve practitioner/org references across a resource pool) → `UIRenderers` (renders each of the 17 resource types into the accordion UI, badges, filtering by current encounter) → `InmunizacionService`, `PaginationService`, `ModalService`.

When adding a new rendered field for a resource type, the pattern is: extend `categorizeResource`'s `typeMap` (backend) if it's a new resource type → add/extend a mapper in `DataMappers` → render it in the matching `UIRenderers` function.

## Important gotchas

- **Credentials are hardcoded, not actually user-supplied**, despite the API signature accepting `clientId`/`clientSecret`/`subscriptionKey` on every request. They're hardcoded in plaintext in both `src/services/httpsAgent.js` (backend, and ignored anyway — see above) and `src/public/consultas_rda.js`'s `CONFIG` object (shipped to the browser). There's also a stray root-level `.html` file showing an alternate "inject via `window.CLIENT_ID`" pattern that isn't actually wired up anywhere. Treat this whole repo as a sandbox/dev artifact — flag it clearly before committing/pushing or exposing this repo anywhere, since real-looking secrets are embedded in source.
- This directory is **not currently a git repository** — if the user asks to commit, you may need to `git init` first (confirm with them).
- Resource pagination state (`recursosAcumulados` in `documentReference.js`) is a plain in-memory `Map` with no eviction — fine for single-instance dev use, would leak memory under real multi-user/long-running production use.
