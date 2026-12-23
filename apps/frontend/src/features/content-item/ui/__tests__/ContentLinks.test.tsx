import { describe, expect, it, vi } from 'vitest';

import type { ContentContextType, ContentVersion } from '@/features/content';

import { setupQueryTest } from '@/test/queryTest';

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  invoke: () => new Promise(() => {}),
}));

import {
  ContentContext,
  createContentPageHref,
  useContentHrefParams,
} from '@/features/content';

import { ContentVersionDependencyItem } from '../ContentVersionDependencyItem';

const queryTest = setupQueryTest();

const context = [
  {
    instanceId: 'i1',
    providerId: { pluginId: 'aether', capabilityId: 'modrinth' },
    filters: { contentType: 'datapack' },
  },
  {},
] as unknown as ContentContextType;

const carried = 'instance=i1&plugin=aether&capability=modrinth';

const hrefOfLink = (
  content: () => ReturnType<typeof ContentVersionDependencyItem>,
) =>
  queryTest
    .mount(() => <ContentContext value={context}>{content()}</ContentContext>)
    .container.querySelector('a')!
    .getAttribute('href')!;

describe('a link to another content page', () => {
  it('should_keep_the_instance_the_provider_and_the_section', () => {
    const Link = () => {
      const hrefParams = useContentHrefParams();

      return <a href={createContentPageHref('c2', hrefParams())}>c2</a>;
    };

    const href = hrefOfLink(() => <Link />);

    expect(href).toContain(carried);
    expect(href).toContain('contentType=datapack');
  });

  it('should_leave_the_section_out_for_a_dependency', () => {
    const dependency = {
      contentId: 'c2',
      dependencyType: 'required',
    } as ContentVersion['dependencies'][number];

    const href = hrefOfLink(() => (
      <ContentVersionDependencyItem dependency={dependency} />
    ));

    expect(href).toContain(carried);
    expect(href).not.toContain('contentType');
  });
});
