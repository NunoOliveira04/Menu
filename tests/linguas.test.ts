import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetUser = vi.fn();
const mockFrom = vi.fn();

vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
    rpc: vi.fn(),
    storage: { from: vi.fn(() => ({ upload: vi.fn(), remove: vi.fn() })) },
  })),
}));

import { updateDishAction } from '@/app/actions/dishes';
import { updateRestaurantAction } from '@/app/actions/restaurant';
import { INITIAL_ACTION_STATE } from '@/app/actions/types';
import { MissingTranslationsNotice } from '@/components/dashboard/menu-manager';
import { TranslationTabs } from '@/components/dashboard/translation-tabs';
import { parseRestaurantSettings } from '@/lib/auth/access';
import { EU_ALLERGENS } from '@/lib/modules/allergens';
import { DISH_HIGHLIGHTS } from '@/lib/modules/highlights';
import { WEEKDAY_LABELS, formatNextOpening } from '@/lib/modules/hours';
import {
  buildTranslationsJson,
  countMissingTranslations,
  hasTranslation,
  isItemTranslated,
  MENU_LOCALES,
  MENU_UI_STRINGS,
  menuLocalesFor,
  normalizeTranslationLocales,
  parseTranslationsJson,
  pickTranslationInputs,
  readTranslationInputs,
  resolveLocalizedField,
  resolveMenuLocale,
  TRANSLATION_LOCALES,
} from '@/lib/modules/i18n';
import { createDishSchema } from '@/lib/validations/schemas';
import type { CategoryRow, DishRow } from '@/types/database';

const USER_ID = '99999999-9999-4999-8999-999999999999';
const RESTAURANT_ID = '11111111-1111-4111-8111-111111111111';
const CATEGORY_ID = '22222222-2222-4222-8222-222222222201';
const DISH_ID = '33333333-3333-4333-8333-333333333301';

