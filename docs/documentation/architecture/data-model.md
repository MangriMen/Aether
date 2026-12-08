# Модель данных

**Версия продукта:** 0.10.5
**Обновлено:** 2026-11-21
**Владелец:** команда ядра
**Статус:** актуально

## Назначение

Описывает хранилище Aether: SQLite, миграции, таблицы, транзакции и правила доступа к данным. Страница нужна, чтобы понять, где лежит состояние и как его менять, не нарушив целостность.

## Роли и права

| Роль | Что делает |
|---|---|
| Разработчик ядра | Добавляет таблицы и запросы |
| Разработчик границы | Читает данные только через use cases |
| Ревьюер | Проверяет наличие миграции и транзакции |

## Предусловия

- Прочитана страница [workspace.md](workspace.md).
- Установлен `sqlx-cli` для работы с миграциями.
- Известно, что SQL живёт только в `infra/sqlite/`.

## Хранилище

Aether использует SQLite через SQLx. База лежит в каталоге данных приложения.

| Параметр | Значение | Причина |
|---|---|---|
| Режим журнала | WAL | Чтение не блокирует запись |
| `secure_delete` | включён | Удалённые данные затираются |
| Проверка запросов | `sqlx::query!` / `query_as!` | Ошибки SQL ловятся на этапе компиляции |
| Кэш запросов | `.sqlx` | Сборка без живой БД |

Запросы в рантайме (`sqlx::query`) допустимы только в тестах, в работе с таблицами `sqlx` и в динамическом тексте. В последнем случае обязателен комментарий с причиной.

## Миграции

Миграции применяются по порядку имени файла. Две директории: ядро и приложение.

### Ядро

| Файл | Что создаёт |
|---|---|
| `20260505171710_core_settings.sql` | `launcher_settings`, `enabled_plugins` |
| `20260505171720_default_instance_settings.sql` | `default_instance_settings` |
| `20260505171725_auth_credentials.sql` | `credentials` |
| `20260505171728_instances.sql` | `instances`, `instance_pack_info` |
| `20260507192000_packs.sql` | `packs`, `pack_files`, `pack_file_updates` |
| `20260507211722_java_versions.sql` | `java_versions` |
| `20260508194654_universal_cache.sql` | `universal_cache` |
| `20261013120000_pack_files_installed_by.sql` | Колонка `installed_by` в `pack_files` |
| `20261013130000_platform_providers.sql` | `platform_providers` |
| `20261020120000_pack_files_forward_slashes.sql` | Нормализация путей в `pack_files` |
| `20261029120000_credentials_one_active.sql` | Уникальный индекс одного активного аккаунта |
| `20261120120000_game_processes.sql` | `game_processes` |

### Приложение

| Файл | Что создаёт |
|---|---|
| `20260504203107_app_settings.sql` | `app_settings` |

## Схема

```mermaid
erDiagram
    instances ||--o| instance_pack_info : "имеет"
    instances ||--o| packs : "имеет"
    instances ||--o{ game_processes : "запускает"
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
        TEXT instance_id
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

    universal_cache {
        TEXT namespace PK
        TEXT key PK
        TEXT value
        DATETIME expires_at
    }

    platform_providers {
        TEXT platform PK
        TEXT provider_id
    }

    enabled_plugins {
        TEXT plugin_id PK
    }
```

## Таблицы

### `instances`

Главная таблица домена `INSTANCE`. Одна строка — один экземпляр игры.

| Колонка | Тип | Назначение |
|---|---|---|
| `id` | `TEXT` | Идентификатор экземпляра |
| `name` | `TEXT` | Отображаемое имя |
| `icon_path` | `TEXT` | Путь к иконке, может быть пустым |
| `install_stage` | `TEXT` | Стадия установки |
| `game_version` | `TEXT` | Версия игры |
| `loader` | `TEXT` | Загрузчик модов |
| `loader_version_json` | `TEXT` | Предпочтение версии загрузчика |
| `override_*` | `BOOLEAN` | Признак переопределения настройки |
| `memory_maximum` | `INTEGER` | Максимум памяти в мегабайтах |
| `created_at`, `modified_at` | `DATETIME` | Метки времени |
| `last_played_at` | `DATETIME` | Время последнего запуска |
| `time_played`, `recent_time_played` | `INTEGER` | Наигранное время |

Шаблон `override_*` означает: значение в этой строке применяется, только если соответствующий флаг равен 1. Иначе берётся значение из `default_instance_settings`. Это позволяет менять умолчания, не переписывая все экземпляры.

### `instance_pack_info`

Связывает экземпляр со сборкой у провайдера. Одна строка на экземпляр.

### `packs`, `pack_files`, `pack_file_updates`

Описывают содержимое сборки.

| Таблица | Что хранит |
|---|---|
| `packs` | Факт наличия сборки у экземпляра |
| `pack_files` | Файл сборки: путь, имя, хеш, сторона |
| `pack_file_updates` | Откуда файл обновляется: провайдер, контент, версия |

`pack_files.content_path` — путь относительно каталога экземпляра, всегда с прямыми слэшами. Миграция `20261020120000` нормализовала старые записи.

