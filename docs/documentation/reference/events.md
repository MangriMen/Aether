# Справочник событий

**Версия продукта:** 0.10.5
**Обновлено:** 2026-11-21
**Владелец:** команда платформы
**Статус:** актуально

## Назначение

Полный список событий, которые серверная зона отправляет интерфейсу. Каждое событие содержит `seq` — номер в единой последовательности.

## Схема

| Поле | Значение |
|---|---|
| Формат имени | `plugin:<plugin>:<kebab-case-типа>` |
| Обязательное поле | `seq: number` |
| Формат полей | `camelCase` |
| Формат значений перечислений | `snake_case` |
| Формат кодов | `SCREAMING_SNAKE_CASE` |
| Подписка | Только через `useEventListener` |

### `seq`

Один счётчик на все события. Хранится в `Mutex<u32>`, увеличивается при каждой отправке. Интерфейс отбрасывает событие, у которого `seq` не больше последнего увиденного.

Причина: webview может доставить событие повторно спустя долгое время. Без номера интерфейс применил бы устаревшее состояние.

## Сводка

| Событие | Имя в Tauri | Плагин |
|---|---|---|
| `ProgressEventDto` | `plugin:events:progress-event-dto` | `events` |
| `CacheEventDto` | `plugin:events:cache-event-dto` | `events` |
| `WarningEventDto` | `plugin:events:warning-event-dto` | `events` |
| `InstanceEventDto` | `plugin:instance:instance-event-dto` | `instance` |
| `ProcessEventDto` | `plugin:process:process-event-dto` | `process` |
| `PluginEventDto` | `plugin:plugin:plugin-event-dto` | `plugin` |
| `GameLogEventDto` | `plugin:game-log:game-log-event-dto` | `game-log` |

## `ProgressEventDto`

Прогресс длительной операции.

| Поле | Тип | Обязателен | Описание |
|---|---|---|---|
| `seq` | `number` | да | Номер события |
| `event` | `ProgressEventTypeDto` | да | Тип изменения |
| `progressBarId` | `string` | да | Идентификатор полосы |
| `fraction` | `number \| null` | да | Доля; `null` — работа окончена |
| `message` | `string` | да | Текст для пользователя |
| `stage` | `ProgressStageDto \| null` | да | Стадия работы |
| `status` | `ProgressStatusDto` | да | Чем окончена |
| `parentId` | `string \| null` | да | Родительская полоса |
| `mirrorOf` | `string \| null` | да | Полоса, которую эта отражает |
| `bytesDone` | `number \| null` | да | Скачано байт |
| `bytesTotal` | `number \| null` | да | Всего байт |
| `speed` | `number \| null` | да | Байт в секунду |
| `cancel` | `CancelStateDto \| null` | да | Можно ли отменить |

`ProgressStageDto`: `preparing`, `downloading`, `verifying`, `installing`, `extracting`, `finishing`, `by_plugin`.

`CancelStateDto`: `open` — отмена сейчас прервёт работу.

`bytesDone` и `bytesTotal` — числа, а не `u64`: Specta не экспортирует `u64`. Точность выше 2^53 для размеров файлов недостижима.

## `CacheEventDto`

Изменение кэша.

| Поле | Тип | Обязателен | Описание |
|---|---|---|---|
| `seq` | `number` | да | Номер события |
| `type` | `"changed" \| "busy_changed"` | да | Вид изменения |
| `busy` | `boolean` | только для `busy_changed` | Занят ли кэш |

Поле `busy` лежит рядом с `type`, а не внутри вложенного объекта: используется `#[serde(flatten)]`.

## `WarningEventDto`

Некритичная проблема.

| Поле | Тип | Обязателен | Описание |
|---|---|---|---|
| `seq` | `number` | да | Номер события |
| `warning` | `WarningDto` | да | Описание предупреждения |

`WarningDto` использует тег `code` и содержимое `payload`.

