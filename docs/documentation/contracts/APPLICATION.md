# Контракт APPLICATION

**Версия продукта:** 0.10.5
**Обновлено:** 2026-11-21
**Владелец:** команда ядра
**Статус:** актуально

## Назначение

Описывает, что пересекает границу в домене `APPLICATION`: 25 команд пяти плагинов (`application`, `auth`, `events`, `settings`, `update`), три события и коды ошибок.

## Общие правила

| Правило | Значение |
|---|---|
| Префиксы команд | `plugin:application\|`, `plugin:auth\|`, `plugin:events\|`, `plugin:settings\|`, `plugin:update\|` |
| Имена событий | `plugin:events:progress-event-dto`, `plugin:events:cache-event-dto`, `plugin:events:warning-event-dto` |
| Формат полей | `camelCase` |
| Формат значений перечислений | `snake_case` |
| Формат кодов ошибок | `SCREAMING_SNAKE_CASE` |
| Идемпотентность | Команды, меняющие состояние, требуют `requestId` |

## Операции

### Приложение

#### `recreate_window`

Пересоздаёт главное окно.

```typescript
recreateWindow: () => Promise<null>
```

Ошибки: `CAN_NOT_RECREATE_WINDOW`.

#### `quit_app`

Завершает приложение.

```typescript
quitApp: () => Promise<null>
```

#### `set_close_confirmation_ready`

Сообщает, что интерфейс готов обработать подтверждение закрытия.

```typescript
setCloseConfirmationReady: (ready: boolean) => Promise<null>
```

#### `reveal_in_explorer`

Открывает путь в проводнике.

```typescript
revealInExplorer: (path: string, exact: boolean) => Promise<null>
```

| Параметр | Тип | Обязателен | Описание |
|---|---|---|---|
| `path` | `string` | да | Путь |
| `exact` | `boolean` | да | Выделить файл, а не открыть папку |

Ошибки: `NOT_FOUND`, `PERMISSION_DENIED`.

### Аккаунты

#### `list_accounts`

Возвращает все аккаунты.

```typescript
listAccounts: () => Promise<AccountDto[]>
```

#### `create_offline_account`

Создаёт офлайн-аккаунт.

```typescript
createOfflineAccount: (username: string, requestId: RequestId) => Promise<AccountDto>
```

Ошибки: `INVALID_USERNAME_LENGTH`, `INVALID_USERNAME_CHARS`, `ACCOUNT_ALREADY_EXISTS`.

#### `change_account`

Делает аккаунт активным.

```typescript
changeAccount: (id: string, requestId: RequestId) => Promise<AccountDto>
```

Ошибки: `CREDENTIALS_NOT_FOUND`.

#### `logout`

Снимает активность аккаунта.

```typescript
logout: (id: string, requestId: RequestId) => Promise<null>
```

Ошибки: `CREDENTIALS_NOT_FOUND`, `NO_ACTIVE_CREDENTIALS`.

### События

#### `list_progress_bars`

Возвращает активные полосы прогресса.

```typescript
listProgressBars: () => Promise<ProgressBarDto[]>
```

#### `cancel_progress`

Отменяет работу полосы.

```typescript
cancelProgress: (progressBarId: string) => Promise<null>
```

Ошибки: `NO_LOADING_BAR`.

Команда не требует `requestId`: отмена идемпотентна по своей природе.

### Настройки

#### `get`

Возвращает общие настройки.

```typescript
get: () => Promise<SettingsDto>
```

#### `edit`

Изменяет общие настройки.

```typescript
edit: (editSettings: EditSettingsDto, requestId: RequestId) => Promise<SettingsDto>
```

Ошибки: `INVALID_MAX_CONCURRENT_DOWNLOADS`, `INVALID_PLATFORM_PROVIDER`, `STORAGE_FAILURE`.

#### `get_max_ram`

Возвращает максимум памяти системы.

```typescript
getMaxRam: () => Promise<RamSettingsDto>
```

#### `clear_cache`

Очищает кэш.

```typescript
clearCache: (requestId: RequestId) => Promise<ClearCacheOutcomeDto>
```

Ошибки: `CACHES_BEING_CLEARED`.

#### `get_cache_usage`

Возвращает занятое кэшем место.

```typescript
getCacheUsage: () => Promise<CacheUsageDto>
```

#### `is_cache_busy`

Сообщает, занят ли кэш.

```typescript
isCacheBusy: () => Promise<boolean>
```

#### `get_storage_usage`

Возвращает занятое хранилищем место.

```typescript
getStorageUsage: () => Promise<StorageUsageDto>
```

#### `get_default_instance_settings`

Возвращает умолчания экземпляра.

```typescript
getDefaultInstanceSettings: () => Promise<DefaultInstanceSettingsDto>
```

#### `edit_default_instance_settings`

Изменяет умолчания экземпляра.

```typescript
editDefaultInstanceSettings: (
  editSettings: EditDefaultInstanceSettingsDto,
  requestId: RequestId,
) => Promise<DefaultInstanceSettingsDto>
```

Ошибки: `INVALID_MEMORY`, `FORMAT`, `INVALID_PART`, `STORAGE_FAILURE`.