describe('Línguas da carta: modelo de dados', () => {
  it('lê a lista `settings.languages` (válida, sem repetidos, na ordem certa)', () => {
    const settings = parseRestaurantSettings({
      modules: { languages: false },
      languages: ['fr', 'es', 'es', 'xx', 'pt', 'EN'],
    });
    expect(settings.languages).toEqual(['en', 'es', 'fr']);
    expect(settings.modules.languages).toBe(true);
  });

  it('cartas antigas: o interruptor `modules.languages: true` quer dizer inglês', () => {
    expect(parseRestaurantSettings({ modules: { languages: true } }).languages).toEqual(['en']);
    expect(parseRestaurantSettings({ modules: { languages: false } }).languages).toEqual([]);
    // A lista manda quando existe, mesmo vazia.
    const off = parseRestaurantSettings({ modules: { languages: true }, languages: [] });
    expect(off.languages).toEqual([]);
    expect(off.modules.languages).toBe(false);
  });

  it('o português é sempre a primeira língua da carta', () => {
    expect(menuLocalesFor(['de', 'es'])).toEqual(['pt', 'es', 'de']);
    expect(menuLocalesFor([])).toEqual(['pt']);
    expect(normalizeTranslationLocales('en')).toEqual([]);
  });

  it('a carta só abre numa língua se ela estiver ativa', () => {
    expect(resolveMenuLocale('es', ['en', 'es'])).toBe('es');
    expect(resolveMenuLocale(' ES ', ['es'])).toBe('es');
    expect(resolveMenuLocale('fr', ['en', 'es'])).toBe('pt');
    expect(resolveMenuLocale('pt', ['en'])).toBe('pt');
    expect(resolveMenuLocale('es', [])).toBe('pt');
  });

  it('guardar traduções: substitui as línguas enviadas e mantém as outras', () => {
    const existing = {
      en: { name: 'Old cod', description: 'Old desc' },
      fr: { name: 'Morue' },
    };
    const next = buildTranslationsJson(existing, {
      en: { name: 'Roasted cod', description: '' },
      es: { name: '  Bacalao asado  ' },
    });
    expect(next).toEqual({
      en: { name: 'Roasted cod' },
      es: { name: 'Bacalao asado' },
      fr: { name: 'Morue' },
    });
  });

  it('campo que não vem no formulário mantém o valor; campo vazio apaga', () => {
    const existing = { es: { name: 'Bacalao', description: 'Con borona' } };
    expect(buildTranslationsJson(existing, { es: { description: 'Nueva' } })).toEqual({
      es: { name: 'Bacalao', description: 'Nueva' },
    });
    expect(buildTranslationsJson(existing, { es: { name: '', description: '' } })).toEqual({});
  });

  it('lê `name_es` / `description_es` do formulário (e `nameEn` dos formulários antigos)', () => {
    const fd = new FormData();
    fd.set('name_es', 'Bacalao');
    fd.set('description_es', '');
    fd.set('nameEn', 'Cod');
    const inputs = readTranslationInputs(fd, TRANSLATION_LOCALES);
    expect(inputs).toEqual({
      en: { name: 'Cod' },
      es: { name: 'Bacalao', description: '' },
    });
    // Só ficam as línguas ativas.
    expect(pickTranslationInputs(inputs, ['es'])).toEqual({
      es: { name: 'Bacalao', description: '' },
    });
  });

  it('conta as traduções em falta: nome ou descrição (texto vazio em português não conta)', () => {
    const items = [
      { name: 'Bacalhau', translations: { es: { name: 'Bacalao' } } },
      { name: 'Caldo verde', translations: {} },
      { name: 'Polvo', translations: { es: { description: 'Sólo descripción' } } },
      { name: '', translations: {} },
      // Nome traduzido mas a descrição não: ainda falta.
      { name: 'Sopa', description: 'Do dia', translations: { es: { name: 'Sopa' } } },
    ];
    expect(countMissingTranslations(items, 'es')).toBe(3);
    expect(countMissingTranslations(items, 'fr')).toBe(4);
    expect(isItemTranslated(items[0]!, 'es')).toBe(true);
    expect(hasTranslation('Bacalhau', { es: { name: 'Bacalao' } }, 'name', 'es')).toBe(true);
  });

  it('na carta, sem tradução mostra o português (fallback)', () => {
    const translations = { es: { name: 'Bacalao asado' } };
    expect(resolveLocalizedField('Bacalhau assado', translations, 'name', 'es')).toBe(
      'Bacalao asado',
    );
    expect(resolveLocalizedField('Com broa', translations, 'description', 'es')).toBe('Com broa');
    expect(resolveLocalizedField('Bacalhau assado', translations, 'name', 'fr')).toBe(
      'Bacalhau assado',
    );
    expect(parseTranslationsJson({ de: { name: ' Kabeljau ' } })).toEqual({
      de: { name: 'Kabeljau' },
    });
  });

  it('valida o tamanho das traduções com a língua na mensagem', () => {
    const parsed = createDishSchema.safeParse({
      restaurantId: RESTAURANT_ID,
      categoryId: CATEGORY_ID,
      name: 'Bacalhau',
      priceCents: '10',
      translations: { es: { name: 'x'.repeat(121) } },
    });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toBe(
      'O nome em espanhol não pode exceder 120 caracteres.',
    );
  });

  it('todos os textos fixos da carta existem em todas as línguas', () => {
    const keys = Object.keys(MENU_UI_STRINGS.pt);
    for (const locale of MENU_LOCALES) {
      expect(Object.keys(MENU_UI_STRINGS[locale]), locale).toEqual(keys);
      for (const allergen of EU_ALLERGENS) expect(allergen.label[locale]).toBeTruthy();
      for (const highlight of DISH_HIGHLIGHTS) expect(highlight.label[locale]).toBeTruthy();
      expect(WEEKDAY_LABELS[locale]).toHaveLength(7);
    }
    expect(MENU_UI_STRINGS.es.menuWord).toBe('Carta');
    expect(formatNextOpening({ daysFromToday: 1, dayOfWeek: 0, time: '12:00' }, 'es')).toBe(
      'abre mañana a las 12:00',
    );
  });
});

