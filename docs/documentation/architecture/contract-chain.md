# Цепочка контракта

**Версия продукта:** 0.10.5
**Обновлено:** 2026-11-21
**Владелец:** команда платформы
**Статус:** актуально

## Назначение

Прослеживает путь одного значения от строки в SQLite до типа в TypeScript и обратно. Страница нужна, чтобы понять, где именно меняется форма данных и какие правила действуют на каждом шаге.

## Роли и права

| Роль | Что делает |
|---|---|
| Разработчик ядра | Меняет доменный тип и адаптер |
| Разработчик границы | Меняет DTO и команду |
| Разработчик интерфейса | Читает сгенерированный тип |
| Ревьюер | Проверяет, что форма не теряется по пути |

## Предусловия

- Прочитаны страницы [workspace.md](workspace.md) и [tauri-boundary.md](tauri-boundary.md).
- Установлен `cargo` и Bun.

## Пять шагов

```mermaid
flowchart LR
    db["SQLite<br/>TEXT, INTEGER"]
    sql["Sql&lt;Name&gt;<br/>infra/sqlite"]
    dom["Доменный тип<br/>domain"]
    dto["&lt;Name&gt;Dto<br/>infra/tauri/dtos"]
    ts["TypeScript<br/>bindings/*.ts"]

    db -->|"query_as!"| sql
    sql -->|"TryFrom"| dom
    dom -->|"From"| dto
    dto -->|"Specta"| ts
```

Обратное направление повторяет шаги в другую сторону: TypeScript → DTO → доменный тип → SQL.

### Шаг 1. SQLite

Значения хранятся в простых типах: `TEXT`, `INTEGER`, `BOOLEAN`, `DATETIME`. Составные значения сериализуются в JSON и лежат в `TEXT`.

Пример: `instances.launch_args_json` содержит JSON-массив строк.

### Шаг 2. Строка SQLite

Адаптер объявляет тип `Sql<Name>`, который повторяет форму строки. Он не наследует `Serialize` и не выходит за пределы `infra/sqlite/`.

```rust
#[derive(sqlx::FromRow)]
pub struct SqlInstance {
    pub id: String,
    pub name: String,
    pub install_stage: String,
    pub game_version: String,
    // ...
}
```

### Шаг 3. Доменный тип

Доменный тип валидирует данные и не допускает недопустимых состояний. Поля приватны, создание — через `parse` или `TryFrom`.

```rust
pub struct InstanceId(String);

impl InstanceId {
    pub fn parse(raw: &str) -> Result<Self, Invalid<InstanceId>> {
        // проверка формы
    }
}
```

Правила доменного типа:

1. Поля приватны.
2. Конструктор возвращает `Result`.
3. Нет `Deref<Target = str>`: случайное использование как строки запрещено.
4. Для сериализации в файл — `#[serde(try_from = "String", into = "String")]`.

### Шаг 4. DTO

DTO описывает форму на границе. Он не содержит логики и не ссылается на доменные типы в полях.

```rust
#[derive(Debug, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct InstanceDto {
    pub id: String,
    pub name: String,
    pub install_stage: InstanceInstallStageDto,
    pub game_version: String,
    // ...
}
```

Правила DTO:

| Правило | Значение |
|---|---|
| Имя | `<Name>Dto` |
| Расположение | `infra/tauri/dtos/` |
| Структуры | `#[serde(rename_all = "camelCase")]` |
| Перечисления | `#[serde(rename_all = "snake_case")]` |
| Коды ошибок | `SCREAMING_SNAKE_CASE` |
| Преобразование | `From` / `TryFrom` в том же файле |
| `u64` | Запрещён: Specta не экспортирует его |

### Шаг 5. TypeScript

Specta читает DTO и создаёт файл `apps/frontend/src/platform/bindings/<plugin>.ts`.

```typescript
export type InstanceDto = {
	id: string,
	name: string,
	installStage: InstanceInstallStageDto,
	gameVersion: string,
	// ...
};
```

Файл генерируется, править его вручную нельзя. Первая строка каждого файла — предупреждение.

## Почему `u64` запрещён

Specta не умеет экспортировать `u64`: TypeScript не имеет 64-битного целого. Поэтому счётчики байтов передаются как `f64`.

```rust
/// A number, not `u64`: specta refuses to export `u64`, and a download never nears 2^53 bytes.
pub bytes_done: Option<f64>,
```

Ограничение: точность теряется выше 2^53. Для размеров файлов это недостижимо.

