# Диаграммы

**Версия продукта:** 0.10.5
**Обновлено:** 2026-11-23
**Владелец:** команда документации
**Статус:** актуально

## Назначение

Раздел хранит исходники диаграмм отдельно от страниц, которые их объясняют. Одна диаграмма — один файл — один идентификатор. Страница ссылается на файл, а не копирует его: правка диаграммы не требует правки пяти страниц.

Правила нотации и обязательности — [assumption.md § 4.5](../../assumption.md). Оформление подписей и метаданных — [doc-standard.md § 5.3, § 6.1](../../doc-standard.md).

## Структура

```
docs/documentation/diagrams/
├── README.md                  этот файл: правила и реестр
├── TEMPLATE.md                шаблон файла диаграммы
├── c4/                        C4: контекст и контейнеры
├── workspace/                 карта зависимостей workspace
├── data/                      ER-диаграммы
├── sequences/                 sequence-диаграммы сценариев
├── states/                    диаграммы состояний
└── exports/                   растровые и PDF-выгрузки для внешних читателей
```

## Что куда класть

| Каталог | Нотация | Что описывает | Когда обязательна |
|---|---|---|---|
| `c4/` | Mermaid `flowchart` | Акторы, система, внешние системы; контейнеры внутри системы | Всегда для L1 и L2 |
| `workspace/` | Mermaid `flowchart` | Направленные зависимости между членами Cargo workspace и фронтендом | Для L1 |
| `data/` | Mermaid `erDiagram` | Таблицы SQLite, ключи, кардинальности | Если сущностей больше двух |
| `sequences/` | Mermaid `sequenceDiagram` | Порядок вызовов в сценарии с внешним вызовом или асинхронностью | Для каждого UC с внешним вызовом |
| `states/` | Mermaid `stateDiagram-v2` | Жизненный цикл сущности или блокировки | Если состояний больше двух |
| `exports/` | PNG, SVG, PDF | Выгрузки для читателей без Mermaid | По запросу |

## Правила

| ID | Правило |
|---|---|
| `DGM-RULE-01` | Имя файла — kebab-case латиницей: `instance-launch.md`, не `Запуск экземпляра.md` |
| `DGM-RULE-02` | Один файл — одна диаграмма. Две диаграммы в файле допустимы, только если они показывают одно и то же на разных уровнях детализации |
| `DGM-RULE-03` | Идентификатор уникален и не меняется при правке содержимого |
| `DGM-RULE-04` | Диаграмма не заменяет текст: страница объясняет, файл показывает |
| `DGM-RULE-05` | Источник правды — код. Диаграмма, разошедшаяся с кодом, правится в том же PR, что и код |
| `DGM-RULE-06` | Подпись под диаграммой: `Рис. N — <подпись>`. Нумерация сквозная внутри страницы, а не внутри файла |
| `DGM-RULE-07` | Внешние системы и таблицы называются так же, как в коде и в [reference/](../reference/) |
| `DGM-RULE-08` | Секреты, токены и реальные пути пользователя на диаграммы не попадают |

## Префиксы идентификаторов

| Префикс | Каталог | Пример |
|---|---|---|
| `DGM-C4-` | `c4/` | `DGM-C4-01` |
| `DGM-WS-` | `workspace/` | `DGM-WS-01` |
| `DGM-ERD-` | `data/` | `DGM-ERD-01` |
| `DGM-SEQ-` | `sequences/` | `DGM-SEQ-02` |
| `DGM-ST-` | `states/` | `DGM-ST-03` |

## Как добавить диаграмму

1. Выбрать каталог по таблице «Что куда класть».
2. Скопировать [TEMPLATE.md](TEMPLATE.md) в новый файл с kebab-case именем.
3. Заполнить метаданные: `ID`, `Версия продукта`, `Обновлено`, `Владелец`, `Статус`, `Нотация`, `Источник`.
4. Написать диаграмму в блоке с языком `mermaid`, проверить её в предпросмотре Markdown.
5. Добавить строку в реестр ниже и ссылку со страницы, которая диаграмму объясняет.

## Как проверить

- Mermaid рендерится в предпросмотре VS Code без ошибок синтаксиса.
- Все `participant`, `entity`, `state` и узлы названы терминами из [glossary.md](../glossary.md).
- Ссылки в «Смотрите также» открываются.
- Идентификатор не повторяется: поиск по `DGM-` в разделе даёт ровно одну строку на файл.

## Реестр

Столбец «На странице» — где диаграмма показана читателю. `—` значит, что файл существует, но ещё не встроен.

### C4

| ID | Файл | Что показывает | На странице |
|---|---|---|---|
| `DGM-C4-01` | [c4/context.md](c4/context.md) | Акторы, Aether, внешние системы | [architecture/workspace.md](../architecture/workspace.md) |
| `DGM-C4-02` | [c4/container.md](c4/container.md) | Контейнеры: фронтенд, десктоп, ядро, SQLite, плагины | [architecture/tauri-boundary.md](../architecture/tauri-boundary.md) |

