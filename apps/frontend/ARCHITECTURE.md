# Frontend architecture

The frontend is organised by domain: each feature keeps its UI, state and API calls together.

```
src/
  index.tsx   entry point
  app/        composition: shell/ (titlebar, sidebar, layouts, settings screen, URL
              dialogs, page transitions), runtime/ (bootstrap, window gate, global listeners), and at the top
              App, AppRoot, AppRouter, routePatterns.ts and app.css
  platform/   the Tauri side: bindings/ (generated), ipc/ (commands, events), window/
  features/   one folder per domain: instance, content, plugins, settings, java, errors, ...
  shared/     code that knows nothing about Aether, one module per folder:
              ui-kit/  components, their hooks and types (see "Inside shared")
              i18n/    dictionaries, I18nProvider, useTranslation, i18n error messages
              log/     logError, logDebug and the debug flag
              format/  dayjs, bytes, time
              dialogs/ the global dialog store and its renderer
              utils/   stateless helpers: cn, debounce, noop, isNil, PartialBy, ...
              clipboard/ copying text and the "copied" feedback
              markdown/ search-params/ settings-layout/ query/
```

## Terms

- **Module**: a folder with a public `index.ts`. Every `features/<name>` is a module, and so
  are `platform/<name>`, `shared/<name>`, `app/shell` and `app/runtime`.
- **Folders with fixed names** inside a feature: `api/`, `model/`, `lib/`, `ui/` (see
  below). A feature has no other folders.

## Rules

1. Imports go one way: `app → features → platform, shared`. `platform` and `shared` never
   import `features` or `app`; features never import `app`.
2. Another module is imported only through its `index.ts` (`@/features/instance`,
   `@/platform/ipc`, `@/app/shell`). Inside a module, imports are relative and point at
   files, not at the module's own index. The one exception is `platform/bindings`: it is
   generated, every file exports `commands` and `events`, so it is imported per domain
   (`@/platform/bindings/instance`). `bindings/errors` holds only types: the error every
   command throws and its parts.
3. Modules form no cycles, type-only imports included. If two features need each other,
   move the shared part down or let `app/runtime` coordinate them.
4. `invoke` and `listen` are called only in `platform/` and in a feature's `api/`. Other
   Tauri calls (plugins such as the file dialog or the opener, the window API) go to `api/`
   or stay in the code that uses them (a file picker in `ui/`, the window theme in
   `lib/useGlobalColorMode`), never in `model/`: `model/` is plain code. Type imports from
   `@tauri-apps/*` are fine anywhere, and so is anything in tests.
5. A feature exports its entry points (a page, a dialog, a settings pane) through
   `index.ts`; `app` decides where they appear (routes in `app/AppRouter.tsx`, screens in
   `app/shell`). A page of one domain lives in its feature (`instance-list`, the home page;
   `instance-page`; `content-page`); a page that assembles several domains belongs to `app/shell`.
6. No ports or interfaces until something has a second implementation.
7. `shared/` knows nothing about Aether: no `platform/`, no domain types. What describes the
   launcher (backend errors, routes of a domain) lives in a feature, even when every feature
   uses it (`features/errors`, `INSTANCE_ROUTES` in `features/instance`).
8. `shared/ui-kit` imports only `shared/utils`. The few texts it renders itself (close,
   pagination, empty table) come from `UiKitLabelsProvider`, which `app/runtime` fills from
   i18n.
9. A backend error is built for the user only by `getTranslatedError`, from the code, typed
   arguments (id, path, URL without query, version, status, limit), translatable reasons
   (`reason`) and the category of the cause (`cause`). Raw backend text may reach the
   frontend only as `cause: { type: "unknown", details }`, and only `ErrorDetails` shows it:
   collapsed when a category exists, open (3 lines) when there is none
   (`application.INTERNAL`). Raw text is never substituted into `errors.*` templates
   (`{{details}}`, `{{message}}`, `{{error}}` are banned by a test). An argument naming a
   kind of thing (`field`, `entityType`) is a code, translated by `errors.<type>.field.*` or
   `errors.<type>.entityType.*`, in the error and in its reason alike.

## URL dialogs

A dialog the URL opens and closes is added in four places:

- a bridge in `app/shell/dialogs` watches the URL and shows the dialog with `showUrlDialog`,
  so that Back and navigation leave it to the bridge;
- the dialog spreads its props into `<Dialog>`;
- for a `?modal=` dialog, the constant lives in its feature (`CREATE_INSTANCE_MODAL`); a
  dialog with a route of its own has the route patterns there instead;
- the bridge is called from `DialogUrlBridge`.

## Page transitions

`app/shell/transitions` flies the picture of an instance between pages. No import shows what it
takes from the DOM: a place of an instance is marked `data-flight-scope={id}` and what flies in
it `data-flight="picture|island|title"`; `data-flight-cover` marks a sticky bar the pictures go
under, `data-page` the area of the page.

