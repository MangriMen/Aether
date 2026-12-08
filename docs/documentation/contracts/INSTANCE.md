# Контракт INSTANCE

**Версия продукта:** 0.10.5
**Обновлено:** 2026-11-21
**Владелец:** команда ядра
**Статус:** актуально

## Назначение

Описывает, что пересекает границу между интерфейсом и ядром в домене `INSTANCE`: 29 команд, одно событие и коды ошибок. Контракт — единственное место, где описаны обе стороны. Ни клиентская, ни серверная страница не повторяют эти сведения.

## Общие правила

| Правило | Значение |
|---|---|
| Префикс команд | `plugin:instance\|` |
| Имя события | `plugin:instance:instance-event-dto` |
| Формат полей | `camelCase` |
| Формат значений перечислений | `snake_case` |
| Формат кодов ошибок | `SCREAMING_SNAKE_CASE` |
| Идемпотентность | Команды, меняющие состояние, требуют `requestId` |
| Возврат ошибки | `FrontendError` с тегом `type` и содержимым `payload` |
| Большие числа | `u64` не передаётся; размеры приходят как `string` или `number` |

### `RequestId`

Брендированный тип. Создаётся только интерфейсом, один раз на действие пользователя.

```typescript
type RequestId = string & { readonly __brand: "RequestId" };
```

Повтор с тем же `requestId` возвращает `APPLICATION` / `DUPLICATE_REQUEST`.

## Операции

### Жизненный цикл

#### `create`

Создаёт экземпляр.

```typescript
create: (
  newInstance: NewInstanceDto,
  requestId: RequestId,
) => Promise<string>
```

| Параметр | Тип | Обязателен | Описание |
|---|---|---|---|
| `newInstance` | `NewInstanceDto` | да | Параметры нового экземпляра |
| `requestId` | `RequestId` | да | Идентификатор запроса |

Возвращает идентификатор созданного экземпляра.

Ошибки: `VALIDATION_ERROR`, `DUPLICATE_REQUEST`.

#### `import`

Импортирует сборку через импортёр плагина.

```typescript
import: (
  importInstance: ImportInstanceDto,
  requestId: RequestId,
) => Promise<null>
```

| Параметр | Тип | Обязателен | Описание |
|---|---|---|---|
| `importInstance` | `ImportInstanceDto` | да | Импортёр и источник |
| `requestId` | `RequestId` | да | Идентификатор запроса |

Ошибки: `IMPORTER_NOT_FOUND`, `IMPORT_FAILED`, `CANCELLED`.

#### `list_importers`

Возвращает доступные импортёры.

```typescript
listImporters: () => Promise<CapabilityEntryDto<ImporterCapabilityMetadataDto>[]>
```

Ошибок нет: пустой список при отсутствии плагинов.

#### `list`

Возвращает все экземпляры.

```typescript
list: () => Promise<InstanceDto[]>
```

#### `list_broken`

Возвращает экземпляры, которые не удалось прочитать.

```typescript
listBroken: () => Promise<BrokenInstanceDto[]>
```

Сломанный экземпляр содержит `origin` и `reason`. Причина — `BrokenInstanceReasonDto`.

#### `get`

Возвращает один экземпляр.

```typescript
get: (id: string) => Promise<InstanceDto>
```

Ошибки: `NOT_FOUND`.

#### `get_dir`

Возвращает путь к каталогу экземпляра.

```typescript
getDir: (id: string) => Promise<string>
```

Ошибки: `NOT_FOUND`.

#### `remove_broken`

Удаляет запись сломанного экземпляра.

```typescript
removeBroken: (id: string, requestId: RequestId) => Promise<null>
```

Ошибки: `NOT_BROKEN`, `NOT_FOUND`.

#### `install`

Устанавливает игру.

```typescript
install: (id: string, force: boolean, requestId: RequestId) => Promise<null>
```

| Параметр | Тип | Обязателен | Описание |
|---|---|---|---|
| `id` | `string` | да | Идентификатор экземпляра |
| `force` | `boolean` | да | Переустановить поверх существующих файлов |
| `requestId` | `RequestId` | да | Идентификатор запроса |

