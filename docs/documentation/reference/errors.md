# Справочник ошибок

**Версия продукта:** 0.10.5
**Обновлено:** 2026-11-21
**Владелец:** команда платформы
**Статус:** актуально

## Назначение

Полный список кодов ошибок, которые серверная зона возвращает интерфейсу, и кодов причин, которые интерфейс переводит сам.

## Схема

| Поле | Значение |
|---|---|
| Формат ответа | `FrontendError` с тегом `type` и содержимым `payload` |
| Формат кода | `SCREAMING_SNAKE_CASE` |
| Формат причины | `snake_case` |
| Сырой текст | Только в `CauseDto::Unknown { details }` |
| Перевод | Выполняет интерфейс по коду |

### Форма ответа

```typescript
type FrontendError =
  | { type: "app_settings"; payload: AppSettingsErrorDto }
  | { type: "window"; payload: WindowErrorDto }
  | { type: "application"; payload: ApplicationErrorDto }
  | { type: "auth"; payload: AuthErrorDto }
  | { type: "event"; payload: EventErrorDto }
  | { type: "file_watcher"; payload: FileWatcherErrorDto }
  | { type: "game_log"; payload: GameLogErrorDto }
  | { type: "hook"; payload: HookErrorDto }
  | { type: "instance"; payload: InstanceErrorDto }
  | { type: "java"; payload: JavaErrorDto }
  | { type: "minecraft"; payload: MinecraftErrorDto }
  | { type: "plugin"; payload: PluginErrorDto }
  | { type: "process"; payload: ProcessErrorDto }
  | { type: "request"; payload: RequestErrorDto }
  | { type: "settings"; payload: SettingsErrorDto }
  | { type: "update"; payload: UpdateErrorDto };
```

Поле `type` выбирает категорию. Поле `payload` содержит код и аргументы.

### Ожидаемые ошибки

Четыре ошибки считаются ожидаемыми: они пишутся в лог на уровне `debug`, а не `warn`.

| Ошибка | Почему ожидаемая |
|---|---|
| `instance` / `CANCELLED` | Пользователь сам отменил |
| `java` / `CANCELLED` | Пользователь сам отменил |
| `update` / `GAME_RUNNING` | Пользователь не закрыл игру |
| `application` / `DUPLICATE_REQUEST` | Повтор запроса |

## `CauseDto`

Категория причины. Интерфейс переводит её сам, не показывая сырой текст.

| Вариант | Поля | Когда |
|---|---|---|
| `io` | `kind` | Ошибка файловой системы |
| `network` | `kind`, `url` | Сеть недоступна |
| `http_status` | `status`, `url` | Ответ не 2xx |
| `parse` | `line`, `column` | Ошибка разбора |
| `database` | — | Ошибка SQLite |
| `unknown` | `details` | Единственное место с сырым текстом |

`IoErrorKindDto`: `not_found`, `permission_denied`, `already_exists`, `storage_full`, `read_only_filesystem`, `resource_busy`, `timed_out`, `invalid_data`, `other`.

`NetworkErrorKindDto`: `timeout`, `connect`, `redirect`, `body`.

URL в причине очищается от учётных данных, query и fragment. Это защищает от утечки токенов в лог и интерфейс.

## `application`

| Код | Содержимое | Когда | Действие |
|---|---|---|---|
| `NOT_FOUND` | — | Объект не найден | Обновить состояние |
| `PERMISSION_DENIED` | — | Нет прав | Проверить права |
| `ALREADY_EXISTS` | — | Уже существует | — |
| `STORAGE_FULL` | — | Диск заполнен | Освободить место |
| `READ_ONLY_FILESYSTEM` | — | ФС только для чтения | Выбрать другой путь |
| `RESOURCE_BUSY` | — | Ресурс занят | Повторить позже |
| `TIMED_OUT` | — | Истекло время | Повторить |
| `INVALID_DATA` | — | Недопустимые данные | Обратиться к разработчику |
| `IO` | `cause` | Ошибка ввода-вывода | Зависит от причины |
| `INTERNAL` | `cause` | Внутренняя ошибка | Обратиться к разработчику |
| `DUPLICATE_REQUEST` | — | Повтор с тем же `requestId` | Создать новый `requestId` |

## `auth`

