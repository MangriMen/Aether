# Справочник лимитов

**Версия продукта:** 0.10.5
**Обновлено:** 2026-11-21
**Владелец:** команда ядра
**Статус:** актуально

## Назначение

Полный список ограничений на размер, количество и время, которые защищают лаунчер от внешних данных: сети, архивов, вызовов плагинов, вывода игры. Источник правды — `packages/aether-core/src/shared/limits.rs`.

## Схема

| Поле | Значение |
|---|---|
| Источник | `packages/aether-core/src/shared/limits.rs` |
| Правило | Адаптеры импортируют лимиты, своих не объявляют |
| Дубликаты | Запрещены: одно значение — одно место |
| Проверка | `PluginSandboxLimits::assert_consistent` на старте |

## Лимиты установки контента

`ContentInstallLimits`

| Элемент | Тип | По умолчанию | Ограничение |
|---|---|---|---|
| `max_override_files` | `usize` | 100 000 | Файлов в переопределениях одного плана |
| `max_override_bytes` | `u64` | 4 ГиБ | Байт в переопределениях одного плана |
| `max_mrpack_bytes` | `u64` | 1 ГиБ | Размер `.mrpack` |
| `max_content_bytes` | `u64` | 1 ГиБ | Размер одного файла контента |
| `max_plan_files` | `usize` | 10 000 | Файлов в плане установки |
| `max_plan_bytes` | `u64` | 8 ГиБ | Байт в плане установки |

Переопределения считаются отдельно от плана: разделение архива на миллионы мелких записей не должно умножать лимит.

## Лимиты песочницы плагинов

`PluginSandboxLimits`

| Элемент | Тип | По умолчанию | Ограничение |
|---|---|---|---|
| `max_response_bytes` | `usize` | 16 МиБ | Тело ответа в `http_get` / `http_post_json` |
| `max_request_body_bytes` | `usize` | 4 МиБ | Тело запроса в `http_post_json` |
| `max_redirects` | `usize` | 5 | Перенаправлений в GET |
| `max_download_bytes` | `u64` | 1 ГиБ | Файл в `download_to_cache` |
| `max_output_bytes` | `usize` | 1 МиБ | Вывод `run_command` на поток |
| `max_instance_file_bytes` | `u64` | 64 МиБ | Файл экземпляра за один вызов |
| `default_memory_limit_bytes` | `usize` | 256 МиБ | Память плагина без лимита в манифесте |
| `default_fuel_limit` | `u64` | 1 000 000 000 | Инструкций на один вызов |

### Согласованность

`PLUGIN_MEMORY_COPIES = 3`: байты проходят через память плагина трижды — буфер плагина, закодированное сообщение, раскодированное.

Инвариант: `max_instance_file_bytes × 3 < default_memory_limit_bytes`. Проверяется на старте. Нарушение — паника, а не ошибка во время работы.

### Зависимость от памяти манифеста

Если манифест объявляет меньший лимит памяти, лимиты на файлы и ответы уменьшаются.

| Метод | Что возвращает |
|---|---|
| `max_instance_file_bytes_within(declared)` | `min(max_instance_file_bytes, memory / 3)` |
| `max_response_bytes_within(declared)` | `min(max_response_bytes, memory / 3)` |

Пример: манифест объявляет 30 МиБ памяти. `max_instance_file_bytes_within(Some(30 МиБ))` вернёт 10 МиБ.

## Таймауты

| Константа | Значение | Что ограничивает |
|---|---|---|
| `DEFAULT_TIMEOUT` | 30 минут | Один вызов плагина |
| `COMMAND_TIMEOUT` | 15 минут | Один `run_command` |
| `JAVA_PROBE_TIMEOUT` | 15 секунд | `java -version` |
| `DOWNLOAD_TIMEOUT` | 30 минут | Одна попытка загрузки |
| `DOWNLOAD_BUDGET` | 30 минут | Вся загрузка целиком |
| `PLUGIN_HTTP_REQUEST_TIMEOUT` | 30 секунд | Один `http_get` |
| `PLUGIN_HTTP_CONNECT_TIMEOUT` | 10 секунд | Установка соединения |
| `PLUGIN_HTTP_READ_TIMEOUT` | 30 секунд | Молчание в середине ответа |
| `HTTP_CLIENT_CONNECT_TIMEOUT` | 30 секунд | Соединение клиента приложения |
| `HTTP_CLIENT_READ_TIMEOUT` | 90 секунд | Молчание клиента приложения |
| `ICON_FETCH_TIMEOUT` | 20 секунд | Загрузка иконки контента |
| `PRELAUNCH_HOOK_TIMEOUT` | 10 минут | Хук перед запуском |