| Код | Содержимое | Когда |
|---|---|---|
| `INSTANCE_ICON_NOT_IMPORTED` | `cause: CauseDto` | Иконка не импортирована |
| `INSTANCE_ICON_TOO_LARGE` | `limit: string` | Иконка больше лимита |
| `INSTANCE_ICON_NOT_SUPPORTED` | — | Формат не поддерживается |
| `POST_EXIT_HOOK_SKIPPED` | `instanceId: string`, `instanceName: string` | Игра завершилась без наблюдения |

`limit` — строка, а не число: значение приходит из `u64`, который Specta не экспортирует.

## `InstanceEventDto`

Изменение экземпляра.

| Поле | Тип | Обязателен | Описание |
|---|---|---|---|
| `seq` | `number` | да | Номер события |
| `event` | `InstanceEventTypeDto` | да | Что произошло |
| `instanceId` | `string` | да | Экземпляр |

`InstanceEventTypeDto`: `created`, `synced`, `content_synced`, `edited`, `removed`, `launch_started`, `launch_ended`.

## `ProcessEventDto`

Изменение состояния процесса игры.

| Поле | Тип | Обязателен | Описание |
|---|---|---|---|
| `seq` | `number` | да | Номер события |
| `instanceId` | `string` | да | Экземпляр |
| `processId` | `string` | да | Идентификатор процесса |
| `event` | `ProcessEventTypeDto` | да | Что произошло |
| `message` | `string` | да | Текст на английском для логов |
| `exitCode` | `number \| null` | да | Код выхода |
| `crashed` | `boolean` | да | Признак падения |
| `hookError` | `HookErrorDto \| null` | да | Причина сбоя хука |

`ProcessEventTypeDto`: `launched`, `adopted`, `finished`, `post_exit_hook_failed`.

`hookError` заполнен только для `post_exit_hook_failed`. Поле `message` дублирует причину на английском для логов.

## `PluginEventDto`

Изменение плагина.

| Поле | Тип | Обязателен | Описание |
|---|---|---|---|
| `seq` | `number` | да | Номер события |
| `type` | `PluginEventKindDto` | да | Вид события |
| `pluginId` | `string` | для всех, кроме `sync` | Плагин |
| `requestId` | `string` | для событий разрешения | Идентификатор запроса |
| `outcome` | `CommandApprovalOutcomeDto` | для `command_approval_resolved` | Итог |

`PluginEventKindDto`: `edit`, `sync`, `command_approval_requested`, `command_approval_resolved`.

`CommandApprovalOutcomeDto`: `answered`, `timed_out`, `cancelled`.

Аргументы команды в событии не передаются: интерфейс запрашивает их отдельно через `list_pending_command_approvals`.

## `GameLogEventDto`

Появились строки лога.

| Поле | Тип | Обязателен | Описание |
|---|---|---|---|
| `seq` | `number` | да | Номер события |
| `instanceId` | `string` | да | Экземпляр |
| `sourceId` | `string` | да | Источник лога |
| `start` | `number` | да | Первая строка диапазона |
| `end` | `number` | да | Последняя строка диапазона |
| `text` | `string` | да | Текст строк |

Пустой `text` означает: строк слишком много, интерфейс должен прочитать диапазон через `read_log`.

## Пример

```typescript
import { events } from "@/platform/bindings/events";
import { useEventListener } from "@/platform/ipc/useEventListener";

useEventListener(events.progressEventDto, (event) => {
  const { fraction, status, progressBarId } = event.payload;

  if (fraction === null) {
    console.log(`Bar ${progressBarId} finished with ${status}`);
    return;
  }

  console.log(`Bar ${progressBarId}: ${Math.round(fraction * 100)}%`);
});
```

## Ожидаемый результат

Обработчик вызывается для каждого события с `seq` больше предыдущего. Повторно доставленные события отбрасываются с записью в консоль.

## Устаревшие элементы

Нет.

## Смотрите также

- [commands.md](commands.md) — команды.
- [errors.md](errors.md) — коды ошибок.
- [../features/event-stream.md](../features/event-stream.md) — как устроен поток.
- [../architecture/tauri-boundary.md](../architecture/tauri-boundary.md) — правила событий.

## История

| Дата | Изменение |
|---|---|
| 2026-11-21 | Первая версия, 7 событий |