| Код | Содержимое | Когда | Действие |
|---|---|---|---|
| `CREDENTIALS_NOT_FOUND` | `id` | Аккаунт не найден | Обновить список |
| `NO_ACTIVE_CREDENTIALS` | — | Нет активного аккаунта | Создать или выбрать |
| `INVALID_USERNAME_LENGTH` | `min`, `max` | Недопустимая длина | Исправить имя |
| `INVALID_USERNAME_CHARS` | — | Недопустимые символы | Исправить имя |
| `ACCOUNT_ALREADY_EXISTS` | — | Имя занято | Выбрать другое |
| `INVALID_ACCOUNT_TYPE` | — | Тип не поддерживается | Выбрать другой |
| `TOKEN_EXPIRED` | — | Токен истёк | Войти заново |
| `STORAGE_ERROR` | — | Ошибка базы | Повторить |

## `instance`

| Код | Содержимое | Когда | Действие |
|---|---|---|---|
| `STORAGE` | `cause` | Ошибка базы | Повторить |
| `NOT_FOUND` | — | Экземпляр не найден | Обновить список |
| `INVALID_RECORD` | `cause` | Строка не разбирается | Обратиться к разработчику |
| `CONTENT_PROVIDER_NOT_FOUND` | — | Провайдер не найден | Выбрать провайдера |
| `INSTANCE_STILL_INSTALLING` | — | Идёт установка | Дождаться |
| `INSTANCE_ALREADY_RUNNING` | — | Экземпляр запущен | Остановить |
| `PRELAUNCH_COMMAND_ERROR` | `hook`, `reason` | Хук завершился с ошибкой | Исправить хук |
| `PRELAUNCH_COMMAND_TIMEOUT` | `hook` | Хук дольше 10 минут | Сократить хук |
| `VALIDATION_ERROR` | `field`, `reason` | Недопустимое поле | Исправить ввод |
| `IMPORTER_NOT_FOUND` | `importerId` | Импортёр не найден | Установить плагин |
| `IMPORT_FAILED` | `pluginId`, `capabilityId`, `cause` | Импорт не удался | Проверить файл |
| `PLUGIN_NOT_RUNNING` | `pluginId` | Плагин не загружен | Включить плагин |
| `CACHES_BEING_CLEARED` | — | Кэш очищается | Дождаться |
| `ICON_TOO_LARGE` | `limit` | Иконка больше лимита | Уменьшить |
| `ICON_NOT_SUPPORTED` | — | Формат не поддерживается | Выбрать PNG |
| `CANCELLED` | — | Отменено | — |
| `PACK_INFO_NOT_FOUND` | `instanceId` | Нет сведений о сборке | — |
| `UPDATER_NOT_FOUND` | `pluginId` | Апдейтер не найден | Установить плагин |
| `UPDATE_FAILED` | `pluginId`, `capabilityId`, `cause` | Обновление не удалось | Повторить |
| `NOT_BROKEN` | — | Экземпляр не сломан | Обновить список |
| `UNMANAGED_INSTANCE` | — | Экземпляр не управляется | — |
| `CONTENT_DUPLICATION` | `path` | Файл уже есть | Заменить |
| `CONTENT_FILENAME` | `path` | Недопустимое имя | Переименовать |
| `PACK_FILE_NOT_FOUND` | `instanceId`, `contentPath` | Файл не найден | Обновить список |
| `NOT_A_CONTENT_FILE` | `path` | Не контент | Выбрать другой файл |
| `CONTENT_STATE_CHANGE_FAILED` | `path`, `cause` | Не удалось изменить состояние | Проверить права |
| `INVALID_RELATIVE_PATH` | `path`, `reason` | Недопустимый путь | Исправить |
| `INVALID_CONTENT_ID` | `value` | Недопустимый идентификатор | — |
| `INVALID_GAME_VERSION` | `value` | Недопустимая версия | Выбрать другую |
| `INVALID_PAGINATION` | `field`, `value` | Недопустимая пагинация | Исправить запрос |
| `INVALID_LOADER_VERSION` | `value` | Недопустимая версия загрузчика | Выбрать другую |
| `PATH_ESCAPES_INSTANCE` | `path` | Путь вне каталога | Обратиться к автору |
| `FILE_TOO_LARGE` | `path`, `size`, `limit` | Файл больше лимита | Уменьшить |
| `CONTENT_DOWNLOAD_ERROR` | `url`, `reason` | Загрузка не удалась | Повторить |
| `CONTENT_PROVIDER_ERROR` | `pluginId`, `reason` | Провайдер вернул ошибку | Повторить |
| `CONTENT_FOR_GAME_VERSION_NOT_FOUND` | `gameVersion`, `contentType` | Нет версии для игры | Выбрать другую |
| `UNSUPPORTED_CONTENT_TYPE` | `contentType` | Тип не поддерживается | Выбрать другой |
| `UNSUPPORTED_OPERATION` | `operation` | Операция не поддерживается | — |
| `PLATFORM_PROVIDER_NOT_FOUND` | `platform` | Провайдер платформы не найден | Установить плагин |
| `PLATFORM_PROVIDER_NOT_CHOSEN` | `platform` | Провайдер не выбран | Выбрать провайдера |
| `GAME_CHANGE_NOT_ALLOWED` | `instanceId` | Смену игры нельзя выполнить | — |

