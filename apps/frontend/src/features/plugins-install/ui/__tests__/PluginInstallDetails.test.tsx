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
  hasUnagreedAccess: false,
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

/** A release from `new/repo` over a plugin that came from where `replacedSource` says. */
const overPluginFrom = (
  replacedSource: ProviderPluginPreview['replacedSource'],
  redirectedFrom: string | null = null,
) =>
  textOf({
    ...base,
    tag: 'v2',
    identifier: 'new/repo',
    repositoryId: '1',
    redirectedFrom,
    replacedSource,
    replaces: replaces({ source: remote }),
  });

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

  it('says an enabled plugin does not start while access is not agreed to', () => {
    const text = textOf({
      ...base,
      replaces: replaces({ enabled: true, hasUnagreedAccess: true }),
    });

    expect(text).toContain('also hold access you have not allowed');
    expect(text).not.toContain('starts right away');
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
    const text = overPluginFrom({
      type: 'recorded_elsewhere',
      identifier: 'old/\u202Eoper',
    });

    expect(text).toContain('Its updates come from old/⟨U+202E⟩oper now.');
  });

  it.each([
    [
      'the repository the launcher installed it from',
      { type: 'changed', installedFrom: 'first/home' } as const,
      'The launcher installed it from first/home. After this its updates will come from new/repo. Install only if you trust the new one.',
    ],
    [
      'another repository of the same name',
      { type: 'other_repository' } as const,
      "The repository's name is the same, but this is not the one the launcher installed the plugin from.",
    ],
    [
      'the repository its folder names',
      { type: 'recorded_elsewhere', identifier: 'old/repo' } as const,
      'Its updates come from old/repo now. After this they will come from new/repo.',
    ],
    [
      'a file',
      { type: 'file' } as const,
      'It was installed from a file. Updates will now come from new/repo.',
    ],
    [
      'an unrecorded place',
      { type: 'unknown' } as const,
      'Where it was installed from is not recorded. Updates will now come from new/repo.',
    ],
  ])('warns about a change of source from %s', (_, status, warning) => {
    expect(overPluginFrom(status)).toContain(warning);
  });

  it.each([null, 'old/link'])(
    'should_read_out_that_warning_alone_when_another_repository_has_the_name',
    (redirectedFrom) => {
      overPluginFrom({ type: 'other_repository' }, redirectedFrom);

      const alerts = document.querySelectorAll('[role="alert"]');
      expect(alerts).toHaveLength(1);
      expect(alerts[0]?.textContent).toContain('this is not the one');
      expect(alerts[0]?.textContent).toContain('new/repo');
    },
  );

  it.each([
    ['name_only', 'did not remember the repository itself'],
    ['unconfirmed', 'the launcher has not confirmed it'],
  ] as const)(
    'should_say_what_is_not_certain_when_the_source_is_%s',
    (type, note) => {
      expect(overPluginFrom({ type })).toContain(note);
    },
  );

  it('should_say_nothing_of_the_source_when_it_stays', () => {
    const text = overPluginFrom({ type: 'confirmed' });

    expect(text).not.toContain('new/repo');
    expect(text).not.toContain('The launcher installed');
    expect(text).not.toContain('has not confirmed');
  });
});
