import { describe, expect, it } from 'vitest';

import { setupQueryTest } from '@/test/queryTest';

import type {
  PluginImportPreview,
  ProviderPluginPreview,
} from '../../model/pluginProvider';

import { PluginInstallDetails } from '../PluginInstallDetails';

const { mount } = setupQueryTest();

const manifest = {
  id: 'p',
  name: 'Plugin',
  version: '2.0.0',
  description: null,
  authors: [],
  license: null,
  apiVersion: null,
  allowedHosts: [],
  wideAllowedHosts: [],
  hostFunctions: null,
  hostFunctionRisks: [],
};

type Replaces = NonNullable<PluginImportPreview['replaces']>;

const replaces = (overrides: Partial<Replaces> = {}): Replaces => ({
  token: 't',
  installed: null,
  source: null,
  settings: null,
  enabled: false,
  ...overrides,
});

const base = {
  manifest,
  capabilities: null,
  archiveSha256: 'sha',
  hasLeftoverCache: false,
};

const remote = {
  source: 'remote',
  sourceType: 'github',
  identifier: 'old/repo',
  currentTag: 'v1',
  currentVersion: '1.0.0',
} as const;

const textOf = (preview: PluginImportPreview | ProviderPluginPreview) =>
  mount(() => <PluginInstallDetails preview={preview} fallbackName='x' />)
    .container.textContent;

const fromProvider = (overrides: Partial<ProviderPluginPreview>) =>
  ({
    ...base,
    identifier: 'new/repo',
    changesSource: true,
    ...overrides,
  }) as ProviderPluginPreview;

describe('PluginInstallDetails', () => {
  it('says nothing about replacement or cache for a fresh install', () => {
    const text = textOf({ ...base, replaces: null });

    expect(text).not.toContain('Replaces');
    expect(text).not.toContain('cache');
  });

  it('warns about a cache left by an earlier plugin', () => {
    expect(textOf({ ...base, hasLeftoverCache: true })).toContain(
      'A cache is left from an earlier plugin with the same id.',
    );
  });

  it('warns that the unreadable installed plugin is replaced', () => {
    expect(textOf({ ...base, replaces: replaces() })).toContain(
      'Replaces the installed plugin of the same id, which cannot be read.',
    );
  });

  it('warns that an enabled plugin starts the new build right away', () => {
    expect(
      textOf({ ...base, replaces: replaces({ enabled: true }) }),
    ).toContain('the new version starts right away');
  });

  it('lists the access the new build inherits', () => {
    const text = textOf({
      ...base,
      replaces: replaces({
        settings: {
          allowedHosts: ['example.com'],
          localHosts: ['localhost:8080'],
          allowedPaths: [
            { hostPath: 'C:/data', pluginPath: '/data', readOnly: true },
          ],
        } as Replaces['settings'],
      }),
    });

    expect(text).toContain('keeps the access you allowed');

    for (const entry of [
      'example.com',
      'localhost:8080',
      'C:/data (Read only)',
    ]) {
      expect(text).toContain(entry);
    }
  });

  it('says only the cache is kept when no access was given', () => {
    expect(textOf({ ...base, replaces: replaces() })).toContain(
      "The new version keeps the plugin's cache.",
    );
  });

  it('warns that a file stops the updates from the provider', () => {
    expect(
      textOf({ ...base, replaces: replaces({ source: remote }) }),
    ).toContain(
      'Its updates come from old/repo now. Installed from a file, it is no longer updated from there.',
    );
  });

  it('should_write_out_what_is_not_seen_when_the_folder_names_the_source', () => {
    const text = textOf(
      fromProvider({
        replaces: replaces({
          source: { ...remote, identifier: 'old/\u202Eoper' },
        }),
      }),
    );

    expect(text).toContain('Its updates come from old/⟨U+202E⟩oper now.');
  });

  it.each([
    [
      'another repository',
      remote,
      'Its updates come from old/repo now. After this they will come from new/repo.',
    ],
    [
      'a file',
      { source: 'local' } as const,
      'It was installed from a file. Updates will now come from new/repo.',
    ],
    [
      'an unrecorded place',
      null,
      'Where it was installed from is not recorded. Updates will now come from new/repo.',
    ],
  ])('warns about a change of source from %s', (_, source, warning) => {
    expect(textOf(fromProvider({ replaces: replaces({ source }) }))).toContain(
      warning,
    );
  });

  it('gives no source warning while the source stays', () => {
    expect(
      textOf(
        fromProvider({
          changesSource: false,
          replaces: replaces({ source: remote }),
        }),
      ),
    ).not.toContain('Updates will now come from');
  });
});
