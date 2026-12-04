# Browser acceptance before trusting gameplay

Projects declare an implemented engine acceptance profile in `engine.project.json`. Infinite Automation now requires `{ "e2e": { "suite": "platformer", "required": true } }`. The initial built-in profile is platformer; other gameplay types must supply an appropriate profile before claiming the same acceptance coverage.

`npm run bootstrap` compiles logic, runs rule tests, builds the real client, and launches that client against an isolated authoritative server. It exercises short A/D taps, reliable physical-key release, Space-only jumping, jumping while walking, stopping in midair, focus loss, continuous rendered movement, delayed network updates, and compatible presentation resource loading. A failed assertion or browser exception aborts packaging.

The result is `.bootstrap/e2e.json`. Its fingerprint includes game sources, compiled client files, and shared engine server/client source. A changed or missing report prevents packaging and loading a verified project. The report is build evidence, not a guarantee about untested mechanics or every possible generated story.

For a project using this profile, generated regions, asset previews, executable rule/behavior previews, and community imports are tested in an isolated candidate world before publication. The real world continues running; candidate resources may be cached, but its region or preview is not committed until the browser passes. Existing dependency, cancellation, schema, collision, economy and progression checks still apply. Browser failure leaves prior accepted content in place.

The runner lives in `src/verification.js`, independently of game-owned control code. Chrome and the engine's Playwright dependency must be available on the validating host. Missing browser support fails the gate explicitly. Verification does not call a generation provider; tests use authored resources and bounded fixture/candidate data.

Run `npm test` for release reconciliation, stale verification, and failed-publication regressions. `node scripts/check-publication-gate.mjs` proves that a generated Automation region remains unpublished until its real browser checks succeed. `npm run test:platformer` exercises additional platform collisions, opposing keys, menus and view controls.

A trusted local game can declare a title-specific scenario with `"e2e": { "suite": "project", "required": true, "runner": "game/verification.ts" }`. The runner exports `verify` and receives a fresh browser, the isolated engine URL and a read-only save accessor. Candidate verification stages candidate state in the same isolated service. The runner must throw on failed game or resource checks and return the names of completed checks. The engine records the result under its normal fingerprint gate. Web clients and generated content cannot choose the runner.
