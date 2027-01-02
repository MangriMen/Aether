# Справочник команд

**Версия продукта:** 0.10.5
**Обновлено:** 2026-11-21
**Владелец:** команда платформы
**Статус:** актуально

## Назначение

Полный список 96 команд, которые интерфейс может вызвать. Источник правды — `apps/desktop/src/shared/commands.rs`; сгенерированные TypeScript-сигнатуры лежат в `apps/frontend/src/platform/bindings/`.

## Схема

| Поле | Значение |
|---|---|
| Формат вызова | `plugin:<plugin>\|<command>` |
| Формат полей | `camelCase` |
| `requestId` | Обязателен для команд, меняющих состояние |
| Возврат ошибки | `FrontendError` |
| Синхронные команды | Запрещены, кроме одной |

### Обозначения

| Обозначение | Значение |
|---|---|
| `R` | Требует `requestId` |
| `—` | Не требует `requestId` |
| `null` | Команда ничего не возвращает |

## Сводка

| Плагин | Команд |
|---|---|
| `application` | 4 |
| `auth` | 4 |
| `events` | 2 |
| `game-log` | 2 |
| `instance` | 29 |
| `java` | 7 |
| `minecraft` | 2 |
| `plugin` | 29 |
| `process` | 2 |
| `settings` | 12 |
| `update` | 3 |
| **Всего** | **96** |

## `application`

| Команда | `requestId` | Параметры | Возврат |
|---|---|---|---|
| `recreate_window` | — | — | `null` |
| `quit_app` | — | — | `null` |
| `set_close_confirmation_ready` | — | `ready: boolean` | `null` |
| `reveal_in_explorer` | — | `path: string`, `exact: boolean` | `null` |

## `auth`

| Команда | `requestId` | Параметры | Возврат |
|---|---|---|---|
| `list_accounts` | — | — | `AccountDto[]` |
| `create_offline_account` | R | `username: string` | `AccountDto` |
| `change_account` | R | `id: string` | `AccountDto` |
| `logout` | R | `id: string` | `null` |

## `events`

| Команда | `requestId` | Параметры | Возврат |
|---|---|---|---|
| `list_progress_bars` | — | — | `ProgressBarDto[]` |
| `cancel_progress` | — | `progressBarId: string` | `null` |

## `game-log`

| Команда | `requestId` | Параметры | Возврат |
|---|---|---|---|
| `list_logs` | — | `id: string` | `LogSourceDto[]` |
| `read_log` | — | `id: string`, `sourceId: string`, `cursor: LogCursorDto`, `maxBytes: number` | `LogPageDto` |

## `instance`

| Команда | `requestId` | Параметры | Возврат |
|---|---|---|---|
| `create` | R | `newInstance: NewInstanceDto` | `string` |
| `import` | R | `importInstance: ImportInstanceDto` | `null` |
| `list_importers` | — | — | `CapabilityEntryDto<ImporterCapabilityMetadataDto>[]` |
| `list` | — | — | `InstanceDto[]` |
| `list_broken` | — | — | `BrokenInstanceDto[]` |
| `get` | — | `id: string` | `InstanceDto` |
| `get_dir` | — | `id: string` | `string` |
| `remove_broken` | R | `id: string` | `null` |
| `install` | R | `id: string`, `force: boolean` | `null` |
| `update` | R | `id: string` | `null` |
| `edit` | R | `id: string`, `editInstance: EditInstanceDto` | `InstanceDto` |
| `remove` | R | `id: string` | `null` |
| `launch` | R | `id: string` | `MinecraftProcessMetadataDto` |
| `list_launching` | — | — | `string[]` |
| `stop` | R | `id: string` | `null` |
| `import_contents` | R | `instanceId: string`, `contentType: ContentTypeDto`, `sourcePaths: string[]` | `null` |
| `list_content` | — | `id: string` | `{ [key: string]: ContentFileDto }` |
| `list_contents` | — | `ids: string[]` | `{ [key: string]: { [key: string]: ContentFileDto } }` |
| `install_content` | R | `payload: ContentInstallParamsDto` | `null` |
| `enable_contents` | R | `id: string`, `contentPaths: string[]` | `null` |
| `disable_contents` | R | `id: string`, `contentPaths: string[]` | `null` |
| `remove_contents` | R | `id: string`, `contentPaths: string[]` | `null` |
| `list_content_providers` | — | — | `CapabilityEntryDto<ContentProviderCapabilityMetadataDto>[]` |
| `search_content` | — | `payload: ContentSearchParamsDto` | `ContentSearchResultDto` |
| `check_compatibility` | — | `instanceIds: string[]`, `checkParams: ContentCompatibilityCheckParamsDto` | `{ [key: string]: ContentCompatibilityResultDto }` |
| `get_content` | — | `params: ContentGetParamsDto` | `ContentItemDto` |
| `list_content_version` | — | `params: ContentListVersionParamsDto` | `ContentVersionDto[]` |
| `get_content_version` | — | `params: ContentGetVersionParamsDto` | `ContentVersionDto` |
| `edit_icon` | R | `editInstanceIcon: EditInstanceIconDto` | `null` |

## `java`

| Команда | `requestId` | Параметры | Возврат |
|---|---|---|---|
| `list` | — | — | `JavaDto[]` |
| `edit` | R | `editJava: EditJavaDto` | `JavaDto` |
| `remove` | R | `version: number` | `null` |
| `install` | R | `installJava: InstallJavaDto` | `JavaDto` |
| `test_jre` | — | `path: string` | `JavaDto` |
| `discover` | — | — | `JavaDto[]` |
| `get_active_installations` | — | — | `number[]` |

