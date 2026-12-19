# Граница Tauri

**Версия продукта:** 0.10.5
**Обновлено:** 2026-11-21
**Владелец:** команда платформы
**Статус:** актуально

## Назначение

Описывает, как ядро Aether соединяется с интерфейсом: одиннадцать плагинов Tauri, регистрацию команд, состояние приложения, capabilities и порядок запуска. Страница нужна, чтобы добавить команду или событие, не нарушив границу.

## Роли и права

| Роль | Что делает |
|---|---|
| Разработчик границы | Добавляет команды, DTO и события |
| Разработчик интерфейса | Вызывает команды через сгенерированные bindings |
| Ревьюер | Проверяет, что команда следует правилам границы |

## Предусловия

- Прочитана страница [workspace.md](workspace.md).
- Известно, к какому домену относится команда.
- Установлен Tauri CLI 2.

## Одиннадцать плагинов

Приложение регистрирует одиннадцать плагинов Tauri. Каждый плагин — отдельный срез в `apps/desktop/src/features/`.

| Плагин | Команд | Назначение |
|---|---|---|
| `application` | 4 | Окно, выход, проводник |
| `auth` | 4 | Аккаунты |
| `events` | 2 | Прогресс и его отмена |
| `game-log` | 2 | Логи игры |
| `instance` | 29 | Экземпляры и контент |
| `java` | 7 | Java runtime |
| `minecraft` | 2 | Манифесты версий |
| `plugin` | 29 | Плагины лаунчера |
| `process` | 2 | Процессы игры |
| `settings` | 12 | Настройки |
| `update` | 3 | Обновление лаунчера |

Всего 96 команд. Полный список — в [reference/commands.md](../reference/commands.md).

### Контракт плагина

Каждый плагин обязан предоставить две функции:

```rust
#[must_use]
pub fn init() -> tauri::plugin::TauriPlugin<tauri::Wry> {
    tauri::plugin::Builder::new(INSTANCE_PLUGIN_NAME)
        .invoke_handler(instance_commands!(tauri::generate_handler!))
        .build()
}

#[must_use]
pub fn get_specta_commands() -> tauri_specta::Commands<tauri::Wry> {
    instance_commands!(tauri_specta::collect_commands!)
}
```

Макрос `instance_commands!` объявляет список команд один раз. Обе функции читают один и тот же список, поэтому команда не может попасть в обработчик и не попасть в bindings.

### Правила команды

| Правило | Требование |
|---|---|
| Видимость | Приватная `async fn` |
| Атрибуты | `#[tauri::command]` и `#[specta::specta]` |
| Имя | `verb` или `verb_object`, в `snake_case` |
| Возврат | `FrontendResult<T>` |
| Ошибка | `.map_err(aether_core::Error::from)?` |
| Изменение состояния | Принимает `request_id: RequestId` и вызывает `idempotency.lock_cmd(request_id)?` |
| Синхронность | Запрещена |

Пример команды, изменяющей состояние:

```rust
#[tauri::command]
#[specta::specta]
async fn edit(
    edit_settings: EditSettingsDto,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<SettingsDto> {
    let _guard = idempotency.lock_cmd(request_id)?;
    let edit_settings: EditSettings = edit_settings.try_into().map_err(aether_core::Error::from)?;

    let container = container.0.clone();
    Ok(container
        .edit_settings_use_case()
        .execute(edit_settings)
        .await
        .map_err(aether_core::Error::from)?
        .into())
}
```

Команда только читает состояние — `request_id` не нужен:

```rust
#[tauri::command]
#[specta::specta]
async fn list_accounts(container: State<'_, ContainerState>) -> FrontendResult<Vec<AccountDto>> {
    let container = container.0.clone();
    Ok(container
        .get_accounts_use_case()
        .execute()
        .await
        .map_err(aether_core::Error::from)?
        .into_iter()
        .map(Into::into)
        .collect())
}
```

