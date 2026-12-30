import { useTranslation } from '@/shared/i18n';

import { categoryToKey, humanizeCategory } from '../model/contentCardFacts';

export const useCategoryLabel = () => {
  const [{ t }] = useTranslation();

  return (category: string): string =>
    // Most categories have a translation; a source may send any other.
    t(
      `content.categories.${categoryToKey(category)}` as 'content.categories.adventure',
    ) ?? humanizeCategory(category);
};
