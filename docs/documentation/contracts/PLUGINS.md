# Контракт PLUGINS

**Версия продукта:** 0.10.5
**Обновлено:** 2026-11-21
**Владелец:** команда ядра
**Статус:** актуально

## Назначение

Описывает, что пересекает границу в домене `PLUGINS`: 29 команд управления плагинами, одно событие и коды ошибок. Отдельно описан ABI — контракт между лаунчером и плагином; он вынесен в [reference/plugin-abi.md](../reference/plugin-abi.md), потому что у него другая аудитория и другой формат.

## Общие правила

| Правило | Значение |
|---|---|
| Префикс команд | `plugin:plugin\|` |
| Имя события | `plugin:plugin:plugin-event-dto` |
| Формат полей | `camelCase` |
| Формат значений перечислений | `snake_case` |
| Формат кодов ошибок | `SCREAMING_SNAKE_CASE` |
| Идемпотентность | Все команды, меняющие состояние, требуют `requestId` |
| Версия API | Возвращается командой `get_api_version` |

### Пробный запуск

Команды `grant_folder_access`, `grant_host_access` и `grant_local_host_access` принимают `dryRun`. При `dryRun = true` команда проверяет значение и возвращает результат, ничего не записывая. Это позволяет интерфейсу показать ошибку до подтверждения.

## Операции

### Установка и список

#### `import`

Импортирует плагины из архивов.

```typescript
import: (paths: string[], requestId: RequestId) => Promise<null>
```

| Параметр | Тип | Обязателен | Описание |
|---|---|---|---|
| `paths` | `string[]` | да | Пути к архивам |
| `requestId` | `RequestId` | да | Идентификатор запроса |

Ошибки: `MANIFEST_NOT_FOUND`, `INVALID_MANIFEST_FORMAT`, `MANIFEST_TOO_LARGE`, `EXTRACTION_FAILED`, `INVALID_EXTRACTION_FORMAT`.

#### `sync`

Синхронизирует список плагинов с диском.

```typescript
sync: (requestId: RequestId) => Promise<null>
```

Ошибки: `STORAGE`.

#### `list`

Возвращает все плагины.

```typescript
list: () => Promise<PluginDto[]>
```

#### `list_skipped_dirs`

Возвращает каталоги, которые не удалось прочитать как плагины.

```typescript
listSkippedDirs: () => Promise<SkippedPluginDirDto[]>
```

#### `get`

Возвращает один плагин.

```typescript
get: (id: string) => Promise<PluginDto>
```

Ошибки: `NOT_FOUND`.

#### `remove`

Удаляет плагин.

```typescript
remove: (id: string, requestId: RequestId) => Promise<null>
```

Ошибки: `NOT_FOUND`, `BUSY`.

### Состояние

#### `enable`

Включает плагин.

```typescript
enable: (id: string, requestId: RequestId) => Promise<null>
```

Ошибки: `INCOMPATIBLE_API_VERSION`, `UNKNOWN_HOST_FUNCTIONS`, `HOST_FUNCTIONS_NOT_DECLARED`, `LOAD_FAILED`, `ALREADY_LOADED`.

#### `force_enable`

Включает плагин, обходя проверку версии API.

```typescript
forceEnable: (id: string, requestId: RequestId) => Promise<null>
```

Обходит только `INCOMPATIBLE_API_VERSION`. Ошибки `UNKNOWN_HOST_FUNCTIONS` и `HOST_FUNCTIONS_NOT_DECLARED` остаются.

#### `disable`

Отключает плагин.

```typescript
disable: (id: string, requestId: RequestId) => Promise<null>
```

Ошибки: `NOT_FOUND`, `BUSY`, `ALREADY_UNLOADED`.

#### `reload`

Перезапускает плагин.

```typescript
reload: (id: string, requestId: RequestId) => Promise<null>
```

Ошибки: `BUSY`, `LOAD_FAILED`, `NOT_FOUND`.

Перезапуск отклоняется, пока идёт вызов в плагин. Память плагина теряется.

### Настройки

#### `get_settings`

Возвращает настройки плагина.

```typescript
getSettings: (id: string) => Promise<PluginSettingsDto>
```

#### `edit_settings`

Изменяет настройки плагина.

```typescript
editSettings: (
  id: string,
  editSettings: EditPluginSettingsDto,
  requestId: RequestId,
) => Promise<PluginSettingsDto>
```

