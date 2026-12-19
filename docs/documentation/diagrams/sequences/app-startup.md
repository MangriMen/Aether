# Старт приложения

**ID:** `DGM-SEQ-11` · **Версия продукта:** 0.10.5 · **Обновлено:** 2026-11-23 ·
**Владелец:** команда документации · **Статус:** актуально ·
**Нотация:** Mermaid `sequenceDiagram` ·
**Источник:** `apps/desktop/src/core/infra/tauri/setup/{launch_app,initialize,state,migrations}.rs`

## Назначение

Показывает порядок старта: сборка Tauri, миграции, регистрация состояния, DI-контейнер, окно, плагины. Отвечает на вопрос «почему приложение вышло до появления окна» и «что происходит раньше — окно или плагины».

## Диаграмма

```mermaid
sequenceDiagram
    autonumber
    participant OS as ОС
    participant App as launch_app
    participant Tauri as Builder
    participant Init as initialize_app
    participant Pool as SqlitePool
    participant Mig as run_migrations
    participant State as register_state
    participant DI as build_container
    participant Adopt as AdoptGameProcesses
    participant Win as WindowManager
    participant Plug as InitializePlugins

    OS->>App: запуск aether.exe
    App->>App: install_panic_hook, span_capture
    App->>Tauri: create_app().build(context)
    Tauri->>Tauri: mount_events для 11 плагинов
    Tauri->>Tauri: register_asynchronous_uri_scheme_protocol(aether-asset)
    Tauri->>Tauri: configure_single_instance (только release)
    Tauri->>Tauri: configure_system_plugins
    Tauri->>Tauri: configure_feature_plugins
    Tauri->>Init: setup(app)
    Init->>Init: create_location_info
    Init->>Pool: create_pool(db_path)
    alt база не открылась
        Init-->>OS: exit_with_error
    end
    Init->>Mig: run_migrations(pool)
    alt миграция не прошла
        Init-->>OS: exit_with_error
    end
    Init->>State: register_state(handle, location_info, pool)
    Init->>DI: spawn build_container
    DI-->>Init: AetherContainer
    Init->>Adopt: execute()
    Init->>Init: manage(ContainerState)
    Init->>Win: create_window(main, transparent, effect)
    alt окно не создалось
        Init-->>OS: exit_with_error (WebView2)
    end
    Init->>Plug: spawn InitializePluginsUseCase
    Init->>Init: setup_listeners
    Init->>Win: run_window_is_visible_watch_dog
    Tauri->>OS: app.run(handle_app_events)
```

Рис. 1 — Старт: миграции до окна, контейнер до окна, плагины после окна

## Легенда

| Обозначение | Значение |
|---|---|
| `exit_with_error` | Сообщение пользователю и выход: окна ещё нет, показать ошибку негде |
| `spawn` | Работа продолжается параллельно; окно не ждёт её |
| `aether-asset` | Протокол регистрируется до окна: webview может запросить файл сразу |

## Что не показано

- Содержимое миграций и разделение таблиц `_sqlx_migrations` и `_sqlx_migrations_aether_core`.
- Внутреннее устройство `build_container`: какие адаптеры подставляются.
- Взятие под опеку игр, оставшихся от прошлого запуска: `AdoptGameProcesses` идёт параллельно с окном.
- Обработчики событий окна (`handle_app_events`): закрытие, сворачивание, подтверждение выхода.

## Смотрите также

- [../architecture/tauri-boundary.md](../../architecture/tauri-boundary.md) — 11 плагинов и порядок регистрации
- [../architecture/data-model.md](../../architecture/data-model.md) — миграции
- [../features/process-tracking.md](../../features/process-tracking.md) — взятие игр под опеку
- [../states/plugin-lifecycle.md](../states/plugin-lifecycle.md) — что происходит при инициализации плагинов

## История

| Дата | Изменение |
|---|---|
| 2026-11-23 | Создана |
