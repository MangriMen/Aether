import type { Meta, StoryObj } from 'storybook-solidjs-vite';

import { createSignal } from 'solid-js';
import { fn } from 'storybook/test';

import { ContentProvidersView } from './ContentProvidersView';

const provider = (pluginId: string, capabilityId: string, name: string) => ({
  providerId: { pluginId, capabilityId },
  name: `${name} (${pluginId})`,
});

const TWO_PLATFORMS = [
  {
    platform: 'modrinth',
    providers: [
      provider('modrinth-plugin', 'modrinth', 'Modrinth'),
      provider('mirror-plugin', 'mirror', 'Modrinth mirror'),
    ],
  },
  {
    platform: 'curseforge',
    providers: [
      provider('cf-plugin', 'cf', 'CurseForge'),
      provider('cf-alt', 'cf', 'CurseForge alternative'),
      provider('cf-third', 'cf', 'CurseForge third'),
    ],
  },
];

const meta: Meta<typeof ContentProvidersView> = {
  title: 'content-providers/ContentProvidersView',
  component: ContentProvidersView,
  tags: ['autodocs'],
  args: { onChoose: fn() },
  argTypes: {
    groups: { control: 'object' },
    selected: { control: 'object' },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const TwoPlatforms: Story = {
  args: {
    groups: TWO_PLATFORMS,
    selected: { curseforge: { pluginId: 'cf-alt', capabilityId: 'cf' } },
  },
  render: (args) => {
    const [selected, setSelected] = createSignal(() => args.selected ?? {});

    return (
      <div class='gap-4 flex w-full flex-col'>
        <ContentProvidersView
          groups={args.groups}
          selected={selected()}
          onChoose={(platform, providerId) => {
            setSelected((current) => ({
              ...current,
              [platform]: providerId ?? undefined,
            }));
            args.onChoose?.(platform, providerId);
          }}
        />
      </div>
    );
  },
};

export const RemovedPlugin: Story = {
  args: {
    groups: [{ platform: 'curseforge', providers: [] }],
    selected: {
      curseforge: { pluginId: 'gone-plugin', capabilityId: 'cf' },
    },
  },
  render: (args) => (
    <div class='gap-4 flex w-full flex-col'>
      <ContentProvidersView
        groups={args.groups ?? []}
        selected={args.selected}
      />
    </div>
  ),
};

export const NothingToChoose: Story = {
  args: { groups: [] },
  render: (args) => (
    <div class='gap-4 flex w-full flex-col'>
      <ContentProvidersView
        groups={args.groups ?? []}
        selected={args.selected}
      />
    </div>
  ),
};