Изменение настроек перезапускает плагин.

#### `get_readme`

Возвращает README плагина.

```typescript
getReadme: (id: string) => Promise<string | null>
```

`null`, если README нет. Размер ограничен 256 КиБ.

### Доступы

#### `grant_folder_access`

Выдаёт плагину доступ к папке.

```typescript
grantFolderAccess: (
  id: string,
  filePath: string,
  dryRun: boolean,
  requestId: RequestId,
) => Promise<FolderAccessDto>
```

Ошибки: `INVALID_ALLOWED_PATH`, `ACCESS_VIOLATION`.

Отклоняются: корень диска, домашний каталог, каталог лаунчера, относительный путь.

#### `grant_host_access`

Разрешает плагину хост.

```typescript
grantHostAccess: (
  id: string,
  url: string,
  dryRun: boolean,
  requestId: RequestId,
) => Promise<HostAccessDto>
```

Ошибки: `INVALID_ALLOWED_HOST`, `INVALID_ALLOWED_HOST_ENTRY`.

#### `grant_local_host_access`

Разрешает плагину локальный адрес.

```typescript
grantLocalHostAccess: (
  id: string,
  url: string,
  dryRun: boolean,
  requestId: RequestId,
) => Promise<HostAccessDto>
```

Ошибки: `INVALID_LOCAL_HOST`.

#### `is_wide_allowed_host`

Проверяет, покрывает ли запись широкий диапазон хостов.

```typescript
isWideAllowedHost: (entry: string) => Promise<boolean>
```

Синхронная команда. Нарушает правило «синхронные команды запрещены»; подробности — в [discrepancies.md](../discrepancies.md).

#### `open_plugins_folder`

Открывает каталог плагинов в проводнике.

```typescript
openPluginsFolder: () => Promise<null>
```

### Обновление

#### `get_api_version`

Возвращает версию plugin API, реализованную лаунчером.

```typescript
getApiVersion: () => Promise<string>
```

#### `get_plugin_source`

Возвращает источник плагина.

```typescript
getPluginSource: (id: string) => Promise<
  | { source: "remote"; sourceType: PluginSourceTypeDto; identifier: string; currentTag: string; currentVersion: string }
  | { source: "local" }
  | null
>
```

#### `check_for_updates`

Проверяет наличие обновления.

```typescript
checkForUpdates: (id: string) => Promise<PluginUpdateInfoDto>
```

Ошибки: `NO_RELEASES`, `PROVIDER_FETCH_ERROR`, `PROVIDER_RATE_LIMITED`.

#### `preview_plugin_update`

Показывает разницу версий до установки.

```typescript
previewPluginUpdate: (id: string, tag: string) => Promise<PluginUpdatePreviewDto>
```

#### `update_plugin`

Устанавливает обновление.

```typescript
updatePlugin: (
  id: string,
  tag: string,
  archiveSha256: string,
  requestId: RequestId,
) => Promise<null>
```

Ошибки: `ARCHIVE_CHANGED_SINCE_PREVIEW`, `DOWNLOAD_FAILED`, `HASH_MISMATCH`.

#### `get_available_providers`

Возвращает провайдеров релизов плагинов.

```typescript
getAvailableProviders: () => Promise<PluginProviderDto[]>
```

#### `list_plugin_releases`

Возвращает релизы плагина у провайдера.

```typescript
listPluginReleases: (
  sourceType: PluginSourceTypeDto,
  identifier: string,
) => Promise<PluginReleaseListingDto>
```

#### `preview_plugin_release`

Показывает релиз до установки.

```typescript
previewPluginRelease: (
  sourceType: PluginSourceTypeDto,
  identifier: string,
  tag: string,
) => Promise<ProviderPluginPreviewDto>
```

#### `install_plugin_from_provider`

Устанавливает плагин из провайдера.

```typescript
installPluginFromProvider: (
  sourceType: PluginSourceTypeDto,
  identifier: string,
  tagName: string,
  archiveSha256: string,
  requestId: RequestId,
) => Promise<string>
```

Возвращает идентификатор установленного плагина.

### Разрешения команд

#### `list_pending_command_approvals`

Возвращает ожидающие запросы разрешения.

```typescript
listPendingCommandApprovals: () => Promise<PendingCommandApprovalDto[]>
```