Инвариант: `DOWNLOAD_BUDGET ≤ DEFAULT_TIMEOUT`. Проверяется утверждением на этапе компиляции. Причина: Extism не может прервать вызов, пока хост его держит, поэтому загрузка не должна пережить вызов.

## Повторы

| Константа | Значение | Где |
|---|---|---|
| `HTTP_CLIENT_MAX_RETRIES` | 5 | Клиент приложения |
| `DOWNLOAD_MAX_RETRIES` | 3 | Загрузки плагинов |

Плагинные загрузки повторяются меньше: плагин ждёт весь этот срок.

## Размеры архивов и файлов

| Константа | Значение | Что ограничивает |
|---|---|---|
| `MAX_MRPACK_INDEX_BYTES` | 8 МиБ | `modrinth.index.json` в распакованном виде |
| `MAX_MRPACK_FILES` | 10 000 | Файлов в индексе `.mrpack` |
| `MAX_ARCHIVE_ENTRIES` | 200 000 | Записей в архиве |
| `MAX_FETCHED_BODY_BYTES` | 256 МиБ | Тело ответа в памяти |
| `MAX_PLUGIN_ARCHIVE_BYTES` | 64 МиБ | Архив плагина |
| `MAX_ICON_BYTES` | 1 МиБ | Иконка контента |
| `MAX_ICON_REDIRECTS` | 3 | Перенаправлений при загрузке иконки |
| `MAX_JAR_MANIFEST_BYTES` | 1 МиБ | Манифест jar |
| `MAX_APPROVED_JAR_BYTES` | 256 МиБ | Jar, разрешённый навсегда |
| `MAX_PLUGIN_README_BYTES` | 256 КиБ | README плагина |
| `MAX_PLUGIN_AUTHOR_REF_LEN` | 256 | Длина ссылки на автора |
| `MAX_PLUGIN_AUTHOR_NAME_CHARS` | 128 | Длина имени автора |
| `MAX_ASSET_BYTES` | 4 МиБ | Файл в `import_file` |

## Логи игры

| Константа | Значение | Что ограничивает |
|---|---|---|
| `MAX_GAME_LOG_FILE_BYTES` | 64 МиБ | Размер файла лога |
| `MAX_GAME_LOG_UNPACKED_BYTES` | 256 МиБ | Распакованный лог |
| `MAX_GAME_LOG_LINE_BYTES` | 16 КиБ | Одна строка |
| `MAX_GAME_LOG_EVENT_BYTES` | 1 МиБ | Одно событие лога |
| `MAX_PLUGIN_LOG_BYTES` | 4 КиБ | Строка лога плагина |

## Пример

```rust
use aether_core::shared::limits::PluginSandboxLimits;

let limits = PluginSandboxLimits::default();

// Плагин без лимита памяти в манифесте.
assert_eq!(limits.max_instance_file_bytes_within(None), 64 * 1024 * 1024);

// Плагин объявил 30 МиБ: файл ограничен третью памяти.
assert_eq!(
    limits.max_instance_file_bytes_within(Some(30 * 1024 * 1024)),
    10 * 1024 * 1024
);
```

## Ожидаемый результат

Оба утверждения проходят. Второе показывает, что лимит файла уменьшается вместе с памятью плагина.

## Устаревшие элементы

Нет.

## Смотрите также

- [../domains/PLUGINS.md](../domains/PLUGINS.md) — песочница.
- [../architecture/async-model.md](../architecture/async-model.md) — таймауты в контексте задач.
- [plugin-abi.md](plugin-abi.md) — ABI плагинов.
- [../contracts/PLATFORM.md](../contracts/PLATFORM.md) — ошибки лимитов.

## История

| Дата | Изменение |
|---|---|
| 2026-11-21 | Первая версия |