## Соглашение об именах

| Слой | Стиль | Пример |
|---|---|---|
| SQLite | `snake_case` | `install_stage` |
| Rust, поле | `snake_case` | `install_stage` |
| Rust, тип | `PascalCase` | `InstanceDto` |
| JSON, поле | `camelCase` | `installStage` |
| JSON, значение перечисления | `snake_case` | `installing` |
| JSON, код ошибки | `SCREAMING_SNAKE_CASE` | `INSTANCE_STILL_INSTALLING` |
| TypeScript, тип | `PascalCase` | `InstanceDto` |

## Ошибки на границе

Ошибка проходит те же шаги, но в обратном порядке.

```mermaid
flowchart LR
    err["thiserror<br/>домен"]
    kind["ErrorKind<br/>ядро"]
    fe["FrontendError<br/>граница"]
    dto["&lt;Domain&gt;ErrorDto<br/>code + payload"]
    ui["Перевод<br/>интерфейс"]

    err -->|"From"| kind
    kind -->|"From"| fe
    fe --> dto
    dto --> ui
```

Правила:

1. Домен объявляет ошибку через `thiserror`, причина — через `#[source]`.
2. Суффикс `Error` в имени варианта не пишется.
3. `FrontendError` — перечисление с тегом `type` и содержимым `payload`.
4. DTO ошибки домена использует тег `code` и `SCREAMING_SNAKE_CASE`.
5. Текст ошибки не доходит до интерфейса, кроме `CauseDto::Unknown { details }`.

### Причина ошибки

`CauseDto` описывает категорию причины, которую интерфейс переводит сам.

| Вариант | Поля | Когда |
|---|---|---|
| `io` | `kind` | Ошибка файловой системы |
| `network` | `kind`, `url` | Сеть недоступна |
| `http_status` | `status`, `url` | Ответ не 2xx |
| `parse` | `line`, `column` | Ошибка разбора |
| `database` | — | Ошибка SQLite |
| `unknown` | `details` | Единственное место с сырым текстом |

URL в причине очищается от учётных данных, query и fragment.

## Проверка цепочки

Цепочка считается согласованной, если выполняются четыре условия.

1. Каждое поле DTO имеет источник в доменном типе.
2. Каждое поле доменного типа имеет колонку или вычисляется.
3. Сгенерированный TypeScript содержит все поля DTO.
4. Ни одно поле не имеет тип `u64` в Rust.

## Ожидаемый результат

После чтения страницы вы знаете, как значение проходит от базы до интерфейса, где меняется его форма и какие правила действуют на каждом шаге.

## Проверка

```powershell
cargo run -p aether --bin generate-bindings
git diff --stat apps/frontend/src/platform/bindings
```

Ожидаемый результат: если DTO не менялись, `git diff` пуст. Если менялись — в diff только ожидаемые строки.

```powershell
Select-String -Path "apps\desktop\src\features\*\infra\tauri\dtos\*.rs" -Pattern 'u64'
```

Ожидаемый результат: совпадений нет.

## Ошибки и ограничения

| Симптом | Причина | Что делать |
|---|---|---|
| TypeScript не видит поле | Поле не в DTO | Добавьте поле в DTO и перегенерируйте |
| Поле приходит как `null` | `Option<T>` без значения | Проверьте преобразование |
| `specta` падает на экспорте | В DTO есть `u64` | Замените на `f64` или `String` |
| Значение перечисления не совпадает | Разный `rename_all` | Приведите к `snake_case` |
| Ошибка без перевода | Новый код без строки в i18n | Добавьте перевод |

Исключение: `CommandRefusalDto` — простое перечисление без данных, поэтому оно передаётся как строка, а не как объект с тегом `code`. Это соответствует правилу ABI: простое перечисление — его значение как строка. Подробности — в [reference/plugin-abi.md](../reference/plugin-abi.md).

## Откат

Изменения в цепочке откатываются через `git checkout` затронутых файлов и повторную генерацию bindings. Схема БД не меняется, если не добавлялась миграция.

## Смотрите также

- [data-model.md](data-model.md) — источник данных.
- [tauri-boundary.md](tauri-boundary.md) — где объявляются команды.
- [../reference/errors.md](../reference/errors.md) — все коды ошибок.
- [../contracts/INSTANCE.md](../contracts/INSTANCE.md) — пример полной цепочки.

## История

| Дата | Изменение |
|---|---|
| 2026-11-21 | Первая версия |
