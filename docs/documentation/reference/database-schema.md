# Справочник схемы базы данных

**Версия продукта:** 0.10.5
**Обновлено:** 2026-11-21
**Владелец:** команда ядра
**Статус:** актуально

## Назначение

Полное описание таблиц SQLite: колонки, типы, значения по умолчанию, связи и индексы. Источник правды — файлы миграций в `packages/aether-core/migrations/` и `apps/desktop/migrations/`.

## Схема

| Поле | Значение |
|---|---|
| СУБД | SQLite |
| Режим журнала | WAL |
| `secure_delete` | включён |
| Миграций ядра | 12 |
| Миграций приложения | 1 |
| Таблиц | 14 |

## Миграции

### Ядро

| Порядок | Файл | Объекты |
|---|---|---|
| 1 | `20260505171710_core_settings.sql` | `launcher_settings`, `enabled_plugins` |
| 2 | `20260505171720_default_instance_settings.sql` | `default_instance_settings` |
| 3 | `20260505171725_auth_credentials.sql` | `credentials` |
| 4 | `20260505171728_instances.sql` | `instances`, `instance_pack_info`, `idx_instances_modified` |
| 5 | `20260507192000_packs.sql` | `packs`, `pack_files`, `pack_file_updates`, `idx_pack_file_updates_search` |
| 6 | `20260507211722_java_versions.sql` | `java_versions` |
| 7 | `20260508194654_universal_cache.sql` | `universal_cache`, `idx_cache_expires` |
| 8 | `20261013120000_pack_files_installed_by.sql` | Колонка `installed_by` |
| 9 | `20261013130000_platform_providers.sql` | `platform_providers` |
| 10 | `20261020120000_pack_files_forward_slashes.sql` | Нормализация путей |
| 11 | `20261029120000_credentials_one_active.sql` | `credentials_one_active` |
| 12 | `20261120120000_game_processes.sql` | `game_processes`, `idx_game_processes_instance` |

### Приложение

| Порядок | Файл | Объекты |
|---|---|---|
| 1 | `20260504203107_app_settings.sql` | `app_settings` |

## Таблицы

### `instances`

| Колонка | Тип | Обязательна | По умолчанию | Ограничение |
|---|---|---|---|---|
| `id` | `TEXT` | да | — | Первичный ключ |
| `name` | `TEXT` | да | — | Не пустое |
| `icon_path` | `TEXT` | нет | `NULL` | — |
| `install_stage` | `TEXT` | да | — | `not_installed`, `installing`, `pack_installing`, `installed` |
| `game_version` | `TEXT` | да | — | — |
| `loader` | `TEXT` | да | — | `vanilla`, `forge`, `fabric`, `quilt`, `neoforge` |
| `loader_version_json` | `TEXT` | нет | `NULL` | JSON |
| `override_java_path` | `BOOLEAN` | да | `0` | — |
| `java_path` | `TEXT` | да | `''` | — |
| `override_launch_args` | `BOOLEAN` | да | `0` | — |
| `launch_args_json` | `TEXT` | да | `'[]'` | JSON-массив |
| `override_env_vars` | `BOOLEAN` | да | `0` | — |
| `env_vars_json` | `TEXT` | да | `'[]'` | JSON-массив пар |
| `override_memory` | `BOOLEAN` | да | `0` | — |
| `memory_maximum` | `INTEGER` | да | `2048` | Мегабайты |
| `override_window_settings` | `BOOLEAN` | да | `0` | — |
| `force_fullscreen` | `BOOLEAN` | да | `0` | — |
| `window_width` | `INTEGER` | да | `960` | — |
| `window_height` | `INTEGER` | да | `540` | — |
| `created_at` | `DATETIME` | да | — | — |
| `modified_at` | `DATETIME` | да | — | — |
| `last_played_at` | `DATETIME` | нет | `NULL` | — |
| `time_played` | `INTEGER` | да | `0` | Секунды |
| `recent_time_played` | `INTEGER` | да | `0` | Секунды |
| `override_hooks` | `BOOLEAN` | да | `0` | — |
| `hook_pre_launch` | `TEXT` | да | `''` | — |
| `hook_wrapper` | `TEXT` | да | `''` | — |
| `hook_post_exit` | `TEXT` | да | `''` | — |

