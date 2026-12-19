# Документация Aether Launcher

**Версия продукта:** 0.10.5
**Обновлено:** 2026-11-21
**Владелец:** команда документации
**Статус:** актуально

## Назначение

Этот раздел описывает Aether Launcher как продукт: его домены, границы, контракты и справочники. Документация построена по правилам [docs/assumption.md](../assumption.md) и [docs/doc-standard.md](../doc-standard.md) и дополняет [docs/ARCHITECTURE.md](../ARCHITECTURE.md), не заменяя его.

Читайте раздел, если вам нужно понять, как устроен лаунчер, что именно пересекает границу Rust ↔ TypeScript, какие данные хранятся в SQLite и какие ограничения действуют на плагины.

## Что такое Aether

Aether — лаунчер Minecraft для Windows и Linux. Он управляет экземплярами игры, устанавливает моды и сборки, запускает игру, ведёт аккаунты и поддерживает расширение через плагины в формате WebAssembly (Extism).

| Параметр | Значение | Источник |
|---|---|---|
| Версия приложения | 0.10.5 | `apps/desktop/tauri.conf.json` |
| Версия ядра | 0.8.0 | `packages/aether-core/Cargo.toml` |
| Версия plugin API | 0.5.0 | `packages/aether-core-plugin-api/Cargo.toml` |
| Идентификатор | `aether.launcher` | `apps/desktop/tauri.conf.json` |
| Платформы | Windows, Linux | `README.md` |
| Лицензия приложения | GPL-3.0-only | `Cargo.toml`, `LICENSE` |
| Лицензия plugin SDK | MIT OR Apache-2.0 | `packages/aether-core-plugin-api/Cargo.toml` |
| Языки интерфейса | `en`, `ru` | `apps/frontend/src/shared/i18n` |

## Стек

| Слой | Технологии |
|---|---|
| Ядро (домен и приложение) | Rust 2024, `thiserror`, `async-trait`, `tokio` |
| Хранилище | SQLite через `sqlx` (compile-time проверка запросов) |
| IPC-граница | Tauri 2, `tauri-specta`, Specta TypeScript bindings |
| Плагины | Extism (WebAssembly), `aether-core-plugin-api` 0.5.0 |
| Интерфейс | SolidJS, TypeScript, Valibot, `@tanstack/solid-query` |
| Сборка | Cargo workspace, Bun, Turbo, Vite |

## Карта workspace

Workspace содержит 7 членов. Приложение зависит от ядра; ядро не зависит от Tauri.

```mermaid
graph TD
    desktop["apps/desktop<br/>aether 0.10.5<br/>Tauri 2 boundary"]
    core["packages/aether-core<br/>0.8.0<br/>домен + use cases"]
    gen["packages/aether-core-gen<br/>0.1.0<br/>только tests/"]
    api["packages/aether-core-plugin-api<br/>0.5.0<br/>ABI + DTO"]
    pdk["packages/aether-core-plugin-pdk<br/>0.2.0<br/>SDK для плагинов"]
    rs["packages/register-schema<br/>0.1.0"]
    rsd["packages/register-schema-derive<br/>0.1.0"]
    frontend["apps/frontend<br/>SolidJS"]

    desktop --> core
    desktop --> api
    core --> api
    pdk --> api
    rsd --> rs
    gen --> api
    frontend -. "IPC через Specta" .-> desktop
```

| Член | Назначение | Лицензия |
|---|---|---|
| `apps/desktop` | Tauri-приложение, composition root, IPC-граница | GPL-3.0-only |
| `packages/aether-core` | Домен, use cases, адаптеры, миграции | GPL-3.0-only |
| `packages/aether-core-plugin-api` | Контракт plugin ABI, DTO, JSON-схемы | MIT OR Apache-2.0 |
| `packages/aether-core-plugin-pdk` | SDK для авторов плагинов | MIT OR Apache-2.0 |
| `packages/register-schema` | Реестр JSON-схем | MIT OR Apache-2.0 |
| `packages/register-schema-derive` | Макрос регистрации схем | MIT OR Apache-2.0 |
| `packages/aether-core-gen` | Проверка схем в тестах (без `src/`) | GPL-3.0-only |
| `apps/frontend` | Интерфейс SolidJS | GPL-3.0-only |

