# Домен APPLICATION

**Версия продукта:** 0.10.5
**Обновлено:** 2026-11-21
**Владелец:** команда ядра
**Статус:** актуально

## Назначение

Домен `APPLICATION` отвечает за сам лаунчер: настройки, аккаунты, поток событий, обновление приложения и управление окном. Всё, что не относится к конкретному экземпляру игры, но нужно для работы лаунчера, находится здесь.

## Роли и права

| Роль | Что может |
|---|---|
| Игрок | Менять настройки, управлять аккаунтами, обновлять лаунчер |
| Игрок | Отменять длительные операции |
| Лаунчер | Отправлять события, проверять обновления |

## Предусловия

- Приложение запущено.
- Для смены аккаунта: хотя бы один созданный аккаунт.
- Для обновления: доступ в сеть к серверу обновлений.

## Что входит в домен

| Функция | Страница | Команд |
|---|---|---|
| Настройки | [settings.md](../features/settings.md) | 12 |
| Аккаунты | [accounts.md](../features/accounts.md) | 4 |
| Поток событий | [event-stream.md](../features/event-stream.md) | 2 |
| Обновление лаунчера | [app-update.md](../features/app-update.md) | 3 |
| Окно и выход | эта страница | 4 |

## Активы

| Актив | Где | Кто владеет |
|---|---|---|
| Строка `launcher_settings` | SQLite | Домен |
| Строка `default_instance_settings` | SQLite | Домен |
| Строка `app_settings` | SQLite | Домен |
| Строка `credentials` | SQLite | Домен |
| Строка `universal_cache` | SQLite | Домен |
| Счётчик `seq` | Память | Домен |
| Окно приложения | ОС | Домен |

## Границы

```mermaid
graph LR
    subgraph client["Клиентская зона"]
        ui["Экраны настроек, аккаунтов, обновления"]
    end
    subgraph contract["Контракт"]
        cmd["25 команд<br/>application, auth, events, settings, update"]
        evt["ProgressEventDto<br/>CacheEventDto<br/>WarningEventDto"]
    end
    subgraph server["Серверная зона"]
        uc["Use cases APPLICATION"]
        db[("SQLite")]
        win["Окно"]
    end
    subgraph ext["Внешние системы"]
        upd["Сервер обновлений"]
        os["Шрифты ОС"]
    end

    ui --> cmd
    cmd --> uc
    uc --> db
    uc --> win
    uc --> upd
    uc --> os
    uc --> evt
    evt --> ui
```

## Модель

### Три уровня настроек

| Уровень | Таблица | Что настраивает |
|---|---|---|
| Лаунчер | `launcher_settings` | Число одновременных загрузок |
| Экземпляр по умолчанию | `default_instance_settings` | Java, память, окно, хуки |
| Приложение | `app_settings` | Эффект окна, прозрачность, действие при запуске |

Каждая таблица содержит ровно одну строку: ограничение `id = 1` в схеме.

### Аккаунт

| Поле | Назначение |
|---|---|
| `id` | Идентификатор |
| `username` | Имя игрока |
| `accountType` | Тип аккаунта |
| `isActive` | Признак активного аккаунта |
| `accessToken` | Токен доступа |
| `refreshToken` | Токен обновления |
| `expires` | Время истечения |

Уникальный индекс `credentials_one_active` гарантирует, что активен не более одного аккаунта. Смена аккаунта — транзакция: старый снимается, новый ставится.

### Событие

| Поле | Назначение |
|---|---|
| `seq` | Номер в единой последовательности |
| Остальные поля | Зависят от типа события |

Счётчик `seq` один для всех событий. Он хранится в `Mutex<u32>` и увеличивается при каждой отправке.

### Прогресс

| Поле | Назначение |
|---|---|
| `progressBarId` | Идентификатор полосы |
| `fraction` | Доля выполнения, `null` — работа окончена |
| `status` | Как окончена |
| `stage` | Стадия работы |
| `parentId` | Родительская полоса |
| `mirrorOf` | Полоса, которую эта отражает |
| `bytesDone`, `bytesTotal` | Байты как `f64` |
| `speed` | Байт в секунду |
| `cancel` | Можно ли отменить |

`fraction = null` означает, что работа закончена. Поле `status` говорит, чем именно.

## Потоки

### Смена аккаунта

```mermaid
sequenceDiagram
    participant UI as Интерфейс
    participant Cmd as Команда auth
    participant UC as Use case
    participant DB as SQLite

    UI->>Cmd: change_account(requestId, id)
    Cmd->>UC: ChangeAccountUseCase
    UC->>DB: BEGIN
    UC->>DB: UPDATE credentials SET is_active = 0
    UC->>DB: UPDATE credentials SET is_active = 1 WHERE id = ?
    UC->>DB: COMMIT
    UC-->>UI: AccountDto
```

### Проверка обновления

```mermaid
sequenceDiagram
    participant UI as Интерфейс
    participant Cmd as Команда update
    participant UC as Use case
    participant Net as Сервер обновлений

    UI->>Cmd: check_for_updates
    Cmd->>UC: CheckForUpdatesUseCase
    UC->>Net: GET latest.json
    alt обновление есть
        UC-->>UI: UpdateDto
    else нет
        UC-->>UI: null
    end
```