## Inside a feature

A feature has the same shape everywhere: `index.ts` at the root, every other file in one of
the folders below. The folder tells what kind of file it is.

| Folder     | Holds                                                                                                                                                                                                                                 |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts` | the public API: what other modules may use, nothing more                                                                                                                                                                              |
| `api/`     | everything that talks to the backend: queries, mutations, query keys, event listeners on top of `platform/ipc`, even when named `use*`; also functions that call Tauri plugins (`browseJavaInstallation`, `openTranslationInBrowser`) |
| `model/`   | plain TypeScript without JSX and without Tauri calls: types, constants, pure functions, mappers, stores and contexts                                                                                                                  |
| `lib/`     | Solid primitives that serve components (`use*`, `create*`): form handlers, table data, actions; nothing that talks to the backend                                                                                                     |
| `ui/`      | components, including the feature's pages, dialogs and panes, and anything else that renders JSX: table columns, a function that shows a toast, tab builders                                                                          |

- No other folders, no files at the root besides `index.ts`, no nesting: the path is always
  `features/<name>/<folder>/<file>`. The only exception is `__tests__/` next to the files it
  covers.
- Which folder, by file:
  - calls `platform/ipc` or a Tauri plugin → `api/` (a component or a `lib/` primitive may
    call a plugin itself);
  - `.tsx` that builds markup → `ui/`. A component is PascalCase and the file exports only
    components (`InstancePage`); what renders but is not a component (table columns, a toast,
    a tab builder) is camelCase with a `create` or `show` prefix, named after its main export
    (`createContentTableColumns`, `showUpdateAvailable`);
  - starts with `use` or `create` and is neither of the above → `lib/`;
  - anything else (types, pure functions, mappers, stores) → `model/`.
- `lib/` holds nothing else: a helper without reactivity goes to `model/`, a component to
  `ui/`. The check enforces the file names (see below).
- The folders tell what kind of file it is, they are not layers: they may import each other
  without cycles (`lib/createContentTable.tsx` takes its columns from `ui/`, a tab list in
  `model/` names the tab components). JSX inside a hook stays in the hook
  (`lib/useInstanceActions.tsx`, `api/contentMutations.tsx`).
- The role of a component shows in its name, not in a folder: `InstancePage.tsx`,
  `InstanceSettingsDialog.tsx`, `JavaPane.tsx`.
- Create a folder only when there is something to put in it; a small feature may have
  just `api/` and `ui/`.

## Splitting a domain

When one folder of a feature grows past ~15 files, or a topic inside it collects ~8 files,
that topic becomes a feature of its own, named `<domain>-<part>`:

```
features/instance/            the base: what the parts share
features/instance-settings/   launch settings: schemas, fields, forms
features/instance-defaults/   default launch settings and their pane
features/instance-pack/       the update of an instance's modpack and the files it left a choice in
features/instance-edit/       the settings dialog of one instance
features/instance-create/
features/instance-import/
features/instance-page/
features/instance-list/       the home page: the list of instances
features/instance-groups/     the groups the user makes of instances: queries and dialog
```

- Parts depend on the base; the base never imports its parts.
- Parts may import each other, one way only: no cycles. `app` places their entry points.
- If two parts need the same thing, it moves into the base.
- The size limits are a guide: split when it makes the code easier to follow.

In the code: `plugins` is the base (queries, models, cards, actions), `plugins-settings` is
the settings tab of one plugin, `plugins-install` previews and installs plugins from GitHub
or a local archive, `plugins-manager` is the settings pane with the list and details; it
shows the tab from `plugins-settings` and the views from `plugins-install`. The settings
dialog in `instance-edit` and the pane in `instance-defaults` both use the forms from
`instance-settings`. `InstancePage` is a part of its own because it shows the content of
an instance, and content depends on the base.

Example:

```
features/instance/
  index.ts                      export * from './api/instanceQueries'; ...
  api/
    instanceQueries.ts          useInstances, useInstance, useEditInstance
    instanceLaunch.ts           useLaunchInstance, useStopInstance
    instanceQueryKeys.ts
    useInstanceEventsListener.ts
  model/
    instance.ts                 Instance type
    instanceMappers.ts          dto → Instance
    formatTimePlayed.ts
  lib/
    useInstanceActions.tsx      launch/stop/remove with confirmations, used by several components
  ui/
    InstanceCard.tsx            used by features/instance-list
    InstanceHeaderInfo.tsx
    InstanceIcon.tsx
    InstancePlayButton.tsx

features/instance-edit/
  index.ts                      export * from './ui/InstanceSettingsDialog';
  model/
    instanceSettingsConverter.ts
  lib/
    useJavaAndMemorySettingsHandler.ts
  ui/
    InstanceSettingsDialog.tsx  exported through index.ts, shown by a URL bridge in app/shell
    GeneralTab.tsx
    JavaAndMemoryTab.tsx        renders JavaAndMemorySettingsForm from instance-settings

