import type { Json, MenuLocale, TranslationLocale } from '@/types/database';

export interface MenuLocaleOption {
  code: MenuLocale;
  /** Sigla curta do botão da carta («PT ▾»). */
  short: string;
  /** Nome da língua escrito na própria língua (seletor da carta). */
  label: string;
  /** Nome da língua em português (painel do dono). */
  labelPt: string;
  htmlLang: string;
  /** Locale de Open Graph. */
  ogLocale: string;
}

/**
 * Línguas da carta. O português é sempre a primeira e a base; as outras ligam-se nas
 * Definições. Para juntar uma língua nova: acrescentá-la aqui, ao tipo `MenuLocale` e aos
 * textos fixos (MENU_UI_STRINGS, alergénios, selos, dias da semana). O TypeScript avisa do
 * que falta.
 */
export const MENU_LOCALE_OPTIONS: readonly MenuLocaleOption[] = [
  {
    code: 'pt',
    short: 'PT',
    label: 'Português',
    labelPt: 'Português',
    htmlLang: 'pt-PT',
    ogLocale: 'pt_PT',
  },
  {
    code: 'en',
    short: 'EN',
    label: 'English',
    labelPt: 'Inglês',
    htmlLang: 'en',
    ogLocale: 'en_GB',
  },
  {
    code: 'es',
    short: 'ES',
    label: 'Español',
    labelPt: 'Espanhol',
    htmlLang: 'es',
    ogLocale: 'es_ES',
  },
  {
    code: 'fr',
    short: 'FR',
    label: 'Français',
    labelPt: 'Francês',
    htmlLang: 'fr',
    ogLocale: 'fr_FR',
  },
  {
    code: 'de',
    short: 'DE',
    label: 'Deutsch',
    labelPt: 'Alemão',
    htmlLang: 'de',
    ogLocale: 'de_DE',
  },
  {
    code: 'it',
    short: 'IT',
    label: 'Italiano',
    labelPt: 'Italiano',
    htmlLang: 'it',
    ogLocale: 'it_IT',
  },
];

export const MENU_LOCALES: readonly MenuLocale[] = MENU_LOCALE_OPTIONS.map((o) => o.code);

/** Línguas que o dono pode ligar (todas menos o português, que está sempre). */
export const TRANSLATION_LOCALES: readonly TranslationLocale[] = MENU_LOCALES.filter(
  (code): code is TranslationLocale => code !== 'pt',
);

const OPTION_BY_CODE = new Map(MENU_LOCALE_OPTIONS.map((o) => [o.code, o]));

export function getMenuLocaleOption(code: MenuLocale): MenuLocaleOption {
  return OPTION_BY_CODE.get(code) ?? MENU_LOCALE_OPTIONS[0]!;
}

export function isTranslationLocale(value: unknown): value is TranslationLocale {
  return typeof value === 'string' && (TRANSLATION_LOCALES as readonly string[]).includes(value);
}

/** Lista limpa de línguas extra: só códigos válidos, sem repetidos, na ordem canónica. */
export function normalizeTranslationLocales(raw: unknown): TranslationLocale[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const wanted = new Set(
    raw.filter((v): v is string => typeof v === 'string').map((v) => v.trim().toLowerCase()),
  );
  return TRANSLATION_LOCALES.filter((code) => wanted.has(code));
}

/** Línguas que aparecem no seletor da carta: português primeiro, depois as ativas. */
export function menuLocalesFor(languages: readonly TranslationLocale[]): MenuLocale[] {
  return ['pt', ...normalizeTranslationLocales(languages)];
}

export interface LocalizedTextFields {
  name?: string;
  description?: string;
}

export type TranslationsMap = Partial<Record<MenuLocale, LocalizedTextFields>>;

/** Texto escrito pelo dono para uma língua (vazio = sem tradução). */
export type TranslationInput = { name?: string | null; description?: string | null };
export type TranslationInputs = Partial<Record<TranslationLocale, TranslationInput>>;

/**
 * Língua pedida em `?lang=`, se estiver ativa; senão português.
 * `enabled` aceita a lista de línguas ativas, ou um boolean (formato antigo: true = inglês).
 */
