# Workspace и зависимости

**Версия продукта:** 0.10.5
**Обновлено:** 2026-11-21
**Владелец:** команда платформы
**Статус:** актуально

## Назначение

Описывает состав Cargo workspace Aether, направление зависимостей между членами и правила, которые удерживают ядро независимым от Tauri. Страница нужна, чтобы понять, куда добавлять код и какие зависимости допустимы.

## Роли и права

| Роль | Что делает |
|---|---|
| Разработчик ядра | Добавляет домены и use cases в `packages/aether-core` |
| Разработчик границы | Добавляет команды и DTO в `apps/desktop` |
| Автор плагина | Зависит только от `aether-core-plugin-pdk` |
| Ревьюер | Проверяет направление зависимостей |

## Предусловия

- Установлен Rust 1.99.1 или новее (поле `rust-version` в корневом `Cargo.toml`).
- Установлен Bun для сборки интерфейса.
- Репозиторий склонирован, `cargo metadata` выполняется без ошибок.

## Состав workspace

Workspace объявляет семь членов. `apps/frontend` членом Cargo не является: это отдельный проект на Bun.

| Член | Имя пакета | Версия | Роль |
|---|---|---|---|
| `apps/desktop` | `aether` | 0.10.5 | Tauri-приложение, composition root, IPC-граница |
| `packages/aether-core` | `aether-core` | 0.8.0 | Домен, use cases, адаптеры, миграции |
| `packages/aether-core-plugin-api` | `aether-core-plugin-api` | 0.5.0 | Контракт plugin ABI |
| `packages/aether-core-plugin-pdk` | `aether-core-plugin-pdk` | 0.2.0 | SDK для авторов плагинов |
| `packages/register-schema` | `register-schema` | 0.1.0 | Реестр JSON-схем |
| `packages/register-schema-derive` | `register-schema-derive` | 0.1.0 | Макрос регистрации схем |
| `packages/aether-core-gen` | `aether-core-gen` | 0.1.0 | Проверка схем в тестах |

### Направление зависимостей

```mermaid
graph TD
    desktop["aether<br/>apps/desktop"]
    core["aether-core"]
    api["aether-core-plugin-api"]
    pdk["aether-core-plugin-pdk"]
    gen["aether-core-gen"]
    rs["register-schema"]
    rsd["register-schema-derive"]

    desktop --> core
    desktop --> api
    core --> api
    pdk --> api
    gen --> api
    rsd --> rs
```

Правила, которые из этого следуют:

1. `aether-core` не зависит от `tauri`. Ядро не знает о существовании IPC.
2. `aether-core-plugin-api` не зависит ни от чего внутри workspace. Это позволяет собирать плагины без ядра.
3. `apps/desktop` — единственное место, где встречаются ядро и Tauri.
4. `aether-core-plugin-pdk` зависит только от `aether-core-plugin-api`, поэтому плагин не тянет за собой лаунчер.

### Версии расходятся намеренно

Корневой `Cargo.toml` не объявляет `workspace.package.version`. Каждый член задаёт версию сам. Это позволяет выпускать plugin API отдельно от приложения: плагин, собранный против `aether-core-plugin-api` 0.5.0, работает с любым лаунчером, который реализует API 0.5.x.

Следствие: версия приложения и версия ядра не совпадают, и по номеру версии нельзя судить о совместимости. Совместимость определяется только версией plugin API.

### Лицензии

| Группа | Лицензия |
|---|---|
| Приложение и ядро | GPL-3.0-only |
| Plugin SDK и схемы | MIT OR Apache-2.0 |

Разделение обязательно: плагины должны уметь распространяться под любой лицензией, поэтому всё, от чего зависит плагин, лицензировано разрешительно.

## Внутренняя структура ядра

`packages/aether-core/src` делится на общее ядро и бизнес-срезы.

```
packages/aether-core/src/
├── core/            общее ядро: доменные примитивы, ошибки, миграции
├── features/        бизнес-срезы
│   ├── auth/
│   ├── events/
│   ├── file_watcher/
│   ├── game_log/
│   ├── instance/
│   ├── java/
│   ├── minecraft/
│   ├── plugins/
│   ├── process/
│   ├── settings/
│   └── update/
└── shared/          технические срезы: лимиты, IO, HTTP, кэш
```

