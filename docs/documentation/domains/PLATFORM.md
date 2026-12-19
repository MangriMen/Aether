# Домен PLATFORM

**Версия продукта:** 0.10.5
**Обновлено:** 2026-11-21
**Владелец:** команда ядра
**Статус:** актуально

## Назначение

Домен `PLATFORM` связывает лаунчер с операционной системой и с Minecraft: управляет средами Java, скачивает файлы игры, следит за процессами и читает логи. Это слой, без которого домен `INSTANCE` не может ни установить, ни запустить игру.

## Роли и права

| Роль | Что может |
|---|---|
| Игрок | Устанавливать и выбирать Java, смотреть логи, останавливать игру |
| Лаунчер | Скачивать файлы игры, запускать процессы, читать вывод |
| Автор плагина | Получать Java через `get_java`, запускать Java через `run_command` |

## Предусловия

- Приложение запущено.
- Для установки Java: доступ в сеть к источнику JRE.
- Для запуска игры: установленный экземпляр.

## Что входит в домен

| Функция | Страница | Команд |
|---|---|---|
| Отслеживание процессов | [process-tracking.md](../features/process-tracking.md) | 2 |
| Логи игры | [process-tracking.md](../features/process-tracking.md) | 2 |
| Java и файлы Minecraft | эта страница | 9 |

## Активы

| Актив | Где | Кто владеет |
|---|---|---|
| Строка `java_versions` | SQLite | Домен |
| Каталог JRE | `<data>/java/` | Домен |
| Файлы версии Minecraft | `<data>/meta/` | Домен |
| Библиотеки и ассеты | `<data>/libraries/`, `<data>/assets/` | Домен |
| Строка `game_processes` | SQLite | Домен |
| Файлы логов | `<data>/logs/` | Домен |

## Границы

```mermaid
graph LR
    subgraph client["Клиентская зона"]
        ui["Экраны Java и логов"]
    end
    subgraph contract["Контракт"]
        cmd["9 команд<br/>java, minecraft, process, game-log"]
        evt["ProcessEventDto<br/>GameLogEventDto"]
    end
    subgraph server["Серверная зона"]
        uc["Use cases PLATFORM"]
        db[("SQLite")]
        fs["Файлы игры"]
    end
    subgraph ext["Внешние системы"]
        mojang["Метаданные Mojang"]
        jre["Источник JRE"]
        os["Процессы ОС"]
    end

    ui --> cmd
    cmd --> uc
    uc --> db
    uc --> fs
    uc --> mojang
    uc --> jre
    uc --> os
    uc --> evt
    evt --> ui
```

## Модель

### Java runtime

| Поле | Назначение |
|---|---|
| `majorVersion` | Мажорная версия: 8, 17, 21 |
| `version` | Полная строка версии |
| `architecture` | Архитектура: `x64`, `aarch64` |
| `path` | Путь к исполняемому файлу |

Ключ таблицы — мажорная версия. Одна версия Java на одно мажорное число.

Проверка runtime выполняется запуском `java -version` с таймаутом 15 секунд. Runtime, который не ответил, считается нерабочим.

### Версия Minecraft

| Сущность | Источник | Назначение |
|---|---|---|
| Манифест версий | Метаданные Mojang | Список доступных версий |
| Манифест загрузчика | Метаданные загрузчика | Список версий Forge, Fabric, Quilt, NeoForge |
| Файл версии | Метаданные Mojang | Библиотеки, ассеты, главный класс |
| Ассеты | Метаданные Mojang | Ресурсы игры |

### Процесс игры

| Поле | Назначение |
|---|---|
| `id` | Идентификатор процесса в лаунчере |
| `instanceId` | Экземпляр, которому принадлежит процесс |
| `pid` | Идентификатор процесса в ОС |
| `startStamp` | Момент старта для отличения от переиспользованного `pid` |
| `killScope` | `process` или `tree` |
| `ownerPid` | Лаунчер, который следит за игрой |

Пара `pid` + `startStamp` обязательна: ОС может выдать новый процесс с тем же `pid`.

### Лог игры

| Понятие | Значение |
|---|---|
| Источник | `console` или `game` |
| Курсор | Позиция чтения |
| Страница | Порция строк с `start` и `end` |
| Событие | `GameLogEventDto` с текстом или пустым текстом |

Если строк слишком много, событие приходит с пустым `text`, и интерфейс читает диапазон отдельно.

## Потоки

### Установка Java

```mermaid
sequenceDiagram
    participant UI as Интерфейс
    participant Cmd as Команда java
    participant UC as Use case
    participant Net as Сеть
    participant FS as Файловая система
    participant DB as SQLite

    UI->>Cmd: install(requestId, majorVersion)
    Cmd->>UC: InstallJavaUseCase
    UC->>Net: скачать архив JRE
    UC->>FS: распаковать
    UC->>FS: java -version
    alt runtime работает
        UC->>DB: INSERT java_versions
        UC-->>UI: JavaDto
    else runtime не отвечает
        UC->>FS: удалить каталог
        UC-->>UI: FAILED_TO_GET_PROPERTIES
    end
```

### Запуск игры

```mermaid
sequenceDiagram
    participant UC as LaunchInstanceUseCase
    participant MC as Файлы Minecraft
    participant Java as Java runtime
    participant OS as ОС
    participant DB as SQLite

    UC->>MC: собрать classpath
    UC->>MC: проверить ассеты
    UC->>Java: java -cp ... MainClass
    Java->>OS: процесс
    UC->>DB: INSERT game_processes
    UC->>UC: читать stdout и stderr
    UC->>UC: писать лог
    OS-->>UC: код выхода
    UC->>DB: DELETE game_processes
```

### Завершение игры

