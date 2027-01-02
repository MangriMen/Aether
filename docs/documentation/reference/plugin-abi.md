# Plugin ABI reference

**Product version:** 0.10.5
**Updated:** 2026-11-21
**Owner:** core team
**Status:** current

## Purpose

Describes the binary contract between Aether and its WebAssembly plugins: the manifest, the capabilities file, the wire format, the host functions a plugin may call, and the exports the host calls. This page targets plugin authors and anyone building a host that must stay compatible.

The ABI version is `0.5.0`, published by the `aether-core-plugin-api` crate.

## Schema

| Field | Value |
|---|---|
| ABI version | `0.5.0` |
| Runtime | Extism (WebAssembly) |
| Wire format | MessagePack, structs as maps keyed by field name |
| Field naming | `camelCase` |
| Enum naming | `camelCase` values, `{"type": …, "data": …}` for enums with data |
| Manifest file | `plugin.json` |
| Capabilities file | `capabilities.json` |
| Config keys | `aether.pluginId`, `aether.apiVersion` |

## Manifest

`plugin.json` has four required sections and no additional properties.

```json
{
  "metadata": {
    "id": "example-provider",
    "name": "Example Provider",
    "version": "1.2.0",
    "authors": ["Example Author"],
    "description": "Serves content from example.com",
    "license": "MIT"
  },
  "runtime": {
    "allowedHosts": ["api.example.com"]
  },
  "load": {
    "type": "extism",
    "file": "plugin.wasm",
    "memoryLimit": 268435456
  },
  "api": {
    "version": "^0.5",
    "hostFunctions": ["log", "http_get", "download_to_cache"]
  }
}
```

### `metadata`

| Field | Type | Required | Constraint |
|---|---|---|---|
| `id` | `string` | yes | `^[a-z0-9][a-z0-9_\-]*$` |
| `name` | `string` | yes | — |
| `version` | `string` | yes | SemVer |
| `authors` | `string[]` | no | Default `[]` |
| `description` | `string \| null` | no | — |
| `license` | `string \| null` | no | — |

### `runtime`

| Field | Type | Required | Constraint |
|---|---|---|---|
| `allowedHosts` | `string[]` | no | Default `[]` |
| `allowedPaths` | `[string, string][]` | no | Ignored; the launcher logs a warning |

`allowedPaths` is kept so that older manifests still load. Folders are granted by the user in the plugin's settings, not by the manifest.

### `load`

| Field | Type | Required | Constraint |
|---|---|---|---|
| `type` | `"extism"` | yes | Only value |
| `file` | `string` | yes | Path relative to the plugin root |
| `memoryLimit` | `integer \| null` | no | Bytes; default `null` means 256 MiB |

### `api`

| Field | Type | Required | Constraint |
|---|---|---|---|
| `version` | `string` | yes | SemVer requirement |
| `hostFunctions` | `string[]` | yes | Import names without the `extism:host/user` namespace |

`hostFunctions` is required. A manifest without it is reported as incompatible, and force-enabling does not bypass that.

### Version matching

`api.version` is a SemVer requirement checked against the host's version.

| Requirement | Accepts |
|---|---|
| `0.5.0` | Exactly 0.5.0 |
| `^0.5` | Any 0.5.x |
| `^0.5.2` | 0.5.2 and above, below 0.6.0 |
| `>=0.5.2` | 0.5.2 and above, no upper bound |

While the major version is 0, a new minor version is a breaking change. A patch only adds what an older plugin never meets.

## Capabilities

`capabilities.json` declares what the plugin offers. All three sections are optional.

```json
{
  "importers": [
    {
      "id": "example-pack",
      "name": "Example pack",
      "supportedExtensions": ["zip"],
      "handler": "import_pack",
      "pickFolder": false
    }
  ],
  "updaters": [
    {
      "id": "example-updater",
      "name": "Example updater",
      "handler": "update_pack"
    }
  ],
  "contentProviders": [
    {
      "id": "example-content",
      "name": "Example content",
      "platform": "example",
      "handlers": {
        "search": "search",
        "getContent": "get_content",
        "listVersion": "list_version",
        "getVersion": "get_version",
        "resolveFile": "resolve_file"
      }
    }
  ]
}
```

### Importer

