# Запуск экземпляра

**ID:** `DGM-SEQ-02` · **Версия продукта:** 0.10.5 · **Обновлено:** 2026-11-23 ·
**Владелец:** команда документации · **Статус:** актуально ·
**Нотация:** Mermaid `sequenceDiagram` ·
**Источник:** `packages/aether-core/src/features/instance/app/use_cases/instance/launch_instance.rs`

## Назначение

Показывает порядок проверок и блокировок между командой `instance|launch` и стартом процесса. Отвечает на вопрос «почему запуск отказал» и «в какой момент экземпляр считается запускающимся».

## Диаграмма

```mermaid
sequenceDiagram
    autonumber
    participant UI as Интерфейс
    participant Cmd as Команда instance
    participant UC as LaunchInstanceUseCase
    participant Locks as InstanceLocks
    participant Games as RunningGameService
    participant Health as MinecraftHealthService
    participant Install as InstanceInstallService
    participant Hook as Хук pre-launch
    participant Plug as PluginRegistry
    participant CmdSvc as MinecraftLaunchCommandService
    participant Proc as ProcessStartService
    participant DB as SQLite

    UI->>Cmd: launch(requestId, id)
    Cmd->>UC: execute(id, credentials)
    UC->>Locks: try_lock(id)
    alt замок занят
        Locks-->>UC: Held
        UC-->>UI: InstanceStillInstalling
    else кэш на паузе
        Locks-->>UC: Paused
        UC-->>UI: CachesBeingCleared
    end
    UC->>UC: зарегистрировать отмену
    UC->>UI: InstanceEventDto / launchStarted
    UC->>DB: SELECT instance, default_instance_settings
    UC->>UC: resolve(launch_args, env, memory, window, hooks)
    alt стадия Installing или PackInstalling
        UC-->>UI: InstanceStillInstalling
    end
    UC->>Games: running_game(id)
    alt игра уже идёт
        Games-->>UC: process_id
        UC-->>UI: InstanceAlreadyRunning
    end
    UC->>Health: verify_files(...)
    alt файлы неполные
        UC->>Install: execute(id, force = false)
        Install-->>UC: стадия Installed
        UC->>DB: перечитать instance
    end
    UC->>Hook: run_pre_launch_hook(timeout)
    UC->>Plug: BeforeInstanceLaunch
    UC->>CmdSvc: execute(params, launch_settings, credentials)
    CmdSvc-->>UC: command, secrets, wrapped
    UC->>UC: launch.commit()
    UC->>Proc: execute(id, command, kill_scope, post_exit)
    Proc->>DB: INSERT game_processes
    Proc-->>UC: MinecraftProcessMetadata
    UC->>DB: UPDATE last_played_at
    UC->>Plug: AfterInstanceLaunch
    UC->>UI: InstanceEventDto / launchEnded
    UC-->>Cmd: metadata
    Cmd-->>UI: MinecraftProcessMetadataDto
```

Рис. 1 — Запуск: замок, проверка стадии, проверка файлов, хуки, сборка команды, старт процесса

## Легенда

| Обозначение | Значение |
|---|---|
| `alt` без `else` | Отказ: ветка заканчивается возвратом ошибки |
| `launch.commit()` | Последняя точка отмены: после неё запуск не снять |
| `kill_scope` | `process` без обёртки, `tree` за обёрткой |

## Что не показано

- Внутреннее устройство `MinecraftLaunchCommandService`: подстановка переменных, выбор Java, аргументы загрузчика — см. [game-launch.md](game-launch.md).
- Подбор Java по версии игры: `java_versions` и `override_java_path`.
- Наследование настроек от `default_instance_settings` — см. [../states/overridable.md](../states/overridable.md).
- Слежение за процессом после старта — см. [../features/process-tracking.md](../../features/process-tracking.md).

## Смотрите также

- [game-launch.md](game-launch.md) — что происходит внутри сборки команды
- [../features/instance-lifecycle.md](../../features/instance-lifecycle.md) — сценарий `UC-INSTANCE-03`
- [../reference/errors.md](../../reference/errors.md) — коды `InstanceStillInstalling`, `InstanceAlreadyRunning`
- [../states/activity-gate.md](../states/activity-gate.md) — почему замок может быть на паузе

## История

| Дата | Изменение |
|---|---|
| 2026-11-23 | Создана |