#### `answer_command_approval`

Отвечает на запрос разрешения.

```typescript
answerCommandApproval: (
  requestId: string,
  answer: CommandAnswerDto,
) => Promise<null>
```

Ошибки: `COMMAND_APPROVAL_NOT_FOUND`, `COMMAND_APPROVAL_ONCE_ONLY`.

`requestId` здесь — идентификатор запроса разрешения, а не запроса команды. Поэтому команда не требует `RequestId`-бренда.

## События

### `PluginEventDto`

```typescript
type PluginEventDto = {
  seq: number,
} & PluginEventKindDto;

type PluginEventKindDto =
  | { type: "edit"; pluginId: string }
  | { type: "sync" }
  | { type: "command_approval_requested"; pluginId: string; requestId: string }
  | { type: "command_approval_resolved"; pluginId: string; requestId: string; outcome: CommandApprovalOutcomeDto };

type CommandApprovalOutcomeDto = "answered" | "timed_out" | "cancelled";
```

| Значение | Когда |
|---|---|
| `edit` | Плагин изменён |
| `sync` | Список синхронизирован |
| `command_approval_requested` | Нужно разрешение пользователя |
| `command_approval_resolved` | Разрешение получено или снято |

Аргументы команды в событии не передаются: интерфейс запрашивает их отдельно.

## Ошибки

### `PluginErrorDto`

| Код | Содержимое | Когда |
|---|---|---|
| `MANIFEST_NOT_FOUND` | `pluginId` | Нет `plugin.json` |
| `INVALID_MANIFEST_FORMAT` | `error` | Манифест не разбирается |
| `MANIFEST_TOO_LARGE` | `limit` | Манифест больше лимита |
| `INCOMPATIBLE_API_VERSION` | `required` | Версия API не подходит |
| `UNKNOWN_HOST_FUNCTIONS` | `host`, `functionName` | Неизвестная функция |
| `HOST_FUNCTIONS_NOT_DECLARED` | `pluginId` | Нет списка функций |
| `INVALID_ID` | `value` | Недопустимый идентификатор |
| `RESERVED_PLUGIN_ID` | `value` | Зарезервированный идентификатор |
| `INVALID_PATH_MAPPING` | `path` | Недопустимое отображение путей |
| `INVALID_LOAD_FILE` | `path`, `configType` | Недопустимый файл загрузки |
| `PLATFORM_WITHOUT_RESOLVE_FILE` | `pluginId` | Платформа без `resolveFile` |
| `HASH_MISMATCH` | `actualSha256`, `recordedSha256` | Хеш не совпал |
| `EXTRACTION_FAILED` | `cause` | Распаковка не удалась |
| `INVALID_EXTRACTION_FORMAT` | — | Формат архива не поддерживается |
| `FILE_EXTRACTION_FAILED` | `path`, `cause` | Файл не распакован |
| `LOAD_FAILED` | `reason` | Загрузка не удалась |
| `ALREADY_LOADED` | `pluginId` | Уже загружен |
| `LOADING_IN_PROGRESS` | `pluginId` | Загружается |
| `UNLOADING_IN_PROGRESS` | `pluginId` | Выгружается |
| `ALREADY_UNLOADED` | `pluginId` | Уже выгружен |
| `BUSY` | `pluginId` | Идёт вызов |
| `STOPPED` | `pluginId` | Плагин остановлен |
| `ID_MISMATCH` | `pluginId` | Идентификатор не совпал |
| `CONTAINER_UNAVAILABLE` | — | Контейнер недоступен |
| `CAPABILITY_REGISTRATION_FAILED` | `capabilityType`, `capabilityId` | Capability не зарегистрирована |
| `CAPABILITY_CANCEL_REGISTRATION_FAILED` | `capabilityType`, `capabilityId` | Capability не снята |
| `ACCESS_VIOLATION` | `pluginId`, `path` | Доступ вне разрешений |
| `FOREIGN_PROVIDER` | `pluginId`, `providerId` | Провайдер другого плагина |
| `INVALID_ALLOWED_PATH` | `pluginId`, `path`, `reason` | Недопустимая папка |
| `INVALID_ALLOWED_HOST` | `pluginId`, `url`, `reason` | Недопустимый хост |
| `INVALID_LOCAL_HOST` | `pluginId`, `url`, `reason` | Недопустимый локальный адрес |
| `INVALID_ALLOWED_HOST_ENTRY` | `pluginId`, `entry`, `reason` | Недопустимая запись хоста |
| `COMMAND_NOT_APPROVED` | `pluginId`, `reason` | Команда не разрешена |
| `HOST_NOT_ALLOWED` | `pluginId`, `host` | Хост не разрешён |
| `ADDRESS_BLOCKED` | `pluginId`, `host`, `port` | Адрес заблокирован |
| `COMMAND_APPROVAL_NOT_FOUND` | `requestId` | Запрос не найден |
| `COMMAND_APPROVAL_ONCE_ONLY` | `requestId` | Повторный ответ |
| `HASH_COMPUTATION_FAILED` | `path`, `cause` | Хеш не вычислен |
| `STORAGE` | `cause` | Ошибка базы |
| `PROVIDER_FETCH_ERROR` | `sourceType`, `reason` | Провайдер не ответил |
| `PROVIDER_NO_ASSETS` | `sourceType`, `pluginId` | У провайдера нет файлов |
| `ARCHIVE_CHANGED_SINCE_PREVIEW` | `url` | Архив изменился |
| `NO_REMOTE_SOURCE` | `pluginId` | Нет источника обновлений |
| `DOWNLOAD_FAILED` | `url`, `reason` | Скачивание не удалось |
| `PROVIDER_RATE_LIMITED` | `sourceType`, `retryAfter` | Провайдер ограничил |
| `NO_RELEASES` | `pluginId` | Нет релизов |
| `INVALID_URL` | `url` | Недопустимый URL |
| `NOT_REGISTERED` | `pluginId` | Плагин не зарегистрирован |
| `NOT_FOUND` | `pluginId` | Плагин не найден |