| Field | Type | Required | Constraint |
|---|---|---|---|
| `id` | `string` | yes | `^[a-z0-9][a-z0-9_\-]*$` |
| `name` | `string` | yes | — |
| `supportedExtensions` | `string[]` | yes | Ignored when `pickFolder` is true |
| `handler` | `string` | yes | Export name |
| `pickFolder` | `boolean` | no | Default `false` |
| `description` | `string \| null` | no | — |
| `icon` | `string \| null` | no | — |
| `fieldLabel` | `string \| null` | no | — |

### Updater

| Field | Type | Required |
|---|---|---|
| `id` | `string` | yes |
| `name` | `string` | yes |
| `handler` | `string` | yes |
| `description` | `string \| null` | no |
| `icon` | `string \| null` | no |

### Content provider

| Field | Type | Required | Constraint |
|---|---|---|---|
| `id` | `string` | yes | `^[a-z0-9][a-z0-9_\-]*$` |
| `name` | `string` | yes | — |
| `handlers` | `ProviderHandlers` | yes | — |
| `platform` | `string \| null` | no | `^[a-z0-9][a-z0-9_\-]*$` |
| `description` | `string \| null` | no | — |
| `icon` | `string \| null` | no | — |

A provider that declares `platform` must implement `resolveFile`. Without it the plugin is rejected with `PLATFORM_WITHOUT_RESOLVE_FILE`.

## Wire format

Every structured value crossing the boundary is MessagePack.

| Rule | Value |
|---|---|
| Structs | Maps keyed by field name |
| Field names | `camelCase` |
| Byte fields | MessagePack `bin` |
| Plain enums | The value as a string |
| Enums with data | `{"type": …, "data": …}` |
| Results | `{"status": …, "data": …}` |
| Absent value | `nil` with the key present, or the key left out |
| Arrays as structs | Not part of the contract |

### Loader naming

The loader value is `neoforge`, not `neoForge`. This is the single exception to `camelCase` values.

### Hashes

A hash is `{"algorithm": "sha1", "hex": …}`.

### Absent values

A value that may be missing has one spelling for "none": `nil`. Never an empty string, `0` or another stand-in. A field that is not optional always has a value; an empty string there is that empty string.

### Enums with a fallback

Four plain enums the launcher sends have an `unknown` fallback, so a plugin built for an older API still decodes:

- `ModLoaderDto`
- `ContentTypeDto`
- `CommandRefusalDto`
- `InstanceInstallStageDto`

A plugin must not write `unknown` for these four; the launcher refuses it.

`HostError` and `HttpErrorDto` also have a fallback: an unknown kind reads as `unknown`.

Every other enum is strict. A new value breaks a plugin built for an older API.

## Host functions

A plugin may call only the functions it declares in `api.hostFunctions`. The host links nothing else.

| Function | Argument | `data` of an `ok` answer |
|---|---|---|
| `log` | `log` | none |
| `run_command` | `command` | `output` |
| `get_java` | `javaVersion` | `java` |
| `install_java` | `javaVersion` | `java` |
| `instance_create` | `newInstance` | `instanceCreated` |
| `instance_get_dir` | `instanceId` | `instanceDir` |
| `instance_plugin_get_dir` | `instanceId` | `instanceDir` |
| `list_content` | `instanceId` | `listContentResult` |
| `enable_contents` | `changeContents` | none |
| `disable_contents` | `changeContents` | none |
| `write_instance_file` | `writeInstanceFile` | none |
| `read_instance_file` | `readInstanceFile` | `instanceFileBytes` |
| `http_get` | `httpRequest` | `httpResponse` |
| `http_post_json` | `httpPostJsonRequest` | `httpResponse` |
| `download_to_cache` | `downloadToCache` | `cachedFile` |

### Declaration rules

| Situation | Result |
|---|---|
| Declared and offered | Linked |
| Declared, not offered | Plugin marked incompatible |
| Imported, not declared | Plugin fails to load |
| Declared, never imported | Harmless |
| Empty list | Plugin calls no host function |

Names are matched exactly, case included, without the `extism:host/user` namespace.

Extism's own built-ins (`http_request`, `config_get`, `var_get`) live in a different namespace and are not covered by the list. The exception is Extism's log functions (`log_info`, `log_error`): the launcher takes them over, so they follow the `log` declaration. A plugin that does not list `log` has these messages dropped.

## Exports

The host calls these exports. The names are the `handler` values of the capabilities.

