# Карта зависимостей workspace

**ID:** `DGM-WS-01` · **Версия продукта:** 0.10.5 · **Обновлено:** 2026-11-23 ·
**Владелец:** команда документации · **Статус:** актуально ·
**Нотация:** Mermaid `flowchart` ·
**Источник:** `Cargo.toml`, `packages/*/Cargo.toml`, `apps/desktop/Cargo.toml`, `package.json`

## Назначение

Показывает, кто от кого зависит в репозитории, и в какую сторону разрешено добавлять ребро. Отвечает на вопрос «можно ли этому крейту использовать тот» до того, как это выяснит компилятор.

## Диаграмма

```mermaid
flowchart TB
    subgraph apps["Приложения"]
        desktop["apps/desktop<br/>aether 0.10.5<br/>GPL-3.0-only"]
        frontend["apps/frontend<br/>@aether/frontend 0.10.5<br/>GPL-3.0-only"]
    end

    subgraph packages["Библиотеки"]
        core["packages/aether-core<br/>aether-core 0.8.0<br/>GPL-3.0-only"]
        api["packages/aether-core-plugin-api<br/>0.5.0<br/>MIT OR Apache-2.0"]
        pdk["packages/aether-core-plugin-pdk<br/>MIT OR Apache-2.0"]
        gen["packages/aether-core-gen<br/>GPL-3.0-only"]
        rs["packages/register-schema<br/>MIT OR Apache-2.0"]
        rsd["packages/register-schema-derive<br/>MIT OR Apache-2.0"]
    end

    desktop --> core
    desktop --> api
    core --> api
    pdk --> api
    gen --> core
    gen --> rs
    rs --> rsd
    frontend -.->|"IPC через Specta bindings"| desktop
```

Рис. 1 — Зависимости workspace: приложения сверху, библиотеки снизу, стрелка идёт от зависимого к зависимости

## Легенда

| Обозначение | Значение |
|---|---|
| Сплошная стрелка | Зависимость Cargo: `path` или `workspace = true` |
| Пунктирная стрелка | Не зависимость сборки: контракт через сгенерированные TypeScript bindings |
| Лицензия в узле | Лицензия крейта; смешивать GPL и MIT в одном крейте нельзя |

## Правила направления

| Правило | Требование |
|---|---|
| `DGM-WS-RULE-01` | `aether-core` не зависит от `apps/desktop`: ядро не знает про Tauri |
| `DGM-WS-RULE-02` | `aether-core-plugin-api` не зависит ни от чего внутри workspace, кроме `register-schema` |
| `DGM-WS-RULE-03` | `aether-core-plugin-pdk` зависит только от `api`: SDK автора плагина не тянет ядро |
| `DGM-WS-RULE-04` | `aether-core-gen` — только для тестов; в `src/` его нет |
| `DGM-WS-RULE-05` | Фронтенд не импортирует Rust-код: единственный контракт — bindings |

## Что не показано

- Внешние крейты (`tauri`, `sqlx`, `extism`, `wasmtime`): их десятки, и они не предмет этой карты.
- npm-зависимости фронтенда — см. `apps/frontend/package.json`.
- Порядок сборки Turbo — см. `turbo.jsonc`.

## Смотрите также

- [../architecture/workspace.md](../../architecture/workspace.md) — состав и назначение членов
- [../architecture/contract-chain.md](../../architecture/contract-chain.md) — как тип доходит до TypeScript
- [../contracts/PLUGINS.md](../../contracts/PLUGINS.md) — контракт plugin API
- [../reference/plugin-abi.md](../../reference/plugin-abi.md) — ABI 0.5.0

## История

| Дата | Изменение |
|---|---|
| 2026-11-23 | Создана |