Индекс: `idx_instances_modified` по `modified_at`.

### `instance_pack_info`

| Колонка | Тип | Обязательна | Ограничение |
|---|---|---|---|
| `instance_id` | `TEXT` | да | Первичный ключ, внешний ключ на `instances.id` |
| `provider_id` | `TEXT` | да | — |
| `modpack_id` | `TEXT` | да | — |
| `version_id` | `TEXT` | да | — |

Внешний ключ: `ON DELETE CASCADE`.

### `packs`

| Колонка | Тип | Обязательна | Ограничение |
|---|---|---|---|
| `instance_id` | `TEXT` | да | Первичный ключ, внешний ключ на `instances.id` |

Внешний ключ: `ON DELETE CASCADE`.

### `pack_files`

| Колонка | Тип | Обязательна | Ограничение |
|---|---|---|---|
| `instance_id` | `TEXT` | да | Часть первичного ключа |
| `content_path` | `TEXT` | да | Часть первичного ключа, прямые слэши |
| `file_name` | `TEXT` | да | — |
| `name` | `TEXT` | нет | — |
| `hash` | `TEXT` | да | — |
| `side` | `TEXT` | нет | — |
| `update_provider_id` | `TEXT` | нет | — |
| `installed_by` | `TEXT` | нет | Добавлена миграцией 8 |

Внешний ключ: `(instance_id)` на `packs.instance_id`, `ON DELETE CASCADE`.

### `pack_file_updates`

| Колонка | Тип | Обязательна | Ограничение |
|---|---|---|---|
| `instance_id` | `TEXT` | да | Часть первичного ключа |
| `content_path` | `TEXT` | да | Часть первичного ключа |
| `provider_id` | `TEXT` | да | Часть первичного ключа |
| `content_id` | `TEXT` | да | — |
| `version_id` | `TEXT` | да | — |

Внешний ключ: `(instance_id, content_path)` на `pack_files`, `ON DELETE CASCADE`.

Индекс: `idx_pack_file_updates_search` по `(instance_id, provider_id, content_id)`.

### `game_processes`

| Колонка | Тип | Обязательна | По умолчанию | Ограничение |
|---|---|---|---|---|
| `id` | `TEXT` | да | — | Первичный ключ |
| `instance_id` | `TEXT` | да | — | Внешний ключ на `instances.id` |
| `pid` | `INTEGER` | да | — | — |
| `start_stamp` | `INTEGER` | да | — | Тики на Linux, секунды иначе |
| `boot_id` | `TEXT` | да | `''` | Только Linux |
| `started_at` | `DATETIME` | да | — | — |
| `kill_scope` | `TEXT` | да | — | `process`, `tree` |
| `post_exit_command` | `TEXT` | да | `''` | — |
| `playtime_credited_until` | `DATETIME` | да | — | — |
| `owner_pid` | `INTEGER` | да | — | — |
| `owner_start_stamp` | `INTEGER` | да | — | — |
| `owner_boot_id` | `TEXT` | да | `''` | — |

Внешний ключ: `ON DELETE CASCADE`. Индекс: `idx_game_processes_instance` по `instance_id`.

Пара `pid` + `start_stamp` отличает процесс от более позднего с тем же `pid`.

### `credentials`

| Колонка | Тип | Обязательна | По умолчанию | Ограничение |
|---|---|---|---|---|
| `id` | `TEXT` | да | — | Первичный ключ |
| `username` | `TEXT` | да | — | — |
| `account_type` | `TEXT` | да | — | — |
| `is_active` | `BOOLEAN` | да | `0` | — |
| `access_token` | `TEXT` | да | — | — |
| `refresh_token` | `TEXT` | да | — | — |
| `expires` | `TEXT` | да | — | — |

Индекс: `credentials_one_active` — уникальный, по `is_active` с условием `is_active = 1`. Гарантирует не более одного активного аккаунта.

### `java_versions`

| Колонка | Тип | Обязательна | Ограничение |
|---|---|---|---|
| `major_version` | `INTEGER` | да | Первичный ключ |
| `version` | `TEXT` | да | — |
| `architecture` | `TEXT` | да | — |
| `path` | `TEXT` | да | — |

### `launcher_settings`

