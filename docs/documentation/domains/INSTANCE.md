# Домен INSTANCE

**Версия продукта:** 0.10.5
**Обновлено:** 2026-11-21
**Владелец:** команда ядра
**Статус:** актуально

## Назначение

Домен `INSTANCE` управляет экземплярами игры: их созданием, установкой, содержимым, запуском и удалением. Это крупнейший домен продукта: 29 команд из 96 и шесть из четырнадцати таблиц базы.

Экземпляр — единица работы пользователя. Всё остальное в лаунчере либо обслуживает экземпляр, либо настраивает лаунчер целиком.

## Роли и права

| Роль | Что может |
|---|---|
| Игрок | Создавать, настраивать, запускать и удалять свои экземпляры |
| Игрок | Устанавливать и удалять контент |
| Автор плагина | Читать каталог экземпляра, писать файлы в разрешённые папки, создавать экземпляр через `instance_create` |
| Лаунчер | Менять стадию установки и наигранное время |

Прав на чужой экземпляр нет: экземпляры принадлежат локальному пользователю.

## Предусловия

- Приложение запущено, база данных инициализирована.
- Для запуска игры: активный аккаунт и установленная Java.
- Для установки контента: выбран провайдер платформы.

## Что входит в домен

| Функция | Страница | Команд |
|---|---|---|
| Жизненный цикл экземпляра | [instance-lifecycle.md](../features/instance-lifecycle.md) | 16 |
| Управление контентом | [content-management.md](../features/content-management.md) | 13 |

## Активы

| Актив | Где | Кто владеет |
|---|---|---|
| Строка `instances` | SQLite | Домен |
| Каталог экземпляра | Файловая система | Пользователь |
| Строки `packs`, `pack_files`, `pack_file_updates` | SQLite | Домен |
| Строка `instance_pack_info` | SQLite | Домен |
| Иконка экземпляра | Кэш приложения | Домен |
| Процесс игры | ОС | Домен `PLATFORM` |

## Границы

```mermaid
graph LR
    subgraph client["Клиентская зона"]
        ui["Экраны экземпляров"]
    end
    subgraph contract["Контракт"]
        cmd["29 команд<br/>plugin:instance"]
        evt["InstanceEventDto"]
    end
    subgraph server["Серверная зона"]
        uc["Use cases INSTANCE"]
        db[("SQLite")]
        fs["Каталог экземпляра"]
    end
    subgraph ext["Внешние системы"]
        prov["Провайдеры контента"]
        mc["Файлы Minecraft"]
        java["Java runtime"]
    end

    ui --> cmd
    cmd --> uc
    uc --> db
    uc --> fs
    uc --> prov
    uc --> mc
    uc --> java
    uc --> evt
    evt --> ui
```

Домен не знает, как устроен интерфейс. Он также не знает, откуда берётся контент: это решает порт `ContentProvider`.

## Модель

### Экземпляр

```rust
pub struct Instance {
    id: InstanceId,
    name: InstanceName,
    icon_path: Option<String>,
    pub install_stage: InstanceInstallStage,
    pub game_version: GameVersion,
    pub loader: ModLoader,
    pub loader_version: Option<LoaderVersionPreference>,
    pub java_path: Overridable<String>,
    pub launch_args: Overridable<Vec<String>>,
    pub env_vars: Overridable<Vec<(String, String)>>,
    pub memory: Overridable<MemorySettings>,
    pub window: Overridable<WindowSettings>,
    pub created: DateTime<Utc>,
    pub modified: DateTime<Utc>,
    pub last_played: Option<DateTime<Utc>>,
    pub time_played: u64,
    pub recent_time_played: u64,
    pub hooks: Overridable<Hooks>,
    pub pack_info: Option<PackInfo>,
}
```

`id` и `name` приватны: их меняют только методы `id()`, `name()` и `rename()`. `rename` возвращает `false`, если имя не изменилось, и обновляет `modified` только при реальном изменении.

### Overridable

`Overridable<T>` — обёртка, которая отвечает на вопрос «применяется ли значение этой строки или умолчание».

```mermaid
stateDiagram-v2
    [*] --> Inherited: экземпляр создан
    Inherited --> Overridden: пользователь изменил
    Overridden --> Inherited: пользователь сбросил
```

| Состояние | Что показывается | Что хранится |
|---|---|---|
| `Inherited` | Значение из `default_instance_settings` | Значение в строке есть, но флаг `override_*` равен 0 |
| `Overridden` | Значение из строки экземпляра | Флаг `override_*` равен 1 |