#### `get_app_settings`

Возвращает настройки окна.

```typescript
getAppSettings: () => Promise<AppSettingsDto>
```

#### `edit_app_settings`

Изменяет настройки окна.

```typescript
editAppSettings: (
  editAppSettings: EditAppSettingsDto,
  requestId: RequestId,
) => Promise<AppSettingsDto>
```

Ошибки: `CAN_NOT_SET_EFFECT`, `CAN_NOT_RECREATE_WINDOW`, `STORAGE`.

#### `list_system_fonts`

Возвращает список системных шрифтов.

```typescript
listSystemFonts: () => Promise<string[]>
```

### Обновление

#### `check_for_updates`

Проверяет наличие обновления лаунчера.

```typescript
checkForUpdates: () => Promise<UpdateDto | null>
```

`null` означает, что обновления нет. Это не ошибка.

Ошибки: `NETWORK`.

#### `install_update`

Устанавливает обновление.

```typescript
installUpdate: (
  allowRunningGames: boolean,
  requestId: RequestId,
) => Promise<null>
```

| Параметр | Тип | Обязателен | Описание |
|---|---|---|---|
| `allowRunningGames` | `boolean` | да | Разрешить установку при запущенной игре |
| `requestId` | `RequestId` | да | Идентификатор запроса |

Ошибки: `NO_PENDING_UPDATE`, `GAME_RUNNING`, `SIGNATURE`, `INSTALL`, `NETWORK`.

#### `games_carry_on_update`

Сообщает, продолжат ли игры работу после обновления.

```typescript
gamesCarryOnUpdate: () => Promise<boolean>
```

## События

### `ProgressEventDto`

```typescript
type ProgressEventDto = {
  seq: number,
  event: ProgressEventTypeDto,
  progressBarId: string,
  fraction: number | null,
  message: string,
  stage: ProgressStageDto | null,
  status: ProgressStatusDto,
  parentId: string | null,
  mirrorOf: string | null,
  bytesDone: number | null,
  bytesTotal: number | null,
  speed: number | null,
  cancel: CancelStateDto | null,
}

type ProgressStageDto =
  | "preparing"
  | "downloading"
  | "verifying"
  | "installing"
  | "extracting"
  | "finishing"
  | "by_plugin";
```

| Поле | Тип | Описание |
|---|---|---|
| `seq` | `number` | Номер в единой последовательности |
| `event` | `ProgressEventTypeDto` | Тип изменения |
| `progressBarId` | `string` | Идентификатор полосы |
| `fraction` | `number \| null` | Доля; `null` — работа окончена |
| `message` | `string` | Текст для пользователя |
| `stage` | `ProgressStageDto \| null` | Стадия работы |
| `status` | `ProgressStatusDto` | Чем окончена |
| `parentId` | `string \| null` | Родительская полоса |
| `mirrorOf` | `string \| null` | Полоса, которую эта отражает |
| `bytesDone` | `number \| null` | Скачано байт |
| `bytesTotal` | `number \| null` | Всего байт |
| `speed` | `number \| null` | Байт в секунду |
| `cancel` | `CancelStateDto \| null` | Можно ли отменить |

`bytesDone` и `bytesTotal` — числа, а не `u64`: Specta не экспортирует `u64`. Точность выше 2^53 не нужна.

`CancelStateDto`: `open` — отмена сейчас прервёт работу.

### `CacheEventDto`

```typescript
type CacheEventDto = {
  seq: number,
} & CacheEventKindDto;

type CacheEventKindDto =
  | { type: "changed" }
  | { type: "busy_changed"; busy: boolean };
```

| Значение | Когда |
|---|---|
| `changed` | Содержимое кэша изменилось |
| `busy_changed` | Кэш стал занят или свободен |

### `WarningEventDto`

```typescript
type WarningEventDto = {
  seq: number,
  warning: WarningDto,
}

type WarningDto =
  | { code: "INSTANCE_ICON_NOT_IMPORTED"; payload: { cause: CauseDto } }
  | { code: "INSTANCE_ICON_TOO_LARGE"; payload: { limit: string } }
  | { code: "INSTANCE_ICON_NOT_SUPPORTED" }
  | { code: "POST_EXIT_HOOK_SKIPPED"; payload: { instanceId: string; instanceName: string } };
```

| Код | Когда |
|---|---|
| `INSTANCE_ICON_NOT_IMPORTED` | Иконка не импортирована |
| `INSTANCE_ICON_TOO_LARGE` | Иконка больше лимита |
| `INSTANCE_ICON_NOT_SUPPORTED` | Формат иконки не поддерживается |
| `POST_EXIT_HOOK_SKIPPED` | Игра завершилась без наблюдения |

## Ошибки

### `ApplicationErrorDto`