### Workspace

| ID | Файл | Что показывает | На странице |
|---|---|---|---|
| `DGM-WS-01` | [workspace/dependencies.md](workspace/dependencies.md) | Зависимости между членами workspace | [architecture/workspace.md](../architecture/workspace.md) |

### Данные

| ID | Файл | Что показывает | На странице |
|---|---|---|---|
| `DGM-ERD-01` | [data/erd-core.md](data/erd-core.md) | 14 таблиц SQLite, ключи, кардинальности | [architecture/data-model.md](../architecture/data-model.md) |

### Сценарии

| ID | Файл | Что показывает | На странице |
|---|---|---|---|
| `DGM-SEQ-01` | [sequences/instance-create-install.md](sequences/instance-create-install.md) | Создание и установка экземпляра | [features/instance-lifecycle.md](../features/instance-lifecycle.md) |
| `DGM-SEQ-02` | [sequences/instance-launch.md](sequences/instance-launch.md) | Запуск экземпляра от команды до процесса | [features/instance-lifecycle.md](../features/instance-lifecycle.md) |
| `DGM-SEQ-03` | [sequences/game-launch.md](sequences/game-launch.md) | Сборка команды запуска и старт JVM | [features/process-tracking.md](../features/process-tracking.md) |
| `DGM-SEQ-04` | [sequences/plugin-install.md](sequences/plugin-install.md) | Импорт и включение плагина | [features/plugin-lifecycle.md](../features/plugin-lifecycle.md) |
| `DGM-SEQ-05` | [sequences/plugin-call.md](sequences/plugin-call.md) | Вызов плагина и запрос разрешения команды | [domains/PLUGINS.md](../domains/PLUGINS.md) |
| `DGM-SEQ-06` | [sequences/java-install.md](sequences/java-install.md) | Установка JRE и запись в `java_versions` | [domains/PLATFORM.md](../domains/PLATFORM.md) |
| `DGM-SEQ-07` | [sequences/account-switch.md](sequences/account-switch.md) | Смена активного аккаунта | [features/accounts.md](../features/accounts.md) |
| `DGM-SEQ-08` | [sequences/app-update.md](sequences/app-update.md) | Проверка и установка обновления лаунчера | [features/app-update.md](../features/app-update.md) |
| `DGM-SEQ-09` | [sequences/event-delivery.md](sequences/event-delivery.md) | Путь события от ядра до интерфейса | [features/event-stream.md](../features/event-stream.md) |
| `DGM-SEQ-10` | [sequences/command-idempotency.md](sequences/command-idempotency.md) | `requestId` и защита от повторов | [contracts/APPLICATION.md](../contracts/APPLICATION.md) |
| `DGM-SEQ-11` | [sequences/app-startup.md](sequences/app-startup.md) | Старт приложения: миграции, DI, окно | [architecture/tauri-boundary.md](../architecture/tauri-boundary.md) |

### Состояния

| ID | Файл | Что показывает | На странице |
|---|---|---|---|
| `DGM-ST-01` | [states/instance-install-stage.md](states/instance-install-stage.md) | `InstanceInstallStage` | [features/instance-lifecycle.md](../features/instance-lifecycle.md) |
| `DGM-ST-02` | [states/overridable.md](states/overridable.md) | `Overridable<T>`: наследование и переопределение | [domains/INSTANCE.md](../domains/INSTANCE.md) |
| `DGM-ST-03` | [states/plugin-lifecycle.md](states/plugin-lifecycle.md) | `PluginState` | [features/plugin-lifecycle.md](../features/plugin-lifecycle.md) |
| `DGM-ST-04` | [states/activity-gate.md](states/activity-gate.md) | `ActivityGate`: аренды и пауза | [architecture/async-model.md](../architecture/async-model.md) |

## Выгрузки

`exports/` — для читателей, у которых нет Mermaid: PNG и SVG для презентаций, PDF для печати. Имя выгрузки повторяет имя источника и добавляет дату: `c4-context-2026-11-23.png`. Выгрузка не является источником правды: правится `.md`, выгрузка пересобирается.

## Смотрите также

- [assumption.md § 4.5](../../assumption.md) — какие диаграммы обязательны
- [doc-standard.md § 5.3](../../doc-standard.md) — подписи и `alt`
- [doc-standard.md § 6.1](../../doc-standard.md) — метаданные страницы
- [glossary.md](../glossary.md) — термины, которыми подписаны узлы
- [reference/database-schema.md](../reference/database-schema.md) — таблицы для ERD
- [reference/events.md](../reference/events.md) — события для sequence-диаграмм

## История

| Дата | Изменение |
|---|---|
| 2026-11-23 | Раздел создан: шесть каталогов, шаблон, реестр на 19 диаграмм |