## `minecraft`

| Команда | `requestId` | Параметры | Возврат |
|---|---|---|---|
| `get_minecraft_version_manifest` | — | — | `VersionManifestDto` |
| `get_loader_version_manifest` | — | `loader: ModLoaderDto` | `ModdedManifestDto` |

## `plugin`

| Команда | `requestId` | Параметры | Возврат |
|---|---|---|---|
| `import` | R | `paths: string[]` | `null` |
| `sync` | R | — | `null` |
| `list` | — | — | `PluginDto[]` |
| `list_skipped_dirs` | — | — | `SkippedPluginDirDto[]` |
| `get` | — | `id: string` | `PluginDto` |
| `remove` | R | `id: string` | `null` |
| `enable` | R | `id: string` | `null` |
| `force_enable` | R | `id: string` | `null` |
| `disable` | R | `id: string` | `null` |
| `reload` | R | `id: string` | `null` |
| `get_settings` | — | `id: string` | `PluginSettingsDto` |
| `get_readme` | — | `id: string` | `string \| null` |
| `edit_settings` | R | `id: string`, `editSettings: EditPluginSettingsDto` | `PluginSettingsDto` |
| `grant_folder_access` | R | `id: string`, `filePath: string`, `dryRun: boolean` | `FolderAccessDto` |
| `grant_host_access` | R | `id: string`, `url: string`, `dryRun: boolean` | `HostAccessDto` |
| `grant_local_host_access` | R | `id: string`, `url: string`, `dryRun: boolean` | `HostAccessDto` |
| `is_wide_allowed_host` | — | `entry: string` | `boolean` |
| `open_plugins_folder` | — | — | `null` |
| `get_api_version` | — | — | `string` |
| `get_plugin_source` | — | `id: string` | `PluginSourceDto \| null` |
| `check_for_updates` | — | `id: string` | `PluginUpdateInfoDto` |
| `preview_plugin_update` | — | `id: string`, `tag: string` | `PluginUpdatePreviewDto` |
| `update_plugin` | R | `id: string`, `tag: string`, `archiveSha256: string` | `null` |
| `get_available_providers` | — | — | `PluginProviderDto[]` |
| `list_plugin_releases` | — | `sourceType: PluginSourceTypeDto`, `identifier: string` | `PluginReleaseListingDto` |
| `preview_plugin_release` | — | `sourceType: PluginSourceTypeDto`, `identifier: string`, `tag: string` | `ProviderPluginPreviewDto` |
| `install_plugin_from_provider` | R | `sourceType: PluginSourceTypeDto`, `identifier: string`, `tagName: string`, `archiveSha256: string` | `string` |
| `list_pending_command_approvals` | — | — | `PendingCommandApprovalDto[]` |
| `answer_command_approval` | — | `requestId: string`, `answer: CommandAnswerDto` | `null` |

`answer_command_approval` принимает `requestId` запроса разрешения, а не запроса команды. Поэтому бренд `RequestId` не используется.

## `process`

| Команда | `requestId` | Параметры | Возврат |
|---|---|---|---|
| `list` | — | — | `MinecraftProcessMetadataDto[]` |
| `take_skipped_hook_notices` | R | — | `WarningDto[]` |

## `settings`

| Команда | `requestId` | Параметры | Возврат |
|---|---|---|---|
| `get` | — | — | `SettingsDto` |
| `edit` | R | `editSettings: EditSettingsDto` | `SettingsDto` |
| `get_max_ram` | — | — | `RamSettingsDto` |
| `clear_cache` | R | — | `ClearCacheOutcomeDto` |
| `get_cache_usage` | — | — | `CacheUsageDto` |
| `is_cache_busy` | — | — | `boolean` |
| `get_storage_usage` | — | — | `StorageUsageDto` |
| `get_default_instance_settings` | — | — | `DefaultInstanceSettingsDto` |
| `edit_default_instance_settings` | R | `editSettings: EditDefaultInstanceSettingsDto` | `DefaultInstanceSettingsDto` |
| `get_app_settings` | — | — | `AppSettingsDto` |
| `edit_app_settings` | R | `editAppSettings: EditAppSettingsDto` | `AppSettingsDto` |
| `list_system_fonts` | — | — | `string[]` |

## `update`

| Команда | `requestId` | Параметры | Возврат |
|---|---|---|---|
| `check_for_updates` | — | — | `UpdateDto \| null` |
| `install_update` | R | `allowRunningGames: boolean` | `null` |
| `games_carry_on_update` | — | — | `boolean` |

## Пример

```typescript
import { commands } from "@/platform/bindings/instance";
import { newRequestId } from "@/platform/ipc/requestId";

const instanceId = await commands.create(
  {
    name: "My pack",
    gameVersion: "1.21.1",
    loader: "fabric",
    loaderVersion: null,
  },
  newRequestId(),
);

await commands.install(instanceId, false, newRequestId());
```

## Ожидаемый результат

`create` возвращает идентификатор, `install` завершается без ошибки. Прогресс приходит через `ProgressEventDto`.

## Устаревшие элементы

Нет. Все 96 команд актуальны на версию 0.10.5.

## Смотрите также

- [events.md](events.md) — события.
- [errors.md](errors.md) — коды ошибок.
- [../contracts/INSTANCE.md](../contracts/INSTANCE.md) — контракт домена.
- [../architecture/tauri-boundary.md](../architecture/tauri-boundary.md) — правила команд.

## История

| Дата | Изменение |
|---|---|
| 2026-11-21 | Первая версия, 96 команд |