Ошибки: `INSTANCE_STILL_INSTALLING`, `CANCELLED`, `VERSION_NOT_FOUND`, `LOADER_NOT_FOUND`.

#### `update`

Обновляет файлы игры до текущей версии.

```typescript
update: (id: string, requestId: RequestId) => Promise<null>
```

Ошибки: `INSTANCE_STILL_INSTALLING`, `UPDATER_NOT_FOUND`, `UPDATE_FAILED`.

#### `edit`

Изменяет настройки экземпляра.

```typescript
edit: (
  id: string,
  editInstance: EditInstanceDto,
  requestId: RequestId,
) => Promise<InstanceDto>
```

Ошибки: `VALIDATION_ERROR`, `NOT_FOUND`, `GAME_CHANGE_NOT_ALLOWED`.

#### `remove`

Удаляет экземпляр.

```typescript
remove: (id: string, requestId: RequestId) => Promise<null>
```

Ошибки: `INSTANCE_ALREADY_RUNNING`, `NOT_FOUND`.

#### `launch`

Запускает игру.

```typescript
launch: (id: string, requestId: RequestId) => Promise<MinecraftProcessMetadataDto>
```

Ошибки: `INSTANCE_STILL_INSTALLING`, `INSTANCE_ALREADY_RUNNING`, `NO_ACTIVE_CREDENTIALS`, `PRELAUNCH_COMMAND_ERROR`, `PRELAUNCH_COMMAND_TIMEOUT`, `SPAWN_FAILED`.

#### `list_launching`

Возвращает идентификаторы запускающихся экземпляров.

```typescript
listLaunching: () => Promise<string[]>
```

#### `stop`

Останавливает игру.

```typescript
stop: (id: string, requestId: RequestId) => Promise<null>
```

Ошибки: `NOT_FOUND`, `KILL_ERROR`.

#### `edit_icon`

Меняет иконку экземпляра.

```typescript
editIcon: (
  editInstanceIcon: EditInstanceIconDto,
  requestId: RequestId,
) => Promise<null>
```

Ошибки: `ICON_TOO_LARGE`, `ICON_NOT_SUPPORTED`, `NOT_FOUND`.

### Контент

#### `import_contents`

Импортирует контент из локальных файлов.

```typescript
importContents: (
  instanceId: string,
  contentType: ContentTypeDto,
  sourcePaths: string[],
  requestId: RequestId,
) => Promise<null>
```

Ошибки: `UNSUPPORTED_CONTENT_TYPE`, `NOT_A_CONTENT_FILE`, `CONTENT_DUPLICATION`, `FILE_TOO_LARGE`.

#### `list_content`

Возвращает контент экземпляра, сгруппированный по пути.

```typescript
listContent: (id: string) => Promise<{ [key in string]: ContentFileDto }>
```

#### `list_contents`

Возвращает контент нескольких экземпляров.

```typescript
listContents: (
  ids: string[],
) => Promise<{ [key in string]: { [key in string]: ContentFileDto } }>
```

#### `install_content`

Устанавливает контент по плану.

```typescript
installContent: (
  payload: ContentInstallParamsDto,
  requestId: RequestId,
) => Promise<null>
```

Ошибки: `CONTENT_PROVIDER_NOT_FOUND`, `CONTENT_DOWNLOAD_ERROR`, `FILE_TOO_LARGE`, `TOO_MANY_FILES`, `TOO_MANY_OVERRIDES`, `PATH_ESCAPES_INSTANCE`, `CANCELLED`.

#### `enable_contents`

Включает контент.

```typescript
enableContents: (
  id: string,
  contentPaths: string[],
  requestId: RequestId,
) => Promise<null>
```

Ошибки: `PACK_FILE_NOT_FOUND`, `CONTENT_STATE_CHANGE_FAILED`.

#### `disable_contents`

Отключает контент.

```typescript
disableContents: (
  id: string,
  contentPaths: string[],
  requestId: RequestId,
) => Promise<null>
```

Ошибки: `PACK_FILE_NOT_FOUND`, `CONTENT_STATE_CHANGE_FAILED`.

#### `remove_contents`

Удаляет контент.

```typescript
removeContents: (
  id: string,
  contentPaths: string[],
  requestId: RequestId,
) => Promise<null>
```