describe('Línguas da carta: formulário por separadores', () => {
  const fields = [
    { key: 'name' as const, label: 'Nome do prato', required: true },
    { key: 'description' as const, label: 'Descrição', multiline: true },
  ];

  it('sem línguas extra: só os campos em português, sem separadores', () => {
    const html = renderToStaticMarkup(
      createElement(TranslationTabs, {
        locales: [],
        fields,
        ptValues: { name: 'Bacalhau' },
        translations: {},
        inputClassName: 'x',
      }),
    );
    expect(html).not.toContain('role="tablist"');
    expect(html).toContain('name="name"');
    expect(html).not.toContain('name_en');
  });

  it('um separador por língua; só a escolhida está à vista; ponto onde falta tradução', () => {
    const html = renderToStaticMarkup(
      createElement(TranslationTabs, {
        locales: ['en', 'es'],
        fields,
        ptValues: { name: 'Bacalhau', description: 'Com broa' },
        translations: { en: { name: 'Cod', description: 'With cornbread' } },
        inputClassName: 'x',
      }),
    );
    expect(html.match(/role="tab"/g)).toHaveLength(3);
    expect(html).toContain('Português');
    expect(html).toContain('Inglês');
    expect(html).toContain('Espanhol');
    // Todos os campos vão no formulário (escondidos nos outros separadores).
    for (const name of ['name', 'description', 'name_en', 'description_en', 'name_es']) {
      expect(html).toContain(`name="${name}"`);
    }
    expect(html.match(/role="tabpanel"[^>]*hidden/g)).toHaveLength(2);
    // Só o espanhol está por traduzir.
    expect(html.match(/data-missing-dot/g)).toHaveLength(1);
    expect(html).toContain('Espanhol<span aria-hidden="true" data-missing-dot');
    // Nos separadores de tradução, o português aparece como ajuda.
    expect(html).toContain('Em português: <span class="text-stone-700">Bacalhau</span>');
    expect(html).toContain('Nome do prato em espanhol');
  });

  it('a lista avisa quantas traduções faltam em cada língua', () => {
    const categories = [{ name: 'Peixe', translations: { es: { name: 'Pescado' } } }];
    const dishes = [
      { name: 'Bacalhau', translations: {} },
      { name: 'Polvo', translations: { en: { name: 'Octopus' } } },
    ];
    const html = renderToStaticMarkup(
      createElement(MissingTranslationsNotice, {
        categories: categories as unknown as CategoryRow[],
        dishes: dishes as unknown as DishRow[],
        languages: ['en', 'es'],
      }),
    );
    expect(html).toContain('Faltam 2 traduções em inglês.');
    expect(html).toContain('Faltam 2 traduções em espanhol.');

    const none = renderToStaticMarkup(
      createElement(MissingTranslationsNotice, {
        categories: [],
        dishes: dishes as unknown as DishRow[],
        languages: [],
      }),
    );
    expect(none).toBe('');
  });

  it('as Definições têm a secção «Línguas da carta» com uma caixa por língua', () => {
    const source = readFileSync(
      resolve(__dirname, '..', 'src/components/dashboard/restaurant-settings-form.tsx'),
      'utf8',
    );
    expect(source).toContain('title="Línguas da carta"');
    expect(source).toContain('name="languages_submitted"');
    expect(source).toContain('TRANSLATION_LOCALES.map');
    expect(source).not.toContain('Versão em inglês');
  });
});

function ownerMembership() {
  return {
    select: () => ({
      eq: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: { role: 'owner' }, error: null }),
        }),
      }),
    }),
  };
}

