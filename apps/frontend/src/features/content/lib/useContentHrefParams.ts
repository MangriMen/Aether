import { useContentContext } from '../model/contentContext';

/**
 * What a link to another content page carries over from this one. Read it where
 * the href is built, so the link follows the context.
 */
export const useContentHrefParams = () => {
  const [context] = useContentContext();

  return () => ({
    instanceId: context.instanceId,
    providerId: context.providerId,
    contentType: context.filters?.contentType,
    filters: context.filters,
  });
};