## `java`

| Код | Содержимое | Когда | Действие |
|---|---|---|---|
| `NOT_FOUND` | — | Java не найдена | Установить |
| `INVALID_PATH` | `path` | Недопустимый путь | Выбрать другой |
| `EMPTY_PATH` | — | Пустой путь | Выбрать путь |
| `RELATIVE_PATH` | `path` | Относительный путь | Выбрать абсолютный |
| `INVALID_VERSION` | `version` | Недопустимая версия | Выбрать другую |
| `FAILED_TO_GET_PROPERTIES` | `path`, `cause` | `java -version` не ответил | Выбрать другую Java |
| `PROPERTIES_TIMEOUT` | `path`, `seconds` | Таймаут проверки | Выбрать другую Java |
| `VERSION_NOT_AVAILABLE` | `version`, `os`, `arch` | Нет версии для платформы | Выбрать другую |
| `VERSION_GET_FAILED` | `version`, `os`, `arch`, `cause` | Не удалось получить | Повторить |
| `FAILED_TO_INSTALL` | `version`, `os`, `arch`, `cause` | Установка не удалась | Повторить |
| `REMOVE_OLD_INSTALLATION_ERROR` | `path`, `cause` | Старая не удалена | Удалить вручную |
| `STORAGE_ERROR` | `cause` | Ошибка базы | Повторить |
| `CANCELLED` | — | Отменено | — |

## `minecraft`

| Код | Содержимое | Когда | Действие |
|---|---|---|---|
| `VERSION_NOT_FOUND` | `version` | Версии нет | Выбрать другую |
| `VERSION_FOR_LOADER_NOT_FOUND` | `version`, `loader` | Нет версии для загрузчика | Выбрать другую |
| `LOADER_NOT_FOUND` | `loader` | Загрузчик не найден | Выбрать другой |
| `LOADER_VERSION_REQUIRED` | `loader` | Нужна версия загрузчика | Указать версию |
| `DEFAULT_LOADER_NOT_FOUND` | `loader` | Нет версии по умолчанию | Указать версию |
| `PROCESSOR_FAILED` | `reason` | Процессор не выполнился | Обратиться к разработчику |
| `PRE_LAUNCH_FAILED` | `cause` | Подготовка не удалась | Повторить |
| `POST_LAUNCH_FAILED` | `cause` | Завершение не удалось | Повторить |
| `PATH_NOT_FOUND` | `path`, `entityType` | Путь не найден | Переустановить |
| `PARSE_FAILED` | `path`, `cause` | Разбор не удался | Переустановить |
| `STORAGE_FAILURE` | `cause` | Ошибка базы | Повторить |
| `INVALID_LOG_CONFIG_NAME` | `name` | Недопустимое имя | Обратиться к разработчику |
| `UNSAFE_METADATA_PATH` | `path` | Небезопасный путь | Обратиться к разработчику |
| `MAIN_CLASS_NOT_FOUND` | `version` | Нет главного класса | Выбрать другую версию |
| `UNRESOLVED_PLACEHOLDER` | `value` | Плейсхолдер не разрешён | Обратиться к разработчику |
| `CANNOT_READ_PROCESSOR` | `path`, `cause` | Процессор не читается | Переустановить |
| `CANNOT_READ_MANIFEST` | `path`, `cause` | Манифест не читается | Переустановить |
| `SPAWN_FAILED` | `cause` | Процесс не запустился | Проверить Java |
| `EXITED` | `code` | Процесс завершился | Посмотреть лог |
| `TERMINATED` | `code` | Процесс убит | Посмотреть лог |
| `TASK_FAILED` | `cause` | Задача не выполнена | Повторить |

