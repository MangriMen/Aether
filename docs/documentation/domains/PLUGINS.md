# Домен PLUGINS

**Версия продукта:** 0.10.5
**Обновлено:** 2026-11-21
**Владелец:** команда ядра
**Статус:** актуально

## Назначение

Домен `PLUGINS` загружает, изолирует и вызывает плагины — расширения в формате WebAssembly. Плагины добавляют провайдеры контента, импортёры сборок и апдейтеры, не требуя пересборки лаунчера.

Домен отвечает за три вещи: что плагин может делать, что он делает на самом деле и что происходит, когда он падает.

## Роли и права

| Роль | Что может |
|---|---|
| Игрок | Устанавливать, включать, отключать и удалять плагины |
| Игрок | Выдавать плагину доступ к папкам и хостам |
| Игрок | Отвечать на запросы разрешения команд |
| Автор плагина | Объявлять capabilities и host functions в манифесте |
| Лаунчер | Ограничивать память, топливо и сеть плагина |

Плагин не имеет прав по умолчанию. Каждое право выдаётся явно: манифестом, пользователем или обоими.

## Предусловия

- Приложение запущено.
- Для установки плагина: архив `.zip` с манифестом или провайдер релизов.
- Для вызова плагина: плагин включён и совместим по версии API.

## Что входит в домен

| Функция | Страница | Команд |
|---|---|---|
| Жизненный цикл плагина | [plugin-lifecycle.md](../features/plugin-lifecycle.md) | 29 |

## Активы

| Актив | Где | Кто владеет |
|---|---|---|
| Каталог плагина | `<data>/plugins/<id>/` | Пользователь |
| Манифест `plugin.json` | Каталог плагина | Автор плагина |
| Capabilities | Каталог плагина | Автор плагина |
| Настройки плагина | Каталог плагина | Пользователь |
| Строка `enabled_plugins` | SQLite | Домен |
| Кэш плагина | `/cache` в песочнице | Плагин |
| Разрешения на папки и хосты | Настройки плагина | Пользователь |

## Границы

```mermaid
graph LR
    subgraph client["Клиентская зона"]
        ui["Экраны плагинов"]
        approval["Диалог разрешения команды"]
    end
    subgraph contract["Контракт"]
        cmd["29 команд<br/>plugin:plugin"]
        evt["PluginEventDto"]
        abi["Plugin ABI 0.5"]
    end
    subgraph server["Серверная зона"]
        host["Хост Extism"]
        sandbox["Песочница"]
        db[("SQLite")]
    end
    subgraph ext["Внешние системы"]
        wasm["Модуль .wasm"]
        net["Сеть"]
        proc["Процессы Java"]
    end

    ui --> cmd
    cmd --> host
    host --> sandbox
    sandbox --> wasm
    sandbox --> abi
    sandbox --> net
    sandbox --> proc
    host --> db
    host --> evt
    evt --> ui
    evt --> approval
    approval --> cmd
```

Граница проходит по ABI: всё, что плагин может сделать, выражено host functions. Всё остальное для него недоступно.

## Модель

### Плагин

| Поле | Источник | Назначение |
|---|---|---|
| `id` | Манифест | Уникальный идентификатор, `kebab-case` |
| `name` | Манифест | Отображаемое имя |
| `version` | Манифест | SemVer версия плагина |
| `apiVersion` | Манифест | Требуемая версия API |
| `hostFunctions` | Манифест | Список вызываемых host functions |
| `allowedHosts` | Манифест | Разрешённые хосты сети |
| `memoryLimit` | Манифест | Лимит памяти в байтах |
| `capabilities` | Файл capabilities | Импортёры, апдейтеры, провайдеры |

### Состояние

```mermaid
stateDiagram-v2
    [*] --> Discovered: sync
    Discovered --> Incompatible: версия API не подходит
    Discovered --> Disabled: не включён
    Disabled --> Loading: enable
    Loading --> Loaded: успех
    Loading --> Failed: ошибка загрузки
    Loaded --> Busy: вызов
    Busy --> Loaded: ответ
    Loaded --> Unloading: disable или reload
    Unloading --> Disabled: выгружен
    Failed --> Loading: force_enable
    Incompatible --> Loading: force_enable
```