### `PluginCallErrorDto`

Ошибки вызова плагина.

| Код | Содержимое | Когда |
|---|---|---|
| `MISSING_FUNCTION` | `functionName` | Экспорт не найден |
| `TIMEOUT` | — | Вызов дольше 30 минут |
| `OUT_OF_FUEL` | — | Топливо исчерпано |
| `OUT_OF_MEMORY` | — | Память исчерпана |
| `TRAP` | `cause` | Плагин упал |
| `NON_ZERO_EXIT` | `code` | Ненулевой код выхода |
| `PLUGIN` | `cause` | Плагин вернул ошибку |
| `CODEC` | `cause` | Ошибка формата |
| `REENTRANT` | — | Повторный вход |
| `REQUEST` | — | Ошибка запроса |
| `TOO_LARGE` | `limit` | Результат больше лимита |

### `AllowedPathRejectionDto`

| Значение | Причина |
|---|---|
| `host_not_absolute` | Путь хоста не абсолютный |
| `host_not_a_folder` | Путь хоста не папка |
| `host_is_root` | Путь хоста — корень |
| `host_is_home` | Путь хоста — домашний каталог |
| `plugin_not_absolute` | Путь плагина не абсолютный |
| `plugin_not_normalized` | Путь плагина не нормализован |
| `plugin_is_root` | Путь плагина — корень |
| `plugin_reserved` | Зарезервированный путь |
| `host_overlaps_core` | Пересекается с каталогом лаунчера |

### `AllowedHostRejectionDto`

| Значение | Причина |
|---|---|
| `invalid_url` | URL не разбирается |
| `unsupported_scheme` | Схема не `http` или `https` |
| `missing_host` | Нет хоста |
| `not_public` | Адрес не публичный |
| `not_local` | Адрес не локальный |
| `unresolved` | Хост не резолвится |
| `wildcard` | Слишком широкий шаблон |

### `AllowedHostEntryRejectionDto`

| Значение | Причина |
|---|---|
| `empty` | Пустая запись |
| `not_a_host_name` | Не имя хоста |
| `invalid_pattern` | Недопустимый шаблон |

## Смотрите также

- [../domains/PLUGINS.md](../domains/PLUGINS.md) — домен.
- [../features/plugin-lifecycle.md](../features/plugin-lifecycle.md) — сценарии.
- [../reference/plugin-abi.md](../reference/plugin-abi.md) — ABI плагинов.
- [../reference/errors.md](../reference/errors.md) — все коды.

## История

| Дата | Изменение |
|---|---|
| 2026-11-21 | Первая версия |
