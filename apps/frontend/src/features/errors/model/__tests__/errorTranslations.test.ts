import * as i18n from '@solid-primitives/i18n';
import { describe, expect, it } from 'vitest';

import bindings from '@/platform/bindings/errors.ts?raw';
import eventBindings from '@/platform/bindings/events.ts?raw';
import pluginBindings from '@/platform/bindings/plugin.ts?raw';
import { enDictionary, ruDictionary } from '@/shared/i18n';

import type { LauncherError } from '../launcherError';

import {
  getErrorDetails,
  getReasonDetails,
  isToldByDetails,
} from '../launcherError';
import { getTranslatedError, getTranslatedWarning } from '../translateError';

/**
 * Error codes are only types in the generated bindings, so a new Rust error
 * variant is invisible at runtime. These tests read the bindings as text and
 * fail with a readable list of missing keys instead of a wall of TS errors
 * from the production build.
 */

type Dictionary = {
  errors: Record<string, Record<string, string>>;
  plugin: { stateReason?: Record<string, string> };
};

/** `{ type: "instance"; payload: InstanceErrorDto }` → `{ instance: 'InstanceErrorDto' }` */
const getErrorGroups = (): Record<string, string> => {
  const start = bindings.indexOf('export type FrontendError =');
  const tail = bindings.slice(start);
  const union = tail.slice(0, tail.search(/;\r?\n\r?\n/));
  const groups: Record<string, string> = {};

  for (const m of union.matchAll(/\{ type: "(\w+)"; payload: (\w+) \}/g)) {
    groups[m[1]!] = m[2]!;
  }

  return groups;
};