Смысл: изменение умолчания действует на все экземпляры, которые его не переопределили. Без этой обёртки пришлось бы переписывать каждую строку.

### Стадия установки

| Стадия | Значение | Что можно делать |
|---|---|---|
| `NotInstalled` | Экземпляр создан, игра не скачана | Установить |
| `Installing` | Скачивается игра | Ждать, отменить |
| `PackInstalling` | Скачивается сборка | Ждать, отменить |
| `Installed` | Готов к запуску | Запускать, менять контент |

Переходы:

```mermaid
stateDiagram-v2
    [*] --> NotInstalled: create
    NotInstalled --> Installing: install
    Installing --> Installed: успех
    Installing --> NotInstalled: отмена или ошибка
    NotInstalled --> PackInstalling: import
    PackInstalling --> Installed: успех
    PackInstalling --> NotInstalled: отмена или ошибка
    Installed --> Installing: update
```

Запуск разрешён только в стадии `Installed`. Попытка запустить в другой стадии возвращает `INSTANCE_STILL_INSTALLING`.

### Контент

| Тип | Значение | Куда ставится |
|---|---|---|
| `Modpack` | Сборка | Весь экземпляр |
| `Mod` | Мод | `mods/` |
| `DataPack` | Датапак | `datapacks/` |
| `ResourcePack` | Ресурспак | `resourcepacks/` |
| `ShaderPack` | Шейдеры | `shaderpacks/` |

Тип определяется по тегам загрузчика. Порядок приоритета: `Mod`, `DataPack`, `ShaderPack`, `ResourcePack`.

### Загрузчик модов

| Загрузчик | Строка в БД | Строка в метаданных |
|---|---|---|
| `Vanilla` | `vanilla` | `vanilla` |
| `Forge` | `forge` | `forge` |
| `Fabric` | `fabric` | `fabric` |
| `Quilt` | `quilt` | `quilt` |
| `NeoForge` | `neoforge` | `neo` |

Расхождение `neoforge` / `neo` намеренное: в метаданных Minecraft используется короткая форма.

## Потоки

### Создание и установка

```mermaid
sequenceDiagram
    participant UI as Интерфейс
    participant Cmd as Команда instance
    participant UC as Use case
    participant DB as SQLite
    participant MC as Файлы Minecraft

    UI->>Cmd: create(requestId, params)
    Cmd->>UC: CreateInstanceUseCase
    UC->>DB: INSERT instances (NotInstalled)
    UC-->>UI: InstanceDto
    UI->>Cmd: install(requestId, id)
    Cmd->>UC: InstallInstanceUseCase
    UC->>DB: UPDATE install_stage = Installing
    UC->>MC: скачать версию, библиотеки, ассеты
    MC-->>UC: прогресс
    UC->>DB: UPDATE install_stage = Installed
    UC-->>UI: InstanceDto
```

### Запуск

```mermaid
sequenceDiagram
    participant UI as Интерфейс
    participant Cmd as Команда instance
    participant UC as Use case
    participant Java as Java runtime
    participant Proc as Процесс игры

    UI->>Cmd: launch(requestId, id)
    Cmd->>UC: LaunchInstanceUseCase
    UC->>UC: проверить стадию Installed
    UC->>UC: проверить активный аккаунт
    UC->>UC: выполнить pre-launch hook
    UC->>Java: запустить с аргументами
    Java->>Proc: процесс
    UC->>UC: записать game_processes
    UC-->>UI: ProcessEventDto (launched)
```

## Правила

| ID | Правило |
|---|---|
| `BR-INSTANCE-01` | Экземпляр запускается только в стадии `Installed` |
| `BR-INSTANCE-02` | Экземпляр запускается только при наличии активного аккаунта |
| `BR-INSTANCE-03` | Один экземпляр не может устанавливаться дважды одновременно |
| `BR-INSTANCE-04` | Один экземпляр не может быть запущен дважды одновременно |
| `BR-INSTANCE-05` | Удаление экземпляра удаляет связанные строки каскадом |
| `BR-INSTANCE-06` | Путь контента всегда относителен каталога экземпляра и использует прямые слэши |
| `BR-INSTANCE-07` | Путь, выходящий за каталог экземпляра, отклоняется |
| `BR-INSTANCE-08` | Имя экземпляра не может быть пустым |
| `BR-INSTANCE-09` | Переопределение настройки не влияет на другие экземпляры |
| `BR-INSTANCE-10` | Установка контента держит `ActivityGate` занятым |

## Данные