## Домены

Документация делит продукт на четыре домена. Каждый домен — отдельная страница уровня L1.

| Домен | Что охватывает | Страница |
|---|---|---|
| `INSTANCE` | Экземпляры игры, контент, сборки, запуск | [domains/INSTANCE.md](domains/INSTANCE.md) |
| `PLUGINS` | Плагины, ABI, capabilities, песочница | [domains/PLUGINS.md](domains/PLUGINS.md) |
| `PLATFORM` | Java, файлы Minecraft, процессы, логи игры | [domains/PLATFORM.md](domains/PLATFORM.md) |
| `APPLICATION` | Настройки, аккаунты, события, обновление лаунчера | [domains/APPLICATION.md](domains/APPLICATION.md) |

## Маршруты чтения

### Я хочу понять архитектуру

1. [architecture/workspace.md](architecture/workspace.md) — состав workspace и зависимости.
2. [architecture/tauri-boundary.md](architecture/tauri-boundary.md) — команды, события, capabilities.
3. [architecture/async-model.md](architecture/async-model.md) — Tokio, фоновые задачи, отмена.
4. [architecture/data-model.md](architecture/data-model.md) — SQLite, миграции, транзакции.
5. [architecture/contract-chain.md](architecture/contract-chain.md) — цепочка SQLite → Rust → Specta → TypeScript.

### Я хочу разобраться в конкретной функции

1. Выберите домен в таблице выше.
2. Откройте страницу функции в [features/](features/).
3. Сверьтесь с контрактом домена в [contracts/](contracts/).
4. Уточните поля и коды в [reference/](reference/).

### Я пишу плагин

1. [domains/PLUGINS.md](domains/PLUGINS.md) — модель плагинов.
2. [contracts/PLUGINS.md](contracts/PLUGINS.md) — ABI и host functions.
3. [reference/plugin-abi.md](reference/plugin-abi.md) — полный справочник ABI.
4. [reference/limits.md](reference/limits.md) — лимиты песочницы.

### Я разбираю ошибку

1. [reference/errors.md](reference/errors.md) — коды ошибок и причины.
2. [reference/events.md](reference/events.md) — события и их `seq`.
3. [discrepancies.md](discrepancies.md) — известные расхождения и риски.

## Структура раздела

```
docs/documentation/
├── README.md                  этот файл
├── glossary.md                термины
├── discrepancies.md           расхождения docs ↔ код
├── architecture/              сквозные технические разборы
├── domains/                   L1: домены
├── features/                  L2: функции
├── contracts/                 L3: контракты границ
├── reference/                 L4: справочники
└── diagrams/                  исходники диаграмм
    ├── c4/                    контекст и контейнеры
    ├── workspace/             карта зависимостей
    ├── data/                  ER-диаграммы
    ├── sequences/             сценарии
    ├── states/                состояния
    └── exports/               выгрузки PNG/SVG/PDF
```

## Полный указатель

### Общее

| Страница | Уровень | Что описывает |
|---|---|---|
| [glossary.md](glossary.md) | — | Термины и запрещённые синонимы |
| [discrepancies.md](discrepancies.md) | — | 19 расхождений и 6 открытых вопросов |

### Архитектура

| Страница | Что описывает |
|---|---|
| [architecture/workspace.md](architecture/workspace.md) | Состав workspace, зависимости, лицензии |
| [architecture/tauri-boundary.md](architecture/tauri-boundary.md) | 11 плагинов, команды, события, capabilities |
| [architecture/async-model.md](architecture/async-model.md) | Tokio, задачи, отмена, таймауты |
| [architecture/data-model.md](architecture/data-model.md) | SQLite, 14 таблиц, миграции, транзакции |
| [architecture/contract-chain.md](architecture/contract-chain.md) | Путь типа от БД до TypeScript |

### Домены (L1)

| Страница | Команд | Таблиц |
|---|---|---|
| [domains/INSTANCE.md](domains/INSTANCE.md) | 29 | 6 |
| [domains/PLUGINS.md](domains/PLUGINS.md) | 29 | 1 |
| [domains/PLATFORM.md](domains/PLATFORM.md) | 13 | 2 |
| [domains/APPLICATION.md](domains/APPLICATION.md) | 25 | 5 |

