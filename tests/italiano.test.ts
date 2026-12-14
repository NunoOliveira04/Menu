import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { EU_ALLERGENS } from '@/lib/modules/allergens';
import { DISH_HIGHLIGHTS } from '@/lib/modules/highlights';
import { MENU_UI_STRINGS, menuLocalesFor } from '@/lib/modules/i18n';
import { WEEKDAY_LABELS } from '@/lib/modules/hours';

const view = readFileSync(resolve(__dirname, '../src/components/menu/public-menu-view.tsx'), 'utf8');

describe('italiano e preço a zero', () => {
  it('o italiano é uma língua da carta, com todos os textos fixos', () => {
    expect(menuLocalesFor(['it'])).toEqual(['pt', 'it']);
    expect(Object.keys(MENU_UI_STRINGS.it)).toEqual(Object.keys(MENU_UI_STRINGS.pt));
    expect(WEEKDAY_LABELS.it).toHaveLength(7);
  });

  it('alergénios e selos têm tradução italiana', () => {
    for (const allergen of EU_ALLERGENS) {
      expect(allergen.label.it.length).toBeGreaterThan(0);
    }
    for (const highlight of DISH_HIGHLIGHTS) {
      expect(highlight.label.it.length).toBeGreaterThan(0);
    }
  });

  it('um prato com preço 0 não mostra «0,00 €» (preço segundo o mercado)', () => {
    expect(view).toContain('dish.price_cents > 0 && (');
  });
});
