# Смена активного аккаунта

**ID:** `DGM-SEQ-07` · **Версия продукта:** 0.10.5 · **Обновлено:** 2026-11-23 ·
**Владелец:** команда документации · **Статус:** актуально ·
**Нотация:** Mermaid `sequenceDiagram` ·
**Источник:** `packages/aether-core/src/features/auth/app/{services.rs,use_cases/set_active_account.rs}`

## Назначение

Показывает, как меняется активный аккаунт и почему в базе не может оказаться двух активных. Отвечает на вопрос «что произойдёт, если активный аккаунт протух».

## Диаграмма

```mermaid
sequenceDiagram
    autonumber
    participant UI as Интерфейс
    participant Cmd as Команда auth
    participant UC as SetActiveAccountUseCase
    participant Helper as ActiveAccountHelper
    participant Store as CredentialsStorage
    participant DB as SQLite

    UI->>Cmd: change_account(requestId, id)
    Cmd->>UC: execute(id)
    UC->>Helper: set_active(storage, id)
    Helper->>Store: list()
    Store->>DB: SELECT * FROM credentials
    Store-->>Helper: все аккаунты
    loop каждый аккаунт
        alt id совпал
            Helper->>Helper: activate()
        else другой
            Helper->>Helper: deactivate()
        end
    end
    alt id не найден
        Helper-->>UC: CredentialsNotFound
        UC-->>UI: FrontendError
    end
    Helper->>Store: upsert_all(all)
    Store->>DB: UPDATE credentials SET is_active
    Note over DB: частичный уникальный индекс<br/>credentials_one_active
    Helper-->>UC: Account
    UC-->>Cmd: Account
    Cmd-->>UI: AccountDto
```

Рис. 1 — Смена аккаунта: один проход по всем записям, затем одна запись в базу

## Легенда

| Обозначение | Значение |
|---|---|
| `activate()` | Проверяет, что токен ещё годен; иначе ошибка |
| `credentials_one_active` | Уникальный индекс по `is_active = 1`: второй активной строки быть не может |
| `upsert_all` | Все записи пишутся одной операцией: промежуточного состояния «две активных» нет |

## Что не показано

- Автоматическое продвижение аккаунта, когда активного нет: `ensure_active` берёт первый, который удалось активировать, и пропускает протухшие.
- Создание офлайн-аккаунта и выход: отдельные сценарии.
- Обновление токена Microsoft: вне этого сценария.
- Влияние на запуск игры: `launch` берёт активный аккаунт и передаёт токен в аргументах.

## Смотрите также

- [../features/accounts.md](../../features/accounts.md) — сценарии аккаунтов
- [../domains/APPLICATION.md](../../domains/APPLICATION.md) — домен аккаунтов
- [../reference/database-schema.md](../../reference/database-schema.md) — таблица `credentials`
- [../data/erd-core.md](../data/erd-core.md) — место `credentials` в модели данных

## История

| Дата | Изменение |
|---|---|
| 2026-11-23 | Создана |