| Код | Содержимое | Когда |
|---|---|---|
| `NOT_FOUND` | — | Объект не найден |
| `PERMISSION_DENIED` | — | Нет прав |
| `ALREADY_EXISTS` | — | Уже существует |
| `STORAGE_FULL` | — | Диск заполнен |
| `READ_ONLY_FILESYSTEM` | — | Файловая система только для чтения |
| `RESOURCE_BUSY` | — | Ресурс занят |
| `TIMED_OUT` | — | Истекло время |
| `INVALID_DATA` | — | Недопустимые данные |
| `IO` | `cause` | Ошибка ввода-вывода |
| `INTERNAL` | `cause` | Внутренняя ошибка |
| `DUPLICATE_REQUEST` | — | Повтор с тем же `requestId` |

### `AuthErrorDto`

| Код | Содержимое | Когда |
|---|---|---|
| `CREDENTIALS_NOT_FOUND` | `id` | Аккаунт не найден |
| `NO_ACTIVE_CREDENTIALS` | — | Нет активного аккаунта |
| `INVALID_USERNAME_LENGTH` | `min`, `max` | Недопустимая длина имени |
| `INVALID_USERNAME_CHARS` | — | Недопустимые символы |
| `ACCOUNT_ALREADY_EXISTS` | — | Имя занято |
| `INVALID_ACCOUNT_TYPE` | — | Тип не поддерживается |
| `TOKEN_EXPIRED` | — | Токен истёк |
| `STORAGE_ERROR` | — | Ошибка базы |

### `SettingsErrorDto`

| Код | Содержимое | Когда |
|---|---|---|
| `NOT_FOUND` | — | Строки настроек нет |
| `STORAGE_FAILURE` | — | Ошибка базы |
| `INVALID_PLATFORM_PROVIDER` | — | Недопустимый провайдер |
| `INVALID_MAX_CONCURRENT_DOWNLOADS` | — | Недопустимое число загрузок |
| `INVALID_MEMORY` | — | Недопустимая память |
| `FORMAT` | `value` | Неверный формат |
| `INVALID_PART` | `value` | Неверная часть значения |

### `AppSettingsErrorDto`

| Код | Содержимое | Когда |
|---|---|---|
| `CAN_NOT_SET_EFFECT` | `reason` | Эффект не поддерживается |
| `CAN_NOT_RECREATE_WINDOW` | `reason` | Окно не пересоздано |
| `STORAGE` | `cause` | Ошибка базы |

### `UpdateErrorDto`

| Код | Содержимое | Когда |
|---|---|---|
| `NO_PENDING_UPDATE` | — | Обновления нет |
| `GAME_RUNNING` | — | Игра запущена |
| `NETWORK` | `cause` | Сеть недоступна |
| `SIGNATURE` | `cause` | Подпись неверна |
| `INSTALL` | `cause` | Установка не удалась |
| `OTHER` | `cause` | Иная ошибка |

### `EventErrorDto`

| Код | Содержимое | Когда |
|---|---|---|
| `NOT_INITIALIZED` | — | События не готовы |
| `NO_LOADING_BAR` | `id` | Полосы нет |
| `SERIALIZE_ERROR` | `cause` | Событие не сериализуется |
| `STORAGE_ERROR` | `cause` | Ошибка базы |

### `WindowErrorDto`

| Код | Содержимое | Когда |
|---|---|---|
| `ALREADY_EXISTS` | `label` | Окно уже есть |
| `NOT_FOUND` | `label` | Окна нет |
| `PLATFORM_NOT_SUPPORTED` | — | Платформа не поддерживается |
| `OTHER` | `cause` | Иная ошибка |

`WindowLabelDto`: `main`.

### `RequestErrorDto`

| Код | Содержимое | Когда |
|---|---|---|
| `ACQUIRE` | — | Слот загрузки не получен |
| `REQUEST_SEND` | `cause` | Запрос не отправлен |
| `MIDDLEWARE` | `cause` | Ошибка промежуточного слоя |
| `HASH` | `actual`, `expected` | Хеш не совпал |
| `JSON` | `cause` | Ошибка JSON |
| `TOML` | `cause` | Ошибка TOML |
| `PARSE` | — | Ошибка разбора |
| `STATUS` | `status`, `url` | Ответ не 2xx |
| `TOO_LARGE` | `limit` | Ответ больше лимита |
| `IO` | `path`, `cause` | Ошибка ввода-вывода |

### `CauseDto`

| Вариант | Поля | Когда |
|---|---|---|
| `io` | `kind` | Ошибка файловой системы |
| `network` | `kind`, `url` | Сеть недоступна |
| `http_status` | `status`, `url` | Ответ не 2xx |
| `parse` | `line`, `column` | Ошибка разбора |
| `database` | — | Ошибка SQLite |
| `unknown` | `details` | Единственное место с сырым текстом |

`NetworkErrorKindDto`: `timeout`, `connect`, `redirect`, `body`.

## Смотрите также

- [../diagrams/sequences/command-idempotency.md](../diagrams/sequences/command-idempotency.md) — requestId.
- [../domains/APPLICATION.md](../domains/APPLICATION.md) — домен.
- [../features/settings.md](../features/settings.md) — настройки.
- [../features/event-stream.md](../features/event-stream.md) — события.
- [../reference/errors.md](../reference/errors.md) — все коды.

## История

| Дата | Изменение |
|---|---|
| 2026-11-21 | Первая версия |
