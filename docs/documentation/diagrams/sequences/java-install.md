# Установка Java

**ID:** `DGM-SEQ-06` · **Версия продукта:** 0.10.5 · **Обновлено:** 2026-11-23 ·
**Владелец:** команда документации · **Статус:** актуально ·
**Нотация:** Mermaid `sequenceDiagram` ·
**Источник:** `packages/aether-core/src/features/java/app/use_cases/install_java.rs`, `infra/azul_jre_provider.rs`

## Назначение

Показывает, как лаунчер получает JRE: проверка уже установленной, скачивание у Azul, распаковка, запись в `java_versions`. Отвечает на вопрос «почему скачалась ещё одна Java» и «что произойдёт при параллельном запросе».

## Диаграмма

```mermaid
sequenceDiagram
    autonumber
    participant UI as Интерфейс
    participant Cmd as Команда java
    participant UC as InstallJavaUseCase
    participant Prog as ProgressService
    participant Track as JavaInstallationTracker
    participant Store as JavaStorage
    participant Locate as JavaInstallationService
    participant Azul as Azul API
    participant FS as Файловая система
    participant DB as SQLite

    UI->>Cmd: install(requestId, installJava)
    Cmd->>UC: execute(installJava, waiting_bar)
    UC->>Prog: wait_on_shared(SharedDownload::Java)
    UC->>Track: lock(version)
    alt не force и запись есть и путь жив
        UC->>Store: get(version)
        Store-->>UC: Java
        UC->>Locate: locate_java(path)
        Locate-->>UC: ok
        UC-->>Cmd: Java
    else нужно ставить
        UC->>Azul: metadata/v1/zulu/packages
        Azul-->>UC: ссылка на архив
        UC->>FS: скачать архив в cache/java
        UC->>FS: распаковать
        UC->>Locate: locate_java(installed_path)
        Locate-->>UC: Java (version, architecture)
        UC->>Store: upsert(java)
        Store->>DB: INSERT java_versions ON CONFLICT(major_version)
        UC-->>Cmd: Java
    end
    Cmd-->>UI: JavaDto
```

Рис. 1 — Установка Java: общая полоса загрузки, замок на версию, повторное использование уже установленной JRE

## Легенда

| Обозначение | Значение |
|---|---|
| `wait_on_shared` | Вторая установка той же версии не качает заново: она ждёт общую полосу |
| `lock(version)` | Замок на версию: две установки одной версии не идут одновременно |
| `ON CONFLICT(major_version)` | Одна запись на мажорную версию: 8, 17, 21, … |

## Что не показано

- Обнаружение уже установленных JRE на диске при старте: `discover` и миграция в SQLite.
- Проверка `test_jre` для пути, указанного пользователем.
- Выбор версии Java под версию игры — см. [game-launch.md](game-launch.md).
- Удаление Java: `java|remove` не трогает файлы, только запись.

## Смотрите также

- [game-launch.md](game-launch.md) — кто и когда просит установить Java
- [../domains/PLATFORM.md](../../domains/PLATFORM.md) — домен Java
- [../reference/commands.md](../../reference/commands.md) — команды `java`
- [../reference/database-schema.md](../../reference/database-schema.md) — таблица `java_versions`

## История

| Дата | Изменение |
|---|---|
| 2026-11-23 | Создана |
