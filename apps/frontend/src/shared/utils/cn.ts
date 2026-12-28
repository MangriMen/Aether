import type { ClassValue } from 'clsx';

import { clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// The names of the theme in app.css: unknown ones would not replace a default.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      duration: [{ duration: ['color', 'small', 'move'] }],
      ease: [{ ease: ['custom-expo'] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
