import type { Json, MenuLocale } from '@/types/database';

export const MENU_LOCALES: readonly MenuLocale[] = ['pt', 'en'] as const;

/**
 * Línguas do seletor da carta, cada uma escrita na própria língua. Para juntar uma língua nova
 * basta acrescentá-la aqui (e às traduções); o menu do seletor cresce sozinho.
 */
export const MENU_LOCALE_OPTIONS: readonly {
  code: MenuLocale;
  short: string;
  label: string;
  htmlLang: string;
}[] = [
  { code: 'pt', short: 'PT', label: 'Português', htmlLang: 'pt-PT' },
  { code: 'en', short: 'EN', label: 'English', htmlLang: 'en' },
];

export interface LocalizedTextFields {
  name?: string;
  description?: string;
}

export type TranslationsMap = Partial<Record<MenuLocale, LocalizedTextFields>>;

export function resolveMenuLocale(
  rawLang: string | string[] | undefined | null,
  languagesModuleEnabled: boolean,
): MenuLocale {
  if (!languagesModuleEnabled) {
    return 'pt';
  }
  const candidate = Array.isArray(rawLang) ? rawLang[0] : rawLang;
  if (candidate && candidate.trim().toLowerCase() === 'en') {
    return 'en';
  }
  return 'pt';
}

export function localeToHtmlLang(locale: MenuLocale): 'pt-PT' | 'en' {
  return locale === 'en' ? 'en' : 'pt-PT';
}

export function parseTranslationsJson(raw: Json | null | undefined): TranslationsMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }

  const root = raw as Record<string, Json | undefined>;
  const result: TranslationsMap = {};

  for (const locale of MENU_LOCALES) {
    const entry = root[locale];
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      const obj = entry as Record<string, Json | undefined>;
      const fields: LocalizedTextFields = {};
      if (typeof obj.name === 'string' && obj.name.trim().length > 0) {
        fields.name = obj.name.trim();
      }
      if (typeof obj.description === 'string' && obj.description.trim().length > 0) {
        fields.description = obj.description.trim();
      }
      if (fields.name || fields.description) {
        result[locale] = fields;
      }
    }
  }

  return result;
}

export function buildEnglishTranslationsJson(
  existingRaw: Json | null | undefined,
  input: { nameEn?: string | null | undefined; descriptionEn?: string | null | undefined },
): Json {
  const current = parseTranslationsJson(existingRaw);
  const nameEn = input.nameEn?.trim() ?? '';
  const descriptionEn = input.descriptionEn?.trim() ?? '';

  const nextEn: LocalizedTextFields = {};
  if (nameEn.length > 0) {
    nextEn.name = nameEn;
  }
  if (descriptionEn.length > 0) {
    nextEn.description = descriptionEn;
  }

  const merged: Record<string, Json> = {};
  if (current.pt && (current.pt.name || current.pt.description)) {
    merged.pt = {
      ...(current.pt.name ? { name: current.pt.name } : {}),
      ...(current.pt.description ? { description: current.pt.description } : {}),
    };
  }
  if (nextEn.name || nextEn.description) {
    merged.en = {
      ...(nextEn.name ? { name: nextEn.name } : {}),
      ...(nextEn.description ? { description: nextEn.description } : {}),
    };
  }

  return merged;
}

export function resolveLocalizedField(
  basePtValue: string | null | undefined,
  translationsRaw: Json | null | undefined,
  field: keyof LocalizedTextFields,
  locale: MenuLocale,
): string | null {
  const cleanBase = basePtValue?.trim() ?? '';
  if (locale === 'pt') {
    return cleanBase.length > 0 ? cleanBase : null;
  }

  const parsed = parseTranslationsJson(translationsRaw);
  const translated = parsed[locale]?.[field]?.trim() ?? '';
  if (translated.length > 0) {
    return translated;
  }

  return cleanBase.length > 0 ? cleanBase : null;
}

export interface MenuUiDictionary {
  skipToMenu: string;
  draftBanner: string;
  languageSelectorLabel: string;
  categoriesNavLabel: string;
  emptyMenuTitle: string;
  emptyMenuSubtitle: string;
  priceAriaPrefix: string;
  unavailableBadge: string;
  photoAltPrefix: string;
  photoOpenLabel: string;
  logoAltSuffix: string;
  allergensButton: string;
  allergensClose: string;
  allergensLegendTitle: string;
  allergensLegendNote: string;
  houseBadge: string;
  recommendedBadge: string;
  newBadge: string;
  hoursTitle: string;
  openNowBadge: string;
  closedNowBadge: string;
  closedDayLabel: string;
  timezoneNote: string;
  vatIncluded: string;
}

export const MENU_UI_STRINGS: Record<MenuLocale, MenuUiDictionary> = {
  pt: {
    skipToMenu: 'Saltar para a ementa',
    draftBanner:
      'Pré-visualização de rascunho — apenas visível para membros do restaurante. Ativa a publicação no painel para abrir ao público.',
    languageSelectorLabel: 'Selecionar idioma da ementa',
    categoriesNavLabel: 'Categorias da ementa',
    emptyMenuTitle: 'A nossa ementa está a ser preparada.',
    emptyMenuSubtitle: 'Volta a consultar dentro de momentos.',
    priceAriaPrefix: 'Preço',
    unavailableBadge: 'Esgotado hoje',
    photoAltPrefix: 'Fotografia de',
    photoOpenLabel: 'Ver fotografia',
    logoAltSuffix: 'logotipo',
    allergensButton: 'Alergénios',
    allergensClose: 'Fechar',
    houseBadge: 'Da casa',
    recommendedBadge: 'Recomendado',
    newBadge: 'Novo',
    allergensLegendTitle: 'Alergénios',
    allergensLegendNote:
      'Em caso de alergia ou intolerância alimentar, confirma sempre com a nossa equipa antes de pedir.',
    hoursTitle: 'Horário de Funcionamento',
    openNowBadge: 'Aberto agora',
    closedNowBadge: 'Fechado agora',
    closedDayLabel: 'Fechado',
    timezoneNote: 'Hora de Portugal Continental',
    vatIncluded: 'IVA incluído à taxa legal em vigor.',
  },
  en: {
    skipToMenu: 'Skip to menu',
    draftBanner:
      'Draft preview — only visible to restaurant members. Enable publishing in the dashboard to open to the public.',
    languageSelectorLabel: 'Select menu language',
    categoriesNavLabel: 'Menu categories',
    emptyMenuTitle: 'Our menu is being prepared.',
    emptyMenuSubtitle: 'Please check back shortly.',
    priceAriaPrefix: 'Price',
    unavailableBadge: 'Sold out today',
    photoAltPrefix: 'Photo of',
    photoOpenLabel: 'View photo',
    logoAltSuffix: 'logo',
    allergensButton: 'Allergens',
    allergensClose: 'Close',
    houseBadge: 'House special',
    recommendedBadge: 'Recommended',
    newBadge: 'New',
    allergensLegendTitle: 'Allergens',
    allergensLegendNote:
      'If you have any food allergy or intolerance, please inform our staff before ordering.',
    hoursTitle: 'Opening Hours',
    openNowBadge: 'Open now',
    closedNowBadge: 'Closed now',
    closedDayLabel: 'Closed',
    timezoneNote: 'Mainland Portugal time',
    vatIncluded: 'VAT included at the applicable legal rate.',
  },
};
