import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const view = readFileSync(resolve(__dirname, '..', 'src/components/menu/public-menu-view.tsx'), 'utf8');
const css = readFileSync(resolve(__dirname, '..', 'src/app/globals.css'), 'utf8');

describe('Seletor PT/EN: longe das barras do browser no telemóvel', () => {
  it('fica por baixo do nome do restaurante, e não no canto de cima', () => {
    const title = view.indexOf('className="menu-header-title"');
    const selector = view.indexOf('className="menu-lang"');
    expect(title).toBeGreaterThan(-1);
    expect(selector).toBeGreaterThan(title);
  });

  it('é centrado (sem margem a empurrá-lo para o canto)', () => {
    const rule = css.match(/\.menu-lang\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(rule).toMatch(/margin:\s*16px auto 0/);
  });
});