| Что происходит | Когда |
|---|---|
| Процесс удалён из `game_processes` | После выхода |
| Наигранное время записано | После выхода |
| Хук `post_exit` выполнен | После выхода |
| Событие `finished` отправлено | После выхода |

Если лаунчер не следил за игрой, хук не выполняется, а пользователь получает предупреждение `POST_EXIT_HOOK_SKIPPED`.

## Правила

| ID | Правило |
|---|---|
| `BR-PLATFORM-01` | Одна версия Java на мажорное число |
| `BR-PLATFORM-02` | Java проверяется запуском `java -version` |
| `BR-PLATFORM-03` | Непрошедшая проверку Java удаляется |
| `BR-PLATFORM-04` | Процесс опознаётся парой `pid` + `startStamp` |
| `BR-PLATFORM-05` | Запись `game_processes` удаляется после выхода |
| `BR-PLATFORM-06` | Лог игры ограничен 64 МиБ |
| `BR-PLATFORM-07` | Строка лога ограничена 16 КиБ |
| `BR-PLATFORM-08` | Хук `post_exit` выполняется только под наблюдением |
| `BR-PLATFORM-09` | Хук перед запуском ограничен 10 минутами |
| `BR-PLATFORM-10` | Путь из метаданных проходит проверку безопасности |

## Данные

| Таблица | Роль |
|---|---|
| `java_versions` | Установленные среды Java |
| `game_processes` | Запущенные игры |

Файлы игры в базе не учитываются: источник правды — файловая система.

## Контракты

| Контракт | Страница |
|---|---|
| Команды и события домена | [contracts/PLATFORM.md](../contracts/PLATFORM.md) |
| Все команды | [reference/commands.md](../reference/commands.md) |
| Лимиты | [reference/limits.md](../reference/limits.md) |

## Нефункциональные требования

| ID | Требование | Значение |
|---|---|---|
| `NFR-PLATFORM-01` | Проверка Java | до 15 секунд |
| `NFR-PLATFORM-02` | Чтение лога не блокирует игру | обязательно |
| `NFR-PLATFORM-03` | Размер файла лога | до 64 МиБ |
| `NFR-PLATFORM-04` | Распакованный лог | до 256 МиБ |
| `NFR-PLATFORM-05` | Строка лога | до 16 КиБ |
| `NFR-PLATFORM-06` | Событие лога | до 1 МиБ |
| `NFR-PLATFORM-07` | Хук перед запуском | до 10 минут |

## Ошибки

| Код | Когда | Что делать |
|---|---|---|
| `JAVA_NOT_FOUND` | Java не установлена | Установить Java |
| `FAILED_TO_GET_PROPERTIES` | `java -version` не ответил | Выбрать другую Java |
| `VERSION_NOT_FOUND` | Версии нет в манифесте | Обновить манифест |
| `LOADER_NOT_FOUND` | Загрузчика нет | Выбрать другой загрузчик |
| `MAIN_CLASS_NOT_FOUND` | В метаданных нет главного класса | Проверить версию |
| `SPAWN_FAILED` | Процесс не запустился | Проверить Java и аргументы |
| `PRELAUNCH_COMMAND_TIMEOUT` | Хук дольше 10 минут | Сократить хук |
| `SOURCE_NOT_FOUND` | Источника лога нет | Обновить список |
| `TOO_LARGE` | Лог больше лимита | Открыть файл напрямую |

Полный список — в [reference/errors.md](../reference/errors.md).

## Наблюдаемость

| Событие | Когда | Полезная нагрузка |
|---|---|---|
| `ProcessEventDto` / `launched` | Игра запущена | `instanceId`, `processId` |
| `ProcessEventDto` / `adopted` | Найден ранее запущенный процесс | `instanceId`, `processId` |
| `ProcessEventDto` / `finished` | Игра завершилась | `exitCode`, `crashed` |
| `ProcessEventDto` / `postExitHookFailed` | Хук не выполнился | `hookError` |
| `GameLogEventDto` | Появились строки лога | `instanceId`, `sourceId`, `start`, `end`, `text` |
| `WarningEventDto` / `postExitHookSkipped` | Игра завершилась без наблюдения | `instanceId`, `instanceName` |

## Совместимость

| Изменение | Влияние |
|---|---|
| Новый источник лога | Ломает плагины, читающие `LogSourceKindDto` |
| Новый тип события процесса | Ломает плагины, читающие `ProcessEventTypeDto` |
| Новое поле в `JavaDto` | Безопасно |

## Допущения

1. Метаданные Mojang и загрузчиков корректны.
2. Пользователь не меняет файлы игры вручную во время установки.
3. ОС корректно сообщает код выхода процесса.
4. Java, прошедшая `java -version`, пригодна для запуска игры.

## Трассировка

| Требование | Функция | Контракт |
|---|---|---|
| Установить Java | эта страница | `install` |
| Запустить игру | [instance-lifecycle.md](../features/instance-lifecycle.md) | `launch` |
| Остановить игру | [process-tracking.md](../features/process-tracking.md) | `stop` |
| Прочитать лог | [process-tracking.md](../features/process-tracking.md) | `read_log` |

## Смотрите также

- [../diagrams/sequences/java-install.md](../diagrams/sequences/java-install.md) — установка Java.
- [../diagrams/sequences/game-launch.md](../diagrams/sequences/game-launch.md) — сборка команды запуска.
- [INSTANCE.md](INSTANCE.md) — домен, который использует платформу.
- [../contracts/PLATFORM.md](../contracts/PLATFORM.md) — контракт домена.
- [../reference/limits.md](../reference/limits.md) — лимиты логов и таймауты.
- [../architecture/async-model.md](../architecture/async-model.md) — как читаются потоки.

## История

| Дата | Изменение |
|---|---|
| 2026-11-21 | Первая версия |
