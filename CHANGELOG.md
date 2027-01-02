# Changelog

Changes to the blueprint that projects created from it can take over with the `blueprint-upgrade` skill
(`docs/UPGRADE.md`). The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow
[Semantic Versioning](https://semver.org/):

- **MAJOR**: a project must adapt by hand: a manifest key renamed or removed, a generic component or helper removed
  or changed in a way feature code notices, a new contract rule an API must meet. Each such change has a line under
  "Migration".
- **MINOR**: a new generic feature, manifest key or rule that existing projects need not act on.
- **PATCH**: fixes, dependency updates and docs.

Every change to `.claude/`, `docs/API-*.md` or generic code gets a line under `[Unreleased]`. A release renames that
section to the version and date and tags the commit `v<version>`.

## [Unreleased]

## [2.1.3] - 2027-01-02

The reference resources are checked against a live API before each release, and a Radix console error is fixed. No
migration needed.

### Added
- `npm run reference:check` (`scripts/reference-check.mjs`, blueprint only): builds the `persons` and `tasks` reference
  resources in a temporary copy and runs their e2e specs against the Person API. It is part of the release steps in
  `docs/UPGRADE.md` (#4).

### Fixed
- The console error "flushSync was called from inside a lifecycle method" when a checkbox was clicked while a picker's
  popover was open: `radix-ui` 1.10.1, with a gallery test (#4).
- Reference spec `persons.spec.ts`: after a cancelled delete it waits for the dialog to close before it looks for the
  Delete button, which the closing dialog also has.

## [2.1.2] - 2027-01-02

Dependency updates and security fixes (`npm audit` is clean again). No migration needed.

### Changed
- Dependency updates (Renovate #30, #31, #32, #33, #35, #36, #37, #38): `@fontsource-variable/inter` 5.3.2,
  `@tanstack/react-query` 5.109.0, `@tanstack/react-table` 9.3.8, `shadcn` 4.24.2, `react-router` 8.5.5, `@types/react`
  19.3.4, `i18next` 26.7.2, `@testing-library/user-event` 14.6.15, `@playwright/test` 1.66.1 (and the CircleCI gallery
  image `playwright:v1.66.1-noble`). The screenshot baselines are unchanged.

### Security
- `npm audit` is clean again. In the lockfile only: `vite` 8.4.6 (critical: GHSA-p4f5-76q4-ffq7, a dev server exposed
  to the network), `parse5` 8.1.1 (high: GHSA-wp8c-jm64-5g84) and moderate findings in `minimatch` and `semver`.
- `package.json` `overrides` gives `orval` `js-yaml` ^4.3.3 (high: GHSA-2xrw-5p2q-h55j), because `orval` (up to 8.57.0)
  pins the vulnerable 4.3.2. Remove the override once `orval` depends on a fixed version.

## [2.1.1] - 2026-12-06

Dependency updates and security fixes (`npm audit` is clean again). No migration needed.

### Changed
- Dependency updates (Renovate #18, #25, #26, #27, #28): `react-router` 8.5.3, `@types/react` 19.3.3, `tailwindcss`
  and `@tailwindcss/vite` 4.3.5, `@tanstack/react-query` 5.108.6, `@playwright/test` 1.65.2 (and the CircleCI gallery
  image `playwright:v1.65.2-noble`), `@axe-core/playwright` 4.14.1, `@testing-library/user-event` 14.6.13. The
  screenshot baselines are unchanged.

### Security
- `npm audit` is clean again: `react-router` 8.5.3 (high: GHSA-2rq8-3rm6-2w8f, GHSA-qhgm-jj2j-75wj) and, in the
  lockfile only, `cross-spawn` 7.1.2 (critical: Windows command injection) and the `minimatch` chain through
  `eslint`, `typescript-eslint` and `shadcn` (moderate).

### Fixed
- The `crud-resource` eval `contract-change-new-field` takes the persons entry from the reference example: the
  fixture manifest's keys carry the `fx` prefix since 2.1.0. The skill now names the out-of-scope tags from the
  contract and says in a command resource's draft that there is no edit page (found by running the evals).

## [2.1.0] - 2026-11-16

Command resources: a UI for CQRS / Event Sourcing APIs (`docs/API-CONTRACT.md` section 11), with list fields in forms
and UUID record ids. Verified end to end with `order-management-ui` against the Order Management API 2.0.0, locally
and on OpenShift. MINOR: everything is opt-in, and existing resources need no change. A project's own tests that
register a fixture source use its `fx` key (Fixed).

### Added
- Gallery section "Command resource": a delivery detail with its action buttons and dialogs, an outcome picker for
  the next command (accepted, a slow read model with "Still processing", a stale version, `invalid-state`) and the
  reader's view, with functional, axe and visual tests.
- The e2e suite runs against a deployed UI: `E2E_BASE_URL` (no dev server then) and `E2E_OIDC_AUTHORITY` (the realm
  as the browser sees it; a path is taken on the UI's host). `e2e/support/auth.ts` exports `appOrigin` and
  `isAppPage`, and the example specs use `appOrigin` instead of `localhost:5173`. Projects take over
  `playwright.config.ts`, `e2e/support/auth.ts` and the `localhost:5173` lines of their specs.
- `docs/API-CONTRACT.md` section 11, "Command resources": the contract rules for CQRS / Event Sourcing APIs.
  - **Commands:** a create returns 201 and an action returns 202, both with `{id, version}`. There is no `PUT` or `DELETE`.
  - **Read model:** it carries `version`, `status` and `allowedActions`.
  - **Rules:** a broken rule returns 409 `invalid-state`. UUID ids are allowed.
  - **Consistency:** the UI waits until the read model has caught up with the command.
  - **Separate services:** they sit behind one gateway, with one merged contract.

  It's opt-in, so existing APIs and projects don't need to change anything.
- Record ids may be UUIDs (`format: uuid`) as well as integers, as `docs/API-CONTRACT.md` section 11 allows.
  `parseRecordId` in `src/lib/ids.ts` tells them apart by shape, so a resource needs no id-type setting. Routes,
  breadcrumbs, relation pickers, filter chips and related lists accept both. A feature with UUID ids reads its
  route with `useUuidParam()`; `useIdParam()` still returns integers only.

- **Command resources** (`docs/API-CONTRACT.md` section 11, #9): `kind: commands` and `actions` in
  `ui-manifest.yaml`.
  - **Detail page:** offers the actions the record's `allowedActions` lists, in dialogs (`ActionDialog`): a
    confirmation, or the action's input validated with its generated schema. Every command sends the `version`
    shown.
  - **Errors:** a stale version opens the reload dialog. `invalid-state` explains why the state no longer allows the
    action and reads the record again.
  - **Waiting:** after a command, the page reads until the record reaches the command's version
    (`useAwaitVersion`), with "processing" and, after about 5 s, "still processing". A create opens the detail page,
    which shows "processing" while the record isn't readable yet.
  - **List:** a command resource has no edit or delete row menu.
  - **Contract checker:** the `contract-auditor` checks command resources (C1-C8), with an eval on the order
    management API's contract.
  - **The `crud-resource` skill:** builds them, from a third reference example, `orders` (from `order-management-ui`,
    with its e2e spec), and has an eval case for a command resource.
  - **Opt-in:** existing resources don't change. `ResourceList`'s and `ResourceDetail`'s `remove`/`onDeleted` are
    optional now, because a command resource has none.

- **List fields** in forms (#9).
  - **In the manifest:** a `form.groups` entry `{ list, groups, min? }` is a fieldset with a row of inputs per item,
    which the user adds and removes, never below `min` (default 1). `form.fields` keys and labels use the path
    without the index (`lines.itemId`).
  - **API errors:** a field error with an index (`lines[1].itemId`) lands on that row.
  - **Detail page:** `detail.lists: [{ field, columns }]` shows a list of objects as a table.
  - **Helpers:** the generic form helpers (`formResolver`, `isRequired`, `numberLimits`) handle lists.

- `display` takes `{field:N}`, the first N characters of a field, for a record without a name: `"#{id:8}"` names an
  order with a UUID id `#682c7baf`.
- A relation input's `filter: { <list filter>: <form field> }` lists only the related records that match another
  field of the same form. `addressId: { input: relation, resource: addresses, filter: { personId: personId } }`
  offers the addresses of the chosen person.

### Changed
- `FormFields` takes `bare` to render its rows without the "Details" card (an action's input in a dialog).
- `ResourceSource` in `src/api/sources.ts` declares its functions as methods, so a resource's generated functions
  with a `number` or a `string` id both register. Existing registrations don't need to change.

### Fixed
- The test fixtures' resource keys carry an `fx` prefix (`fxPersons`, `fxTasks`, `fxDeliveries`, `fxOrders`). A
  project with a resource of the same name (`persons`, `orders`) made the blueprint's own unit tests fail, because
  the project's labels and manifest won over the fixtures'. Tests still write `fixtureResource('persons')`; a test
  that registers a fixture source uses its key (`fxPersons`). Routes and label texts are unchanged.
- The detail page links a reference that no list column shows (an order's delivery address) when a relation input is
  filled from it (`from: address`); any other embedded reference shows its label, never "[object Object]".
- A command resource's action buttons are disabled while the previous command is processing: the version shown is
  stale until the read model catches up, so a second command could only fail as a conflict.
- The gallery registers its fixture resources in front of a project's own, so a fixture route that is also a
  project route (`/persons`) shows the fixture in the gallery's pages and breadcrumbs.
- A manifest test checks that every list's `defaultSort` is a sortable column; a default sort on another field broke
  the list.

## [2.0.4] - 2026-11-12

Dependency updates. No migration needed.

### Changed
- `cn` 0.5.2 and `react-i18next` 17.1.13 (patch updates).

### Fixed
- `docs/PATTERNS.md` "Known gaps" no longer lists the gallery test flake that 1.2.3 fixed.

## [2.0.3] - 2026-11-07

Contract docs and eval fixes. No migration needed.

### Fixed
- The setup line of the crud-resource eval `contract-change-new-field` creates `src/features/` before copying the
  reference feature into it. The blueprint has no such folder, so the copy failed.
- `docs/API-CONTRACT.md` and `docs/API-CLAUDE.md` no longer ask for a nullable `<relation>Id`. The reference API
  doesn't type it nullable, and a field left out of a `PUT` is cleared anyway (section 6). Section 8 now accepts
  optional fields that aren't typed nullable, so the contract-auditor stops warning about them.

## [2.0.2] - 2026-11-07

Fixes the upgrade script for projects that already made part of a change themselves. No migration needed.

### Fixed
- `scripts/blueprint-upgrade.sh` no longer refuses the whole patch when the project already removed a file the
  blueprint deletes or renames away, as happened with `k8s/` on the way to 2.0.0. It leaves those files out, and a
  rename target the project already has, and lists them under "Left out" (`docs/UPGRADE.md`).

## [2.0.1] - 2026-11-07

Fixes the reference spec after the 10-row default of 2.0.0. No migration needed.

### Fixed
- The persons reference spec "search, page size, sorting and paging are kept in the URL" picked 10 rows, the new
  default of 2.0.0, which the URL leaves out, so it always failed. It picks 20 and creates 21 records now.

## [2.0.0] - 2026-11-07

Deployment taken back from person-ui-v2, the first project built from this template: one method for the UI and its
API repo (`docs/DEPLOY-CONVENTION.md`), Skaffold profiles over kustomize overlays, and sign-in served on the UI's own
host, so no file names a cluster, host, registry or namespace. MAJOR because `k8s/` is replaced by `deploy/`.

### Added
- `deploy/`: `base/` (Deployment, Service, ConfigMap, the `app.kubernetes.io/*` labels), `overlays/local` (the
  default, forwarded to `localhost:5173`), `overlays/openshift` (Route without a host, Topology labels and arrows),
  `overlays/kubernetes` (Ingress without a host) and `environments/example` (git-ignored `environments/<env>/`).
- `skaffold.yaml`: profiles `openshift` and `kubernetes`, `DEPLOY_OVERLAY` for an environment overlay, `gitCommit`
  tags, and `deploy/build-image.sh`, a custom builder that uses docker or podman for the cluster's platform.
- `docs/DEPLOY-CONVENTION.md`: the deployment rules shared with the API repo, which gets it as a third file from the
  kickstart.
- `OIDC_UPSTREAM`: the image's nginx proxies the realm's public paths (`/realms/<realm>/` and `/resources/`, never the
  master realm or `/admin`) to Keycloak, and `OIDC_AUTHORITY` may be a path (`/realms/<realm>`) resolved against the
  page's origin (`src/config.ts`). A full-URL authority without `OIDC_UPSTREAM` works as before.
- CI renders every overlay and the example environment with kustomize.
- `.gitignore` and `.dockerignore` keep local registry logins (`registry-login.sh`, `quay.sh`) and tarballs out of git
  and the image.

### Changed
- Security headers are included per nginx location instead of per server, so Keycloak's login page keeps its own CSP
  through the proxy. `X-Forwarded-Proto` is the scheme the router or Ingress forwarded, else nginx's own.
- The footer reads "Blueprint version used to generate UI: x" and "API version connected: x" (Polish too). The
  gallery screenshots do not show the footer text, so their baselines are unchanged.
- The reference resources' lists default to 10 rows (`pageSize: 10`).
- `docs/API-CLAUDE.md`, `docs/API-KICKSTART.md`, `CLAUDE.md` "Starting a new API": a new API deploys from `deploy/`
  with `deploy/ensure-secrets.sh` as a Skaffold hook. Its Keycloak runs with `KC_PROXY_HEADERS=xforwarded` and no
  hostname, and the UI client has `rootUrl ${authBaseUrl}` with relative redirect URIs and no secret values in the
  realm file. The reference for `deploy/` is Person API 3.6.1 (`6a795fe`). `docs/API-CONTRACT.md` section 10 adds the
  sign-in pitfall.
- `blueprint-upgrade` skill: commit a subset of the staged upgrade only with `git commit -- <paths>`.

### Removed
- `k8s/` (`app.yaml`, `configmap.yaml`, `ingress.example.yaml`, `kustomization.yaml`).

### Migration
- Move the project's `k8s/` into `deploy/`: names and image into `deploy/base/app.yaml`, `skaffold.yaml` and the
  overlays (Route, Ingress, `topology-ui.yaml`), values into `deploy/base/configmap.yaml`, a host or TLS into
  `deploy/environments/<env>/`. Then delete `k8s/` and check with `kubectl kustomize deploy/overlays/<x>`.
- For sign-in on the UI's host, set `OIDC_AUTHORITY: /realms/<realm>` and `OIDC_UPSTREAM` (the Keycloak Service). The
  API's Keycloak then needs `KC_PROXY_HEADERS=xforwarded` and the UI client with `rootUrl ${authBaseUrl}` and relative
  redirect URIs. Otherwise keep the full-URL authority.
- Copy `docs/DEPLOY-CONVENTION.md` into the API repo and keep both copies identical.
- A project that kept its own footer wording keeps it (shared `common.json`); `e2e/shell.spec.ts` checks the text.
- A resource's `pageSize` stays as it is in the project's manifest; nothing to do.

## [1.2.3] - 2026-10-27

Completes the focus and scroll handling of 1.2.2, found in review of the first project on it. No migration needed.

### Fixed
- Keyboard paging no longer leaves focus on a pagination button that has scrolled off screen (a regression in 1.2.2):
  another page of a list scrolls the list card to the top and focuses it (`ResourceList`; the card is a region named
  after the resource). All list state changes keep the scroll position (`listState.ts`).
- Below `md`, a filter or search no longer jumps the page: the mobile cards opt out of scroll anchoring (`DataTable`).
- The skip link moves focus to the content without adding a `#main` history entry, which on a form with unsaved
  changes made React Router warn about a blocked unknown navigation (`AppShell`).
- Below `md`, a focused form field scrolls clear of the action bar with its label and error message, not only the
  control (`data-form-field` in `FormFields`, `ResourceForm`).
- The gallery test "the reader sees no write actions" matched the task "Renew the office lease" as a "New" link and
  failed whenever the tasks list loaded first; its locators are exact now and it checks the writer sees "New" first.

## [1.2.2] - 2026-10-27

Keyboard focus and scroll position with the sticky footer of 1.2.1. No migration needed.

### Fixed
- A focused element no longer ends up under the sticky header or footer from `md` (the document's scroll padding in
  `src/index.css`), nor, below `md`, under the form's sticky action bar, also when the field is already on screen
  (`ResourceForm` scrolls it clear on focus; the bar is marked `data-form-actions`).
- A new page opens at the top instead of at the previous page's scroll position (`ScrollRestoration` in `AppShell`);
  back and forward restore the position. A list's search, sort, filters and page size keep it; another page of the
  list starts at the top.
- The footer's status popover keeps a gap above the footer.

## [1.2.1] - 2026-10-27

Footer fixes after the first project took over 1.2.0. No migration needed; projects regenerate their screenshot
baselines (`npm run test:visual:update`).

### Changed
- The app footer sticks to the bottom of the screen, so the API status is always in view on long pages. Its height is
  `--app-footer-height` (`src/index.css`); the form's mobile action bar and the toasts sit above it.

### Fixed
- The footer's status popover keeps the 16 px page gutter at 375 px (it was 4 px from the right edge).
- The gallery's open status details show a fixed contract version, so a project's footer screenshots no longer
  change with every contract pull.

## [1.2.0] - 2026-10-27

Adds the app footer with the blueprint release and the API's status (#5). No migration needed.

### Added
- App footer (#5): the blueprint release the app was built from, the API's running version and its status (available,
  degraded with the reason, unavailable), checked every 30 s from the public Actuator endpoint `/actuator/health`;
  the version is read from `/actuator/info` when the API becomes reachable. The dev server and the image's nginx
  proxy only these two paths. Recommended for APIs in `docs/API-CONTRACT.md` "Status endpoints" and
  `docs/API-CLAUDE.md`; an API without them still works (the footer shows the contract version and only whether the
  API answers).

## [1.1.3] - 2026-10-26

Corrects a 1.1.2 fix (#3). No migration needed.

### Fixed
- Deleting from a detail page no longer shows the deleted record on the list's first render (1.1.2 said it did not,
  but the list read its cached rows while rendering): `ResourceDetail` drops the resource's cached lists before it
  navigates. The list still loads once, and the reference persons spec now fails if the record is ever drawn.
- The list's "focus the search box" navigation state is cleared after use, so a reload does not move focus again.

## [1.1.2] - 2026-10-26

Fixes from reviewing the 1.1.1 upgrade of person-ui-v2 (#3). No migration needed.

### Fixed
- Relation and country pickers look like the other inputs: input border in the light theme, no hover fill, and a
  filter's "Any" in the normal text colour (only a placeholder is muted); shared `pickerTriggerClass`.
- Deleting from a detail page puts focus in the list's search box (was the page body), and the list loads once
  without showing the deleted record (the resource's cached lists are dropped as the detail page unmounts).
- `ResourceForm` `confirmLeave` (default true): the gallery's second form does not ask, so two dirty forms no longer
  make react-router warn.

## [1.1.1] - 2026-10-26

Fixes from validating 1.1.0 on a new project (person-ui-v2, #3). No migration needed.

### Fixed
- Deleting from a detail page no longer fetches the deleted record again (404): `ResourceDetail` calls `onDeleted`
  once the page has unmounted.
- After deleting the last row from the row menu, focus goes to the search box instead of the page body
  (`ConfirmDialog` `fallbackFocus`, passed through `useDeleteRecord`).
- A form registers its unsaved-changes blocker only while it has unsaved changes, so a page with two forms (the
  gallery) no longer makes react-router warn.
- Relation and country pickers have a transparent background like the other inputs (they looked disabled in the
  light theme).
- E2E support: `openAs` waits up to 15 s for the OIDC round trip; `expectAccessible` waits for dialog animations; the
  desktop and mobile projects allow 10 s per assertion and 60 s per test.
- Reference specs (`crud-resource` examples): mobile card assertions match the D3 card; waits for the rendered list
  state between quick filter, chip and sort changes.

### Changed
- `crud-ui-init`: also sets the ingress example's API backend, regenerates the app shell screenshots after naming the
  app, and says where the README intro ends.
- `crud-resource`: a related list or test that needs a resource not built yet waits for it; `wiring.md` explains the
  URL-before-render race; the examples README shows the `HOME` lines of `e2e/shell.spec.ts` for a first resource,
  and the sign-in callback test is marked `HOME`.

## [1.1.0] - 2026-10-26

Claude Code tooling (issue #1, step P3). No migration needed.

### Added
- Context7 MCP server in `.mcp.json` (current docs of the stack's libraries); `CLAUDE.md` asks to check it before
  using a library API not yet used in the repo.
- Hook `.claude/hooks/lint.sh`: ESLint on each edited TypeScript file, next to the typecheck.
- Evals in the skill-creator format for the `crud-resource` skill (`.claude/skills/crud-resource/evals/`) and the
  `contract-auditor` agent (`.claude/agents/evals/contract-auditor/`), on fixture contracts in
  `src/test/fixtures/contract/`; README "Skill evals" says how to run them after editing a skill.
- README "Claude Code setup" with the recommended plugins (`frontend-design`, `pr-review-toolkit`, `skill-creator`,
  `spring-boot-template` for API repos).
- `.claude/worktrees/` (Claude Code worktrees, e.g. eval runs) is ignored by git and ESLint; `eslint .` failed on them.

### Changed
- Renovate raises the ranges in `package.json` with each update (`rangeStrategy: bump`), so they name the tested
  minimum instead of moving only the lockfile.

### Fixed
- `contract-auditor` puts the per-resource verdict lines first, with nothing before them (found by its evals).

## [1.0.0] - 2026-10-26

The modern look, the production image and the upgrade path (issue #1, steps D1-P2).

### Added
- Theme tokens in `src/styles/theme.css`: one brand colour (calm blue) with tinted neutrals, layered surfaces in
  light and dark, `success`/`warning`/`info` status colours, radius, shadow and type scales; Inter Variable,
  self-hosted, with tabular numbers in tables and number inputs. Visual rules in `docs/DESIGN.md`.
- Dev-only component gallery at `/__gallery` on the persons/tasks fixtures (no env, API or login; not in the build).
- App shell on the shadcn Sidebar (collapsible to icons, sheet below `lg`, Cmd/Ctrl+B), app mark, breadcrumbs from
  the route and the manifest's `display`, user menu holding language, theme and logout.
- `ResourceList` and `ResourceDetail`: list card with toolbar, record count, active-filter chips, sticky header and a
  row menu for writers; detail with section cards and related lists in cards. `EmptyState` and layout-shaped
  skeletons. Form groups as section cards with a sticky action bar below `md`.
- Manifest: `detail.status` (a badge next to the record name); badge variants `success`, `warning`, `info`.
- `useDeleteRecord`: delete with confirmation shared by list and detail.
- Screenshot tests of every gallery section (`npm run test:visual`, Playwright image, docker or podman) and axe on
  the gallery and every e2e page (`expectAccessible`); CircleCI job `gallery`.
- `ui-reviewer` checks visual quality against `docs/DESIGN.md` and the gallery.
- Production image (`Dockerfile`, unprivileged nginx): runtime configuration in `/config.js` written from container
  environment variables, `/api` proxied to `API_UPSTREAM`, CSP and security headers; `k8s/`, `skaffold.yaml`,
  CircleCI job `image`.
- Blueprint versioning: this changelog, `.blueprint-version` written by `crud-ui-init`, `docs/UPGRADE.md`, the
  `blueprint-upgrade` skill and `scripts/blueprint-upgrade.sh`.
- Renovate (`renovate.json`): grouped weekly updates, automerge of dev dependency patches with green CI;
  `npm audit --audit-level=high` in the CircleCI job `build`.

### Changed
- OIDC settings are read through `src/config.ts` (`/config.js` in the image, `.env.local` in dev).
- `src/api/sources.ts`: every resource is registered and each line also carries `getKey` (the breadcrumbs use it).
- `crud-ui-init` asks for a brand colour, project name and image name.
- orval 8.45 (security fix in its dependencies).

### Removed
- `DetailList`, `LanguageSwitcher` and `ThemeToggle` (replaced by `ResourceDetail` and the user menu).

### Migration
- Rebuild each feature's list and detail pages on `ResourceList` / `ResourceDetail`, following
  `.claude/skills/crud-resource/references/examples/` (a list or detail page is about 35 lines).
- Add `getKey` to every line of `src/api/sources.ts` and register every resource there.
- Read OIDC settings only through `src/config.ts`; set `OIDC_*` and `API_UPSTREAM` for the image (README "Deploy").
- Regenerate the screenshot baselines (`npm run test:visual:update`) and add `expectAccessible` to resource specs.

## [0.9.0] - 2026-10-24

The blueprint before the modern look (also tagged `stable-1.0`): manifest-driven CRUD screens, OIDC login, Polish
and English, the `crud-ui-init` and `crud-resource` skills and the API kickstart. Projects created before versioning
record this version.

[Unreleased]: https://github.com/mmartofel/crud-ui-blueprint/compare/v2.1.3...HEAD
[2.1.3]: https://github.com/mmartofel/crud-ui-blueprint/compare/v2.1.2...v2.1.3
[2.1.2]: https://github.com/mmartofel/crud-ui-blueprint/compare/v2.1.1...v2.1.2
[2.1.1]: https://github.com/mmartofel/crud-ui-blueprint/compare/v2.1.0...v2.1.1
[2.1.0]: https://github.com/mmartofel/crud-ui-blueprint/compare/v2.0.4...v2.1.0
[2.0.4]: https://github.com/mmartofel/crud-ui-blueprint/compare/v2.0.3...v2.0.4
[2.0.3]: https://github.com/mmartofel/crud-ui-blueprint/compare/v2.0.2...v2.0.3
[2.0.2]: https://github.com/mmartofel/crud-ui-blueprint/compare/v2.0.1...v2.0.2
[2.0.1]: https://github.com/mmartofel/crud-ui-blueprint/compare/v2.0.0...v2.0.1
[2.0.0]: https://github.com/mmartofel/crud-ui-blueprint/compare/v1.2.3...v2.0.0
[1.2.3]: https://github.com/mmartofel/crud-ui-blueprint/compare/v1.2.2...v1.2.3
[1.2.2]: https://github.com/mmartofel/crud-ui-blueprint/compare/v1.2.1...v1.2.2
[1.2.1]: https://github.com/mmartofel/crud-ui-blueprint/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/mmartofel/crud-ui-blueprint/compare/v1.1.3...v1.2.0
[1.1.3]: https://github.com/mmartofel/crud-ui-blueprint/compare/v1.1.2...v1.1.3
[1.1.2]: https://github.com/mmartofel/crud-ui-blueprint/compare/v1.1.1...v1.1.2
[1.1.1]: https://github.com/mmartofel/crud-ui-blueprint/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/mmartofel/crud-ui-blueprint/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/mmartofel/crud-ui-blueprint/compare/v0.9.0...v1.0.0
[0.9.0]: https://github.com/mmartofel/crud-ui-blueprint/releases/tag/v0.9.0
