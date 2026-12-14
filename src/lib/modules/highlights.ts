import type { DishHighlight, MenuLocale } from '@/types/database';

export interface HighlightDefinition {
  code: DishHighlight;
  label: Record<MenuLocale, string>;
}

export const DISH_HIGHLIGHTS: readonly HighlightDefinition[] = [
  {
    code: 'featured',
    label: {
      pt: 'Da casa',
      en: 'House special',
      es: 'De la casa',
      fr: 'Maison',
      de: 'Hausgericht',
      it: 'Della casa',
    },
  },
  {
    code: 'recommended',
    label: {
      pt: 'Recomendado',
      en: 'Recommended',
      es: 'Recomendado',
      fr: 'Recommandé',
      de: 'Empfohlen',
      it: 'Consigliato',
    },
  },
  {
    code: 'new',
    label: { pt: 'Novo', en: 'New', es: 'Nuevo', fr: 'Nouveau', de: 'Neu', it: 'Novità' },
  },
] as const;

export function getHighlightLabel(
  highlight: DishHighlight | string | null | undefined,
  locale: MenuLocale,
): string | null {
  if (!highlight) {
    return null;
  }
  const found = DISH_HIGHLIGHTS.find((item) => item.code === highlight);
  return found ? found.label[locale] : null;
}
