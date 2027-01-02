# Сборка команды запуска игры

**ID:** `DGM-SEQ-03` · **Версия продукта:** 0.10.5 · **Обновлено:** 2026-11-23 ·
**Владелец:** команда документации · **Статус:** актуально ·
**Нотация:** Mermaid `sequenceDiagram` ·
**Источник:** `packages/aether-core/src/features/minecraft/app/use_cases/get_minecraft_launch_command/get_minecraft_launch_command_uc.rs`

## Назначение

Показывает, из чего складывается командная строка JVM: манифест версии, загрузчик, Java, classpath, аргументы JVM и игры. Отвечает на вопрос «почему игра запустилась не той Java» и «откуда взялся аргумент».

## Диаграмма

```mermaid
sequenceDiagram
    autonumber
    participant UC as LaunchInstanceUseCase
    participant Cmd as GetMinecraftLaunchCommandUseCase
    participant VM as VersionManifestService
    participant Loader as LoaderVersionService
    participant DL as MinecraftDownloader
    participant Java as JavaQueryService
    participant JavaInst as JavaInstallService
    participant FS as Файловая система

    UC->>Cmd: execute(params, launch_settings, credentials)
    Cmd->>VM: execute()
    VM-->>Cmd: version_manifest
    Cmd->>Cmd: resolve_minecraft_version(game_version)
    Cmd->>Loader: resolve(game_version, loader, preference)
    Loader-->>Cmd: точная версия загрузчика
    Cmd->>Cmd: version_jar_name(version, loader)
    Cmd->>DL: get_version_info(version, loader)
    DL-->>Cmd: arguments, libraries, main_class, asset_index
    Cmd->>Java: resolve_java(java_path, version_info)
    alt путь задан пользователем
        Java->>FS: locate_java(path)
    else путь не задан
        Java->>Java: get_compatible_java_version(version_info)
        alt подходящей Java нет
            Java->>JavaInst: execute(version)
            JavaInst->>FS: скачать JRE, распаковать
            JavaInst-->>Java: Java
        end
    end
    Java-->>Cmd: java (path, major_version, architecture)
    Cmd->>FS: ensure_natives_dir(version_jar)
    Cmd->>FS: get_class_paths(libraries, client.jar)
    Cmd->>Cmd: get_jvm_arguments(memory, custom_args, natives)
    Cmd->>Cmd: вставить logging argument
    Cmd->>Cmd: вставить -Dstdout/-Dstderr encoding
    Cmd->>Cmd: get_minecraft_arguments(credentials, window, assets)
    Cmd->>Cmd: java_command(wrapper, java.path)
    Cmd->>Cmd: apply_launch_environment(env_vars)
    Cmd-->>UC: command, wrapped, secrets
```

Рис. 1 — Сборка команды: манифест → загрузчик → Java → classpath → аргументы → окружение

## Легенда

| Обозначение | Значение |
|---|---|
| `secrets` | Токен доступа; не попадает в логи и в сообщения об ошибках |
| `wrapped` | `true`, если Java запускает обёртка пользователя: тогда процесс — обёртка, а `kill_scope` = `tree` |
| `-Dstdout/-Dstderr` | Ставятся первыми, чтобы аргумент пользователя для того же свойства победил |

## Что не показано

- Разбор `arguments` манифеста по правилам (`rules`): учитываются ОС и архитектура.
- Скачивание библиотек и ассетов: к моменту запуска они уже на диске, иначе сработала бы проверка целостности.
- Подстановка `${...}`-переменных в аргументах игры.
- `options.txt` экземпляра: переопределение настроек графики.

## Смотрите также

- [instance-launch.md](instance-launch.md) — вызывающая сторона
- [java-install.md](java-install.md) — установка JRE, когда подходящей нет
- [../domains/PLATFORM.md](../../domains/PLATFORM.md) — Java, файлы Minecraft, процессы
- [../reference/limits.md](../../reference/limits.md) — таймауты хуков

## История

| Дата | Изменение |
|---|---|
| 2026-11-23 | Создана |
