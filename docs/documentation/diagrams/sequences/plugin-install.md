# Импорт и включение плагина

**ID:** `DGM-SEQ-04` · **Версия продукта:** 0.10.5 · **Обновлено:** 2026-11-23 ·
**Владелец:** команда документации · **Статус:** актуально ·
**Нотация:** Mermaid `sequenceDiagram` ·
**Источник:** `packages/aether-core/src/features/plugins/app/{import_plugins,enable_plugin,sync_plugins}.rs`

## Назначение

Показывает путь архива плагина: распаковка, проверка манифеста, запись в реестр, загрузка в Extism. Отвечает на вопрос «почему плагин не загрузился» и «что теряется при импорте поверх установленного».

## Диаграмма

```mermaid
sequenceDiagram
    autonumber
    participant UI as Интерфейс
    participant Cmd as Команда plugin
    participant Import as ImportPluginsUseCase
    participant Extract as PluginExtractor
    participant Store as PluginStorage
    participant Verify as PluginVerificationStorage
    participant Source as PluginSourceStorage
    participant Sync as PluginSyncService
    participant Reg as PluginRegistry
    participant Extism as Хост Extism
    participant DB as SQLite

    UI->>Cmd: import(requestId, paths)
    Cmd->>Import: execute(paths)
    loop каждый архив
        Import->>Extract: extract(path)
        Extract->>Extract: распаковать во временный каталог
        Extract->>Extract: прочитать plugin.json
        Extract->>Extract: проверить api.version и hostFunctions
        Extract-->>Import: ExtractedPlugin
        Import->>Verify: get(plugin_id)
        Import->>Source: get(plugin_id)
        Import->>Store: заменить каталог целиком
        Import->>Verify: сбросить запись sha256
        Import->>Source: сбросить источник провайдера
    end
    Import->>Sync: execute()
    Sync->>Store: перечислить каталоги плагинов
    Sync->>DB: SELECT enabled_plugins
    loop включённый плагин
        Sync->>Reg: load(plugin_id)
        Reg->>Extism: Plugin::new(wasm, host functions)
        alt API совместим и wasm валиден
            Extism-->>Reg: PluginHandle
            Reg->>Reg: PluginState::Loaded
        else несовместим
            Reg->>Reg: PluginState::Incompatible(reason)
        else ошибка загрузки
            Reg->>Reg: PluginState::Failed(reason)
        end
    end
    Sync-->>Import: ok
    Import-->>Cmd: ok
    Cmd-->>UI: null
    Cmd->>UI: PluginEventDto / stateChanged
```

Рис. 1 — Импорт: архив заменяет каталог целиком, синхронизация загружает включённые плагины

## Легенда

| Обозначение | Значение |
|---|---|
| `loop` | Повтор для каждого архива и каждого включённого плагина |
| `alt` | Три исхода загрузки: `Loaded`, `Incompatible`, `Failed` |
| Сброс `sha256` и источника | Импорт локального архива — не релиз провайдера: старые записи к новым байтам не относятся |

## Что не показано

- Установка из провайдера (`install_plugin_from_provider`): там ещё проверяется `archiveSha256` из релиза.
- Выдача доступа к папкам и хостам: она перезапускает плагин — см. [plugin-call.md](plugin-call.md).
- Настройки плагина: при импорте поверх установленного они сохраняются.
- Пропущенные каталоги (`list_skipped_dirs`): каталог без манифеста не плагин.

## Смотрите также

- [plugin-call.md](plugin-call.md) — что происходит при вызове загруженного плагина
- [../states/plugin-lifecycle.md](../states/plugin-lifecycle.md) — все состояния
- [../features/plugin-lifecycle.md](../../features/plugin-lifecycle.md) — сценарии и критерии приёмки
- [../reference/plugin-abi.md](../../reference/plugin-abi.md) — ABI 0.5.0

## История

| Дата | Изменение |
|---|---|
| 2026-11-23 | Создана |
