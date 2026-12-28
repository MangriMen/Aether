import type { Meta, StoryObj } from 'storybook-solidjs-vite';

import { Button } from '../primitives/Button';
import { EmptyState } from './EmptyState';

const meta: Meta<typeof EmptyState> = {
  title: 'ui-kit/EmptyState',
  component: EmptyState,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof meta>;

export const TitleOnly: Story = {
  render: () => (
    <div class='h-60 flex flex-col'>
      <EmptyState title='Nothing was found' />
    </div>
  ),
};

export const WithDescriptionAndAction: Story = {
  render: () => (
    <div class='h-60 flex flex-col'>
      <EmptyState
        title='No content sources'
        description='Turn on a plugin that provides content.'
      >
        <Button variant='secondary'>Open plugin settings</Button>
      </EmptyState>
    </div>
  ),
};
