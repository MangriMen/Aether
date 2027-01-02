# Доставка события

**ID:** `DGM-SEQ-09` · **Версия продукта:** 0.10.5 · **Обновлено:** 2026-11-23 ·
**Владелец:** команда документации · **Статус:** актуально ·
**Нотация:** Mermaid `sequenceDiagram` ·
**Источник:** `apps/desktop/src/features/events/infra/tauri_event_emitter.rs`

## Назначение

Показывает путь события от ядра до интерфейса и роль `seq`. Отвечает на вопрос «почему интерфейс отбросил событие» и «почему события приходят по порядку».

## Диаграмма

```mermaid
sequenceDiagram
    autonumber
    participant UC as Use case ядра
    participant Emit as TauriEventEmitter
    participant Num as EventNumbering
    participant Bus as broadcast-шина
    participant Tauri as Tauri IPC
    participant Hook as useEventListener
    participant Store as Состояние интерфейса

    UC->>Emit: emit(event)
    Emit->>Bus: send(event.clone())
    Note over Bus: слушатели в процессе<br/>получают копию
    Emit->>Num: send(|seq| ...)
    Num->>Num: last = last.wrapping_add(1)
    Num->>Tauri: event.emit_to_tauri(handle, seq)
    Tauri-->>Hook: plugin:name:event с seq
    Hook->>Hook: seq > lastSeen ?
    alt seq новее
        Hook->>Store: применить
        Hook->>Hook: lastSeen = seq
    else seq не новее
        Hook->>Hook: отбросить
    end
```

Рис. 1 — Доставка: один счётчик на все события, замок держится на время нумерации и отправки

## Легенда

| Обозначение | Значение |
|---|---|
| `EventNumbering` | `Mutex<u32>`; замок держится, пока событие нумеруется и отправляется |
| `wrapping_add` | Счётчик переполняется по кругу: `u32` хватает на 4 млрд событий |
| `broadcast-шина` | Внутренние слушатели в процессе; медленный слушатель теряет события, но не останавливает других |
| `lastSeen` | Последний применённый `seq` в интерфейсе |

## Что не показано

- Семь типов событий и их имена — см. [../reference/events.md](../../reference/events.md).
- Прогресс-бары: их порядок держит `EventSequencer` отдельно, чтобы изменения одной полосы не перемешивались.
- Подписка и отписка в интерфейсе: `useEventListener` — единственный разрешённый способ.
- Потеря события при перезагрузке webview: интерфейс перечитывает состояние командами.

## Смотрите также

- [../features/event-stream.md](../../features/event-stream.md) — модель событий
- [../reference/events.md](../../reference/events.md) — поля и имена
- [command-idempotency.md](command-idempotency.md) — защита в обратную сторону, для команд
- [../architecture/async-model.md](../../architecture/async-model.md) — шина и задачи Tokio

## История

| Дата | Изменение |
|---|---|
| 2026-11-23 | Создана |