`force_enable` обходит только проверку версии API. Он не обходит отсутствие объявленных host functions и не обходит несовместимость манифеста.

### Capabilities

| Capability | Что даёт | Обязательные обработчики |
|---|---|---|
| `importers` | Импорт сборки из файла или папки | `handler` |
| `updaters` | Обновление сборки | `handler` |
| `contentProviders` | Поиск и установка контента | `handlers` |

Провайдер, объявивший `platform`, обязан реализовать `resolveFile`. Без этого он не может быть целью `providerRef`.

### Host functions

Плагин получает только те функции, которые объявил. Полный список — в [reference/plugin-abi.md](../reference/plugin-abi.md).

| Функция | Что делает | Риск |
|---|---|---|
| `log` | Пишет в лог лаунчера | Низкий |
| `get_java`, `install_java` | Получает или ставит Java | Средний |
| `instance_create` | Создаёт экземпляр | Средний |
| `instance_get_dir` | Даёт путь к каталогу экземпляра | Средний |
| `list_content` | Читает список контента | Низкий |
| `enable_contents`, `disable_contents` | Меняет состояние контента | Средний |
| `read_instance_file`, `write_instance_file` | Читает и пишет файлы экземпляра | Высокий |
| `http_get`, `http_post_json` | Ходит в сеть | Высокий |
| `download_to_cache` | Скачивает файл в кэш | Высокий |
| `run_command` | Запускает Java | Критический |

`run_command` — единственная функция, которая запускает процесс. Она требует согласия пользователя на каждый вызов, кроме случая «разрешить всегда» для узкого шаблона.

## Песочница

```mermaid
graph TD
    plugin["Плагин .wasm"]
    mem["Лимит памяти<br/>256 МиБ по умолчанию"]
    fuel["Топливо<br/>1e9 инструкций"]
    time["Таймаут<br/>30 минут"]
    net["Сеть<br/>только allowedHosts"]
    fs["Файлы<br/>только /cache и /instances"]
    proc["Процессы<br/>только Java с согласия"]

    plugin --> mem
    plugin --> fuel
    plugin --> time
    plugin --> net
    plugin --> fs
    plugin --> proc
```

| Ограничение | Значение по умолчанию | Источник |
|---|---|---|
| Память | 256 МиБ | `PluginSandboxLimits::default_memory_limit_bytes` |
| Топливо | 1 000 000 000 инструкций | `PluginSandboxLimits::default_fuel_limit` |
| Таймаут вызова | 30 минут | `DEFAULT_TIMEOUT` |
| Тело ответа | 16 МиБ | `PluginSandboxLimits::max_response_bytes` |
| Тело запроса | 4 МиБ | `PluginSandboxLimits::max_request_body_bytes` |
| Перенаправлений | 5 | `PluginSandboxLimits::max_redirects` |
| Загрузка | 1 ГиБ | `PluginSandboxLimits::max_download_bytes` |
| Вывод команды | 1 МиБ на поток | `PluginSandboxLimits::max_output_bytes` |
| Файл экземпляра | 64 МиБ | `PluginSandboxLimits::max_instance_file_bytes` |

Лимит памяти из манифеста имеет приоритет над умолчанием. Если манифест объявляет меньше памяти, лимиты на файлы и ответы уменьшаются пропорционально: байты проходят через память плагина трижды.

### Сеть

Плагин ходит только на хосты из `allowedHosts`. Проверка выполняется на каждом шаге перенаправления.

| Ситуация | Результат |
|---|---|
| Хост в списке | Запрос выполняется |
| Хоста нет в списке | `hostNotAllowed` |
| Хост резолвится в приватный адрес | `addressBlocked` |
| Пользователь разрешил адрес | Запрос выполняется |
| Перенаправление на другой хост | Проверка заново |

Приватные адреса блокируются по умолчанию: loopback, частные диапазоны, link-local. Пользователь может разрешить конкретный хост и порт.