export function resolveMenuLocale(
  rawLang: string | string[] | undefined | null,
  enabled: boolean | readonly TranslationLocale[],
): MenuLocale {
  const active: readonly TranslationLocale[] =
    enabled === true ? ['en'] : enabled === false ? [] : enabled;
  if (active.length === 0) {
    return 'pt';
  }
  const candidate = (Array.isArray(rawLang) ? rawLang[0] : rawLang)?.trim().toLowerCase();
  if (isTranslationLocale(candidate) && active.includes(candidate)) {
    return candidate;
  }
  return 'pt';
}

export function localeToHtmlLang(locale: MenuLocale): string {
  return getMenuLocaleOption(locale).htmlLang;
}

/** Endereço da carta numa língua (português = sem `?lang`). */
export function menuLocaleHref(baseUrl: string, locale: MenuLocale): string {
  return locale === 'pt' ? baseUrl : `${baseUrl}?lang=${locale}`;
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

function toJsonFields(fields: LocalizedTextFields | undefined): Json | null {
  const name = fields?.name?.trim() ?? '';
  const description = fields?.description?.trim() ?? '';
  if (!name && !description) {
    return null;
  }
  return {
    ...(name ? { name } : {}),
    ...(description ? { description } : {}),
  };
}

/**
 * Junta o que o dono escreveu às traduções que já existiam.
 * - Cada língua enviada substitui a anterior (texto vazio apaga essa tradução).
 * - Línguas não enviadas ficam como estavam: desligar o espanhol nas Definições não apaga
 *   o que já foi traduzido, e volta a aparecer se o ligar outra vez.
 * - Um campo não enviado (`undefined`) mantém o valor antigo; útil para formulários que só
 *   têm descrição (ex.: o restaurante).
 */
export function buildTranslationsJson(
  existingRaw: Json | null | undefined,
  inputs: TranslationInputs,
): Json {
  const current = parseTranslationsJson(existingRaw);
  const merged: Record<string, Json> = {};

  for (const locale of MENU_LOCALES) {
    let fields = current[locale];
    if (locale !== 'pt' && locale in inputs) {
      const input = inputs[locale] ?? {};
      fields = {
        name: input.name === undefined ? fields?.name : (input.name ?? ''),
        description:
          input.description === undefined ? fields?.description : (input.description ?? ''),
      };
    }
    const json = toJsonFields(fields);
    if (json) {
      merged[locale] = json;
    }
  }

  return merged;
}

/** @deprecated Use buildTranslationsJson. Mantido para chamadas antigas (só inglês). */
export function buildEnglishTranslationsJson(
  existingRaw: Json | null | undefined,
  input: { nameEn?: string | null | undefined; descriptionEn?: string | null | undefined },
): Json {
  return buildTranslationsJson(existingRaw, {
    en: {
      name: input.nameEn ?? '',
      description: input.descriptionEn ?? '',
    },
  });
}

/**
 * Lê do formulário as traduções (`name_es`, `description_es`, …).
 * Campo que não vem no formulário fica `undefined` (= manter o que havia); campo vazio apaga.
 * Aceita também `nameEn` / `descriptionEn` de formulários antigos.
 */
export function readTranslationInputs(
  formData: FormData,
  locales: readonly TranslationLocale[],
  fields: readonly (keyof LocalizedTextFields)[] = ['name', 'description'],
): TranslationInputs {
  const read = (key: string): string | undefined => {
    const value = formData.get(key);
    return typeof value === 'string' ? value : undefined;
  };
  const result: TranslationInputs = {};
  for (const locale of locales) {
    const legacySuffix = locale === 'en' ? 'En' : null;
    const entry: TranslationInput = {};
    let sent = false;
    for (const field of fields) {
      const value =
        read(`${field}_${locale}`) ?? (legacySuffix ? read(`${field}${legacySuffix}`) : undefined);
      if (value !== undefined) {
        entry[field] = value;
        sent = true;
      }
    }
    if (sent) {
      result[locale] = entry;
    }
  }
  return result;
}

/** Fica só com as línguas ativas (o resto do pedido é ignorado e não mexe no que está gravado). */
export function pickTranslationInputs(
  inputs: TranslationInputs | Record<string, TranslationInput | undefined>,
  locales: readonly TranslationLocale[],
): TranslationInputs {
  const result: TranslationInputs = {};
  for (const locale of locales) {
    const entry = (inputs as Record<string, TranslationInput | undefined>)[locale];
    if (entry) {
      result[locale] = entry;
    }
  }
  return result;
}

/** true quando o texto existe nessa língua (ou quando o português está vazio: nada a traduzir). */
export function hasTranslation(
  basePtValue: string | null | undefined,
  translationsRaw: Json | null | undefined,
  field: keyof LocalizedTextFields,
  locale: TranslationLocale,
): boolean {
  if (!basePtValue?.trim()) {
    return true;
  }
  return Boolean(parseTranslationsJson(translationsRaw)[locale]?.[field]);
}

export interface TranslatableItem {
  name: string | null;
  description?: string | null;
  translations: Json | null | undefined;
}

/**
 * Prato/categoria traduzido numa língua: o nome e a descrição que existem em português
 * também existem nessa língua. É a mesma regra do ponto nos separadores do formulário.
 */
export function isItemTranslated(item: TranslatableItem, locale: TranslationLocale): boolean {
  return (
    hasTranslation(item.name, item.translations, 'name', locale) &&
    hasTranslation(item.description, item.translations, 'description', locale)
  );
}

/** Quantos pratos/categorias ainda têm texto por traduzir para `locale`. */
export function countMissingTranslations(
  items: readonly TranslatableItem[],
  locale: TranslationLocale,
): number {
  return items.filter((item) => !isItemTranslated(item, locale)).length;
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
  /** Título da página (`<title>`): «Nome — Ementa». */
  menuWord: string;
  /** Descrição por omissão quando o restaurante não tem descrição. */
  defaultDescription: (restaurantName: string) => string;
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
    menuWord: 'Ementa',
    defaultDescription: (name) => `Consulte a carta digital atualizada de ${name}.`,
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
    menuWord: 'Menu',
    defaultDescription: (name) => `Explore the digital menu of ${name}.`,
  },
  es: {
    skipToMenu: 'Saltar a la carta',
    draftBanner:
      'Vista previa del borrador: solo visible para los miembros del restaurante. Activa la publicación en el panel para abrirla al público.',
    languageSelectorLabel: 'Seleccionar idioma de la carta',
    categoriesNavLabel: 'Secciones de la carta',
    emptyMenuTitle: 'Estamos preparando nuestra carta.',
    emptyMenuSubtitle: 'Vuelve a consultarla en unos momentos.',
    priceAriaPrefix: 'Precio',
    unavailableBadge: 'Agotado hoy',
    photoAltPrefix: 'Foto de',
    photoOpenLabel: 'Ver foto',
    logoAltSuffix: 'logotipo',
    allergensButton: 'Alérgenos',
    allergensClose: 'Cerrar',
    houseBadge: 'De la casa',
    recommendedBadge: 'Recomendado',
    newBadge: 'Nuevo',
    allergensLegendTitle: 'Alérgenos',
    allergensLegendNote:
      'Si tienes alguna alergia o intolerancia alimentaria, consulta siempre a nuestro personal antes de pedir.',
    hoursTitle: 'Horario',
    openNowBadge: 'Abierto ahora',
    closedNowBadge: 'Cerrado ahora',
    closedDayLabel: 'Cerrado',
    timezoneNote: 'Hora de Portugal continental',
    vatIncluded: 'IVA incluido al tipo legal vigente.',
    menuWord: 'Carta',
    defaultDescription: (name) => `Consulta la carta digital de ${name}.`,
  },
  fr: {
    skipToMenu: 'Aller au menu',
    draftBanner:
      'Aperçu du brouillon — visible uniquement par les membres du restaurant. Activez la publication dans le tableau de bord pour l’ouvrir au public.',
    languageSelectorLabel: 'Choisir la langue du menu',
    categoriesNavLabel: 'Rubriques du menu',
    emptyMenuTitle: 'Notre menu est en préparation.',
    emptyMenuSubtitle: 'Revenez dans quelques instants.',
    priceAriaPrefix: 'Prix',
    unavailableBadge: 'Épuisé aujourd’hui',
    photoAltPrefix: 'Photo de',
    photoOpenLabel: 'Voir la photo',
    logoAltSuffix: 'logo',
    allergensButton: 'Allergènes',
    allergensClose: 'Fermer',
    houseBadge: 'Maison',
    recommendedBadge: 'Recommandé',
    newBadge: 'Nouveau',
    allergensLegendTitle: 'Allergènes',
    allergensLegendNote:
      'En cas d’allergie ou d’intolérance alimentaire, demandez toujours à notre équipe avant de commander.',
    hoursTitle: 'Horaires d’ouverture',
    openNowBadge: 'Ouvert',
    closedNowBadge: 'Fermé',
    closedDayLabel: 'Fermé',
    timezoneNote: 'Heure du Portugal continental',
    vatIncluded: 'TVA incluse au taux légal en vigueur.',
    menuWord: 'Menu',
    defaultDescription: (name) => `Découvrez le menu numérique de ${name}.`,
  },
  de: {
    skipToMenu: 'Zur Speisekarte springen',
    draftBanner:
      'Entwurfsvorschau – nur für Mitglieder des Restaurants sichtbar. Aktivieren Sie die Veröffentlichung im Dashboard, um sie öffentlich zu machen.',
    languageSelectorLabel: 'Sprache der Speisekarte wählen',
    categoriesNavLabel: 'Bereiche der Speisekarte',
    emptyMenuTitle: 'Unsere Speisekarte wird gerade vorbereitet.',
    emptyMenuSubtitle: 'Bitte schauen Sie in Kürze wieder vorbei.',
    priceAriaPrefix: 'Preis',
    unavailableBadge: 'Heute ausverkauft',
    photoAltPrefix: 'Foto von',
    photoOpenLabel: 'Foto ansehen',
    logoAltSuffix: 'Logo',
    allergensButton: 'Allergene',
    allergensClose: 'Schließen',
    houseBadge: 'Hausgericht',
    recommendedBadge: 'Empfohlen',
    newBadge: 'Neu',
    allergensLegendTitle: 'Allergene',
    allergensLegendNote:
      'Bei Lebensmittelallergien oder -unverträglichkeiten fragen Sie bitte vor der Bestellung unser Personal.',
    hoursTitle: 'Öffnungszeiten',
    openNowBadge: 'Jetzt geöffnet',
    closedNowBadge: 'Jetzt geschlossen',
    closedDayLabel: 'Geschlossen',
    timezoneNote: 'Uhrzeit auf dem portugiesischen Festland',
    vatIncluded: 'Inklusive MwSt. zum gesetzlichen Satz.',
    menuWord: 'Speisekarte',
    defaultDescription: (name) => `Entdecken Sie die digitale Speisekarte von ${name}.`,
  },
  it: {
    skipToMenu: 'Vai al menu',
    draftBanner:
      'Anteprima della bozza — visibile solo ai membri del ristorante. Attiva la pubblicazione nel pannello per renderla pubblica.',
    languageSelectorLabel: 'Scegli la lingua del menu',
    categoriesNavLabel: 'Sezioni del menu',
    emptyMenuTitle: 'Il nostro menu è in preparazione.',
    emptyMenuSubtitle: 'Torna a trovarci tra poco.',
    priceAriaPrefix: 'Prezzo',
    unavailableBadge: 'Esaurito oggi',
    photoAltPrefix: 'Foto di',
    photoOpenLabel: 'Vedi la foto',
    logoAltSuffix: 'logo',
    allergensButton: 'Allergeni',
    allergensClose: 'Chiudi',
    houseBadge: 'Della casa',
    recommendedBadge: 'Consigliato',
    newBadge: 'Novità',
    allergensLegendTitle: 'Allergeni',
    allergensLegendNote:
      'In caso di allergie o intolleranze alimentari, chiedi sempre al nostro personale prima di ordinare.',
    hoursTitle: 'Orari',
    openNowBadge: 'Aperto ora',
    closedNowBadge: 'Chiuso ora',
    closedDayLabel: 'Chiuso',
    timezoneNote: 'Ora del Portogallo continentale',
    vatIncluded: 'IVA inclusa all’aliquota di legge in vigore.',
    menuWord: 'Menu',
    defaultDescription: (name) => `Scopri il menu digitale di ${name}.`,
  },
};