features/java/                  a small feature: only the folders it needs
  index.ts
  api/
    javaQueries.ts
    useJavaEventsListener.ts
  ui/
    JavaPane.tsx                exported through index.ts, placed on the settings screen by app/shell
```

## Inside shared

A shared module covers one topic and stays small, so it is flat: `index.ts` and its files
next to it, `__tests__/` aside. File names follow the kind of file: a `.tsx` is a component
in PascalCase (`MarkdownRenderer.tsx`) or a `create`/`show` builder, a `.ts` is camelCase
(`parseMarkdown.ts`).

- A new helper goes to the module of its topic. `utils/` takes only stateless helpers that
  know no other module (`cn`, `debounce`, `isNil`); anything with state (`log/` and its
  debug flag) or a topic of its own gets its own module.
- "Is there a value at all" is `isNil(x)`, not `== null` or a pair of checks; a value to
  use instead is `??`. A check for exactly `null` or `undefined` stays `===`.
- `ui-kit/` is the one big module, so it has fixed folders, like a feature:

| Folder        | Holds                                                                             |
| ------------- | --------------------------------------------------------------------------------- |
| `primitives/` | components that wrap Kobalte (`Button`, `Dialog`, `Select`), plus `UiKitLabels`   |
| `composite/`  | components built from primitives (`CombinedSelect`, `IconButton`, `SkeletonList`) |
| `lib/`        | `use*`/`create*` primitives (`useIsOverflow`)                                     |
| `model/`      | types and plain code without JSX (`Option`, `TabConfig`, `appTableFeatures`)      |

## Conventions

These apply to new and edited code; older code is brought in line when a file is touched anyway.

### Query keys and the cache

- The keys of a feature are in `api/<domain>QueryKeys.ts`:
  `export const <domain>Keys = { all: ['<domain>'] as const, list: () => [...<domain>Keys.all, 'list'] as const, … }`.
  Segments are camelCase.
- Cache methods of the query client (`invalidateQueries`, `setQueryData`, `getQueryData`, `removeQueries`) are called in `api/` only, with keys from the factory, never with a hand-built key. When the same call is needed in more than one place, it gets a function in the `<domain>Cache` object from `api/<domain>Cache.ts` (`accountCache.invalidate.list(queryClient)`).
- Example: `features/account/api/accountQueryKeys.ts` and `accountCache.ts`.

### Mutation errors

- Every `useMutation` in `api/` gets `onError: (err) => showError({ title: t('<ns>.<verb>Error'), err, t })`, unless the form shows that error itself (a validation error next to its field).
- The title key is `<verb>Error`. `<x>Failed` is only for the text of a loading state.
- Example: `features/account/api/accountQueries.ts`.

### Busy state and writes before a mutation

- Disable a button with the state the library already keeps: `form.isSubmitting` for a form, `isPending` for one mutation. No hand-made flag beside them.
- Do not add an early return on `form.isSubmitting` to the submit handler: the second submit that returns early turns the flag off while the first one still runs.
- A mutation holds the writes made before it in the same tick. A write that must show while it runs (a dialog closing before a long import) goes through `onFlush`.
- Example: `features/instance-import/ui/ImportInstanceForm.tsx`.

### i18n keys

- Key segments are camelCase. UPPER_SNAKE is only for backend error codes in `errors.<domain>.<CODE>`; they match `#[serde(tag = "code", rename_all = "SCREAMING_SNAKE_CASE")]` in the DTO.
- A segment that equals a value of a backend enum keeps that value's case, so the key can be built from the value.  `errors.<domain>` is one: the domain is a value of `FrontendError` (`app_settings`, `file_watcher`, `game_log`).
- Check: `shared/i18n/__tests__/keyFormat.test.ts`. Under `errors.<domain>` any depth may be UPPER_SNAKE; elsewhere the parent of enum-value segments must be listed in `ENUM_VALUE_PARENTS` there.

### Tests

- A test lives in `__tests__/` next to the code it covers, named `<file>.test.ts(x)` after the file it covers, or after the invariant it checks when it covers no single file (`keyFormat.test.ts`).
- A test is `it(...)`, never `test(...)`; `vitest/consistent-test-it` in `.oxlintrc.json` enforces it. The description says what happens (`it('keeps stored values of the right type')`); the wording is not checked.
- Shared test helpers live in `src/test/` and are imported as `@/test/<file>`. Only tests import them; `test-helpers-only-in-tests` in `.dependency-cruiser.cjs` enforces it.

### Form schemas

