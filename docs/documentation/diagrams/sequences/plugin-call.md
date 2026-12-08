# Вызов плагина и разрешение команды

**ID:** `DGM-SEQ-05` · **Версия продукта:** 0.10.5 · **Обновлено:** 2026-11-23 ·
**Владелец:** команда документации · **Статус:** актуально ·
**Нотация:** Mermaid `sequenceDiagram` ·
**Источник:** `packages/aether-core/src/features/plugins/app/pending_command_approvals.rs`, `domain/models/command_approval.rs`

## Назначение

Показывает, что происходит, когда ядро вызывает плагин, а плагин просит запустить внешнюю команду. Отвечает на вопрос «кто и когда спрашивает пользователя» и «что запоминается при ответе „всегда“».

## Диаграмма

```mermaid
sequenceDiagram
    autonumber
    participant UC as Use case ядра
    participant Reg as PluginRegistry
    participant Host as Хост Extism
    participant Plugin as Плагин wasm
    participant Approve as PendingCommandApprovals
    participant UI as Интерфейс
    participant User as Пользователь
    participant Proc as Процесс

    UC->>Reg: get(plugin_id)
    Reg-->>UC: PluginHandle
    UC->>Host: call(export, msgpack)
    Host->>Plugin: вызов экспорта
    Plugin->>Host: run_command(java, options, jar, args)
    Host->>Approve: request(plugin_id, command)
    Approve->>Approve: parse_jar_launch(command)
    alt команда опознана и уже одобрена
        Approve->>Approve: CommandApproval.covers(identity, plugin_sha256)
    else нужен вопрос
        Approve->>UI: PluginEventDto / commandApprovalRequested
        UI->>User: показать запрос
        User-->>UI: allow once / allow always / deny
        UI->>Approve: answer_command_approval(requestId, answer)
    end
    alt разрешено
        Approve-->>Host: CommandGrant
        Host->>Proc: spawn(java, options, -jar, jar, args)
        Proc-->>Host: stdout, stderr, exit code
        Host-->>Plugin: OutputDto
    else отказано
        Approve-->>Host: CommandApprovalRefusal
        Host-->>Plugin: commandNotApproved
    end
    Plugin-->>Host: результат экспорта
    Host-->>UC: результат
```

Рис. 1 — Вызов плагина: команда опознаётся по jar и JVM-опциям, вопрос задаётся один раз на сборку плагина

## Легенда

| Обозначение | Значение |
|---|---|
| `CommandIdentity` | `jar_sha256` + JVM-опции до `-jar`; аргументы в идентичность не входят |
| `plugin_sha256` | Хеш wasm на момент одобрения: другая сборка плагина спрашивает заново |
| `allow always` | Запоминается только для опознанной команды; иначе доступен лишь ответ «один раз» |
| Таймаут | 5 минут; по истечении — отказ |

## Что не показано

- Причины, по которым команда одобряется только на один раз: `@argfile`, повторный `-jar`, опция вне списка, jar вне `/cache`, `Class-Path` в манифесте, слишком большой jar.
- Отказы, запомненные до остановки плагина: повторная такая же команда не спрашивает снова.
- Сетевые host functions и их `allowedHosts` — см. [../domains/PLUGINS.md](../../domains/PLUGINS.md).
- Перезапуск плагина при изменении настроек — см. [../states/plugin-lifecycle.md](../states/plugin-lifecycle.md).

## Смотрите также

- [plugin-install.md](plugin-install.md) — как плагин попадает в реестр
- [../domains/PLUGINS.md](../../domains/PLUGINS.md) — песочница, host functions, capabilities
- [../reference/limits.md](../../reference/limits.md) — `COMMAND_APPROVAL_TIMEOUT`, `MAX_APPROVED_JAR_BYTES`
- [../reference/errors.md](../../reference/errors.md) — `commandNotApproved`

## История

| Дата | Изменение |
|---|---|
| 2026-11-23 | Создана |
