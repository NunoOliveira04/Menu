import { getPublicAppOrigin } from '@/lib/utils/url';

/** Dados do site usados no SEO (robots, sitemap, dados estruturados e llms.txt). */
export const SITE_NAME = 'O Seu Menu';

export const SITE_DESCRIPTION =
  'Carta digital com QR code para restaurantes em Portugal: em português e inglês, com alergénios, fotos e pratos esgotados. Mude preços e pratos em segundos no telemóvel, sem reimprimir nada.';

/** Slug da carta de exemplo: fica fora do Google e do sitemap (não é um restaurante real). */
export const DEMO_SLUG = 'demo';

/**
 * Cartas que ficam fora do Google (sem índice, sem sitemap, sem dados estruturados), mas continuam
 * acessíveis por link. Ex.: uma carta montada para mostrar a um restaurante antes de ele aceitar.
 * Liga-se com `settings.hideFromSearch = true` na base de dados.
 */
export function isHiddenFromSearch(settings: unknown): boolean {
  return (
    typeof settings === 'object' &&
    settings !== null &&
    !Array.isArray(settings) &&
    (settings as Record<string, unknown>).hideFromSearch === true
  );
}

/** Uma carta só entra no Google se estiver publicada, não for a demo nem estiver escondida. */
export function isIndexableMenu(restaurant: {
  slug: string;
  published: boolean;
  settings: unknown;
}): boolean {
  return (
    restaurant.published &&
    restaurant.slug !== DEMO_SLUG &&
    !isHiddenFromSearch(restaurant.settings)
  );
}

export function siteOrigin(): string {
  return getPublicAppOrigin();
}

/** Robôs das IAs que podem ler o site (para recomendarem o O Seu Menu). */
export const AI_CRAWLERS = [
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'ClaudeBot',
  'Claude-User',
  'Claude-SearchBot',
  'PerplexityBot',
  'Perplexity-User',
  'Google-Extended',
  'Applebot-Extended',
  'CCBot',
] as const;