## `plugin`

| Код | Содержимое | Когда | Действие |
|---|---|---|---|
| `MANIFEST_NOT_FOUND` | `pluginId` | Нет `plugin.json` | Проверить архив |
| `INVALID_MANIFEST_FORMAT` | `error` | Манифест не разбирается | Исправить манифест |
| `MANIFEST_TOO_LARGE` | `limit` | Манифест больше лимита | Уменьшить |
| `INCOMPATIBLE_API_VERSION` | `required` | Версия не подходит | Обновить плагин |
| `UNKNOWN_HOST_FUNCTIONS` | `host`, `functionName` | Неизвестная функция | Обновить лаунчер |
| `HOST_FUNCTIONS_NOT_DECLARED` | `pluginId` | Нет списка функций | Пересобрать плагин |
| `INVALID_ID` | `value` | Недопустимый идентификатор | Исправить манифест |
| `RESERVED_PLUGIN_ID` | `value` | Зарезервированный идентификатор | Выбрать другой |
| `INVALID_PATH_MAPPING` | `path` | Недопустимое отображение | Исправить манифест |
| `INVALID_LOAD_FILE` | `path`, `configType` | Недопустимый файл | Исправить манифест |
| `PLATFORM_WITHOUT_RESOLVE_FILE` | `pluginId` | Платформа без `resolveFile` | Дополнить плагин |
| `HASH_MISMATCH` | `actualSha256`, `recordedSha256` | Хеш не совпал | Повторить загрузку |
| `EXTRACTION_FAILED` | `cause` | Распаковка не удалась | Проверить архив |
| `INVALID_EXTRACTION_FORMAT` | — | Формат не поддерживается | Использовать zip |
| `FILE_EXTRACTION_FAILED` | `path`, `cause` | Файл не распакован | Проверить архив |
| `LOAD_FAILED` | `reason` | Загрузка не удалась | Проверить логи |
| `ALREADY_LOADED` | `pluginId` | Уже загружен | — |
| `LOADING_IN_PROGRESS` | `pluginId` | Загружается | Дождаться |
| `UNLOADING_IN_PROGRESS` | `pluginId` | Выгружается | Дождаться |
| `ALREADY_UNLOADED` | `pluginId` | Уже выгружен | — |
| `BUSY` | `pluginId` | Идёт вызов | Дождаться |
| `STOPPED` | `pluginId` | Плагин остановлен | Включить |
| `ID_MISMATCH` | `pluginId` | Идентификатор не совпал | Переустановить |
| `CONTAINER_UNAVAILABLE` | — | Контейнер недоступен | Перезапустить |
| `CAPABILITY_REGISTRATION_FAILED` | `capabilityType`, `capabilityId` | Capability не зарегистрирована | Проверить манифест |
| `CAPABILITY_CANCEL_REGISTRATION_FAILED` | `capabilityType`, `capabilityId` | Capability не снята | Перезапустить |
| `ACCESS_VIOLATION` | `pluginId`, `path` | Доступ вне разрешений | Выдать разрешение |
| `FOREIGN_PROVIDER` | `pluginId`, `providerId` | Провайдер другого плагина | — |
| `INVALID_ALLOWED_PATH` | `pluginId`, `path`, `reason` | Недопустимая папка | Выбрать другую |
| `INVALID_ALLOWED_HOST` | `pluginId`, `url`, `reason` | Недопустимый хост | Ввести другой |
| `INVALID_LOCAL_HOST` | `pluginId`, `url`, `reason` | Недопустимый локальный адрес | Ввести другой |
| `INVALID_ALLOWED_HOST_ENTRY` | `pluginId`, `entry`, `reason` | Недопустимая запись | Исправить |
| `COMMAND_NOT_APPROVED` | `pluginId`, `reason` | Команда не разрешена | Разрешить |
| `HOST_NOT_ALLOWED` | `pluginId`, `host` | Хост не разрешён | Разрешить |
| `ADDRESS_BLOCKED` | `pluginId`, `host`, `port` | Адрес заблокирован | Разрешить |
| `COMMAND_APPROVAL_NOT_FOUND` | `requestId` | Запрос не найден | Обновить список |
| `COMMAND_APPROVAL_ONCE_ONLY` | `requestId` | Повторный ответ | — |
| `HASH_COMPUTATION_FAILED` | `path`, `cause` | Хеш не вычислен | Повторить |
| `STORAGE` | `cause` | Ошибка базы | Повторить |
| `PROVIDER_FETCH_ERROR` | `sourceType`, `reason` | Провайдер не ответил | Повторить |
| `PROVIDER_NO_ASSETS` | `sourceType`, `pluginId` | Нет файлов | — |
| `ARCHIVE_CHANGED_SINCE_PREVIEW` | `url` | Архив изменился | Повторить предпросмотр |
| `NO_REMOTE_SOURCE` | `pluginId` | Нет источника | — |
| `DOWNLOAD_FAILED` | `url`, `reason` | Скачивание не удалось | Повторить |
| `PROVIDER_RATE_LIMITED` | `sourceType`, `retryAfter` | Провайдер ограничил | Подождать |
| `NO_RELEASES` | `pluginId` | Нет релизов | — |
| `INVALID_URL` | `url` | Недопустимый URL | Исправить |
| `NOT_REGISTERED` | `pluginId` | Не зарегистрирован | Перезапустить |
| `NOT_FOUND` | `pluginId` | Не найден | Обновить список |