describe('Línguas da carta: gravar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({
      data: { user: { id: USER_ID, email: 'dono@tasca.pt' } },
      error: null,
    });
  });

  it('updateDishAction grava as línguas ativas e não mexe nas desligadas', async () => {
    const mockUpdateEqRestaurant = vi.fn(async () => ({ error: null }));
    const mockUpdate = vi.fn(() => ({ eq: () => ({ eq: mockUpdateEqRestaurant }) }));

    mockFrom.mockImplementation((table: string) => {
      if (table === 'restaurant_members') return ownerMembership();
      if (table === 'restaurants') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  slug: 'tasca',
                  settings: { modules: { languages: true }, languages: ['en', 'es'] },
                },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'dishes') {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    photo_url: null,
                    translations: { en: { name: 'Old cod' }, fr: { name: 'Morue' } },
                    allergens: [],
                    highlight: null,
                  },
                  error: null,
                }),
              }),
            }),
          }),
          update: mockUpdate,
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    });

    const fd = new FormData();
    fd.set('restaurantId', RESTAURANT_ID);
    fd.set('dishId', DISH_ID);
    fd.set('categoryId', CATEGORY_ID);
    fd.set('name', 'Bacalhau assado');
    fd.set('price', '18,50');
    fd.set('available', 'on');
    fd.set('name_en', 'Roasted cod');
    fd.set('description_en', '');
    fd.set('name_es', 'Bacalao asado');
    fd.set('description_es', '');
    // O francês está desligado: o que vier no pedido é ignorado e o texto antigo fica.
    fd.set('name_fr', 'Forjado');

    const result = await updateDishAction(INITIAL_ACTION_STATE, fd);
    expect(result.status).toBe('success');
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        translations: {
          en: { name: 'Roasted cod' },
          es: { name: 'Bacalao asado' },
          fr: { name: 'Morue' },
        },
      }),
    );
  });

  it('updateRestaurantAction grava a lista de línguas e mantém modules.languages coerente', async () => {
    const mockUpdate = vi.fn(() => ({ eq: async () => ({ error: null }) }));

    mockFrom.mockImplementation((table: string) => {
      if (table === 'restaurant_members') return ownerMembership();
      if (table === 'restaurants') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: RESTAURANT_ID,
                  slug: 'tasca',
                  published: true,
                  style: 'classico',
                  settings: { modules: { languages: true } },
                  translations: { en: { description: 'Old' }, de: { description: 'Alt' } },
                },
                error: null,
              }),
            }),
          }),
          update: mockUpdate,
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    });

    const fd = new FormData();
    fd.set('restaurantId', RESTAURANT_ID);
    fd.set('name', 'Tasca do Zé');
    fd.set('slug', 'tasca');
    fd.set('description', 'Cozinha portuguesa.');
    fd.set('languages_submitted', '1');
    fd.append('languages', 'es');
    fd.append('languages', 'en');
    fd.append('languages', 'klingon');
    fd.set('description_en', 'Portuguese cooking.');
    fd.set('description_es', 'Cocina portuguesa.');

    const result = await updateRestaurantAction(INITIAL_ACTION_STATE, fd);
    expect(result.status).toBe('success');

    const payload = (mockUpdate.mock.calls[0] as unknown as [Record<string, unknown>])[0];
    expect(payload.settings).toMatchObject({
      modules: { languages: true },
      languages: ['en', 'es'],
    });
    expect(payload.translations).toEqual({
      en: { description: 'Portuguese cooking.' },
      es: { description: 'Cocina portuguesa.' },
      de: { description: 'Alt' },
    });
  });

  it('desligar todas as línguas guarda lista vazia (e não apaga as traduções)', async () => {
    const mockUpdate = vi.fn(() => ({ eq: async () => ({ error: null }) }));
    const translations = { en: { description: 'Old' } };
    mockFrom.mockImplementation((table: string) => {
      if (table === 'restaurant_members') return ownerMembership();
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                id: RESTAURANT_ID,
                slug: 'tasca',
                published: true,
                style: 'classico',
                settings: { languages: ['en'] },
                translations,
              },
              error: null,
            }),
          }),
        }),
        update: mockUpdate,
      };
    });

    const fd = new FormData();
    fd.set('restaurantId', RESTAURANT_ID);
    fd.set('name', 'Tasca do Zé');
    fd.set('slug', 'tasca');
    fd.set('languages_submitted', '1');

    const result = await updateRestaurantAction(INITIAL_ACTION_STATE, fd);
    expect(result.status).toBe('success');
    const payload = (mockUpdate.mock.calls[0] as unknown as [Record<string, unknown>])[0];
    expect(payload.settings).toMatchObject({ modules: { languages: false }, languages: [] });
    expect(payload.translations).toEqual(translations);
  });
});