### Отправка события

```mermaid
sequenceDiagram
    participant Src as Источник
    participant Emit as EventEmitter
    participant Seq as Счётчик seq
    participant UI as Интерфейс

    Src->>Emit: событие
    Emit->>Seq: следующий номер
    Seq-->>Emit: seq
    Emit->>UI: событие с seq
    UI->>UI: отбросить, если seq <= последнего
```

## Правила

| ID | Правило |
|---|---|
| `BR-APPLICATION-01` | Активен не более одного аккаунта |
| `BR-APPLICATION-02` | Смена аккаунта выполняется в транзакции |
| `BR-APPLICATION-03` | `seq` увеличивается монотонно |
| `BR-APPLICATION-04` | Интерфейс отбрасывает событие с `seq` не больше последнего |
| `BR-APPLICATION-05` | `fraction = null` означает завершение |
| `BR-APPLICATION-06` | Обновление не устанавливается при запущенной игре |
| `BR-APPLICATION-07` | Выход блокируется, пока идёт установка |
| `BR-APPLICATION-08` | Очистка кэша ждёт завершения работы |
| `BR-APPLICATION-09` | Настройки экземпляра по умолчанию не меняют существующие экземпляры |
| `BR-APPLICATION-10` | Окно показывается только после подтверждения готовности |

## Данные

| Таблица | Роль |
|---|---|
| `launcher_settings` | Общие настройки |
| `default_instance_settings` | Умолчания экземпляра |
| `app_settings` | Настройки окна |
| `credentials` | Аккаунты |
| `universal_cache` | Кэш с временем жизни |

## Контракты

| Контракт | Страница |
|---|---|
| Команды и события домена | [contracts/APPLICATION.md](../contracts/APPLICATION.md) |
| Все команды | [reference/commands.md](../reference/commands.md) |
| Все события | [reference/events.md](../reference/events.md) |

## Нефункциональные требования

| ID | Требование | Значение |
|---|---|---|
| `NFR-APPLICATION-01` | Чтение настроек | до 50 мс |
| `NFR-APPLICATION-02` | Запись настроек | до 100 мс |
| `NFR-APPLICATION-03` | Задержка события | до 100 мс |
| `NFR-APPLICATION-04` | Буфер событий | 1024 на канал |
| `NFR-APPLICATION-05` | Проверка обновления | до 30 секунд |
| `NFR-APPLICATION-06` | Очистка кэша | до 60 секунд |

## Ошибки

| Код | Когда | Что делать |
|---|---|---|
| `NO_ACTIVE_CREDENTIALS` | Нет активного аккаунта | Создать аккаунт |
| `ACCOUNT_ALREADY_EXISTS` | Имя занято | Выбрать другое имя |
| `INVALID_USERNAME_LENGTH` | Имя короче или длиннее нормы | Исправить имя |
| `INVALID_USERNAME_CHARS` | Недопустимые символы | Исправить имя |
| `TOKEN_EXPIRED` | Токен истёк | Войти заново |
| `NO_PENDING_UPDATE` | Обновления нет | — |
| `GAME_RUNNING` | Игра запущена | Закрыть игру |
| `DUPLICATE_REQUEST` | Повтор команды | — |
| `NOT_INITIALIZED` | События не готовы | Повторить позже |
| `NO_LOADING_BAR` | Полосы нет | — |

Полный список — в [reference/errors.md](../reference/errors.md).

## Наблюдаемость

| Событие | Когда | Полезная нагрузка |
|---|---|---|
| `ProgressEventDto` | Прогресс любой операции | `progressBarId`, `fraction`, `status` |
| `CacheEventDto` / `changed` | Кэш изменился | — |
| `CacheEventDto` / `busyChanged` | Кэш занят или свободен | `busy` |
| `WarningEventDto` | Некритичная проблема | `warning` |

## Совместимость

| Изменение | Влияние |
|---|---|
| Новый тип аккаунта | Ломает плагины, читающие `AccountTypeDto` |
| Новое поле в `SettingsDto` | Безопасно |
| Новый код предупреждения | Ломает плагины, читающие `WarningDto` |
| Новая команда | Безопасно |

## Допущения

1. Пользователь работает под своей учётной записью ОС.
2. Токены хранятся в базе без дополнительного шифрования.
3. Сервер обновлений доступен и подписан доверенным ключом.
4. Часы системы корректны: от них зависит `expires`.

## Трассировка

| Требование | Функция | Контракт |
|---|---|---|
| Изменить настройки | [settings.md](../features/settings.md) | `edit` |
| Создать аккаунт | [accounts.md](../features/accounts.md) | `create_offline_account` |
| Отменить загрузку | [event-stream.md](../features/event-stream.md) | `cancel_progress` |
| Обновить лаунчер | [app-update.md](../features/app-update.md) | `install_update` |

## Смотрите также

- [INSTANCE.md](INSTANCE.md) — настройки экземпляра по умолчанию.
- [../contracts/APPLICATION.md](../contracts/APPLICATION.md) — контракт домена.
- [../reference/events.md](../reference/events.md) — все события.
- [../architecture/tauri-boundary.md](../architecture/tauri-boundary.md) — состояние и идемпотентность.

## История

| Дата | Изменение |
|---|---|
| 2026-11-21 | Первая версия |