| Таблица | Роль в домене |
|---|---|
| `instances` | Основная запись экземпляра |
| `instance_pack_info` | Связь со сборкой у провайдера |
| `packs` | Факт наличия сборки |
| `pack_files` | Файлы сборки |
| `pack_file_updates` | Источник обновления файла |
| `game_processes` | Запущенные игры |
| `platform_providers` | Выбранный провайдер платформы |

Схема — в [architecture/data-model.md](../architecture/data-model.md).

## Контракты

| Контракт | Страница |
|---|---|
| Команды и события домена | [contracts/INSTANCE.md](../contracts/INSTANCE.md) |
| Все команды | [reference/commands.md](../reference/commands.md) |
| Все события | [reference/events.md](../reference/events.md) |
| Коды ошибок | [reference/errors.md](../reference/errors.md) |

## Нефункциональные требования

| ID | Требование | Значение |
|---|---|---|
| `NFR-INSTANCE-01` | Список экземпляров отвечает | до 200 мс при 100 экземплярах |
| `NFR-INSTANCE-02` | Установка не блокирует интерфейс | прогресс через события |
| `NFR-INSTANCE-03` | Отмена установки завершается | до 5 секунд |
| `NFR-INSTANCE-04` | Размер одного файла контента | до 1 ГиБ |
| `NFR-INSTANCE-05` | Число файлов в плане установки | до 10 000 |
| `NFR-INSTANCE-06` | Байт в плане установки | до 8 ГиБ |

## Ошибки

| Код | Когда | Что делать пользователю |
|---|---|---|
| `INSTANCE_STILL_INSTALLING` | Запуск во время установки | Дождаться установки |
| `INSTANCE_ALREADY_RUNNING` | Повторный запуск | Остановить текущий процесс |
| `NOT_FOUND` | Экземпляр удалён | Обновить список |
| `VALIDATION_ERROR` | Недопустимые параметры | Исправить ввод |
| `PATH_ESCAPES_INSTANCE` | Путь выходит за каталог | Выбрать другой путь |
| `FILE_TOO_LARGE` | Файл больше лимита | Уменьшить файл |
| `CONTENT_PROVIDER_NOT_FOUND` | Провайдер не выбран | Выбрать провайдера |
| `CANCELLED` | Пользователь отменил | — |

Полный список — в [reference/errors.md](../reference/errors.md).

## Наблюдаемость

| Событие | Когда | Полезная нагрузка |
|---|---|---|
| `InstanceEventDto` | Создание, синхронизация, правка, удаление, запуск, остановка | `instanceId`, `event` |
| `ProgressEventDto` | Установка и загрузка | `progressBarId`, `fraction`, `stage`, `bytesDone` |
| `ProcessEventDto` | Запуск и завершение игры | `instanceId`, `processId`, `exitCode` |
| `WarningEventDto` | Иконка не импортирована или слишком велика | `warning` |

## Совместимость

| Изменение | Влияние |
|---|---|
| Новая стадия установки | Ломает плагины, читающие `InstanceInstallStageDto` |
| Новый тип контента | Ломает плагины, читающие `ContentTypeDto` |
| Новый загрузчик | Ломает плагины, читающие `ModLoaderDto` |
| Новое поле в `InstanceDto` | Безопасно: интерфейс игнорирует неизвестные поля |
| Новая команда | Безопасно |

Первые три случая требуют повышения минорной версии plugin API.

## Допущения

1. Экземпляры принадлежат локальному пользователю, разграничения прав нет.
2. Каталог экземпляра не перемещается после создания.
3. Провайдер контента отвечает за корректность своих метаданных.
4. Игра не меняет файлы экземпляра во время работы.

## Трассировка

| Требование | Функция | Контракт |
|---|---|---|
| Создать экземпляр | [instance-lifecycle.md](../features/instance-lifecycle.md) | `create` |
| Установить игру | [instance-lifecycle.md](../features/instance-lifecycle.md) | `install` |
| Запустить игру | [instance-lifecycle.md](../features/instance-lifecycle.md) | `launch` |
| Установить мод | [content-management.md](../features/content-management.md) | `install_content` |
| Найти мод | [content-management.md](../features/content-management.md) | `search_content` |

## Смотрите также

- [../diagrams/states/overridable.md](../diagrams/states/overridable.md) — наследование настроек.
- [PLATFORM.md](PLATFORM.md) — Java, файлы Minecraft, процессы.
- [PLUGINS.md](PLUGINS.md) — провайдеры контента приходят из плагинов.
- [../contracts/INSTANCE.md](../contracts/INSTANCE.md) — контракт домена.
- [../architecture/data-model.md](../architecture/data-model.md) — схема БД.

## История

| Дата | Изменение |
|---|---|
| 2026-11-21 | Первая версия |
