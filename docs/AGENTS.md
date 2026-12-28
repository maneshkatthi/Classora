# Classora development instructions

Read PROJECT_CONTEXT.md, FEATURES.md, API_PLAN.md and ROADMAP.md before starting. Follow applicable repository instructions and the user's current request.

## First session

Audit the existing frontend first. Leave files unchanged during the audit. Inspect Git status, manifests, routes, components, mock data, API clients, auth assumptions and environment variable names. Never print secret values. Identify any backend code actually present.

Return a table mapping screen, action, source path, current behaviour, proposed API and missing work. Include a proposed database model, risks and an ordered implementation plan. Label assumptions and cite real paths. Stop after the report for this initial audit.

## During implementation

Follow [Admin scope](FEATURES.md#admin) and [the route and API boundaries](API_PLAN.md#admin-boundaries). Exactly four cards on one page. Never add an Admin feature without explicit owner approval. Older Admin plans and reviews do not authorize additional work.

Preserve the existing layout, colours, animations and interaction patterns. Reuse components and match the installed framework. Keep changes scoped. Protect local edits. Avoid introducing dependencies without a clear need.

Keep privileged credentials server-side. Enforce CR and Admin permissions on the server. Never run destructive operations against live data during testing. Use an isolated test environment. Report changed files, tests run, results and remaining gaps. Update contracts when implementation differs.