### `game_processes`

Запущенные игры. Таблица позволяет новому запуску лаунчера найти процессы, которые стартовали раньше.

| Колонка | Назначение |
|---|---|
| `pid` | Идентификатор процесса |
| `start_stamp` | Момент старта: тики на Linux, секунды на остальных |
| `boot_id` | Идентификатор загрузки системы, только Linux |
| `kill_scope` | `process` или `tree` |
| `owner_pid`, `owner_start_stamp`, `owner_boot_id` | Лаунчер, который следит за игрой |

Пара `pid` + `start_stamp` отличает процесс от более позднего, который переиспользовал тот же `pid`.

### `credentials`

Аккаунты. Уникальный индекс `credentials_one_active` гарантирует, что активен не более одного аккаунта.

### `java_versions`

Установленные среды Java. Ключ — мажорная версия.

### `launcher_settings`, `default_instance_settings`, `app_settings`

Три таблицы настроек, каждая с ограничением `id = 1`: одна строка.

| Таблица | Область |
|---|---|
| `launcher_settings` | Общие настройки лаунчера |
| `default_instance_settings` | Умолчания для новых экземпляров |
| `app_settings` | Настройки окна приложения |

### `universal_cache`

Кэш произвольных значений с временем жизни. Ключ — пара `namespace` + `key`. Индекс `idx_cache_expires` ускоряет очистку просроченных записей.

### `platform_providers`

Какой плагин обслуживает платформу контента. Ключ — имя платформы.

### `enabled_plugins`

Список включённых плагинов. Хранится отдельно от манифестов, потому что манифест может исчезнуть, а решение пользователя должно сохраниться.

## Транзакции

Многошаговые записи выполняются в транзакции. Правило: если операция меняет больше одной таблицы, она открывает транзакцию.

| Операция | Таблицы |
|---|---|
| Создание экземпляра | `instances`, `packs` |
| Удаление экземпляра | `instances` и каскадом `instance_pack_info`, `packs`, `pack_files`, `pack_file_updates`, `game_processes` |
| Установка контента | `pack_files`, `pack_file_updates` |
| Смена аккаунта | `credentials` |

Каскадное удаление объявлено через `ON DELETE CASCADE`. Поэтому удаление строки `instances` удаляет связанные данные без отдельных запросов.

## Правила доступа

1. SQL находится только в `infra/sqlite/`. Домен и приложение SQL не видят.
2. Доменные модели не наследуют `Serialize` для хранения. Файл — `<Name>V<n>`, строка SQLite — `Sql<Name>`.
3. Суффикс `Dto` используется только на границе Tauri и плагинов.
4. Пути из внешних данных проходят через `InstanceRelativePath`, `ContentPath` или `PluginPath`. Прямое `dir.join(внешняя_строка)` запрещено.
5. Файл, прочитанный и записанный обратно, пишется целиком через `write_json_async`, `write_toml_async` или `write_replacing_async`.

## Ожидаемый результат

После чтения страницы вы знаете, где хранится состояние, как устроены таблицы, когда нужна транзакция и какие правила действуют для SQL и путей.

## Проверка

```powershell
sqlx migrate info --source packages/aether-core/migrations
```

Ожидаемый результат: все миграции в состоянии `installed`.

```powershell
cargo sqlx prepare --workspace -- --all-targets
```

Ожидаемый результат: каталог `.sqlx` обновлён, ошибок нет.

## Ошибки и ограничения

| Симптом | Причина | Что делать |
|---|---|---|
| `error: no cached data for this query` | `.sqlx` устарел | Выполните `cargo sqlx prepare` |
| `FOREIGN KEY constraint failed` | Нет родительской строки | Создайте экземпляр до записи контента |
| Два активных аккаунта | Индекс не применён | Примените миграцию `20261029120000` |
| Экземпляр навсегда в `installing` | Установка прервана | Повторите установку |
| `database is locked` | Два экземпляра лаунчера | Включите single instance |

Ограничение: в debug-сборке single instance отключён, поэтому два процесса могут открыть одну базу. Подробности — в [discrepancies.md](../discrepancies.md).

## Откат

Миграции не откатываются автоматически. Для откатки схемы:

1. Остановите приложение.
2. Сделайте копию файла базы.
3. Удалите применённую миграцию из `_sqlx_migrations`.
4. Восстановите схему вручную или из копии.

Данные, записанные после миграции, при откате теряются.

## Смотрите также

- [../diagrams/data/erd-core.md](../diagrams/data/erd-core.md) — ER-диаграмма 14 таблиц.
- [contract-chain.md](contract-chain.md) — как строка БД становится типом TypeScript.
- [async-model.md](async-model.md) — как транзакции соотносятся с задачами.
- [../reference/database-schema.md](../reference/database-schema.md) — справочник по таблицам.
- [../domains/INSTANCE.md](../domains/INSTANCE.md) — домен, которому принадлежит большинство таблиц.

## История

| Дата | Изменение |
|---|---|
| 2026-11-21 | Первая версия |
