# Контракт PLATFORM

**Версия продукта:** 0.10.5
**Обновлено:** 2026-11-21
**Владелец:** команда ядра
**Статус:** актуально

## Назначение

Описывает, что пересекает границу в домене `PLATFORM`: 13 команд четырёх плагинов (`java`, `minecraft`, `process`, `game-log`), два события и коды ошибок.

## Общие правила

| Правило | Значение |
|---|---|
| Префиксы команд | `plugin:java\|`, `plugin:minecraft\|`, `plugin:process\|`, `plugin:game-log\|` |
| Имена событий | `plugin:process:process-event-dto`, `plugin:game-log:game-log-event-dto` |
| Формат полей | `camelCase` |
| Формат значений перечислений | `snake_case` |
| Формат кодов ошибок | `SCREAMING_SNAKE_CASE` |
| Идемпотентность | Команды, меняющие состояние, требуют `requestId` |

## Операции

### Java

#### `list`

Возвращает установленные среды Java.

```typescript
list: () => Promise<JavaDto[]>
```

#### `edit`

Изменяет запись о Java.

```typescript
edit: (editJava: EditJavaDto, requestId: RequestId) => Promise<JavaDto>
```

Ошибки: `NOT_FOUND`, `INVALID_PATH`, `INVALID_VERSION`.

#### `remove`

Удаляет среду Java.

```typescript
remove: (version: number, requestId: RequestId) => Promise<null>
```

| Параметр | Тип | Обязателен | Описание |
|---|---|---|---|
| `version` | `number` | да | Мажорная версия |
| `requestId` | `RequestId` | да | Идентификатор запроса |

Ошибки: `NOT_FOUND`, `REMOVE_OLD_INSTALLATION_ERROR`.

#### `install`

Устанавливает среду Java.

```typescript
install: (installJava: InstallJavaDto, requestId: RequestId) => Promise<JavaDto>
```

Ошибки: `VERSION_NOT_AVAILABLE`, `FAILED_TO_INSTALL`, `FAILED_TO_GET_PROPERTIES`, `PROPERTIES_TIMEOUT`, `CANCELLED`.

#### `test_jre`

Проверяет среду Java по пути.

```typescript
testJre: (path: string) => Promise<JavaDto>
```

Ошибки: `INVALID_PATH`, `EMPTY_PATH`, `RELATIVE_PATH`, `FAILED_TO_GET_PROPERTIES`, `PROPERTIES_TIMEOUT`.

Проверка запускает `java -version` с таймаутом 15 секунд.

#### `discover`

Ищет установленные среды Java в системе.

```typescript
discover: () => Promise<JavaDto[]>
```

#### `get_active_installations`

Возвращает мажорные версии, которые использует хотя бы один экземпляр.

```typescript
getActiveInstallations: () => Promise<number[]>
```

### Minecraft

#### `get_minecraft_version_manifest`

Возвращает манифест версий Minecraft.

```typescript
getMinecraftVersionManifest: () => Promise<VersionManifestDto>
```

Ошибки: `STORAGE_FAILURE`, `PARSE_FAILED`.

#### `get_loader_version_manifest`

Возвращает манифест версий загрузчика.

```typescript
getLoaderVersionManifest: (loader: ModLoaderDto) => Promise<ModdedManifestDto>
```

Ошибки: `LOADER_NOT_FOUND`, `STORAGE_FAILURE`, `PARSE_FAILED`.

### Процессы

#### `list`

Возвращает запущенные процессы игры.

```typescript
list: () => Promise<MinecraftProcessMetadataDto[]>
```

#### `take_skipped_hook_notices`

Возвращает и очищает уведомления о пропущенных хуках.

```typescript
takeSkippedHookNotices: (requestId: RequestId) => Promise<WarningDto[]>
```

Команда изменяет состояние: уведомления удаляются после чтения.

### Логи

#### `list_logs`

Возвращает источники лога экземпляра.

```typescript
listLogs: (id: string) => Promise<LogSourceDto[]>
```

Ошибки: `INVALID_SOURCE`, `IO`.

#### `read_log`

Читает порцию строк лога.

```typescript
readLog: (
  id: string,
  sourceId: string,
  cursor: LogCursorDto,
  maxBytes: number,
) => Promise<LogPageDto>
```

| Параметр | Тип | Обязателен | Описание |
|---|---|---|---|
| `id` | `string` | да | Идентификатор экземпляра |
| `sourceId` | `string` | да | Идентификатор источника |
| `cursor` | `LogCursorDto` | да | Позиция чтения |
| `maxBytes` | `number` | да | Максимум байт в ответе |

Ошибки: `SOURCE_NOT_FOUND`, `TOO_LARGE`, `IO`.

## События

### `ProcessEventDto`

```typescript
type ProcessEventDto = {
  seq: number,
  instanceId: string,
  processId: string,
  event: ProcessEventTypeDto,
  message: string,
  exitCode: number | null,
  crashed: boolean,
  hookError: HookErrorDto | null,
}

type ProcessEventTypeDto =
  | "launched"
  | "adopted"
  | "finished"
  | "post_exit_hook_failed";
```

| Поле | Тип | Описание |
|---|---|---|
| `seq` | `number` | Номер в единой последовательности |
| `instanceId` | `string` | Экземпляр |
| `processId` | `string` | Идентификатор процесса в лаунчере |
| `event` | `ProcessEventTypeDto` | Что произошло |
| `message` | `string` | Текст на английском для логов |
| `exitCode` | `number \| null` | Код выхода, `null` при сигнале |
| `crashed` | `boolean` | Признак падения |
| `hookError` | `HookErrorDto \| null` | Причина сбоя хука |