### `PluginCallErrorDto`

| Код | Содержимое | Когда |
|---|---|---|
| `MISSING_FUNCTION` | `functionName` | Экспорт не найден |
| `TIMEOUT` | — | Дольше 30 минут |
| `OUT_OF_FUEL` | — | Топливо исчерпано |
| `OUT_OF_MEMORY` | — | Память исчерпана |
| `TRAP` | `cause` | Плагин упал |
| `NON_ZERO_EXIT` | `code` | Ненулевой код выхода |
| `PLUGIN` | `cause` | Плагин вернул ошибку |
| `CODEC` | `cause` | Ошибка формата |
| `REENTRANT` | — | Повторный вход |
| `REQUEST` | — | Ошибка запроса |
| `TOO_LARGE` | `limit` | Результат больше лимита |

## `process`

| Код | Содержимое | Когда | Действие |
|---|---|---|---|
| `KILL_ERROR` | `id` | Процесс не завершён | Повторить |
| `WAIT_ERROR` | `id` | Ожидание не удалось | Повторить |
| `NOT_TAKEN_OVER_YET` | `id` | Процесс не найден | Подождать |
| `SAVED_GAMES_UNREADABLE` | `cause` | Список не читается | Перезапустить |
| `IO` | `cause` | Ошибка ввода-вывода | Зависит от причины |

## `game_log`

| Код | Содержимое | Когда | Действие |
|---|---|---|---|
| `INVALID_SOURCE` | `sourceId` | Недопустимый источник | Обновить список |
| `SOURCE_NOT_FOUND` | `sourceId` | Источника нет | Обновить список |
| `TOO_LARGE` | `sourceId`, `limit` | Лог больше лимита | Открыть файл |
| `IO` | `cause` | Ошибка ввода-вывода | Зависит от причины |

## `hook`

| Код | Содержимое | Когда | Действие |
|---|---|---|---|
| `INVALID` | `hook`, `reason` | Команда не разбирается | Исправить хук |
| `SPAWN_FAILED` | `hook`, `program`, `cause` | Процесс не запустился | Проверить программу |
| `WAIT_FAILED` | `hook`, `program`, `cause` | Ожидание не удалось | Повторить |

`HookKindDto`: `pre_launch`, `wrapper`, `post_exit`.

`CommandParseReasonDto`: `empty`, `unclosed_quote`.

## `settings`

| Код | Содержимое | Когда | Действие |
|---|---|---|---|
| `NOT_FOUND` | — | Строки нет | Пересоздать базу |
| `STORAGE_FAILURE` | — | Ошибка базы | Повторить |
| `INVALID_PLATFORM_PROVIDER` | — | Недопустимый провайдер | Выбрать другого |
| `INVALID_MAX_CONCURRENT_DOWNLOADS` | — | Недопустимое число | Исправить |
| `INVALID_MEMORY` | — | Недопустимая память | Исправить |
| `FORMAT` | `value` | Неверный формат | Исправить |
| `INVALID_PART` | `value` | Неверная часть | Исправить |