### Файлы

Плагин видит два монтирования: `/cache` и `/instances`. Путь, выходящий за монтирование после разрешения ссылок, отклоняется.

Папки, выданные пользователем, монтируются только при сборке экземпляра плагина. Поэтому выдача папки перезапускает плагин.

## Потоки

### Установка плагина

```mermaid
sequenceDiagram
    participant UI as Интерфейс
    participant Cmd as Команда plugin
    participant UC as Use case
    participant FS as Файловая система
    participant DB as SQLite

    UI->>Cmd: import(requestId, path)
    Cmd->>UC: ImportPluginsUseCase
    UC->>FS: распаковать архив
    UC->>UC: прочитать манифест
    UC->>UC: проверить версию API
    UC->>UC: проверить host functions
    UC->>DB: INSERT enabled_plugins
    UC-->>UI: PluginDto
```

### Вызов плагина

```mermaid
sequenceDiagram
    participant UC as Use case
    participant Host as Хост Extism
    participant Plugin as Плагин
    participant User as Пользователь

    UC->>Host: call(export, arg)
    Host->>Plugin: msgpack
    Plugin->>Host: run_command
    Host->>User: запрос разрешения
    alt разрешено
        User-->>Host: allow
        Host->>Host: запустить Java
        Host-->>Plugin: OutputDto
    else отказано
        User-->>Host: deny
        Host-->>Plugin: commandNotApproved
    end
    Plugin-->>Host: результат
    Host-->>UC: результат
```

### Перезапуск

Перезапуск применяет изменённые настройки: новые папки, новые хосты. Память плагина теряется целиком.

| Что теряется | Что сохраняется |
|---|---|
| Статические переменные | Файлы в `/cache` |
| Кэши в памяти | Файлы экземпляра |
| Состояние между вызовами | Настройки плагина |

Перезапуск отклоняется, пока идёт вызов в плагин. Так вызов не обрывается на середине.

## Правила

| ID | Правило |
|---|---|
| `BR-PLUGINS-01` | Плагин получает только объявленные host functions |
| `BR-PLUGINS-02` | Манифест без `api.hostFunctions` несовместим |
| `BR-PLUGINS-03` | Неизвестная host function делает плагин несовместимым |
| `BR-PLUGINS-04` | `force_enable` обходит только проверку версии API |
| `BR-PLUGINS-05` | Сеть доступна только по `allowedHosts` |
| `BR-PLUGINS-06` | Приватные адреса блокируются без явного разрешения |
| `BR-PLUGINS-07` | Файловые пути ограничены монтированиями |
| `BR-PLUGINS-08` | `run_command` требует согласия пользователя |
| `BR-PLUGINS-09` | Отказ «никогда» помнится до перезапуска плагина |
| `BR-PLUGINS-10` | Перезапуск отклоняется во время вызова |
| `BR-PLUGINS-11` | Плагин не может создать экземпляр с провайдером другого плагина |
| `BR-PLUGINS-12` | Плагин не может читать файлы вне своих монтирований |

## Данные

| Хранилище | Что содержит |
|---|---|
| `enabled_plugins` | Список включённых плагинов |
| Каталог плагина | Манифест, capabilities, `.wasm`, настройки |
| Кэш плагина | Скачанные файлы |

Плагины не хранят данные в основной базе. Это сделано намеренно: плагин не должен видеть чужие данные и не должен ломать схему.

## Контракты

| Контракт | Страница |
|---|---|
| Команды и события домена | [contracts/PLUGINS.md](../contracts/PLUGINS.md) |
| ABI и host functions | [reference/plugin-abi.md](../reference/plugin-abi.md) |
| Лимиты песочницы | [reference/limits.md](../reference/limits.md) |

## Нефункциональные требования