| Значение | Когда |
|---|---|
| `launched` | Игра запущена лаунчером |
| `adopted` | Найдена ранее запущенная игра |
| `finished` | Игра завершилась |
| `post_exit_hook_failed` | Хук после выхода не выполнился |

### `GameLogEventDto`

```typescript
type GameLogEventDto = {
  seq: number,
  instanceId: string,
  sourceId: string,
  start: number,
  end: number,
  text: string,
}
```

| Поле | Тип | Описание |
|---|---|---|
| `seq` | `number` | Номер в единой последовательности |
| `instanceId` | `string` | Экземпляр |
| `sourceId` | `string` | Источник лога |
| `start` | `number` | Первая строка диапазона |
| `end` | `number` | Последняя строка диапазона |
| `text` | `string` | Текст строк; пустой, если строк слишком много |

Пустой `text` означает: интерфейс должен прочитать диапазон через `read_log`.

## Ошибки

### `JavaErrorDto`

| Код | Содержимое | Когда |
|---|---|---|
| `NOT_FOUND` | — | Java не найдена |
| `INVALID_PATH` | `path` | Недопустимый путь |
| `EMPTY_PATH` | — | Пустой путь |
| `RELATIVE_PATH` | `path` | Относительный путь |
| `INVALID_VERSION` | `version` | Недопустимая версия |
| `FAILED_TO_GET_PROPERTIES` | `path`, `cause` | `java -version` не ответил |
| `PROPERTIES_TIMEOUT` | `path`, `seconds` | Таймаут проверки |
| `VERSION_NOT_AVAILABLE` | `version`, `os`, `arch` | Версии нет для платформы |
| `VERSION_GET_FAILED` | `version`, `os`, `arch`, `cause` | Не удалось получить версию |
| `FAILED_TO_INSTALL` | `version`, `os`, `arch`, `cause` | Установка не удалась |
| `REMOVE_OLD_INSTALLATION_ERROR` | `path`, `cause` | Старая установка не удалена |
| `STORAGE_ERROR` | `cause` | Ошибка базы |
| `CANCELLED` | — | Отменено |

### `MinecraftErrorDto`

| Код | Содержимое | Когда |
|---|---|---|
| `VERSION_NOT_FOUND` | `version` | Версии нет в манифесте |
| `VERSION_FOR_LOADER_NOT_FOUND` | `version`, `loader` | Нет версии для загрузчика |
| `LOADER_NOT_FOUND` | `loader` | Загрузчик не найден |
| `LOADER_VERSION_REQUIRED` | `loader` | Нужна версия загрузчика |
| `DEFAULT_LOADER_NOT_FOUND` | `loader` | Нет версии по умолчанию |
| `PROCESSOR_FAILED` | `reason` | Процессор не выполнился |
| `PRE_LAUNCH_FAILED` | `cause` | Подготовка не удалась |
| `POST_LAUNCH_FAILED` | `cause` | Завершение не удалось |
| `PATH_NOT_FOUND` | `path`, `entityType` | Путь не найден |
| `PARSE_FAILED` | `path`, `cause` | Разбор не удался |
| `STORAGE_FAILURE` | `cause` | Ошибка базы |
| `INVALID_LOG_CONFIG_NAME` | `name` | Недопустимое имя конфигурации лога |
| `UNSAFE_METADATA_PATH` | `path` | Небезопасный путь из метаданных |
| `MAIN_CLASS_NOT_FOUND` | `version` | Нет главного класса |
| `UNRESOLVED_PLACEHOLDER` | `value` | Плейсхолдер не разрешён |
| `CANNOT_READ_PROCESSOR` | `path`, `cause` | Процессор не читается |
| `CANNOT_READ_MANIFEST` | `path`, `cause` | Манифест не читается |
| `SPAWN_FAILED` | `cause` | Процесс не запустился |
| `EXITED` | `code` | Процесс завершился |
| `TERMINATED` | `code` | Процесс убит |
| `TASK_FAILED` | `cause` | Задача не выполнена |

### `ProcessErrorDto`

| Код | Содержимое | Когда |
|---|---|---|
| `KILL_ERROR` | `id` | Процесс не завершён |
| `WAIT_ERROR` | `id` | Ожидание не удалось |
| `NOT_TAKEN_OVER_YET` | `id` | Процесс ещё не найден |
| `SAVED_GAMES_UNREADABLE` | `cause` | Список процессов не читается |
| `IO` | `cause` | Ошибка ввода-вывода |

### `GameLogErrorDto`

| Код | Содержимое | Когда |
|---|---|---|
| `INVALID_SOURCE` | `sourceId` | Недопустимый источник |
| `SOURCE_NOT_FOUND` | `sourceId` | Источника нет |
| `TOO_LARGE` | `sourceId`, `limit` | Лог больше лимита |
| `IO` | `cause` | Ошибка ввода-вывода |

### `HookErrorDto`

| Код | Содержимое | Когда |
|---|---|---|
| `INVALID` | `hook`, `reason` | Команда не разбирается |
| `SPAWN_FAILED` | `hook`, `program`, `cause` | Процесс не запустился |
| `WAIT_FAILED` | `hook`, `program`, `cause` | Ожидание не удалось |

`HookKindDto`: `pre_launch`, `wrapper`, `post_exit`.

`CommandParseReasonDto`: `empty`, `unclosed_quote`.

## Смотрите также

- [../domains/PLATFORM.md](../domains/PLATFORM.md) — домен.
- [../features/process-tracking.md](../features/process-tracking.md) — сценарии.
- [../reference/commands.md](../reference/commands.md) — все команды.
- [../reference/limits.md](../reference/limits.md) — таймауты.

## История

| Дата | Изменение |
|---|---|
| 2026-11-21 | Первая версия |
