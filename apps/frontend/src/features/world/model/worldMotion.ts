import { createContext, type Accessor } from 'solid-js';

/** Whether the islands may move; they stand still unless the app says otherwise. */
export const WorldMotionContext = createContext<Accessor<boolean>>(() => false);
