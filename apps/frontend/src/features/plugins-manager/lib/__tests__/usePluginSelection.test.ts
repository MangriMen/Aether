import { createRoot, createSignal, flush } from 'solid-js';
import { afterEach, describe, expect, it } from 'vitest';

import type { Plugin } from '@/features/plugins';

import { usePluginSelection } from '../usePluginSelection';

const plugin = (id: string) =>
  ({ manifest: { metadata: { id } } }) as unknown as Plugin;

const ALL = [plugin('a'), plugin('b'), plugin('c')];

const disposers: (() => void)[] = [];

afterEach(() => {
  disposers.splice(0).forEach((dispose) => dispose());
});

const setup = ({ animated = false } = {}) => {
  const ctx = createRoot((dispose) => {
    disposers.push(dispose);

    const [plugins, setPlugins] = createSignal<Plugin[] | undefined>(ALL);
    const selection = usePluginSelection(plugins, () => animated);

    return { plugins: setPlugins, selection };
  });
  flush();

  const act = (action: () => void) => {
    action();
    flush();
  };

  const state = () => ({
    id: ctx.selection.selectedPluginId(),
    plugin: ctx.selection.selectedPlugin()?.manifest.metadata.id,
    open: ctx.selection.hasSelectedPlugin(),
  });

  return { ...ctx, act, state };
};

const CLOSED = { id: undefined, plugin: undefined, open: false };
const selected = (id: string) => ({ id, plugin: id, open: true });

describe('usePluginSelection', () => {
  it('opens the picked plugin and closes it on a second pick', () => {
    const { act, state, selection } = setup();
    expect(state()).toEqual(CLOSED);

    act(() => selection.selectPluginAnimated('b'));
    expect(state()).toEqual(selected('b'));

    act(() => selection.selectPluginAnimated('b'));
    expect(state()).toEqual(CLOSED);
  });

  it('keeps the plugin until the closing transition ends', () => {
    const { act, state, selection, plugins } = setup({ animated: true });

    act(() => selection.selectPluginAnimated('b'));
    act(() => selection.selectPluginAnimated('b'));
    expect(state()).toEqual({ id: 'b', plugin: 'b', open: false });

    act(() => plugins([...ALL]));
    expect(state()).toEqual({ id: 'b', plugin: 'b', open: false });

    act(() => selection.unselectPluginAnimated());
    expect(state()).toEqual(CLOSED);
  });

  it('opens another plugin picked while the panel is closing', () => {
    const { act, state, selection } = setup({ animated: true });

    act(() => selection.selectPluginAnimated('b'));
    act(() => selection.selectPluginAnimated('b'));
    act(() => selection.selectPluginAnimated('c'));

    expect(state()).toEqual(selected('c'));
  });

  it('drops a plugin that left the list and does not pick it again', () => {
    const { act, state, selection, plugins } = setup();
    act(() => selection.selectPluginAnimated('c'));

    act(() => plugins([ALL[0]!, ALL[1]!]));
    expect(state()).toEqual(CLOSED);

    act(() => plugins(ALL));
    expect(state()).toEqual(CLOSED);
  });

  it('drops a plugin replaced in a list of the same length', () => {
    const { act, state, selection, plugins } = setup();
    act(() => selection.selectPluginAnimated('c'));

    act(() => plugins([ALL[0]!, ALL[1]!, plugin('d')]));
    expect(state()).toEqual(CLOSED);

    act(() => plugins(ALL));
    expect(state()).toEqual(CLOSED);
  });

  it('drops the selection while there is no list', () => {
    const { act, state, selection, plugins } = setup();
    act(() => selection.selectPluginAnimated('a'));

    act(() => plugins(undefined));
    act(() => plugins(ALL));

    expect(state()).toEqual(CLOSED);
  });
});
