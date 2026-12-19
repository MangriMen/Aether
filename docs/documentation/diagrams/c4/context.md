# C4: контекст

**ID:** `DGM-C4-01` · **Версия продукта:** 0.10.5 · **Обновлено:** 2026-11-23 ·
**Владелец:** команда документации · **Статус:** актуально ·
**Нотация:** Mermaid `flowchart` ·
**Источник:** `apps/desktop/tauri.conf.json`, `packages/aether-core/src/features/*/infra/`

## Назначение

Показывает Aether как один чёрный ящик: кто им пользуется и с какими внешними системами он говорит. Отвечает на вопрос «что нужно, чтобы лаунчер работал», не углубляясь во внутреннее устройство.

## Диаграмма

```mermaid
flowchart LR
    player(["Игрок"])
    pluginAuthor(["Автор плагина"])
    modpackAuthor(["Автор сборки"])

    aether["Aether<br/>Лаунчер Minecraft<br/>Tauri 2 + Rust + SolidJS"]

    mojang["Mojang<br/>piston-meta, resources, libraries"]
    modrinth["Modrinth<br/>api, cdn, launcher-meta"]
    forgecdn["Forge CDN<br/>edge, media"]
    fabric["Fabric Maven<br/>maven.fabricmc.net"]
    azul["Azul<br/>api.azul.com"]
    github["GitHub<br/>api, objects, releases"]
    fs[("Файловая система<br/>экземпляры, Java, кэш")]
    game["Minecraft<br/>процесс JVM"]

    player -->|"создаёт, запускает, настраивает"| aether
    pluginAuthor -->|"пишет плагины на WebAssembly"| aether
    modpackAuthor -->|"публикует сборки"| modrinth

    aether -->|"манифесты версий, ассеты, библиотеки"| mojang
    aether -->|"поиск и установка контента"| modrinth
    aether -->|"файлы модов и сборок"| forgecdn
    aether -->|"загрузчики Fabric"| fabric
    aether -->|"JRE"| azul
    aether -->|"плагины и обновления лаунчера"| github
    aether -->|"читает и пишет"| fs
    aether -->|"запускает и следит"| game
```

Рис. 1 — Контекст Aether: три роли, семь внешних систем, файловая система и процесс игры

## Легенда

| Обозначение | Значение |
|---|---|
| Скруглённый узел | Человек или роль |
| Прямоугольник | Программная система |
| Цилиндр | Хранилище на диске |
| Стрелка с подписью | Направление зависимости и то, что по ней передаётся |

## Что не показано

- Внутреннее устройство Aether — см. [container.md](container.md).
- Промежуточные прокси и зеркала: лаунчер обращается к адресам из кода напрямую.
- Локальная сеть и корпоративные прокси: они не часть контракта.
- Плагины как отдельные системы: они исполняются внутри Aether, а не рядом с ним.

## Смотрите также

- [container.md](container.md) — следующий уровень детализации
- [../architecture/workspace.md](../../architecture/workspace.md) — состав репозитория
- [../domains/PLATFORM.md](../../domains/PLATFORM.md) — работа с Java и файлами Minecraft
- [../domains/INSTANCE.md](../../domains/INSTANCE.md) — контент и сборки

## История

| Дата | Изменение |
|---|---|
| 2026-11-23 | Создана |