### Функции (L2)

| Страница | Домен | Жанр |
|---|---|---|
| [features/instance-lifecycle.md](features/instance-lifecycle.md) | `INSTANCE` | How-to, Concept |
| [features/content-management.md](features/content-management.md) | `INSTANCE` | How-to, Concept |
| [features/plugin-lifecycle.md](features/plugin-lifecycle.md) | `PLUGINS` | How-to, Concept |
| [features/process-tracking.md](features/process-tracking.md) | `PLATFORM` | How-to, Concept |
| [features/settings.md](features/settings.md) | `APPLICATION` | How-to, Reference |
| [features/accounts.md](features/accounts.md) | `APPLICATION` | How-to, Concept |
| [features/event-stream.md](features/event-stream.md) | `APPLICATION` | Concept, Reference |
| [features/app-update.md](features/app-update.md) | `APPLICATION` | How-to, Concept |

### Контракты (L3)

| Страница | Команд | Событий |
|---|---|---|
| [contracts/INSTANCE.md](contracts/INSTANCE.md) | 29 | 1 |
| [contracts/PLUGINS.md](contracts/PLUGINS.md) | 29 | 1 |
| [contracts/PLATFORM.md](contracts/PLATFORM.md) | 13 | 2 |
| [contracts/APPLICATION.md](contracts/APPLICATION.md) | 25 | 3 |

### Справочники (L4)

| Страница | Что содержит |
|---|---|
| [reference/commands.md](reference/commands.md) | Все 96 команд |
| [reference/events.md](reference/events.md) | Все 7 событий |
| [reference/errors.md](reference/errors.md) | Все коды ошибок и причин |
| [reference/limits.md](reference/limits.md) | Все лимиты и таймауты |
| [reference/database-schema.md](reference/database-schema.md) | Все 14 таблиц |
| [reference/plugin-abi.md](reference/plugin-abi.md) | Plugin ABI 0.5.0 (на английском) |

### Диаграммы

Исходники диаграмм лежат отдельно от страниц: одна диаграмма — один файл — один идентификатор. Правила и реестр — [diagrams/README.md](diagrams/README.md).

| Каталог | Что содержит | Файлов |
|---|---|---|
| [diagrams/c4/](diagrams/c4/) | C4: контекст и контейнеры | 2 |
| [diagrams/workspace/](diagrams/workspace/) | Карта зависимостей workspace | 1 |
| [diagrams/data/](diagrams/data/) | ER-диаграмма ядра | 1 |
| [diagrams/sequences/](diagrams/sequences/) | Sequence-диаграммы ключевых сценариев | 11 |
| [diagrams/states/](diagrams/states/) | Диаграммы состояний | 4 |
| [diagrams/exports/](diagrams/exports/) | Выгрузки PNG/SVG/PDF | — |

## Что здесь есть и чего нет

| Есть | Нет |
|---|---|
| Описание доменов, функций и контрактов | Пошаговые руководства пользователя |
| Схема БД и миграции | Установка и развёртывание |
| Справочник команд, событий, ошибок | Маркетинговые материалы |
| Лимиты и модель безопасности | История изменений по версиям |

Руководства пользователя и release notes ведутся вне этого раздела. Ссылки на них появятся, когда эти документы будут созданы.

## Расхождения и открытые вопросы

Расхождения между `docs/` и кодом, а также незакрытые вопросы собраны в [discrepancies.md](discrepancies.md). Каждое расхождение имеет идентификатор и ссылку на код.

## Смотрите также

- [docs/assumption.md](../assumption.md) — правила структуры документации.
- [docs/doc-standard.md](../doc-standard.md) — стандарт оформления страниц.
- [docs/ARCHITECTURE.md](../ARCHITECTURE.md) — правила архитектуры кода.
- [docs/questions.md](../questions.md) — открытые вопросы по документации.

## История

| Дата | Изменение |
|---|---|
| 2026-11-21 | Первая версия раздела по итогам анализа кода |
