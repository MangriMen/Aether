import { createContext, useContext } from 'solid-js';

/** A context with no usable default, and the hook that throws `message` outside its provider. */
export const createRequiredContext = <T>(message: string) => {
  // A `null` default keeps our own error: Solid 2 throws its generic one for a context without default
  const context = createContext<T | null>(null);

  const useRequiredContext = (): T => {
    const value = useContext(context);

    if (value === null) {
      throw new Error(message);
    }

    return value;
  };

  return [context, useRequiredContext] as const;
};