Каждый бизнес-срез повторяет одну и ту же раскладку:

```
features/<feature>/
├── mod.rs           фасад: только публичное
├── domain/          чистая логика, без IO
├── app/             use cases, порты, DTO
└── infra/           адаптеры: sqlite, tauri, extism, http
```

Правило зависимостей внутри среза: `infra → app → domain`. Обратное направление запрещено. Домен не импортирует ничего из `app` или `infra`.

## Внутренняя структура приложения

`apps/desktop/src` повторяет ту же раскладку, но добавляет слой границы.

```
apps/desktop/src/
├── core/            composition root, состояние, окно, миграции
│   ├── app/         контейнер зависимостей
│   ├── domain/      доменные примитивы приложения
│   └── infra/       tauri: setup, window, api
├── features/        по срезу на плагин Tauri
└── shared/          commands.rs, specta.rs, идемпотентность
```

`apps/desktop/src/shared/commands.rs` — единственный источник правды о том, какие команды существуют. Каждый срез объявляет макрос `<name>_commands!`, который перечисляет команды один раз и используется и для `generate_handler!`, и для `collect_commands!`.

## Границы модулей

| Правило | Проверка |
|---|---|
| `domain` и `app` не реэкспортируются наружу среза | Ревью `mod.rs` |
| `infra` помечен `pub(crate)` или отдаётся через `infra_facade` | Ревью `mod.rs` |
| Нет `pub use ... ::*` | `grep 'pub use .*\*'` |
| Типы `infra` не появляются в сигнатурах `app` | Ревью портов |
| `aether-core` не импортирует `tauri` | `cargo tree -p aether-core` |

## Ожидаемый результат

После чтения страницы вы знаете, в каком члене workspace размещать новый код, какое направление зависимостей допустимо и почему версии членов расходятся.

## Проверка

```powershell
cargo metadata --no-deps --format-version 1 | ConvertFrom-Json |
  Select-Object -ExpandProperty packages |
  Select-Object name, version
```

Ожидаемый вывод содержит семь пакетов с версиями из таблицы выше.

```powershell
cargo tree -p aether-core --depth 1
```

Ожидаемый вывод не содержит `tauri` ни на одном уровне.

## Ошибки и ограничения

| Симптом | Причина | Что делать |
|---|---|---|
| `cargo build` падает на `edition2024` | Rust старше 1.99.1 | Обновите toolchain |
| `aether-core` тянет `tauri` | Нарушено направление зависимостей | Перенесите код в `apps/desktop` |
| Версии не совпадают с таблицей | Кто-то добавил `workspace.package.version` | Сверьтесь с [discrepancies.md](../discrepancies.md) |
| `aether-core-gen` не собирается | У пакета нет `src/` | Ожидаемо: пакет содержит только тесты |

Ограничение: `packages/aether-core-gen` не содержит исходного кода. Имя предполагает генератор, но пакет выполняет только проверку схем в `tests/schema_sync.rs`. Подробности — в [discrepancies.md](../discrepancies.md).

## Откат

Изменения в составе workspace откатываются через `git checkout -- Cargo.toml` и удаление добавленного каталога. Миграции не затрагиваются.

## Смотрите также

- [../diagrams/c4/context.md](../diagrams/c4/context.md) — контекст системы.
- [../diagrams/c4/container.md](../diagrams/c4/container.md) — контейнеры.
- [../diagrams/workspace/dependencies.md](../diagrams/workspace/dependencies.md) — карта зависимостей.
- [tauri-boundary.md](tauri-boundary.md) — как ядро соединяется с интерфейсом.
- [contract-chain.md](contract-chain.md) — путь типа от БД до TypeScript.
- [../domains/INSTANCE.md](../domains/INSTANCE.md) — крупнейший домен.
- [docs/ARCHITECTURE.md](../../ARCHITECTURE.md) — правила архитектуры кода.

## История

| Дата | Изменение |
|---|---|
| 2026-11-21 | Первая версия |