Ошибки: `PACK_FILE_NOT_FOUND`, `INVALID_RELATIVE_PATH`.

#### `list_content_providers`

Возвращает провайдеров контента.

```typescript
listContentProviders: () => Promise<CapabilityEntryDto<ContentProviderCapabilityMetadataDto>[]>
```

#### `search_content`

Ищет контент у провайдера.

```typescript
searchContent: (
  payload: ContentSearchParamsDto,
) => Promise<ContentSearchResultDto>
```

Ошибки: `PLATFORM_PROVIDER_NOT_CHOSEN`, `INVALID_PAGINATION`, `CONTENT_PROVIDER_ERROR`.

#### `check_compatibility`

Проверяет совместимость контента с экземплярами.

```typescript
checkCompatibility: (
  instanceIds: string[],
  checkParams: ContentCompatibilityCheckParamsDto,
) => Promise<{ [key in string]: ContentCompatibilityResultDto }>
```

#### `get_content`

Возвращает описание контента.

```typescript
getContent: (params: ContentGetParamsDto) => Promise<ContentItemDto>
```

Ошибки: `CONTENT_PROVIDER_ERROR`, `NOT_FOUND`.

#### `list_content_version`

Возвращает версии контента.

```typescript
listContentVersion: (
  params: ContentListVersionParamsDto,
) => Promise<ContentVersionDto[]>
```

Ошибки: `CONTENT_PROVIDER_ERROR`, `INVALID_PAGINATION`.

#### `get_content_version`

Возвращает одну версию контента.

```typescript
getContentVersion: (
  params: ContentGetVersionParamsDto,
) => Promise<ContentVersionDto>
```

Ошибки: `CONTENT_PROVIDER_ERROR`, `NOT_FOUND`.

## События

### `InstanceEventDto`

```typescript
type InstanceEventDto = {
  seq: number,
  event: InstanceEventTypeDto,
  instanceId: string,
}

type InstanceEventTypeDto =
  | "created"
  | "synced"
  | "content_synced"
  | "edited"
  | "removed"
  | "launch_started"
  | "launch_ended";
```

| Поле | Тип | Описание |
|---|---|---|
| `seq` | `number` | Номер в единой последовательности |
| `event` | `InstanceEventTypeDto` | Что произошло |
| `instanceId` | `string` | Экземпляр |

| Значение | Когда |
|---|---|
| `created` | Экземпляр создан |
| `synced` | Экземпляр синхронизирован с диском |
| `content_synced` | Контент синхронизирован |
| `edited` | Настройки изменены |
| `removed` | Экземпляр удалён |
| `launch_started` | Запуск начат |
| `launch_ended` | Запуск окончен |

## Ошибки

### `InstanceErrorDto`

Тег `code`, содержимое `payload`, значения `SCREAMING_SNAKE_CASE`.

