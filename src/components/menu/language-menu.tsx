'use client';

import { Check, ChevronDown, Globe } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { MENU_LOCALE_OPTIONS } from '@/lib/modules/i18n';
import type { MenuLocale } from '@/types/database';

interface LanguageMenuProps {
  slug: string;
  current: MenuLocale;
  /** Línguas ativas do restaurante (português primeiro). */
  locales: readonly MenuLocale[];
  label: string;
  /** `header`: em cima à direita, no topo da carta. */
  variant: 'header';
}

/**
 * Seletor de línguas da carta: um botão «🌐 PT ▾» que abre a lista de línguas.
 * Dá para qualquer número de línguas: mostra só as que o restaurante ligou nas Definições.
 */
export function LanguageMenu({ slug, current, locales, label, variant }: LanguageMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const currentOption = MENU_LOCALE_OPTIONS.find((option) => option.code === current) ?? {
    short: current.toUpperCase(),
    label: current,
  };

  // Fecha ao tocar fora ou com Esc.
  useEffect(() => {
    if (!open) return;
    function handlePointer(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener('pointerdown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`menu-lang menu-lang--${variant}`} data-lang-menu={variant}>
      <button
        ref={buttonRef}
        type="button"
        className="menu-lang-button"
        aria-label={`${label}: ${currentOption.label}`}
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((value) => !value)}
      >
        <Globe aria-hidden="true" className="menu-lang-icon" />
        <span>{currentOption.short}</span>
        <ChevronDown aria-hidden="true" className="menu-lang-chevron" />
      </button>

      {open && (
        <ul id={listId} className="menu-lang-list" aria-label={label}>
          {MENU_LOCALE_OPTIONS.filter((option) => locales.includes(option.code)).map((option) => {
            const isCurrent = option.code === current;
            return (
              <li key={option.code}>
                <Link
                  href={option.code === 'pt' ? `/${slug}` : `/${slug}?lang=${option.code}`}
                  hrefLang={option.htmlLang}
                  lang={option.htmlLang}
                  aria-current={isCurrent ? 'page' : undefined}
                  onClick={() => setOpen(false)}
                >
                  <span>{option.label}</span>
                  {isCurrent && <Check aria-hidden="true" className="menu-lang-check" />}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
