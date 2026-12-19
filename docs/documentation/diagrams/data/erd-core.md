# ER-диаграмма ядра

**ID:** `DGM-ERD-01` · **Версия продукта:** 0.10.5 · **Обновлено:** 2026-11-23 ·
**Владелец:** команда документации · **Статус:** актуально ·
**Нотация:** Mermaid `erDiagram` ·
**Источник:** `packages/aether-core/migrations/*.sql`, `apps/desktop/migrations/*.sql`

## Назначение

Показывает все 14 таблиц SQLite, их ключи и кардинальности. Отвечает на вопрос «что удалится вместе с экземпляром» и «где лежит то или иное поле» без чтения миграций.

## Диаграмма

```mermaid
erDiagram
    instances ||--o| instance_pack_info : "создан из сборки"
    instances ||--o| packs : "имеет план файлов"
    instances ||--o{ game_processes : "запускался"
    packs ||--o{ pack_files : "содержит"
    pack_files ||--o{ pack_file_updates : "обновляется через"

    instances {
        TEXT id PK
        TEXT name
        TEXT icon_path
        TEXT install_stage
        TEXT game_version
        TEXT loader
        TEXT loader_version_json
        BOOLEAN override_java_path
        TEXT java_path
        BOOLEAN override_launch_args
        TEXT launch_args_json
        BOOLEAN override_env_vars
        TEXT env_vars_json
        BOOLEAN override_memory
        INTEGER memory_maximum
        BOOLEAN override_window_settings
        BOOLEAN force_fullscreen
        INTEGER window_width
        INTEGER window_height
        DATETIME created_at
        DATETIME modified_at
        DATETIME last_played_at
        INTEGER time_played
        INTEGER recent_time_played
        BOOLEAN override_hooks
        TEXT hook_pre_launch
        TEXT hook_wrapper
        TEXT hook_post_exit
    }

    instance_pack_info {
        TEXT instance_id PK
        TEXT provider_id
        TEXT modpack_id
        TEXT version_id
    }

    packs {
        TEXT instance_id PK
    }

    pack_files {
        TEXT instance_id PK
        TEXT content_path PK
        TEXT file_name
        TEXT name
        TEXT hash
        TEXT side
        TEXT update_provider_id
        TEXT installed_by_provider_id
        TEXT installed_by_content_id
    }

    pack_file_updates {
        TEXT instance_id PK
        TEXT content_path PK
        TEXT provider_id PK
        TEXT content_id
        TEXT version_id
    }

    game_processes {
        TEXT id PK
        TEXT instance_id FK
        INTEGER pid
        INTEGER start_stamp
        TEXT boot_id
        DATETIME started_at
        TEXT kill_scope
        TEXT post_exit_command
        DATETIME playtime_credited_until
        INTEGER owner_pid
        INTEGER owner_start_stamp
        TEXT owner_boot_id
    }

    credentials {
        TEXT id PK
        TEXT username
        TEXT account_type
        BOOLEAN is_active
        TEXT access_token
        TEXT refresh_token
        TEXT expires
    }

    java_versions {
        INTEGER major_version PK
        TEXT version
        TEXT architecture
        TEXT path
    }

    launcher_settings {
        INTEGER id PK
        INTEGER max_concurrent_downloads
    }

    default_instance_settings {
        INTEGER id PK
        TEXT java_path
        TEXT launch_args_json
        TEXT env_vars_json
        INTEGER max_memory
        BOOLEAN force_fullscreen
        INTEGER window_width
        INTEGER window_height
        TEXT hook_pre_launch
        TEXT hook_wrapper
        TEXT hook_post_exit
    }

    app_settings {
        INTEGER id PK
        TEXT action_on_instance_launch
        BOOLEAN is_actual_transparent
        BOOLEAN transparent
        TEXT window_effect
    }

    enabled_plugins {
        TEXT plugin_id PK
    }

    platform_providers {
        TEXT platform PK
        TEXT provider_id
    }

    universal_cache {
        TEXT namespace PK
        TEXT key PK
        TEXT value
        DATETIME expires_at
    }
```

Рис. 1 — 14 таблиц: пять связанных вокруг `instances`, девять независимых настроек, кэша и реестров

## Легенда

| Обозначение | Значение |
|---|---|
| `||--o{` | Один к многим |
| `||--o|` | Один к нулю или одному |
| `PK` | Часть первичного ключа |
| `FK` | Внешний ключ с `ON DELETE CASCADE` |
| Таблица без связей | Хранит настройки или реестр; ссылается на неё код, а не внешний ключ |

## Что не показано

- Индексы: `idx_instances_modified`, `idx_pack_file_updates_search`, `idx_cache_expires`, `idx_game_processes_instance`, частичный уникальный `credentials_one_active`.
- Типы значений в JSON-полях (`launch_args_json`, `env_vars_json`, `loader_version_json`): их форма описана в [../reference/database-schema.md](../../reference/database-schema.md).
- Миграции и их порядок — там же.
- Ограничение «не больше одного активного аккаунта»: оно выражено частичным индексом, а не связью.

## Смотрите также

- [../reference/database-schema.md](../../reference/database-schema.md) — поля, типы, значения по умолчанию
- [../architecture/data-model.md](../../architecture/data-model.md) — миграции и транзакции
- [../domains/INSTANCE.md](../../domains/INSTANCE.md) — как таблицы используются сценариями
- [../states/instance-install-stage.md](../states/instance-install-stage.md) — значения `install_stage`

## История

| Дата | Изменение |
|---|---|
| 2026-11-23 | Создана; зафиксировано 14 таблиц |
