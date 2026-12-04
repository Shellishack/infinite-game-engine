# Executable bootstrap and runtime code

The three new clients import their own `game/definition.js` and execute the same action reducers and fixed-step ticks as the host. `createClientRuntime` also supports standalone execution. Co-op clients predict pending actions, advance at most two ticks ahead, and rebuild from authoritative snapshots. Per-player receipt acknowledgements reconcile rejected/contested actions and reconnect resubmissions without applying rewards twice. Credentials and generation context stay on the host.

## Bootstrap compiler

`npm run bootstrap` assembles reusable modules declared in `engine.project.json`, compiles game-owned logic sources, executes designer-authored scenarios on both host and client, runs the project's tests/build, and writes the source-pinned package. Compiled artifacts are in `.bootstrap/logic.json` and `.bootstrap/game-package.json`.

The initial reusable executable modules are `rest` and `activity-count`. Each new game includes them; **R** runs the compiled `rest:recover` action. Common inventory/spatial/action dispatch helpers remain normal engine modules; each game's farming, production, survival and progression rules remain project-owned.

An optional `logicSource` points to game-owned JSON with `{commonModules, modules}`. Each custom module contains `{id, actions, policy, source}`. Action names use `module-id:action-name`. Source exports `init`, `act`, `tick`, or `migrate` functions with `(ctx, sdk)` parameters.

For generation, configure a process harness advertising `logic`, then run from the game directory:

```sh
node ../../engine/scripts/bootstrap-project.mjs --generate bootstrap-request.txt --verify
```

The compiler sends the project-owned `gameplay.md`, request, supported common modules, designer capabilities and validation scenarios to the harness. It validates and executes the returned mechanics before packaging. Generated custom modules require designer-authored `logicChecks`; generating a whole client/scaffold remains the editor skill's authoring step. The compiler is for executable game modules, not arbitrary ambient JavaScript projects.

Example descriptor:

```json
{
  "commonModules": ["rest", "activity-count"],
  "logicPolicy": {"energy": true, "items": [], "maxGrant": 0},
  "logicChecks": [{"name": "rest", "stamina": 40,
    "actions": [{"kind": "rest:recover"}], "expectedStamina": 44}]
}
```

## Isolated code API v1

Source is parsed and interpreted; it is never executed through `eval`, `Function`, a Node VM, or a worker with ambient JavaScript access. Only API exports, local variables, plain JSON expressions, conditionals, bounded array iteration, instruction-limited loops, and deterministic Math methods are supported. No imports, async work, functions as data, nested functions, prototype access, snapshot writes or ambient globals are accepted.

Executions have 10,000 instructions, 64 API calls, bounded collections/strings/snapshots, and cancellation checks. Artifacts carry a format, API version, kind, source and SHA-256 identity. Host and browser use the same interpreter.

Rules receive copied state, player/action data, fixed time and module-local values. The SDK offers `require`, `get`, `set`, `energy`, `spend`, `give`, and `event`. Saves and arbitrary state mutation are unavailable. Item and energy capabilities are declared explicitly; grant totals are bounded. Module state, inventory and events commit only after successful execution. Faulty tick hooks are disabled after three failures while the base game continues.

Behavior source exports only `run(ctx, sdk)`. It reads a copied agent, nearby entities, visible player positions and bounded story/calendar facts. `sdk.intent` returns up to four intentions. The game's `agentAct` validates the complete batch on a copy before committing it. Current Homestead residents and Zombie Survival survivors/zombies accept bounded movement, dialogue or idle intentions. Automation currently has no agent entities. No behavior may transfer items, grant rewards, overwrite relationships or mutate player health. Three failed executions restore authored behavior.

```js
export function run(ctx, sdk) {
  if (ctx.agent.x < 9) sdk.intent({kind: "move", dx: 1, dz: 0});
  sdk.intent({kind: "say", text: "We can build this village together."});
}
```

## Runtime generation and extensions

The game menu's **Rules and agents** tool submits code jobs through the host. Advertise `behavior` for agent generation and `logic` for extensions, separately from media capabilities. Jobs are persisted, cancellable, restart-aware, and staged for explicit host acceptance. Host acceptance is part of this product's versioned publication workflow.

`POST /api/code/submit` takes `{worldId, token, kind: "behavior"|"rules", target?, prompt}`. `POST /api/code/command` takes `{worldId, token, kind: "accept"|"cancel"|"rollback", id?}`. Tokens and private job prompts are excluded from snapshots and packages.

Rule extensions compile namespaced modules, check designer capability limits, run bootstrap checks plus extension scenarios, and validate module-local migrations. Acceptance rechecks the base revision and module hash, migrates the current world, and increments its rules revision atomically. Clients receive the new executable modules through authoritative snapshots. Rollback restores prior modules as another monotonically increasing revision, preserving inventories and base gameplay state. Content/media jobs submitted against an older rules revision cannot publish.

The present extension SDK adds/replaces compiled modules within project-defined capabilities; it does not hot-replace arbitrary authored JavaScript, renderer code or database schemas. Those changes require an editor rebuild and separately authored migrations.

## Verification

`npm test` includes interpreter isolation/budget tests, generated bootstrap mechanics, client/server parity, contested inventory/reconnect receipts, behavior validation/fallback, stale/cancelled jobs, persistent extensions and rollback. `node scripts/check-code-runtime.mjs` runs the actual Homestead client against an isolated deterministic harness fixture, introduces transport latency, and exercises agent generation/acceptance/execution and a new rule action with rollback. It makes no live provider request. Live generation requires a compatible connected harness.
