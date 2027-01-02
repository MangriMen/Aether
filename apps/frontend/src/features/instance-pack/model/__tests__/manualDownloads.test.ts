import { describe, expect, it } from 'vitest';

import {
  getDownloadFolder,
  getManualDownloads,
  getSite,
} from '../manualDownloads';

const FILE = {
  name: 'Map',
  url: 'https://example.com/map',
  path: 'mods/map.jar',
};

describe('getManualDownloads', () => {
  it('should_give_the_files_with_the_words_of_the_plugin', () => {
    expect(
      getManualDownloads({
        type: 'plugin',
        payload: {
          code: 'MANUAL_DOWNLOADS_NEEDED',
          payload: {
            pluginId: 'packwiz',
            instanceId: null,
            downloads: [FILE],
            cause: { type: 'unknown', details: 'get them' },
          },
        },
      }),
    ).toEqual({ instanceId: undefined, files: [FILE], details: 'get them' });
  });

  it.each([
    ['another_code', { type: 'plugin', payload: { code: 'STORAGE' } }],
    ['no_launcher_error', new Error('failed')],
  ])('should_give_nothing_when_the_error_is_%s', (_, error) => {
    expect(getManualDownloads(error)).toBeUndefined();
  });
});

describe('getSite', () => {
  it('should_name_the_real_site_when_the_address_reads_as_another', () => {
    expect(getSite('https://www.curseforge.com@evil.example/map')).toBe(
      'evil.example',
    );
  });
});

describe('getDownloadFolder', () => {
  it.each([
    [
      'C:\\instances\\a',
      'config/maps/map.zip',
      'C:\\instances\\a\\config\\maps',
    ],
    ['/instances/a', 'mods/map.jar', '/instances/a/mods'],
    ['/instances/a', 'map.jar', '/instances/a'],
  ])('should_find_the_folder_in_%s_of_%s', (dir, path, folder) => {
    expect(getDownloadFolder(dir, path)).toBe(folder);
  });
});