| Export | Input | Answer |
|---|---|---|
| an event handler | `internalEvent` | none |
| an importer | `importInstance` | none |
| an updater | `updateInstanceParams` | none |
| `search` | `contentSearchParams` | `contentSearchResult` |
| `getContent` | `getContentParams` | `contentItem` |
| `listVersion` | `listVersionsParams` | `listVersionsResult` |
| `getVersion` | `getVersionParams` | `contentVersion` |
| `resolveFile` | `resolveFileParams` | `resolvedFile` |
| `resolveInstallPlan` | `resolveInstallPlanParams` | `installPlan` |
| `resolvePackMetadata` | `packSource` | `packMetadata` |
| `getContentsMetadata` | `getContentsMetadataParams` | `getContentsMetadataResult` |
| `getVersionsMetadata` | `getVersionsMetadataParams` | `getVersionsMetadataResult` |
| `getAuthors` | `getAuthorsParams` | `getAuthorsResult` |
| `checkCompatibility` | `checkCompatibilityParams` | `checkCompatibilityResult` |

The importer's `source` is `{"type": "url", "data": {"url": …}}` or `{"type": "file", "data": {"path": …}}`.

## Host errors

A host function returns `{"status": "ok", "data": …}` or `{"status": "err", "data": <HostError>}`.

`HostError` is `{"type": <kind>, "data": {"message": …}}`. The kind tells what the plugin can do; `message` is text for the log or the user, not something to match on.

| Kind | Meaning | Expect it when |
|---|---|---|
| `invalidArgument` | The argument is refused; sending it again fails again | The argument cannot be read as its DTO; an id, path, version, page or content id is invalid |
| `notFound` | What was named does not exist | An instance, plugin, importer, updater, provider or content file is missing |
| `accessDenied` | The plugin may not do this | A path leaves the sandbox, a program is not one the plugin may run |
| `commandNotApproved` | The user did not allow the command | See "Command consent" |
| `tooLarge` | Something is over a size or count limit | A file over the instance-file cap; a plan over its limits |
| `conflict` | The state does not allow it now | The instance is running or installing; the plugin is busy |
| `cancelled` | The work was called off | The user cancelled an install |
| `timedOut` | The work did not finish in its time | A command ran past 15 minutes; Java did not answer |
| `pluginCallFailed` | A call into another plugin failed | The other plugin crashed or reported an error |
| `http` | A network request failed | See "HTTP errors" |
| `internal` | The launcher failed on its own | Storage, the file system, anything without a kind |
| `unknown` | A kind this API version does not know | Never written by a launcher of the plugin's own API version |

### HTTP errors

The `error` of `http` is `{"type": <kind>, "data": …}`.

| Kind | `data` | Expect it when |
|---|---|---|
| `hostNotAllowed` | `host` | The host is not in `allowedHosts` |
| `addressBlocked` | `host`, `port` | The host resolves to a blocked address |
| `invalidRequest` | `reason` | The request is refused before sending |
| `redirect` | `reason` | A redirect is not followed |
| `responseTooLarge` | `limit` | The answer is over the limit |
| `status` | `status` | A final answer that is not 2xx |
| `hashMismatch` | none | A downloaded file is not the one its hash names |
| `invalidResponse` | `reason` | An answer the launcher reads is not what it expects |
| `network` | `reason` | No usable answer came |
| `unknown` | none | A kind this API version does not know |

## Command consent

`run_command` requires the user's consent on every call, except "always allow" for a narrow pattern.

### Input checks

`CommandDto` is `{program, args, currentDir}`.

| Field | Rule |
|---|---|
| `program` | A Java launcher (`java`, `javaw`, `java.exe`, `javaw.exe`) in the `bin` folder of a registered Java runtime |
| `currentDir` | Mandatory; an existing path inside `/cache` or `/instances` |
| `#<mount path>` | A value starting with `#` names a sandbox path and is replaced by its host path |
| `/mnt/<drive>/…` | Turned back into a Windows drive path by its text alone |
| Other arguments | Passed as written, unchecked |

The program is judged on its canonical path, with links and `..` resolved. A shell, any other binary, a jar or a file in `/cache` is refused.

### Environment

The process gets a minimal environment, not the launcher's.

| Platform | Variables |
|---|---|
| Windows | `COMSPEC`, `NUMBER_OF_PROCESSORS`, `OS`, `PATH`, `PATHEXT`, `PROCESSOR_ARCHITECTURE`, `SystemDrive`, `SystemRoot`, `TEMP`, `TMP`, `windir` |
| Other | `HOME`, `LANG`, `LC_ALL`, `PATH`, `TMPDIR`, `TZ` |