## Состояние приложения

Приложение регистрирует девять значений состояния. Все они доступны командам через `State<'_, T>`.

| Состояние | Тип | Назначение |
|---|---|---|
| `ContainerState` | `Arc<AetherContainer>` | Контейнер зависимостей |
| `AppSettingsStorageState` | `Arc<SqliteAppSettingsStorage>` | Хранилище настроек приложения |
| `WindowManagerState` | `Arc<TauriWindowManager<R>>` | Управление окном |
| `UpdateServiceState` | `Arc<TauriUpdateService<R>>` | Сервис обновления |
| `EventEmitterState` | `Arc<TauriEventEmitter<R>>` | Отправка событий |
| `LocationInfoState` | `Arc<LocationInfo>` | Пути приложения |
| `IdempotencyManager` | `IdempotencyManager` | Отсечение повторов |
| `PreventExitState` | `PreventExitState` | Запрет выхода |
| `SqlitePool` | `SqlitePool` | Пул соединений |

Контейнер неизменяем после сборки. Use cases кэшируются в `OnceLock` при первом обращении, поэтому команда получает один и тот же экземпляр при повторных вызовах.

## Идемпотентность

`RequestId` — брендированный тип, который создаёт только интерфейс. `IdempotencyManager` хранит `Mutex<HashSet<RequestId>>` и выдаёт RAII-страж `ActiveRequest`.

```mermaid
sequenceDiagram
    participant UI as Интерфейс
    participant Cmd as Команда
    participant Idem as IdempotencyManager
    participant UC as Use case

    UI->>Cmd: invoke(requestId)
    Cmd->>Idem: lock_cmd(requestId)
    alt requestId уже активен
        Idem-->>Cmd: DuplicateRequest
        Cmd-->>UI: APPLICATION / DUPLICATE_REQUEST
    else requestId новый
        Idem-->>Cmd: ActiveRequest
        Cmd->>UC: execute(...)
        UC-->>Cmd: результат
        Cmd-->>UI: результат
        Note over Idem: страж освобождает requestId
    end
```

Повтор с тем же `requestId` возвращает `APPLICATION` / `DUPLICATE_REQUEST`. Это ожидаемая ошибка: она пишется в лог на уровне `debug`, а не `warn`.

## События

Событие объявляется как структура с полем `seq` и наследует `Type` и `Event`.

```rust
#[derive(Debug, Serialize, Deserialize, Clone, Type, Event)]
#[serde(rename_all = "camelCase")]
pub struct InstanceEventDto {
    pub seq: u32,
    pub event: InstanceEventTypeDto,
    pub instance_id: String,
}
```

Правила:

1. Имя типа — `<Name>EventDto`.
2. Поле `seq: u32` обязательно и стоит первым.
3. Событие с несколькими видами использует `#[serde(flatten)] kind: <Name>EventKindDto`.
4. Имя события в Tauri — `plugin:<plugin>:<kebab-case-типа>`, например `plugin:instance:instance-event-dto`.
5. Интерфейс слушает только через `useEventListener`, который отбрасывает уже увиденные `seq`.

Счётчик `seq` один для всех событий. Он хранится в `Mutex<u32>` и увеличивается при каждой отправке. Два канала `broadcast::channel(1024)` разделяют события по источнику.

### Зачем нужен `seq`

Webview может доставить событие повторно спустя долгое время. Без номера интерфейс применил бы устаревшее состояние. `useEventListener` сравнивает `seq` с последним увиденным и отбрасывает всё, что не больше.

## Capabilities

Доступ к командам ограничен тремя файлами в `apps/desktop/capabilities/`.

| Файл | Что разрешает |
|---|---|
| `base.json` | Базовые API Tauri: версия, события, управление окном |
| `app-plugins.json` | `default` для всех одиннадцати плагинов приложения |
| `tauri-plugins.json` | `opener` для `https`, `http`, `mailto`; `dialog:allow-open`; `log:default` |

