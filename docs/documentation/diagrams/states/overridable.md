# Состояния переопределения

**ID:** `DGM-ST-02` · **Версия продукта:** 0.10.5 · **Обновлено:** 2026-11-23 ·
**Владелец:** команда документации · **Статус:** актуально ·
**Нотация:** Mermaid `stateDiagram-v2` ·
**Источник:** `packages/aether-core/src/shared/overridable/domain.rs`

## Назначение

Показывает, как экземпляр наследует настройки от `default_instance_settings` и когда начинает жить своей. Отвечает на вопрос «почему изменение глобальной настройки не повлияло на экземпляр».

## Диаграмма

```mermaid
stateDiagram-v2
    state "Наследует (is_active = false)" as Inherit
    state "Переопределяет (is_active = true)" as Override

    [*] --> Inherit : create
    Inherit --> Override : пользователь изменил поле
    Override --> Inherit : пользователь вернул наследование
    Override --> Override : пользователь изменил значение
    Inherit --> Inherit : изменилась глобальная настройка

    note right of Inherit
        resolve() возвращает значение
        из default_instance_settings
    end note

    note right of Override
        resolve() возвращает data
        из строки instances
    end note
```

Рис. 1 — Два состояния на каждое поле: наследование и переопределение; значение хранится всегда, но читается по флагу

## Легенда

| Обозначение | Значение |
|---|---|
| `is_active = false` | Поле берётся из `default_instance_settings` |
| `is_active = true` | Поле берётся из `instances` |
| `data` | Значение хранится в обоих состояниях: переключение не теряет введённое |

## Поля с переопределением

| Поле `instances` | Флаг | Источник по умолчанию |
|---|---|---|
| `java_path` | `override_java_path` | `default_instance_settings.java_path` |
| `launch_args_json` | `override_launch_args` | `default_instance_settings.launch_args_json` |
| `env_vars_json` | `override_env_vars` | `default_instance_settings.env_vars_json` |
| `memory_maximum` | `override_memory` | `default_instance_settings.max_memory` |
| `force_fullscreen`, `window_width`, `window_height` | `override_window_settings` | те же поля `default_instance_settings` |
| `hook_pre_launch`, `hook_wrapper`, `hook_post_exit` | `override_hooks` | те же поля `default_instance_settings` |

## Что не показано

- Разрешение значений при запуске: `resolve` вызывается один раз и даёт `LaunchSettings`.
- Наследование `icon_path`: иконка не переопределяется, она всегда у экземпляра.
- Изменение глобальной настройки при активном переопределении: экземпляр не меняется.

## Смотрите также

- [../domains/INSTANCE.md](../../domains/INSTANCE.md) — модель экземпляра
- [../features/settings.md](../../features/settings.md) — настройки по умолчанию
- [../sequences/instance-launch.md](../sequences/instance-launch.md) — где вызывается `resolve`
- [../reference/database-schema.md](../../reference/database-schema.md) — обе таблицы

## История

| Дата | Изменение |
|---|---|
| 2026-11-23 | Создана |
