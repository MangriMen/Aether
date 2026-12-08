# Состояния ActivityGate

**ID:** `DGM-ST-04` · **Версия продукта:** 0.10.5 · **Обновлено:** 2026-11-23 ·
**Владелец:** команда документации · **Статус:** актуально ·
**Нотация:** Mermaid `stateDiagram-v2` ·
**Источник:** `packages/aether-core/src/shared/housekeeping/activity_gate.rs`

## Назначение

Показывает, как `ActivityGate` не даёт очистить кэши под работающей загрузкой. Отвечает на вопрос «почему очистка кэша ждёт» и «почему запуск отказал с `CachesBeingCleared`».

## Диаграмма

```mermaid
stateDiagram-v2
    state "Свободен (leases = 0, paused = false)" as Idle
    state "Занят (leases > 0)" as Busy
    state "На паузе (paused = true)" as Paused

    [*] --> Idle
    Idle --> Busy : lease
    Busy --> Busy : lease вложенный
    Busy --> Idle : последний lease отпущен
    Idle --> Paused : try_pause
    Paused --> Idle : pause отпущена
    Busy --> Busy : try_pause отклонён
    Paused --> Paused : try_pause отклонён
    Paused --> Busy : lease дождался и взял
```

Рис. 1 — Три состояния: пауза берётся только из свободного, аренда ждёт снятия паузы

## Легенда

| Обозначение | Значение |
|---|---|
| `lease()` | Аренда на время работы; вложенная аренда не ждёт |
| `try_pause()` | Пауза для очистки кэшей; `None`, если занято или уже на паузе |
| `is_busy()` | `leases > 0 || paused` |
| `watch_busy()` | Будит наблюдателя только при смене «занят ↔ свободен» |

## Правила

| Правило | Требование |
|---|---|
| `DGM-ST-RULE-09` | Взятие аренды и проверка паузы — одно изменение состояния: ничего не проскакивает между ними |
| `DGM-ST-RULE-10` | Аренды считаются, а не захватываются: вложенная аренда не блокируется |
| `DGM-ST-RULE-11` | Пока держится аренда, пауза не берётся; пока держится пауза, новая аренда ждёт |
| `DGM-ST-RULE-12` | Аренда освобождается при `drop`, в том числе при панике задачи |

## Что не показано

- Кто берёт аренду: загрузки, установки, проверки целостности.
- Кто берёт паузу: очистка кэшей и удаление экземпляра.
- Отказ запуска при паузе: `InstanceLocks` возвращает `LockRefused::Paused`, сценарий отвечает `CachesBeingCleared`.
- Наблюдатели: интерфейс показывает «идёт работа» по `watch_busy`.

## Смотрите также

- [../architecture/async-model.md](../../architecture/async-model.md) — задачи, отмена, таймауты
- [../sequences/instance-launch.md](../sequences/instance-launch.md) — где замок проверяется
- [../reference/errors.md](../../reference/errors.md) — `CachesBeingCleared`
- [../features/settings.md](../../features/settings.md) — очистка кэшей

## История

| Дата | Изменение |
|---|---|
| 2026-11-23 | Создана |
