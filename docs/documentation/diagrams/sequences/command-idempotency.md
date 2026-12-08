# Идемпотентность команд

**ID:** `DGM-SEQ-10` · **Версия продукта:** 0.10.5 · **Обновлено:** 2026-11-23 ·
**Владелец:** команда документации · **Статус:** актуально ·
**Нотация:** Mermaid `sequenceDiagram` ·
**Источник:** `apps/desktop/src/shared/idempotency_manager/`

## Назначение

Показывает, как `requestId` защищает от повторного выполнения команды. Отвечает на вопрос «что будет, если интерфейс отправит одну команду дважды» и «когда `requestId` освобождается».

## Диаграмма

```mermaid
sequenceDiagram
    autonumber
    participant UI as Интерфейс
    participant Cmd as Команда Tauri
    participant Idem as IdempotencyManager
    participant Active as ActiveRequest
    participant UC as Use case

    UI->>Cmd: invoke(requestId, params)
    Cmd->>Idem: lock_request(requestId)
    alt requestId свободен
        Idem->>Idem: HashSet.insert(requestId)
        Idem-->>Cmd: ActiveRequest
        Cmd->>UC: execute(params)
        UC-->>Cmd: результат
        Cmd-->>UI: результат
        Cmd->>Active: drop
        Active->>Idem: remove(requestId)
    else requestId уже выполняется
        Idem-->>Cmd: DuplicateRequest
        Cmd-->>UI: FrontendError / duplicateRequest
    end
```

Рис. 1 — Идемпотентность: `requestId` занят на время выполнения и освобождается при выходе из команды

## Легенда

| Обозначение | Значение |
|---|---|
| `ActiveRequest` | RAII-страж: освобождает `requestId` при `drop`, в том числе при панике |
| `HashSet<RequestId>` | Множество выполняющихся запросов; не история, а только «сейчас в работе» |
| `DuplicateRequest` | Ошибка, а не молчаливый пропуск: интерфейс узнаёт, что команда уже идёт |

## Что не показано

- Команды без `requestId`: их 96 минус помеченные `R`; они не меняют состояние.
- Повтор после завершения: тот же `requestId` можно использовать снова, потому что он освобождён.
- Защита от двойного запуска игры: отдельная проверка `running_game`, а не `requestId`.
- `answer_command_approval`: принимает `requestId` запроса разрешения, а не команды.

## Смотрите также

- [../contracts/APPLICATION.md](../../contracts/APPLICATION.md) — контракт `requestId`
- [../reference/commands.md](../../reference/commands.md) — какие команды требуют `requestId`
- [../reference/errors.md](../../reference/errors.md) — `duplicateRequest`
- [event-delivery.md](event-delivery.md) — защита в обратную сторону, для событий

## История

| Дата | Изменение |
|---|---|
| 2026-11-23 | Создана |
