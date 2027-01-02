# Создание и установка экземпляра

**ID:** `DGM-SEQ-01` · **Версия продукта:** 0.10.5 · **Обновлено:** 2026-11-23 ·
**Владелец:** команда документации · **Статус:** актуально ·
**Нотация:** Mermaid `sequenceDiagram` ·
**Источник:** `packages/aether-core/src/features/instance/app/use_cases/instance/{create_instance,install_instance}.rs`

## Назначение

Показывает, что происходит между нажатием «Создать» и появлением файлов игры на диске: где пишется строка `instances`, когда меняется `install_stage` и откуда берётся прогресс.

## Диаграмма

```mermaid
sequenceDiagram
    autonumber
    participant UI as Интерфейс
    participant Cmd as Команда instance
    participant CreateUC as CreateInstanceUseCase
    participant Install as InstallInstanceUseCase
    participant Loader as LoaderVersionService
    participant MC as MinecraftInstallService
    participant Prog as ProgressService
    participant FS as Файловая система
    participant DB as SQLite

    UI->>Cmd: create(requestId, newInstance)
    Cmd->>Cmd: IdempotencyManager.lock_request
    Cmd->>CreateUC: execute(newInstance)
    CreateUC->>CreateUC: проверить имя и версию
    CreateUC->>DB: INSERT instances (install_stage = NotInstalled)
    CreateUC->>FS: создать каталог экземпляра
    CreateUC-->>Cmd: InstanceId
    Cmd-->>UI: id
    Cmd->>Cmd: emit InstanceEventDto / created

    UI->>Cmd: install(requestId, id, force)
    Cmd->>Install: execute(id, force)
    Install->>DB: UPDATE install_stage = Installing
    Install->>Loader: resolve(loader, preference)
    Loader-->>Install: точная версия загрузчика
    Install->>Prog: открыть полосу прогресса
    Install->>MC: install(params, progress)
    MC->>FS: скачать client.jar, библиотеки, ассеты
    MC->>Prog: fraction, stage, bytesDone
    Prog-->>UI: ProgressEventDto
    alt успех
        Install->>DB: UPDATE install_stage = Installed
    else ошибка
        Install->>DB: UPDATE install_stage = NotInstalled
        Install-->>Cmd: InstanceError
        Cmd-->>UI: FrontendError
    end
    Install-->>Cmd: ok
    Cmd-->>UI: null
```

Рис. 1 — Создание и установка: строка появляется до файлов, стадия ведёт установку, прогресс идёт отдельным каналом

## Легенда

| Обозначение | Значение |
|---|---|
| `autonumber` | Порядок шагов; номера не часть контракта |
| `alt` / `else` | Ветка успеха и ветка ошибки |
| `Prog -->> UI` | Событие, а не ответ на вызов: приходит подпиской |

## Что не показано

- Установка контента сборки: экземпляр остаётся в `PackInstalling`, пока сборка не развёрнута — см. [../states/instance-install-stage.md](../states/instance-install-stage.md).
- Отмена установки: `InstallCancellations` снимает задачу, стадия возвращается к предыдущей.
- Повторная установка поверх рабочего экземпляра: при ошибке стадия восстанавливается в `Installed`, а не в `NotInstalled`.
- Проверка целостности перед запуском — см. [instance-launch.md](instance-launch.md).

## Смотрите также

- [../features/instance-lifecycle.md](../../features/instance-lifecycle.md) — сценарии и критерии приёмки
- [../states/instance-install-stage.md](../states/instance-install-stage.md) — все стадии
- [../contracts/INSTANCE.md](../../contracts/INSTANCE.md) — контракт команд `instance`
- [../reference/events.md](../../reference/events.md) — поля `ProgressEventDto`

## История

| Дата | Изменение |
|---|---|
| 2026-11-23 | Создана |
