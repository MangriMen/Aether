# Состояния плагина

**ID:** `DGM-ST-03` · **Версия продукта:** 0.10.5 · **Обновлено:** 2026-11-23 ·
**Владелец:** команда документации · **Статус:** актуально ·
**Нотация:** Mermaid `stateDiagram-v2` ·
**Источник:** `packages/aether-core/src/features/plugins/domain/models/plugin.rs`

## Назначение

Показывает семь состояний `PluginState` и переходы между ними. Отвечает на вопрос «почему плагин не загрузился» и «что можно сделать из состояния `Failed`».

## Диаграмма

```mermaid
stateDiagram-v2
    [*] --> NotLoaded : каталог найден, плагин выключен
    NotLoaded --> Loading : enable / sync
    Loading --> Loaded : wasm загружен
    Loading --> Incompatible : версия API или host function
    Loading --> Failed : ошибка загрузки
    Loaded --> Unloading : disable / reload / edit_settings
    Unloading --> NotLoaded : выгружен
    Loaded --> Removing : remove
    Removing --> [*] : каталог удалён
    Removing --> Loaded : удаление не удалось
    Incompatible --> Loading : force_enable
    Incompatible --> NotLoaded : disable
    Failed --> Loading : reload
    Failed --> NotLoaded : disable
    Failed --> Removing : remove
    Incompatible --> Removing : remove
```

Рис. 1 — Семь состояний: `Loaded` — единственное, из которого плагин можно вызвать

## Легенда

| Обозначение | Значение |
|---|---|
| `NotLoaded` | Каталог есть, wasm не загружен |
| `Loading` | Идёт загрузка; вызовы не принимаются |
| `Loaded(PluginHandle)` | Плагин готов к вызову |
| `Unloading` | Идёт выгрузка |
| `Removing` | Файлы удаляются; ничего не загружает и не выгружает плагин |
| `Incompatible(reason)` | Плагин просит то, чего хост не даёт |
| `Failed(reason)` | Загрузка не удалась |

## Правила

| Правило | Требование |
|---|---|
| `DGM-ST-RULE-05` | `force_enable` обходит только проверку версии API, но не отсутствие host function |
| `DGM-ST-RULE-06` | Перезапуск отклоняется, пока идёт вызов в плагин |
| `DGM-ST-RULE-07` | `Removing` покидается либо забытьём, либо возвратом в прежнее состояние при ошибке удаления |
| `DGM-ST-RULE-08` | Причина (`reason`) есть только у `Incompatible` и `Failed` |

## Что не показано

- Причины отказа: `IncompatibleApiVersion`, `InvalidManifest`, `LoadFailed`.
- Перезапуск как отдельный переход: `Loaded → Unloading → Loading → Loaded` при `reload` и `edit_settings`.
- Влияние на экземпляры: выключенный плагин-провайдер контента делает свои экземпляры нерабочими.
- Синхронизация при старте: `sync` переводит включённые плагины в `Loading`.

## Смотрите также

- [../features/plugin-lifecycle.md](../../features/plugin-lifecycle.md) — сценарии
- [../sequences/plugin-install.md](../sequences/plugin-install.md) — как плагин попадает в `Loaded`
- [../sequences/plugin-call.md](../sequences/plugin-call.md) — что доступно в `Loaded`
- [../domains/PLUGINS.md](../../domains/PLUGINS.md) — песочница и capabilities

## История

| Дата | Изменение |
|---|---|
| 2026-11-23 | Создана |