## `app_settings`

| Код | Содержимое | Когда | Действие |
|---|---|---|---|
| `CAN_NOT_SET_EFFECT` | `reason` | Эффект не поддерживается | Выбрать другой |
| `CAN_NOT_RECREATE_WINDOW` | `reason` | Окно не пересоздано | Перезапустить |
| `STORAGE` | `cause` | Ошибка базы | Повторить |

## `update`

| Код | Содержимое | Когда | Действие |
|---|---|---|---|
| `NO_PENDING_UPDATE` | — | Обновления нет | Проверить снова |
| `GAME_RUNNING` | — | Игра запущена | Закрыть игру |
| `NETWORK` | `cause` | Сеть недоступна | Повторить |
| `SIGNATURE` | `cause` | Подпись неверна | Обратиться к разработчику |
| `INSTALL` | `cause` | Установка не удалась | Повторить |
| `OTHER` | `cause` | Иная ошибка | Повторить |

## `event`

| Код | Содержимое | Когда | Действие |
|---|---|---|---|
| `NOT_INITIALIZED` | — | События не готовы | Повторить позже |
| `NO_LOADING_BAR` | `id` | Полосы нет | Обновить список |
| `SERIALIZE_ERROR` | `cause` | Не сериализуется | Обратиться к разработчику |
| `STORAGE_ERROR` | `cause` | Ошибка базы | Повторить |

## `window`

| Код | Содержимое | Когда | Действие |
|---|---|---|---|
| `ALREADY_EXISTS` | `label` | Окно уже есть | — |
| `NOT_FOUND` | `label` | Окна нет | Перезапустить |
| `PLATFORM_NOT_SUPPORTED` | — | Платформа не поддерживается | — |
| `OTHER` | `cause` | Иная ошибка | Перезапустить |

`WindowLabelDto`: `main`.

## `file_watcher`

| Код | Содержимое | Когда | Действие |
|---|---|---|---|
| `PATH_NOT_FOUND` | `path` | Путь не найден | Проверить каталог |
| `WATCH_NOT_FOUND` | — | Наблюдение не найдено | Перезапустить |
| `NOTIFY_ERROR` | `cause` | Ошибка наблюдения | Перезапустить |

## `request`

| Код | Содержимое | Когда | Действие |
|---|---|---|---|
| `ACQUIRE` | — | Слот загрузки не получен | Повторить |
| `REQUEST_SEND` | `cause` | Запрос не отправлен | Повторить |
| `MIDDLEWARE` | `cause` | Ошибка промежуточного слоя | Повторить |
| `HASH` | `actual`, `expected` | Хеш не совпал | Повторить загрузку |
| `JSON` | `cause` | Ошибка JSON | Обратиться к разработчику |
| `TOML` | `cause` | Ошибка TOML | Обратиться к разработчику |
| `PARSE` | — | Ошибка разбора | Обратиться к разработчику |
| `STATUS` | `status`, `url` | Ответ не 2xx | Повторить |
| `TOO_LARGE` | `limit` | Ответ больше лимита | — |
| `IO` | `path`, `cause` | Ошибка ввода-вывода | Зависит от причины |

## Пример

```typescript
import { commands } from "@/platform/bindings/instance";
import { newRequestId } from "@/platform/ipc/requestId";

try {
  await commands.launch(instanceId, newRequestId());
} catch (error) {
  const failure = error as FrontendError;

  if (failure.type === "instance" && failure.payload.code === "INSTANCE_STILL_INSTALLING") {
    showNotice("Дождитесь окончания установки");
    return;
  }

  if (failure.type === "auth" && failure.payload.code === "NO_ACTIVE_CREDENTIALS") {
    showNotice("Создайте аккаунт");
    return;
  }

  throw error;
}
```

## Ожидаемый результат

Интерфейс различает ошибки по паре `type` + `code` и показывает перевод. Сырой текст не показывается, кроме `cause.type = "unknown"`.

## Устаревшие элементы

Нет.

## Смотрите также

- [commands.md](commands.md) — команды.
- [events.md](events.md) — события.
- [../architecture/contract-chain.md](../architecture/contract-chain.md) — путь ошибки через границу.
- [../contracts/APPLICATION.md](../contracts/APPLICATION.md) — контракт домена.

## История

| Дата | Изменение |
|---|---|
| 2026-11-21 | Первая версия |