- A form schema is `export const <Name>Schema` in `model/<name>Schema.ts`.
- Every message is an i18n key, not finished text, made with `createI18nError(key, values?)`; the
  form translates it with `translateFormError(t, message)`, both from `@/shared/i18n`.
- `ui/` does not parse a schema (`v.safeParse`); it calls a function from `model/`.
- Example: `features/instance-settings/model/windowSettingsSchema.ts`.

### Mappers and event listeners

- A mapper is named `<source>To<Target>`. Dto ↔ model conversion lives in `model/<x>Mappers.ts`, model ↔ form in `model/<x>Converter.ts`.
- A hook that listens to a whole backend event (`<Domain>EventDto`) is `use<Domain>EventsListener`, in `api/`. It listens through `useEventListener` from `platform/ipc`, which drops an event whose `seq` it has seen. A hook that also needs the state the backend holds on mount uses `useSnapshotListener`, which takes the snapshot only after the listener is registered. One that only invalidates queries uses `useReadyEventListener` and invalidates once more when it is ready (`useJavaEventsListener`). A hook that reacts to one part of an event is named for what it does (`useLaunchStateListener`).

## Checks

The checks cover every file under `src/`.

- oxlint (`bun lint:code`, also shown in the editor): core ESLint, TypeScript, vitest, jsx-a11y and
  react rules, plus the import boundaries: no deep imports into another module, no `@/app`
  outside `app/`, no feature imports from `shared/` or `platform/`, no `platform/` in
  `shared/`, nothing but `shared/utils` in `shared/ui-kit`, no `@tauri-apps/*` (except types, static or `import('...')`)
  in a feature's `model/`, no `platform/bindings` (the generated `*Dto`) in a feature's `ui/`
  and `lib/` or in `app/`: they use the aliases from `model/`; `api/`, `model/` and
  `platform/ipc` import the Dto. Config: `.oxlintrc.json`.
- oxfmt (`bun lint:format`, `bun format` to write): formatting and import order. Config:
  `.oxfmtrc.json`.
- ESLint (`bun lint:eslint`): only the rules oxlint cannot run — sonarjs, solid,
  better-tailwindcss, `perfectionist/sort-exports`,
  `padding-line-between-statements` and the template-literal form of a dynamic
  `@tauri-apps` import in `model/`. Config: `eslint.config.js`.
- dependency-cruiser (`bun lint:arch`): the layout of `src/`, cycles, layer direction, relative
  imports across features, public API of features and modules, a domain base importing its
  parts, feature and shared folders and file names, `app` modules importing the
  composition root.
  Config: `.dependency-cruiser.cjs`. Its cycle check works on files, so
  `scripts/check-module-cycles.ts` (part of `lint:arch`) also checks the graph of modules,
  type-only imports included.
- knip (`bun lint:unused`): unused files, exports and dependencies, and imports missing from `package.json`; it also finds a file
  that imports nothing and that nothing imports, which the layout check cannot see. An export
  used only in its own file loses `export`. Exceptions, config in `knip.jsonc`:
  - `shared/ui-kit/index.ts` is an entry: ui-kit is a library, its index is its API whether
    the app uses all of it or not;
  - an alias over a `*Dto` is where the Dto will become a domain type, so it stays while
    unused: it is marked `/** @public */`, and a file of such aliases that nothing imports yet
    is listed in `ignoreFiles`. The same tag keeps a debug helper (`jsonify`).
- All checks run in pre-commit (lefthook) and in CI.
- `bun arch:graph` writes a module-level dependency graph to `arch-graph.mmd` (Mermaid;
  paste it into any Mermaid viewer).

## Storybook

Components of `shared/ui-kit` are shown in Storybook, and so are feature components that
are worth looking at on their own (`ContentProvidersView`, `DiskUsage`), with
`title: '<module>/<Name>'`. `preview.tsx` also provides i18n and a query client, so such a
component needs no mocks of its own.

- A story sits beside its component as `<Name>.stories.tsx` (`primitives/Button.stories.tsx`),
  CSF3, `Meta`/`StoryObj` from `storybook-solidjs-vite`, `title: 'ui-kit/<Name>'`, one story
  per state. State a story needs goes into `render`. The file-name checks accept
  `*.stories.tsx` wherever a component of that kind may be. A story imports like the
  component it sits next to (inside `ui-kit` only `shared/utils`, relative imports for its
  own module).
- `.storybook/` in `apps/frontend` holds the config (`main.ts`) and `preview.tsx`, which
  loads `app.css` and wraps every story in the app theme (the toolbar switches dark and
  light). It is type-checked by `lint:types` and linted by `lint:code` and `lint:eslint`, but is not part of
  `src/`, so the layout checks do not see it.
- `bun storybook` runs it on port 6006, `bun build-storybook` builds `storybook-static/`
  (ignored by git).
- knip takes `.storybook/main.ts` and the stories as entries (its Storybook plugin).