A plugin cannot set a variable. Standard input is empty.

### Output

`OutputDto` carries `stdout` and `stderr` as raw bytes, each capped at 1 MiB. A stream that hit the cap is flagged `stdoutTruncated` / `stderrTruncated`.

`exitCode` is the code the program exited with, and `null` when it has none. A non-zero code is the program's answer, not a failed call.

### Refusal

A refused command fails with `HostError::CommandNotApproved { reason, message }`.

| `reason` | Meaning |
|---|---|
| `denied` | The user refused |
| `timedOut` | The question went unanswered for 5 minutes |
| `cancelled` | The plugin was stopped |
| `jarChanged` | The jar changed since it was approved |

*Deny* is remembered until the plugin is stopped or reloaded.

*Always* is offered only for `java [-Xmx/-Xms/-Xss…] -jar #/cache/<file>.jar <args>`. The jar must be in `/cache` with no `Class-Path` in its manifest, and every option before `-jar` must be a memory size, `-Dfile.encoding=…` or `-Djava.awt.headless=…`. What is remembered is the jar's SHA-256 and those options, not the arguments after the jar.

## Failure envelope

A plugin call that fails reaches the host as text. To let the host tell why, the plugin sets that text to a failure envelope:

```
aether-plugin-failure:{"message":"...","host":{...}}
```

The marker is followed by one line of JSON following `plugin-failure.schema.json`. The host finds the marker anywhere in the string and ignores what follows the JSON. A string without a valid envelope is an ordinary failure with that text as its cause.

`host` is the `HostError` a host function returned, passed back untouched.

## Sandbox

| Limit | Default | Source |
|---|---|---|
| Memory | 256 MiB | `default_memory_limit_bytes` |
| Fuel | 1 000 000 000 instructions | `default_fuel_limit` |
| Call timeout | 30 minutes | `DEFAULT_TIMEOUT` |
| Response body | 16 MiB | `max_response_bytes` |
| Request body | 4 MiB | `max_request_body_bytes` |
| Redirects | 5 | `max_redirects` |
| Download | 1 GiB | `max_download_bytes` |
| Command output | 1 MiB per stream | `max_output_bytes` |
| Instance file | 64 MiB | `max_instance_file_bytes` |

A manifest's `memoryLimit` takes precedence over the default. When it is lower, the file and response caps shrink proportionally: bytes pass through the plugin's memory three times.

### Mounts

A plugin sees two mounts: `/cache` and `/instances`. A path that leaves a mount after resolving links is refused.

Folders granted by the user are mounted only when an instance of the plugin is built. Granting a folder therefore restarts the plugin.

### Restarts

A restart applies changed settings. The plugin's memory is lost entirely: statics, caches, anything kept between calls. The new instance gets the `Loaded` event after the old one got `Unloaded`.

A restart is refused while a call into the plugin is under way or waiting.

## Example

```rust
use aether_core_plugin_pdk::{api, host, plugin_fn, FnResult, Result};

#[plugin_fn]
pub fn search(input: api::ContentSearchParams) -> FnResult<api::ContentSearchResult> {
    let request = api::HttpRequest {
        url: format!("https://api.example.com/search?q={}", input.query),
        ..Default::default()
    };

    let response = host::http_get(request)?;
    let result: api::ContentSearchResult = serde_json::from_slice(&response.body)?;

    Ok(result)
}
```

## Expected result

The plugin declares `http_get` in `api.hostFunctions` and `api.example.com` in `runtime.allowedHosts`. The call succeeds and returns the decoded result. Without the host in `allowedHosts`, the call fails with `http` / `hostNotAllowed`.

## Deprecated elements

| Element | Reason | Replacement |
|---|---|---|
| `runtime.allowedPaths` | Ignored by the launcher | User-granted folders in plugin settings |
| Structs written as arrays | Field order would carry meaning | Maps keyed by field name |

## See also

- [../domains/PLUGINS.md](../domains/PLUGINS.md) — plugin domain.
- [../contracts/PLUGINS.md](../contracts/PLUGINS.md) — launcher-side contract.
- [limits.md](limits.md) — all limits and timeouts.
- [errors.md](errors.md) — launcher error codes.

## History

| Date | Change |
|---|---|
| 2026-11-21 | First version, ABI 0.5.0 |
