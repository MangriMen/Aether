import { describe, expect, it } from 'vitest';

import { exposeWindowMethods } from '../aether';

describe('exposeWindowMethods', () => {
  it('should_expose_window_methods', () => {
    exposeWindowMethods();

    expect(window._AETHER_.toggleDebug).toBeTypeOf('function');
  });
});