| Код | Содержимое | Когда |
|---|---|---|
| `STORAGE` | `cause` | Ошибка базы |
| `NOT_FOUND` | — | Экземпляр не найден |
| `INVALID_RECORD` | `cause` | Строка не разбирается |
| `CONTENT_PROVIDER_NOT_FOUND` | — | Провайдер не найден |
| `INSTANCE_STILL_INSTALLING` | — | Экземпляр устанавливается |
| `INSTANCE_ALREADY_RUNNING` | — | Экземпляр запущен |
| `PRELAUNCH_COMMAND_ERROR` | `hook`, `reason` | Хук завершился с ошибкой |
| `PRELAUNCH_COMMAND_TIMEOUT` | `hook` | Хук дольше 10 минут |
| `VALIDATION_ERROR` | `field`, `reason` | Недопустимое поле |
| `IMPORTER_NOT_FOUND` | `importerId` | Импортёр не найден |
| `IMPORT_FAILED` | `pluginId`, `capabilityId`, `cause` | Импорт не удался |
| `PLUGIN_NOT_RUNNING` | `pluginId` | Плагин не загружен |
| `CACHES_BEING_CLEARED` | — | Кэш очищается |
| `ICON_TOO_LARGE` | `limit` | Иконка больше лимита |
| `ICON_NOT_SUPPORTED` | — | Формат иконки не поддерживается |
| `CANCELLED` | — | Работа отменена |
| `PACK_INFO_NOT_FOUND` | `instanceId` | Нет сведений о сборке |
| `UPDATER_NOT_FOUND` | `pluginId` | Апдейтер не найден |
| `UPDATE_FAILED` | `pluginId`, `capabilityId`, `cause` | Обновление не удалось |
| `NOT_BROKEN` | — | Экземпляр не сломан |
| `UNMANAGED_INSTANCE` | — | Экземпляр не управляется лаунчером |
| `CONTENT_DUPLICATION` | `path` | Файл уже есть |
| `CONTENT_FILENAME` | `path` | Недопустимое имя файла |
| `PACK_FILE_NOT_FOUND` | `instanceId`, `contentPath` | Файл не найден |
| `NOT_A_CONTENT_FILE` | `path` | Файл не является контентом |
| `CONTENT_STATE_CHANGE_FAILED` | `path`, `cause` | Не удалось изменить состояние |
| `INVALID_RELATIVE_PATH` | `path`, `reason` | Недопустимый относительный путь |
| `INVALID_CONTENT_ID` | `value` | Недопустимый идентификатор контента |
| `INVALID_GAME_VERSION` | `value` | Недопустимая версия игры |
| `INVALID_PAGINATION` | `field`, `value` | Недопустимая пагинация |
| `INVALID_LOADER_VERSION` | `value` | Недопустимая версия загрузчика |
| `PATH_ESCAPES_INSTANCE` | `path` | Путь выходит за каталог |
| `FILE_TOO_LARGE` | `path`, `size`, `limit` | Файл больше лимита |
| `CONTENT_DOWNLOAD_ERROR` | `url`, `reason` | Загрузка не удалась |
| `CONTENT_PROVIDER_ERROR` | `pluginId`, `reason` | Провайдер вернул ошибку |
| `CONTENT_FOR_GAME_VERSION_NOT_FOUND` | `gameVersion`, `contentType` | Нет версии для игры |
| `UNSUPPORTED_CONTENT_TYPE` | `contentType` | Тип не поддерживается |
| `UNSUPPORTED_OPERATION` | `operation` | Операция не поддерживается |
| `PLATFORM_PROVIDER_NOT_FOUND` | `platform` | Провайдер платформы не найден |
| `PLATFORM_PROVIDER_NOT_CHOSEN` | `platform` | Провайдер не выбран |
| `GAME_CHANGE_NOT_ALLOWED` | `instanceId` | Смену игры нельзя выполнить |

### `BrokenInstanceReasonDto`

| Код | Содержимое |
|---|---|
| `INVALID_ID` | — |
| `INVALID_GAME_VERSION` | `value` |
| `INVALID_LOADER` | `value` |
| `INVALID_INSTALL_STAGE` | `value` |
| `INVALID_COLUMN` | `column` |
| `UNREADABLE_FILE` | `cause` |
| `LEGACY_ID_MISMATCH` | `fileId` |
| `NOT_MIGRATED` | — |

### `PathRejectionDto`

| Значение | Причина |
|---|---|
| `empty` | Пустой путь |
| `nul_byte` | Содержит нулевой байт |
| `backslash` | Содержит обратный слэш |
| `absolute` | Абсолютный путь |
| `empty_segment` | Пустой сегмент |
| `dot_segment` | Сегмент `.` или `..` |
| `colon` | Содержит двоеточие |
| `trailing_dot_or_space` | Заканчивается точкой или пробелом |
| `reserved_name` | Зарезервированное имя Windows |
| `not_plain` | Не простое имя |
| `escapes_root` | Выходит за корень |
| `not_utf8` | Не UTF-8 |
| `not_single_segment` | Больше одного сегмента |
| `not_regular_file` | Не обычный файл |

## Смотрите также

- [../domains/INSTANCE.md](../domains/INSTANCE.md) — домен.
- [../features/instance-lifecycle.md](../features/instance-lifecycle.md) — сценарии.
- [../reference/commands.md](../reference/commands.md) — все команды.
- [../reference/errors.md](../reference/errors.md) — все коды.

## История

| Дата | Изменение |
|---|---|
| 2026-11-21 | Первая версия |
