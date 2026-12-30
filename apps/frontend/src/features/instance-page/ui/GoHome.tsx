import type { Component } from 'solid-js';

import { useNavigate } from '@solidjs/router';
import { onSettled } from 'solid-js';

/** Shows nothing and takes the address back to the home page. */
export const GoHome: Component = () => {
  const navigate = useNavigate();

  onSettled(() => {
    void navigate('/', { replace: true });
  });

  return null;
};