Все три привязаны к окну `main`. Окно создаётся программно в `build_main_window`, поэтому в `tauri.conf.json` нет секции `app.windows`.

### Content Security Policy

```
default-src 'self' ipc: http://ipc.localhost;
connect-src 'self' ipc: http://ipc.localhost;
style-src 'self' 'unsafe-inline';
img-src 'self' aether-asset: http://aether-asset.localhost https://*;
media-src 'self' https://*;
frame-src 'none';
object-src 'none';
base-uri 'self'
```

Политика запрещает встраивание фреймов и объектов, разрешает изображения с любого `https`-хоста и стили только из своего источника плюс встроенные.

## Порядок запуска

```mermaid
sequenceDiagram
    participant Main as main
    participant Setup as setup
    participant Plugins as Плагины
    participant DB as SQLite
    participant Win as Окно

    Main->>Setup: panic hook
    Main->>Setup: span capture
    Setup->>Setup: build_app
    Setup->>Setup: single instance
    Setup->>Setup: protocol
    Setup->>Plugins: системные и прикладные плагины
    Setup->>DB: пул + миграции
    Setup->>Setup: register_state
    Setup->>Setup: build_container
    Setup->>Setup: adopt running games
    Setup->>Win: build_main_window (visible=false)
    Setup->>Setup: listeners
    Setup->>Setup: watchdog
    Win-->>Main: окно показано после подтверждения watchdog
```

Окно создаётся невидимым. Watchdog подтверждает, что интерфейс готов, и только тогда окно показывается. Это убирает белый экран при старте.

## Ожидаемый результат

После чтения страницы вы знаете, как добавить команду, событие или состояние, какие правила обязательны и как устроен запуск приложения.

## Проверка

```powershell
cargo run -p aether --bin generate-bindings
```

Ожидаемый результат: файлы в `apps/frontend/src/platform/bindings/` обновлены, ошибок нет.

```powershell
Select-String -Path "apps\desktop\src\shared\commands.rs" -Pattern 'commands!' |
  Measure-Object | Select-Object -ExpandProperty Count
```

Ожидаемый результат: 11 — по числу плагинов.

## Ошибки и ограничения

| Симптом | Причина | Что делать |
|---|---|---|
| Команда не видна интерфейсу | Не добавлена в макрос `<x>_commands!` | Добавьте в список макроса |
| `DUPLICATE_REQUEST` при обычном клике | Интерфейс переиспользует `requestId` | Создавайте новый `RequestId` на действие |
| Событие не доходит | `seq` не увеличивается | Проверьте отправку через `with_seq` |
| Ошибка `not allowed` в консоли | Нет разрешения в capabilities | Добавьте в `app-plugins.json` |
| Bindings не обновились | Запуск в release | Генерация работает только в debug или через `generate-bindings` |

Ограничение: команда `is_wide_allowed_host` объявлена синхронной, что нарушает правило «синхронные команды запрещены». Подробности — в [discrepancies.md](../discrepancies.md).

## Откат

Удалите команду из макроса, из файла команд и из DTO. Перегенерируйте bindings. Изменения схемы БД не требуются.

## Смотрите также

- [../diagrams/c4/container.md](../diagrams/c4/container.md) — контейнеры.
- [../diagrams/sequences/app-startup.md](../diagrams/sequences/app-startup.md) — порядок старта.
- [contract-chain.md](contract-chain.md) — путь типа через границу.
- [../contracts/INSTANCE.md](../contracts/INSTANCE.md) — контракт крупнейшего домена.
- [../reference/commands.md](../reference/commands.md) — все 96 команд.
- [../reference/events.md](../reference/events.md) — все события.
- [docs/ARCHITECTURE.md](../../ARCHITECTURE.md) — раздел о границе Tauri.

## История

| Дата | Изменение |
|---|---|
| 2026-11-21 | Первая версия |
