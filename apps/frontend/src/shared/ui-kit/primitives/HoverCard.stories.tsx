import type { Meta, StoryObj } from 'storybook-solidjs-vite';

import { fn } from 'storybook/test';

import {
  createArgSignal,
  gutterArgType,
  placementArgType,
} from '../model/storyArgs';
import { Button } from './Button';
import { HoverCard, HoverCardContent, HoverCardTrigger } from './HoverCard';

const meta: Meta = {
  title: 'ui-kit/HoverCard',
  component: HoverCard,
  tags: ['autodocs'],
  args: { open: false, gutter: 4, onOpenChange: fn() },
  argTypes: {
    open: { control: 'boolean' },
    placement: placementArgType,
    gutter: gutterArgType,
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => {
    const [open, setOpen] = createArgSignal(() => Boolean(args['open']), false);

    return (
      <HoverCard
        {...args}
        open={open()}
        onOpenChange={(value) => {
          setOpen(value);
          args['onOpenChange']?.(value);
        }}
      >
        <HoverCardTrigger as={Button<'button'>} role='button'>
          Hover me
        </HoverCardTrigger>
        <HoverCardContent>
          More about what the trigger names, with room for a button.
        </HoverCardContent>
      </HoverCard>
    );
  },
};