| ID | Требование | Значение |
|---|---|---|
| `NFR-PLUGINS-01` | Загрузка плагина | до 2 секунд |
| `NFR-PLUGINS-02` | Вызов плагина не блокирует интерфейс | обязательно |
| `NFR-PLUGINS-03` | Падение плагина не роняет лаунчер | обязательно |
| `NFR-PLUGINS-04` | Размер архива плагина | до 64 МиБ |
| `NFR-PLUGINS-05` | Размер README плагина | до 256 КиБ |
| `NFR-PLUGINS-06` | Длина строки лога плагина | до 4 КиБ |

## Ошибки

| Код | Когда | Что делать |
|---|---|---|
| `INCOMPATIBLE_API_VERSION` | Версия API не подходит | Обновить плагин или лаунчер |
| `UNKNOWN_HOST_FUNCTIONS` | Плагин просит неизвестную функцию | Обновить лаунчер |
| `HOST_FUNCTIONS_NOT_DECLARED` | Манифест без списка функций | Пересобрать плагин |
| `MANIFEST_NOT_FOUND` | Нет `plugin.json` | Проверить архив |
| `INVALID_MANIFEST_FORMAT` | Манифест не разбирается | Исправить манифест |
| `ACCESS_VIOLATION` | Путь или хост вне разрешений | Выдать разрешение |
| `COMMAND_NOT_APPROVED` | Пользователь отказал | Разрешить или изменить команду |
| `TIMEOUT` | Вызов дольше 30 минут | Разбить работу |
| `OUT_OF_MEMORY` | Плагин превысил память | Увеличить лимит в манифесте |
| `OUT_OF_FUEL` | Плагин исчерпал топливо | Оптимизировать плагин |
| `TRAP` | Плагин упал | Проверить логи |

Полный список — в [reference/errors.md](../reference/errors.md).

## Наблюдаемость

| Событие | Когда | Полезная нагрузка |
|---|---|---|
| `PluginEventDto` / `edit` | Плагин изменён | `pluginId` |
| `PluginEventDto` / `sync` | Список плагинов синхронизирован | — |
| `PluginEventDto` / `commandApprovalRequested` | Нужно разрешение | `pluginId`, `requestId` |
| `PluginEventDto` / `commandApprovalResolved` | Разрешение получено | `pluginId`, `requestId`, `outcome` |

## Совместимость

Версия API — SemVer-требование. Пока мажорная версия 0, новая минорная версия ломает совместимость.

| Изменение | Требует |
|---|---|
| Новая host function | Минорную версию |
| Новое поле в DTO | Патч |
| Новое значение перечисления | Минорную версию |
| Удаление функции | Минорную версию |

Порядок выпуска: ядро → тег `aether-core-plugin-api` → плагины.

## Допущения

1. Плагин не доверенный код. Песочница — единственная защита.
2. Автор плагина отвечает за корректность манифеста.
3. Пользователь понимает, что разрешает, когда выдаёт доступ к папке или хосту.
4. Плагин может упасть в любой момент, и это нормально.

## Трассировка

| Требование | Функция | Контракт |
|---|---|---|
| Установить плагин | [plugin-lifecycle.md](../features/plugin-lifecycle.md) | `import` |
| Включить плагин | [plugin-lifecycle.md](../features/plugin-lifecycle.md) | `enable` |
| Выдать доступ к папке | [plugin-lifecycle.md](../features/plugin-lifecycle.md) | `grant_folder_access` |
| Разрешить команду | [plugin-lifecycle.md](../features/plugin-lifecycle.md) | `answer_command_approval` |

## Смотрите также

- [../diagrams/sequences/plugin-call.md](../diagrams/sequences/plugin-call.md) — вызов плагина.
- [../diagrams/states/plugin-lifecycle.md](../diagrams/states/plugin-lifecycle.md) — состояния плагина.
- [INSTANCE.md](INSTANCE.md) — плагины поставляют провайдеры контента.
- [../contracts/PLUGINS.md](../contracts/PLUGINS.md) — контракт домена.
- [../reference/plugin-abi.md](../reference/plugin-abi.md) — справочник ABI.
- [../reference/limits.md](../reference/limits.md) — лимиты песочницы.

## История

| Дата | Изменение |
|---|---|
| 2026-11-21 | Первая версия |