const getCodes = (dtoName: string, source = bindings): string[] => {
  const start = source.indexOf(`export type ${dtoName} =`);
  const rest = source.slice(start + 1);
  const end = rest.search(/\nexport type /);
  const body = rest.slice(0, end === -1 ? undefined : end);

  return [...body.matchAll(/\{ code: "(\w+)"/g)].map((m) => m[1]!);
};

const tEn = i18n.translator(
  () => i18n.flatten(enDictionary),
  i18n.resolveTemplate,
);
const tRu = i18n.translator(
  () => i18n.flatten(ruDictionary),
  i18n.resolveTemplate,
);

const io = (cause: unknown) =>
  ({
    type: 'application',
    payload: { code: 'IO', payload: { cause } },
  }) as unknown as LauncherError;

const dictionaries: [string, Dictionary][] = [
  ['en', enDictionary as unknown as Dictionary],
  ['ru', ruDictionary as unknown as Dictionary],
];

describe('error translations', () => {
  const groups = getErrorGroups();

  it('finds the error groups in the bindings', () => {
    expect(Object.keys(groups).length).toBeGreaterThan(5);
  });

  it.each(dictionaries)(
    'every backend error code is translated in %s',
    (_lang, dictionary) => {
      const missing: string[] = [];

      for (const [group, dtoName] of Object.entries(groups)) {
        for (const code of getCodes(dtoName)) {
          if (!dictionary.errors[group]?.[code]) {
            missing.push(`errors.${group}.${code}`);
          }
        }
      }

      expect(missing).toEqual([]);
    },
  );

  it.each([
    [
      { type: 'io', kind: 'not_found' },
      'File system error: file or folder not found',
    ],
    [
      { type: 'io', kind: 'read_only_filesystem' },
      'File system error: the disk is read-only',
    ],
    [
      { type: 'network', kind: 'timeout', url: null },
      'File system error: the server did not respond in time',
    ],
    [
      { type: 'http_status', status: 503, url: 'https://x' },
      'File system error: the server answered 503',
    ],
    [
      { type: 'parse', line: 3, column: 7 },
      'File system error: the data has an invalid format (line 3, column 7)',
    ],
    [
      { type: 'parse', line: null, column: null },
      'File system error: the data has an invalid format',
    ],
    [{ type: 'database' }, 'File system error: launcher database error'],
  ])(
    'should_append_the_translated_cause_when_the_cause_is_%o',
    (cause, expected) => {
      expect(getTranslatedError(io(cause), tEn)).toBe(expected);
    },
  );

  it('should_list_the_failed_files_and_the_cause_when_a_toggle_failed_partly', () => {
    const error = {
      type: 'instance',
      payload: {
        code: 'CONTENT_STATE_CHANGE_FAILED',
        payload: {
          paths: ['mods/a.jar', 'mods/b.jar'],
          cause: { type: 'io', kind: 'resource_busy' },
        },
      },
    } as LauncherError;

    expect(getTranslatedError(error, tEn)).toBe(
      'Could not change mods/a.jar, mods/b.jar: the file is in use by another program',
    );
  });

  it('should_count_the_files_past_the_fifth_when_many_failed', () => {
    const paths = Array.from({ length: 8 }, (_, i) => `mods/${i}.jar`);
    const error = {
      type: 'instance',
      payload: {
        code: 'CONTENT_STATE_CHANGE_FAILED',
        payload: { paths, cause: { type: 'io', kind: 'resource_busy' } },
      },
    } as LauncherError;

    expect(getTranslatedError(error, tEn)).toBe(
      'Could not change mods/0.jar, mods/1.jar, mods/2.jar, mods/3.jar, mods/4.jar and 3 more: the file is in use by another program',
    );
    expect(getTranslatedError(error, tRu)).toBe(
      'Не удалось изменить mods/0.jar, mods/1.jar, mods/2.jar, mods/3.jar, mods/4.jar и ещё 3: файл занят другой программой',
    );
  });

  it('should_translate_the_cause_into_russian', () => {
    const text = getTranslatedError(io({ type: 'io', kind: 'not_found' }), tRu);

    expect(text).toBe('Ошибка файловой системы: файл или папка не найдены');
  });

  it.each([
    ['en', tEn, '15 seconds'],
    ['ru', tRu, '15 секунд'],
  ])(
    'should_name_the_path_and_the_duration_in_%s_when_the_java_probe_timed_out',
    (_lang, t, duration) => {
      const error = {
        type: 'java',
        payload: {
          code: 'PROPERTIES_TIMEOUT',
          payload: { path: '/jre/bin/java', seconds: 15 },
        },
      } as unknown as LauncherError;

      const text = getTranslatedError(error, t);

      expect(text).toContain('/jre/bin/java');
      expect(text).toContain(duration);
      expect(text).not.toContain('{{');
    },
  );

  it('should_leave_the_main_text_alone_when_the_cause_is_unknown', () => {
    const text = getTranslatedError(
      io({ type: 'unknown', details: 'secret raw text' }),
      tEn,
    );

    expect(text).toBe('File system error');
  });

  it('should_translate_an_internal_error_without_its_raw_text', () => {
    const error = {
      type: 'application',
      payload: {
        code: 'INTERNAL',
        payload: { cause: { type: 'unknown', details: 'boom' } },
      },
    } as unknown as LauncherError;

    expect(getTranslatedError(error, tEn)).toBe('Unexpected error');
  });

  it('should_say_a_link_is_the_reason_when_a_folder_is_refused_over_one', () => {
    const refused = (reason: string) =>
      ({
        type: 'plugin',
        payload: {
          code: 'INVALID_ALLOWED_PATH',
          payload: { pluginId: 'packwiz', path: 'D:\\packs', reason },
        },
      }) as unknown as LauncherError;

    const text = getTranslatedError(refused('host_link_replaceable'), tRu);
    expect(text).toContain('D:\\packs');
    expect(text).toContain('через ссылку');
    expect(getTranslatedError(refused('host_is_root'), tRu)).not.toContain(
      'через ссылку',
    );
  });

  it('should_replace_the_reason_argument_with_its_translation', () => {
    const t = (key: string, args?: Record<string, unknown>) => {
      if (key === 'errors.instance.reason.INVALID.cannot_be_empty') {
        return `empty:${String(args?.field)}`;
      }

      return key.startsWith('errors.instance.field.')
        ? undefined
        : `${key}|${JSON.stringify(args)}`;
    };

    const error = {
      type: 'instance',
      payload: {
        code: 'INVALID',
        payload: {
          reason: { code: 'cannot_be_empty', payload: { field: 'name' } },
        },
      },
    } as unknown as LauncherError;

    expect(getTranslatedError(error, t as never)).toBe(
      'errors.instance.INVALID|{"reason":"empty:name"}',
    );
  });
});

describe('field names', () => {
  const pagination = (field: string): LauncherError =>
    ({
      type: 'instance',
      payload: {
        code: 'INVALID_PAGINATION',
        payload: {
          field,
          value: '5000',
          reason: { code: 'TOO_LARGE', payload: { max: 1000 } },
        },
      },
    }) as unknown as LauncherError;

  it('should_name_the_field_in_the_text_when_it_has_a_translation', () => {
    expect(getTranslatedError(pagination('PAGE_SIZE'), tEn)).toBe(
      'Invalid page size value 5000: it must be at most 1000',
    );
    expect(getTranslatedError(pagination('PAGE'), tRu)).toContain('страница');
  });

  it('should_keep_the_raw_name_when_the_field_has_no_translation', () => {
    expect(getTranslatedError(pagination('OTHER'), tEn)).toContain(
      'Invalid OTHER value',
    );
  });

  it('should_name_the_field_in_the_text_of_a_reason', () => {
    const error = {
      type: 'instance',
      payload: {
        code: 'CONTENT_PROVIDER_ERROR',
        payload: {
          reason: {
            code: 'RESPONSE_INVALID_PAGINATION',
            payload: { field: 'PAGE_SIZE', value: '0' },
          },
        },
      },
    } as unknown as LauncherError;

    expect(getTranslatedError(error, tEn)).toBe(
      'Content source error: the source answered with an invalid page size 0',
    );
  });

  it('should_name_what_a_missing_path_is_the_path_of', () => {
    const error = {
      type: 'minecraft',
      payload: {
        code: 'PATH_NOT_FOUND',
        payload: { path: '/game/natives', entityType: 'NATIVE_LIBRARY' },
      },
    } as unknown as LauncherError;

    expect(getTranslatedError(error, tEn)).toBe(
      'Not found: native libraries folder /game/natives',
    );
    expect(getTranslatedError(error, tRu)).toBe(
      'Не найдено: папка нативных библиотек /game/natives',
    );
  });
});

describe('the cause of a reason', () => {
  const download = (cause: unknown): LauncherError =>
    ({
      type: 'instance',
      payload: {
        code: 'CONTENT_DOWNLOAD_ERROR',
        payload: {
          reason: {
            code: 'DOWNLOAD',
            payload: { url: 'https://x.test/a.jar', cause },
          },
        },
      },
    }) as unknown as LauncherError;

  it('should_append_the_category_of_the_cause_of_the_reason', () => {
    expect(
      getTranslatedError(
        download({ type: 'http_status', status: 404, url: 'https://x.test' }),
        tEn,
      ),
    ).toBe(
      'Failed to download instance content: could not download https://x.test/a.jar: the server answered 404',
    );
  });

  it('should_find_the_raw_text_of_an_unknown_cause_of_the_reason', () => {
    expect(
      getErrorDetails(download({ type: 'unknown', details: 'denied' })),
    ).toBe('denied');
  });
});

describe('getErrorDetails', () => {
  it('should_return_the_raw_text_of_an_unknown_cause', () => {
    expect(getErrorDetails(io({ type: 'unknown', details: 'raw' }))).toBe(
      'raw',
    );
  });

  it('should_find_the_raw_text_in_a_nested_error', () => {
    const nested = {
      type: 'instance',
      payload: {
        code: 'FAILED',
        payload: { error: io({ type: 'unknown', details: 'deep' }) },
      },
    };

    expect(getErrorDetails(nested)).toBe('deep');
  });

  it('should_return_nothing_for_a_categorized_cause_or_a_foreign_value', () => {
    expect(
      getErrorDetails(io({ type: 'io', kind: 'not_found' })),
    ).toBeUndefined();
    expect(getErrorDetails(new Error('x'))).toBeUndefined();
  });
});

describe('error dictionaries', () => {
  it.each(dictionaries)(
    'no errors.* text in %s inserts raw backend text',
    (_lang, dictionary) => {
      const offenders = Object.entries(i18n.flatten(dictionary.errors as never))
        .filter(([, text]) =>
          /\{\{(details|message|error)\}\}/.test(String(text)),
        )
        .map(([key]) => `errors.${key}`);

      expect(offenders).toEqual([]);
    },
  );
});

describe('plugin state reason translations', () => {
  const codes = getCodes('PluginStateReasonDto', pluginBindings);

  it('finds the reason codes in the bindings', () => {
    expect(codes.length).toBeGreaterThan(0);
  });

  it.each(dictionaries)(
    'no plugin state reason text in %s inserts raw backend text',
    (_lang, dictionary) => {
      const offenders = Object.entries(dictionary.plugin.stateReason ?? {})
        .filter(([, text]) => /\{\{(details|message|error)\}\}/.test(text))
        .map(([key]) => `plugin.stateReason.${key}`);

      expect(offenders).toEqual([]);
    },
  );

  it.each(dictionaries)(
    'every plugin state reason code is translated in %s',
    (_lang, dictionary) => {
      const missing = codes
        .filter((code) => !dictionary.plugin.stateReason?.[code])
        .map((code) => `plugin.stateReason.${code}`);

      expect(missing).toEqual([]);
    },
  );
});

/**
 * `{ code: "X"; payload: { ..., reason: SomeReasonDto } }` → `{ X: 'SomeReasonDto' }`.
 * A reason that is a plain string union has no codes, and is left out.
 */
const getReasonDtos = (errorDtoName: string): Record<string, string> => {
  const start = bindings.indexOf(`export type ${errorDtoName} =`);
  const rest = bindings.slice(start + 1);
  const end = rest.search(/\nexport type /);
  const body = rest.slice(0, end === -1 ? undefined : end);
  const result: Record<string, string> = {};

  for (const m of body.matchAll(
    /\{ code: "(\w+)"; payload: \{[^}]*?reason: (\w+Dto)\b/gs,
  )) {
    if (getCodes(m[2]!).length > 0) {
      result[m[1]!] = m[2]!;
    }
  }

  return result;
};

const reasonGroups = Object.entries(getErrorGroups())
  .map(([group, dtoName]) => [group, getReasonDtos(dtoName)] as const)
  .filter(([, reasonDtos]) => Object.keys(reasonDtos).length > 0);

describe('reason translations', () => {
  // The groups come from the bindings: these only show that the reading still finds them.
  it('finds the groups with a reason in the bindings', () => {
    expect(reasonGroups.map(([group]) => group)).toEqual(
      expect.arrayContaining([
        'app_settings',
        'hook',
        'instance',
        'minecraft',
        'plugin',
        'settings',
      ]),
    );
  });

  it.each(dictionaries)(
    'every reason code of every group is translated in %s',
    (_lang, dictionary) => {
      const missing: string[] = [];

      for (const [group, reasonDtos] of reasonGroups) {
        const reasons = dictionary.errors[group]?.reason as unknown as
          | Record<string, Record<string, string>>
          | undefined;

        for (const [code, dtoName] of Object.entries(reasonDtos)) {
          for (const reasonCode of getCodes(dtoName)) {
            if (!reasons?.[code]?.[reasonCode]) {
              missing.push(`errors.${group}.reason.${code}.${reasonCode}`);
            }
          }
        }
      }

      expect(missing).toEqual([]);
    },
  );
});

describe('minecraft processor failure', () => {
  const failed = (reason: unknown) =>
    ({
      type: 'minecraft',
      payload: { code: 'PROCESSOR_FAILED', payload: { reason } },
    }) as unknown as LauncherError;

  it('should_translate_the_reason_and_the_category_of_its_cause', () => {
    const error = failed({
      code: 'SPAWN_FAILED',
      payload: { cause: { type: 'io', kind: 'not_found' } },
    });

    expect(getTranslatedError(error, tEn)).toBe(
      'Version processing failed: the processor could not be started: file or folder not found',
    );
  });

  it('should_keep_the_output_of_the_processor_out_of_the_text', () => {
    const error = failed({
      code: 'EXITED',
      payload: { code: 1, cause: { type: 'unknown', details: 'stack trace' } },
    });

    expect(getTranslatedError(error, tRu)).toBe(
      'Ошибка обработки версии: процессор завершился с кодом 1',
    );
    expect(getErrorDetails(error)).toBe('stack trace');
  });
});

describe('plugin manifest errors', () => {
  const codes = getCodes('ManifestErrorDto');

  it('finds the manifest error codes in the bindings', () => {
    expect(codes).toContain('UNKNOWN_HOST_FUNCTIONS');
  });

  it.each(dictionaries)(
    'every manifest error code is translated in %s',
    (_lang, dictionary) => {
      const manifest = dictionary.errors.plugin?.manifest as unknown as
        | Record<string, string>
        | undefined;

      expect(
        codes
          .filter((code) => !manifest?.[code])
          .map((code) => `errors.plugin.manifest.${code}`),
      ).toEqual([]);
    },
  );

  const manifestError = (error: unknown) =>
    ({
      type: 'plugin',
      payload: { code: 'MANIFEST', payload: { error } },
    }) as unknown as LauncherError;

  it('should_build_the_text_of_a_manifest_error_from_its_code_and_arguments', () => {
    expect(
      getTranslatedError(
        manifestError({
          code: 'INVALID_ID',
          payload: { field: 'metadata.id', value: 'Bad Id' },
        }),
        tEn,
      ),
    ).toBe(
      'The plugin manifest has an invalid id in metadata.id: "Bad Id". An id may contain only lowercase Latin letters, digits, "_" and "-", and must start with a letter or digit',
    );
  });

  it.each(['UNKNOWN_HOST_FUNCTIONS', 'UNKNOWN_PERMISSIONS'])(
    'should_quote_every_unknown_name_in_the_text_of_%s',
    (code) => {
      expect(
        getTranslatedError(
          manifestError({ code, payload: { names: ['a', 'b'] } }),
          tEn,
        ),
      ).toContain('`a`, `b`');
    },
  );
});

describe('plugin load failure', () => {
  const loadFailed = (reason: unknown) =>
    ({
      type: 'plugin',
      payload: {
        code: 'LOAD_FAILED',
        payload: { pluginId: 'my-plugin', reason },
      },
    }) as unknown as LauncherError;

  it('should_translate_the_reason_and_keep_the_raw_text_of_a_build_failure_out_of_the_message', () => {
    const error = loadFailed({
      code: 'BUILD',
      payload: { cause: { type: 'unknown', details: 'wasmtime trap' } },
    });

    expect(getTranslatedError(error, tEn)).toBe(
      'Failed to load plugin my-plugin: the plugin could not be built',
    );
    expect(getErrorDetails(error)).toBe('wasmtime trap');
  });

  it('should_find_the_raw_text_of_a_manifest_error_nested_in_a_plugin_error', () => {
    const error = {
      type: 'plugin',
      payload: {
        code: 'MANIFEST',
        payload: {
          error: {
            code: 'INVALID_SEMVER',
            payload: {
              field: 'version',
              value: '1.x',
              cause: { type: 'unknown', details: 'unexpected character' },
            },
          },
        },
      },
    } as unknown as LauncherError;

    expect(getTranslatedError(error, tEn)).toBe(
      'The plugin manifest has an invalid version in version: "1.x"',
    );
    expect(getErrorDetails(error)).toBe('unexpected character');
  });

  it('should_translate_a_load_failure_without_arguments', () => {
    expect(
      getTranslatedError(loadFailed({ code: 'CONTAINER_UNAVAILABLE' }), tRu),
    ).toBe(
      'Не удалось загрузить плагин my-plugin: лаунчер ещё не готов запускать плагины',
    );
  });
});

describe('plugin call failure', () => {
  const callFailed = (reason: unknown) =>
    ({
      type: 'plugin',
      payload: {
        code: 'FUNCTION_CALL_FAILED',
        payload: { functionName: 'search', pluginId: 'my-plugin', reason },
      },
    }) as unknown as LauncherError;

  it('should_name_the_limit_the_plugin_hit', () => {
    expect(getTranslatedError(callFailed({ code: 'TIMEOUT' }), tEn)).toBe(
      'Failed to call function search of plugin my-plugin: the plugin exceeded its time limit',
    );
  });

  it('should_keep_the_text_of_the_plugin_out_of_the_message', () => {
    const error = callFailed({
      code: 'PLUGIN',
      payload: { cause: { type: 'unknown', details: 'mod not found' } },
    });

    expect(getTranslatedError(error, tRu)).toBe(
      'Ошибка вызова функции search плагина my-plugin: плагин сообщил об ошибке',
    );
    expect(getErrorDetails(error)).toBe('mod not found');
  });
});

describe('plugin command refused to an importer, a content provider or an updater', () => {
  // How the desktop reports `InstanceError::PluginCommandNotApproved`: the plugin error of a
  // refused command, with the plugin's own words as its cause.
  const refused = {
    type: 'plugin',
    payload: {
      code: 'COMMAND_NOT_APPROVED',
      payload: {
        pluginId: 'packwiz',
        reason: { code: 'DENIED' },
        cause: { type: 'unknown', details: 'java refused' },
      },
    },
  } as LauncherError;

  it('should_say_that_the_command_was_refused_and_why', () => {
    expect(getTranslatedError(refused, tEn)).toBe(
      'The command of plugin packwiz did not run: it was not allowed; the launcher asks again when you import or update an instance, otherwise after the plugin is restarted',
    );
    expect(getTranslatedError(refused, tRu)).toBe(
      'Команда плагина packwiz не выполнена: её не разрешили; лаунчер спросит снова при импорте или обновлении инстанса, в остальных случаях после перезапуска плагина',
    );
  });
});

describe('plugin command refused, reported by the plugin', () => {
  const refused = (reason: string, cause: unknown) =>
    ({
      type: 'plugin',
      payload: {
        code: 'COMMAND_NOT_APPROVED',
        payload: { pluginId: 'packwiz', reason: { code: reason }, cause },
      },
    }) as unknown as LauncherError;

  it('should_keep_the_text_of_the_plugin_in_the_details_when_it_gave_one', () => {
    const error = refused('DENIED', {
      type: 'unknown',
      details: 'AccessViolation',
    });

    expect(getErrorDetails(error)).toBe('AccessViolation');
    expect(getErrorDetails(refused('DENIED', null))).toBeUndefined();
  });
});

describe('plugin host refused, reported by the plugin', () => {
  const refused = {
    type: 'plugin',
    payload: {
      code: 'HOST_NOT_ALLOWED',
      payload: {
        pluginId: 'packwiz',
        host: 'cdn.example',
        cause: { type: 'unknown', details: 'cdn refused' },
      },
    },
  } as LauncherError;

  it('should_name_the_plugin_and_the_host_it_may_not_reach', () => {
    expect(getTranslatedError(refused, tEn)).toBe(
      'Plugin packwiz may not connect to cdn.example: the host is not in its network access list',
    );
    expect(getTranslatedError(refused, tRu)).toBe(
      'Плагину packwiz не разрешено подключаться к cdn.example: хоста нет в списке доступа к сети',
    );
  });

  it('should_keep_the_text_of_the_plugin_in_the_details', () => {
    expect(getErrorDetails(refused)).toBe('cdn refused');
  });
});

describe('files of a pack to download by hand, reported by the plugin', () => {
  it('should_show_what_the_plugin_says_of_them', () => {
    const error = {
      type: 'plugin',
      payload: {
        code: 'MANUAL_DOWNLOADS_NEEDED',
        payload: {
          pluginId: 'packwiz',
          instanceId: null,
          downloads: [
            {
              name: 'Map',
              url: 'https://example.com/map',
              path: 'mods/map.jar',
            },
          ],
          cause: { type: 'unknown', details: 'get them' },
        },
      },
    } as LauncherError;

    expect(getTranslatedError(error, tEn)).toBe(
      'Some files of the modpack have to be downloaded by hand',
    );
    expect(getErrorDetails(error)).toBe('get them');
    expect(isToldByDetails(error)).toBe(true);
  });
});

describe('plugin local address refused, reported by the plugin', () => {
  const blocked = {
    type: 'plugin',
    payload: {
      code: 'ADDRESS_BLOCKED',
      payload: {
        pluginId: 'packwiz',
        host: 'nas.lan',
        port: 8080,
        cause: { type: 'unknown', details: 'nas refused' },
      },
    },
  } as LauncherError;

  it('should_name_the_plugin_and_the_local_address_it_may_not_reach', () => {
    expect(getTranslatedError(blocked, tEn)).toBe(
      'Plugin packwiz may not connect to nas.lan:8080: it is an address in your own network or on this computer',
    );
    expect(getTranslatedError(blocked, tRu)).toBe(
      'Плагину packwiz не разрешено подключаться к nas.lan:8080: это адрес в вашей собственной сети или на этом компьютере',
    );
  });

  it('should_keep_the_text_of_the_plugin_in_the_details', () => {
    expect(getErrorDetails(blocked)).toBe('nas refused');
  });

  it('should_say_why_a_host_cannot_be_a_local_address', () => {
    const refused = {
      type: 'plugin',
      payload: {
        code: 'INVALID_LOCAL_HOST',
        payload: {
          pluginId: 'packwiz',
          url: 'https://cdn.example/',
          reason: 'not_local',
        },
      },
    } as LauncherError;

    expect(getTranslatedError(refused, tEn)).toBe(
      'The host of https://cdn.example/ cannot be given to the plugin as a local address: it must be one host in your own network or on this computer, and a name must resolve to such addresses only',
    );
    expect(getTranslatedError(refused, tRu)).toContain(
      'нельзя выдать плагину как локальный адрес',
    );
  });
});

describe('plugin provider failure', () => {
  it('should_translate_the_reason_and_the_category_of_its_cause', () => {
    const error = {
      type: 'plugin',
      payload: {
        code: 'PROVIDER_FETCH_ERROR',
        payload: {
          sourceType: 'github',
          reason: {
            code: 'REQUEST',
            payload: {
              cause: { type: 'http_status', status: 403, url: 'https://x' },
            },
          },
        },
      },
    } as unknown as LauncherError;

    expect(getTranslatedError(error, tEn)).toBe(
      'Failed to fetch plugin info from source github: the request failed: the server answered 403',
    );
  });
});

describe('app settings errors', () => {
  it('should_translate_the_window_error_behind_a_failed_effect', () => {
    const error = {
      type: 'app_settings',
      payload: {
        code: 'CAN_NOT_SET_EFFECT',
        payload: { reason: { code: 'PLATFORM_NOT_SUPPORTED' } },
      },
    } as unknown as LauncherError;

    expect(getTranslatedError(error, tEn)).toBe(
      'Unable to apply the requested effect: the platform does not support it',
    );
  });
});

describe('warnings', () => {
  const codes = getCodes('WarningDto', eventBindings);

  it('finds the warning codes in the bindings', () => {
    expect(codes).toContain('INSTANCE_ICON_NOT_IMPORTED');
  });

  it.each(dictionaries)(
    'every warning code is translated in %s',
    (_lang, dictionary) => {
      const warnings = (
        dictionary as unknown as { warnings?: Record<string, string> }
      ).warnings;

      expect(codes.filter((code) => !warnings?.[code])).toEqual([]);
    },
  );

  it('should_translate_a_warning_with_the_category_of_its_cause', () => {
    const warning = {
      code: 'INSTANCE_ICON_NOT_IMPORTED',
      payload: { cause: { type: 'io', kind: 'permission_denied' } },
    } as const;

    expect(getTranslatedWarning(warning, tEn)).toBe(
      'The picture could not be imported; the instance was created without it: access denied',
    );
    expect(getReasonDetails(warning)).toBeUndefined();
  });

  it('should_keep_the_raw_text_of_an_uncategorized_cause_for_the_details', () => {
    const warning = {
      code: 'INSTANCE_ICON_NOT_IMPORTED',
      payload: { cause: { type: 'unknown', details: 'Icon is not an image' } },
    } as const;

    expect(getTranslatedWarning(warning, tRu)).toBe(
      'Не удалось импортировать картинку, инстанс создан без неё',
    );
    expect(getReasonDetails(warning)).toBe('Icon is not an image');
  });
});

describe('settings errors', () => {
  it('should_translate_the_reason_why_a_provider_choice_is_invalid', () => {
    const error = {
      type: 'settings',
      payload: {
        code: 'INVALID_PLATFORM_PROVIDER',
        payload: {
          platform: 'modrinth',
          reason: { code: 'FORMAT', payload: { value: 'nope' } },
        },
      },
    } as unknown as LauncherError;

    expect(getTranslatedError(error, tEn)).toBe(
      'Invalid content source choice for platform "modrinth": "nope" is not a source id: write it as plugin#capability',
    );
  });
});

/** The fields of each `{ code: "X"; payload: { ... } }` of a DTO, by code. */
const getPayloadFields = (
  dtoName: string,
  source = bindings,
): Record<string, string[]> => {
  const start = source.indexOf(`export type ${dtoName} =`);
  const rest = source.slice(start + 1);
  const end = rest.search(/\nexport type /);
  const body = rest.slice(0, end === -1 ? undefined : end);
  const result: Record<string, string[]> = {};

  for (const variant of body.split(/(?=\{ code: ")/).slice(1)) {
    const code = /^\{ code: "(\w+)"/.exec(variant)?.[1];

    if (code) {
      result[code] = [...variant.matchAll(/^\t(\w+)\??:/gm)].map((m) => m[1]!);
    }
  }

  return result;
};

const placeholdersOf = (text: string): string[] => [
  ...new Set([...text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]!)),
];

/**
 * Arguments the frontend adds to the payload before the text is filled in
 * (`withFormattedArgs`, `withTranslatedReason`, `withTranslatedNames`), or passes on from
 * the error to the text of its reason (`getTranslatedError`).
 */
const DERIVED_ARGS: Record<string, string[]> = {
  'errors.plugin.reason.INVALID_ALLOWED_PATH.HOST_LINK_REPLACEABLE': ['path'],
  'errors.instance.PRELAUNCH_COMMAND_TIMEOUT': ['duration'],
  'errors.java.PROPERTIES_TIMEOUT': ['duration'],
};

describe('error placeholders', () => {
  const groups = getErrorGroups();

  it.each(dictionaries)(
    'every {{placeholder}} of an error text is a field of its payload in %s',
    (_lang, dictionary) => {
      const wrong: string[] = [];

      for (const [group, dtoName] of Object.entries(groups)) {
        const fields = getPayloadFields(dtoName);

        for (const [code, text] of Object.entries(
          dictionary.errors[group] ?? {},
        )) {
          if (typeof text !== 'string' || !(code in fields)) {
            continue;
          }

          for (const name of placeholdersOf(text)) {
            if (
              !fields[code]!.includes(name) &&
              !DERIVED_ARGS[`errors.${group}.${code}`]?.includes(name)
            ) {
              wrong.push(
                `errors.${group}.${code}: {{${name}}} not in ${fields[code]!.join(', ') || 'nothing'}`,
              );
            }
          }
        }
      }

      expect(wrong).toEqual([]);
    },
  );

  it.each(dictionaries)(
    'every {{placeholder}} of a reason and of a warning is a field of its payload in %s',
    (_lang, dictionary) => {
      const wrong: string[] = [];

      const check = (path: string, text: unknown, fields: string[]) => {
        if (typeof text !== 'string') {
          return;
        }

        for (const name of placeholdersOf(text)) {
          if (!fields.includes(name) && !DERIVED_ARGS[path]?.includes(name)) {
            wrong.push(
              `${path}: {{${name}}} not in ${fields.join(', ') || 'nothing'}`,
            );
          }
        }
      };

      for (const [group, dtoName] of Object.entries(groups)) {
        const start = bindings.indexOf(`export type ${dtoName} =`);
        const rest = bindings.slice(start + 1);
        const body = rest.slice(0, rest.search(/\nexport type /));
        const reasons = dictionary.errors[group]?.reason as unknown as
          | Record<string, Record<string, string>>
          | undefined;

        for (const m of body.matchAll(
          /\{ code: "(\w+)"; payload: \{[^}]*?reason: (\w+Dto)\b/gs,
        )) {
          const fields = getPayloadFields(m[2]!);

          for (const [reasonCode, text] of Object.entries(
            reasons?.[m[1]!] ?? {},
          )) {
            check(
              `errors.${group}.reason.${m[1]}.${reasonCode}`,
              text,
              fields[reasonCode] ?? [],
            );
          }
        }
      }

      const warnings = getPayloadFields('WarningDto', eventBindings);

      for (const [code, text] of Object.entries(
        (dictionary as unknown as { warnings: Record<string, string> })
          .warnings,
      )) {
        if (code in warnings) {
          check(`warnings.${code}`, text, warnings[code]!);
        }
      }

      expect(wrong).toEqual([]);
    },
  );

  it.each(dictionaries)(
    'every {{placeholder}} of a manifest error, a broken instance reason and a plugin state reason is a field of its payload in %s',
    (_lang, dictionary) => {
      const wrong: string[] = [];

      const lookup = (path: string): Record<string, unknown> => {
        let node: unknown = dictionary;

        for (const part of path.split('.')) {
          node = (node as Record<string, unknown> | undefined)?.[part];
        }

        return (node ?? {}) as Record<string, unknown>;
      };

      for (const [path, dtoName, source] of [
        ['errors.plugin.manifest', 'ManifestErrorDto', bindings],
        ['instance.broken.reasons', 'BrokenInstanceReasonDto', bindings],
        ['plugin.stateReason', 'PluginStateReasonDto', pluginBindings],
      ] as const) {
        const fields = getPayloadFields(dtoName, source);

        expect(Object.keys(fields).length).toBeGreaterThan(0);

        for (const [code, text] of Object.entries(lookup(path))) {
          if (typeof text !== 'string') {
            continue;
          }

          for (const name of placeholdersOf(text)) {
            if (!(fields[code] ?? []).includes(name)) {
              wrong.push(
                `${path}.${code}: {{${name}}} not in ${(fields[code] ?? []).join(', ') || 'nothing'}`,
              );
            }
          }
        }
      }

      expect(wrong).toEqual([]);
    },
  );

  it.each(dictionaries)(
    'has no ICU syntax in a text, which the template does not understand, in %s',
    (_lang, dictionary) => {
      const texts: string[] = [];

      const walk = (path: string, node: unknown) => {
        if (typeof node === 'string') {
          // `{x}` and `{x, plural, ...}` instead of `{{x}}`.
          if (/(^|[^{])\{\s*\w+\s*[,}]/.test(node)) {
            texts.push(path);
          }
        } else if (node !== null && typeof node === 'object') {
          for (const [k, v] of Object.entries(node)) {
            walk(`${path}.${k}`, v);
          }
        }
      };

      walk('errors', dictionary.errors);

      expect(texts).toEqual([]);
    },
  );
});
