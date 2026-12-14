import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MENU_LOCALES, MENU_LOCALE_OPTIONS } from '@/lib/modules/i18n';

const read = (path: string) => readFileSync(resolve(__dirname, '..', path), 'utf8');
const view = read('src/components/menu/public-menu-view.tsx');
const menu = read('src/components/menu/language-menu.tsx');
const css = read('src/app/globals.css');

function ruleBody(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`))?.[1] ?? '';
}

describe('Seletor de línguas da carta', () => {
  it('fica em cima à direita, antes do logótipo e do nome', () => {
    const selector = view.indexOf('variant="header"');
    expect(selector).toBeGreaterThan(-1);
    expect(selector).toBeLessThan(view.indexOf('className="menu-header-inner"'));
    expect(ruleBody('.menu-lang--header')).toMatch(/margin:\s*20px 16px 0 auto/);
  });

  it('também aparece na ponta da barra das secções (para mudar a meio da carta)', () => {
    expect(view).toContain('variant="nav"');
    expect(menu).toContain('[data-lang-menu="header"]');
  });

  it('é um botão que abre a lista de todas as línguas, escritas na própria língua', () => {
    expect(menu).toContain('aria-expanded={open}');
    // Só mostra as línguas que o restaurante ligou nas Definições.
    expect(menu).toContain('MENU_LOCALE_OPTIONS.filter((option) => locales.includes(option.code))');
    expect(view).toContain('locales={menuLocales}');
    expect(MENU_LOCALE_OPTIONS.map((option) => option.code)).toEqual([...MENU_LOCALES]);
    expect(MENU_LOCALE_OPTIONS.map((option) => option.label)).toEqual([
      'Português',
      'English',
      'Español',
      'Français',
      'Deutsch',
      'Italiano',
    ]);
  });

  it('fecha ao tocar fora ou com Esc', () => {
    expect(menu).toContain("addEventListener('pointerdown'");
    expect(menu).toContain("event.key === 'Escape'");
  });
});
