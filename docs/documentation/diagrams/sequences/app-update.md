# Обновление лаунчера

**ID:** `DGM-SEQ-08` · **Версия продукта:** 0.10.5 · **Обновлено:** 2026-11-23 ·
**Владелец:** команда документации · **Статус:** актуально ·
**Нотация:** Mermaid `sequenceDiagram` ·
**Источник:** `apps/desktop/src/features/update/infra/tauri/tauri_update_service.rs`

## Назначение

Показывает путь обновления: проверка `latest.json`, скачивание с прогрессом, проверка «игра не идёт», установка. Отвечает на вопрос «почему обновление не поставилось, хотя скачалось».

## Диаграмма

```mermaid
sequenceDiagram
    autonumber
    participant UI as Интерфейс
    participant Cmd as Команда update
    participant UC as CheckForUpdatesUseCase
    participant Svc as TauriUpdateService
    participant Upd as tauri-plugin-updater
    participant GH as GitHub Releases
    participant Emit as EventEmitter
    participant Games as RunningGameService

    UI->>Cmd: check_for_updates()
    Cmd->>UC: execute()
    UC->>Svc: check()
    Svc->>Upd: updater().check()
    Upd->>GH: GET latest.json
    GH-->>Upd: version, notes, signature, url
    Upd-->>Svc: Option<Update>
    Svc->>Svc: pending_update = update
    Svc-->>UC: Option<UpdateStatus>
    UC-->>UI: UpdateStatusDto | null

    UI->>Cmd: install_update(requestId)
    Cmd->>Svc: install(before_install)
    Svc->>Svc: take pending_update
    alt обновления нет
        Svc-->>UI: NoPendingUpdate
    end
    Svc->>Emit: UpdateProgress / started
    Svc->>Upd: update.download(chunk, total)
    Upd->>GH: GET архив
    loop каждый чанк
        Svc->>Emit: UpdateProgress / downloading
        Emit-->>UI: прогресс
    end
    Svc->>Games: before_install()
    alt игра запущена
        Games-->>Svc: отказ
        Svc-->>UI: UpdateError
    else игр нет
        Svc->>Upd: update.install(bytes)
        Svc->>Emit: UpdateProgress / installed
        Svc->>Svc: перезапуск приложения
    end
```

Рис. 1 — Обновление: проверка кэширует найденный релиз, установка начинается только после проверки запущенных игр

## Легенда

| Обозначение | Значение |
|---|---|
| `pending_update` | Найденный релиз хранится между `check` и `install`: второй раз в сеть не идём |
| `before_install` | Точка отказа: игра, запущенная во время скачивания, не должна остаться без лаунчера |
| `UpdateProgress` | Событие с `progressBarId`, `fraction`, `phase` |

## Что не показано

- Проверка подписи архива: её делает `tauri-plugin-updater` по ключу из конфигурации.
- Формат `latest.json` и адрес эндпоинта — см. `apps/desktop/tauri.conf.json`.
- Обновление плагинов лаунчера: отдельный сценарий через провайдера GitHub.
- Откат при неудачной установке: платформа оставляет прежнюю версию.

## Смотрите также

- [../features/app-update.md](../../features/app-update.md) — сценарий и критерии приёмки
- [../domains/APPLICATION.md](../../domains/APPLICATION.md) — домен обновления
- [../reference/commands.md](../../reference/commands.md) — команды `update`
- [../reference/events.md](../../reference/events.md) — `UpdateProgress`

## История

| Дата | Изменение |
|---|---|
| 2026-11-23 | Создана |
