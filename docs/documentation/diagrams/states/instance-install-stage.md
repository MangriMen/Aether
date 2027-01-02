# Состояния установки экземпляра

**ID:** `DGM-ST-01` · **Версия продукта:** 0.10.5 · **Обновлено:** 2026-11-23 ·
**Владелец:** команда документации · **Статус:** актуально ·
**Нотация:** Mermaid `stateDiagram-v2` ·
**Источник:** `packages/aether-core/src/features/instance/domain/model/install_stage.rs`

## Назначение

Показывает четыре стадии `InstanceInstallStage` и переходы между ними. Отвечает на вопрос «почему кнопка „Играть“ неактивна» и «что будет со стадией, если установка упала».

## Диаграмма

```mermaid
stateDiagram-v2
    [*] --> NotInstalled : create
    NotInstalled --> Installing : install
    Installing --> Installed : успех
    Installing --> NotInstalled : ошибка первой установки
    Installing --> Installed : ошибка переустановки рабочего
    Installed --> Installing : install force / update
    Installed --> PackInstalling : установка игры для сборки
    PackInstalling --> Installed : сборка развёрнута
    PackInstalling --> NotInstalled : сборка отброшена
    Installed --> [*] : remove
    NotInstalled --> [*] : remove
    PackInstalling --> [*] : remove
```

Рис. 1 — Четыре стадии: `Installing` — единственная переходная, остальные устойчивы

## Легенда

| Обозначение | Значение |
|---|---|
| `NotInstalled` | Строка есть, файлов игры нет |
| `Installing` | Идёт установка; запуск отклоняется |
| `Installed` | Игра готова к запуску |
| `PackInstalling` | Игра установлена, но сборка ещё не развёрнута; запуск отклоняется |
| `[*]` | Создание и удаление записи |

## Правила

| Правило | Требование |
|---|---|
| `DGM-ST-RULE-01` | `Installing` пишется до начала работы, а не после: иначе падение оставит `NotInstalled` при неполных файлах |
| `DGM-ST-RULE-02` | Ошибка переустановки рабочего экземпляра возвращает `Installed`, а не `NotInstalled` |
| `DGM-ST-RULE-03` | `PackInstalling` снимает только тот, кто разворачивает сборку |
| `DGM-ST-RULE-04` | Запуск при `Installing` и `PackInstalling` отклоняется с `InstanceStillInstalling` |

## Что не показано

- Зависшая установка после аварийного завершения: `reset_stuck_install_stages` возвращает стадию при старте.
- Отмена установки: стадия возвращается к предыдущей, а не всегда к `NotInstalled`.
- Проверка целостности перед запуском: она может перевести `Installed` в `Installing` на время докачки.

## Смотрите также

- [../features/instance-lifecycle.md](../../features/instance-lifecycle.md) — сценарии установки
- [../sequences/instance-create-install.md](../sequences/instance-create-install.md) — порядок вызовов
- [../reference/database-schema.md](../../reference/database-schema.md) — поле `install_stage`
- [../reference/errors.md](../../reference/errors.md) — `InstanceStillInstalling`

## История

| Дата | Изменение |
|---|---|
| 2026-11-23 | Создана |
