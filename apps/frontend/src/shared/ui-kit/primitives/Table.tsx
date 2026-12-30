import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createMemo, Show, omit } from 'solid-js';

import { cn } from '@/shared/utils';

const Table: Component<
  ComponentProps<'table'> & { disableWrapper?: boolean }
> = (props) => {
  const others = omit(props, 'disableWrapper', 'class');

  const table = createMemo(() => (
    <table
      class={cn('text-sm w-full caption-bottom', props.class)}
      {...others}
    />
  ));
  return (
    <Show
      when={props.disableWrapper}
      fallback={<div class='relative w-full overflow-auto'>{table()}</div>}
    >
      {table()}
    </Show>
  );
};

const TableHeader: Component<ComponentProps<'thead'>> = (props) => {
  const others = omit(props, 'class');
  return <thead class={cn('[&_tr]:border-b', props.class)} {...others} />;
};

const TableBody: Component<ComponentProps<'tbody'>> = (props) => {
  const others = omit(props, 'class');
  return (
    <tbody class={cn('[&_tr:last-child]:border-0', props.class)} {...others} />
  );
};

const TableFooter: Component<ComponentProps<'tfoot'>> = (props) => {
  const others = omit(props, 'class');
  return (
    <tfoot
      class={cn('bg-primary font-medium text-primary-foreground', props.class)}
      {...others}
    />
  );
};

const TableRow: Component<ComponentProps<'tr'>> = (props) => {
  const others = omit(props, 'class');
  return (
    <tr
      class={cn(
        `
          hover:bg-secondary/hover
          data-[state=selected]:bg-secondary/secondary
          border-b transition-colors
        `,
        props.class,
      )}
      {...others}
    />
  );
};

const TableHead: Component<ComponentProps<'th'>> = (props) => {
  const others = omit(props, 'class');
  return (
    <th
      class={cn(
        'h-10 px-4 font-medium text-muted-foreground text-left align-middle',
        props.class,
      )}
      {...others}
    />
  );
};

const TableCell: Component<ComponentProps<'td'>> = (props) => {
  const others = omit(props, 'class');
  return <td class={cn('px-4 py-2 align-middle', props.class)} {...others} />;
};

const TableCaption: Component<ComponentProps<'caption'>> = (props) => {
  const others = omit(props, 'class');
  return (
    <caption
      class={cn('mt-4 text-sm text-muted-foreground', props.class)}
      {...others}
    />
  );
};

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
};