| Колонка | Тип | Обязательна | По умолчанию | Ограничение |
|---|---|---|---|---|
| `id` | `INTEGER` | да | — | Первичный ключ, `CHECK (id = 1)` |
| `max_concurrent_downloads` | `INTEGER` | да | `10` | — |

### `default_instance_settings`

| Колонка | Тип | Обязательна | По умолчанию | Ограничение |
|---|---|---|---|---|
| `id` | `INTEGER` | да | `1` | Первичный ключ, `CHECK (id = 1)` |
| `java_path` | `TEXT` | да | `''` | — |
| `launch_args_json` | `TEXT` | да | `'[]'` | JSON |
| `env_vars_json` | `TEXT` | да | `'[]'` | JSON |
| `max_memory` | `INTEGER` | да | `2048` | Мегабайты |
| `force_fullscreen` | `BOOLEAN` | да | `0` | — |
| `window_width` | `INTEGER` | да | `960` | — |
| `window_height` | `INTEGER` | да | `540` | — |
| `hook_pre_launch` | `TEXT` | да | `''` | — |
| `hook_wrapper` | `TEXT` | да | `''` | — |
| `hook_post_exit` | `TEXT` | да | `''` | — |

### `app_settings`

| Колонка | Тип | Обязательна | Ограничение |
|---|---|---|---|
| `id` | `INTEGER` | да | Первичный ключ, `CHECK (id = 1)` |
| `action_on_instance_launch` | `TEXT` | да | — |
| `is_actual_transparent` | `BOOLEAN` | да | — |
| `transparent` | `BOOLEAN` | да | — |
| `window_effect` | `TEXT` | да | — |

### `universal_cache`

| Колонка | Тип | Обязательна | Ограничение |
|---|---|---|---|
| `namespace` | `TEXT` | да | Часть первичного ключа |
| `key` | `TEXT` | да | Часть первичного ключа |
| `value` | `TEXT` | да | — |
| `expires_at` | `DATETIME` | да | — |

Индекс: `idx_cache_expires` по `expires_at`.

### `platform_providers`

| Колонка | Тип | Обязательна | Ограничение |
|---|---|---|---|
| `platform` | `TEXT` | да | Первичный ключ |
| `provider_id` | `TEXT` | да | — |

### `enabled_plugins`

| Колонка | Тип | Обязательна | Ограничение |
|---|---|---|---|
| `plugin_id` | `TEXT` | да | Первичный ключ |

## Связи

```mermaid
erDiagram
    instances ||--o| instance_pack_info : "CASCADE"
    instances ||--o| packs : "CASCADE"
    instances ||--o{ game_processes : "CASCADE"
    packs ||--o{ pack_files : "CASCADE"
    pack_files ||--o{ pack_file_updates : "CASCADE"
```

Все связи используют `ON DELETE CASCADE`. Удаление экземпляра удаляет всё связанное.

## Пример

```sql
-- Экземпляры, которые не переопределяют память
SELECT id, name, memory_maximum
FROM instances
WHERE override_memory = 0
ORDER BY modified_at DESC;

-- Контент экземпляра с источником обновления
SELECT f.content_path, f.file_name, u.provider_id, u.version_id
FROM pack_files f
LEFT JOIN pack_file_updates u
  ON u.instance_id = f.instance_id AND u.content_path = f.content_path
WHERE f.instance_id = ?;
```

## Ожидаемый результат

Первый запрос возвращает экземпляры, наследующие умолчание памяти. Второй — файлы контента с источником обновления или `NULL`, если источник не задан.

## Устаревшие элементы

| Элемент | Причина | Замена |
|---|---|---|
| Пути с обратными слэшами в `pack_files.content_path` | Нормализованы миграцией 10 | Прямые слэши |
| Несколько активных аккаунтов | Запрещены индексом из миграции 11 | Один активный |

## Смотрите также

- [../architecture/data-model.md](../architecture/data-model.md) — модель данных в контексте.
- [../domains/INSTANCE.md](../domains/INSTANCE.md) — домен-владелец большинства таблиц.
- [../architecture/contract-chain.md](../architecture/contract-chain.md) — путь от строки до TypeScript.
- [limits.md](limits.md) — лимиты на размеры.

## История

| Дата | Изменение |
|---|---|
| 2026-11-21 | Первая версия, 13 таблиц |
| 2026-11-23 | Уточнено число таблиц: 14 (добавлена `game_processes`) |
