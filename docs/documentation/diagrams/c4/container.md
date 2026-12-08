# C4: контейнеры

**ID:** `DGM-C4-02` · **Версия продукта:** 0.10.5 · **Обновлено:** 2026-11-23 ·
**Владелец:** команда документации · **Статус:** актуально ·
**Нотация:** Mermaid `flowchart` ·
**Источник:** `apps/desktop/src/`, `packages/aether-core/src/`, `apps/frontend/src/`

## Назначение

Раскрывает Aether на контейнеры: что исполняется, где проходит граница IPC и где лежит состояние. Отвечает на вопрос «в каком контейнере менять код», не углубляясь в модули.

## Диаграмма

```mermaid
flowchart TB
    subgraph host["Процесс Aether (Windows / Linux)"]
        direction TB
        webview["WebView<br/>SolidJS, TypeScript<br/>Vite dev-сервер :1420"]
        desktop["Десктоп-слой<br/>Tauri 2, 11 плагинов<br/>96 команд, 7 событий"]
        core["Ядро<br/>домен, use cases, адаптеры<br/>aether-core 0.8.0"]
        plugins["Плагины лаунчера<br/>Extism, WebAssembly<br/>plugin API 0.5.0"]
        sqlite[("SQLite<br/>app.db<br/>14 таблиц")]
        disk[("Каталог данных<br/>instances, cache, plugins")]
    end

    game["Процесс Minecraft<br/>JVM"]

    webview -->|"invoke: plugin / command"| desktop
    desktop -->|"события plugin:name:event"| webview
    desktop -->|"вызов use case"| core
    core -->|"host functions"| plugins
    plugins -->|"запрос разрешения"| desktop
    core -->|"sqlx"| sqlite
    core -->|"std::fs"| disk
    core -->|"spawn, kill"| game
    desktop -->|"aether-asset://"| disk
```

Рис. 1 — Контейнеры Aether: webview, десктоп-слой, ядро, плагины, SQLite и каталог данных

## Легенда

| Обозначение | Значение |
|---|---|
| `WebView` | Единственный контейнер, который видит пользователь |
| `Десктоп-слой` | Composition root: собирает зависимости, объявляет команды и события |
| `Ядро` | Домен и сценарии; не знает про Tauri |
| `Плагины лаунчера` | Изолированный WebAssembly; общается с ядром только через host functions |
| Цилиндр | Состояние, переживающее перезапуск |
| `aether-asset://` | Кастомный протокол: webview читает файлы экземпляра, не получая доступа к диску |

## Что не показано

- Отдельные use cases и адаптеры внутри ядра — см. [../architecture/workspace.md](../../architecture/workspace.md).
- Внешние HTTP-системы — см. [context.md](context.md).
- Потоки Tokio и их планировщик — см. [../architecture/async-model.md](../../architecture/async-model.md).
- Порядок инициализации контейнеров — см. [../sequences/app-startup.md](../sequences/app-startup.md).

## Смотрите также

- [context.md](context.md) — уровень выше
- [../architecture/tauri-boundary.md](../../architecture/tauri-boundary.md) — 11 плагинов и правила команды
- [../architecture/contract-chain.md](../../architecture/contract-chain.md) — путь типа от БД до TypeScript
- [../sequences/app-startup.md](../sequences/app-startup.md) — как эти контейнеры собираются при старте

## История

| Дата | Изменение |
|---|---|
| 2026-11-23 | Создана |
