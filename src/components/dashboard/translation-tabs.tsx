'use client';

import { useId, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  getMenuLocaleOption,
  type LocalizedTextFields,
  type TranslationsMap,
} from '@/lib/modules/i18n';
import type { MenuLocale, TranslationLocale } from '@/types/database';

type FieldKey = keyof LocalizedTextFields;

export interface TranslationFieldConfig {
  key: FieldKey;
  /** Rótulo em português, ex.: «Nome do prato». Nas outras línguas fica «Nome do prato em inglês». */
  label: string;
  /** Caixa de várias linhas (textarea) em vez de uma linha. */
  multiline?: boolean;
  /** Obrigatório em português (as traduções nunca são obrigatórias). */
  required?: boolean;
  /** Exemplo por língua; em falta usa o do português. */
  placeholder?: Partial<Record<MenuLocale, string>>;
  /** Erro do servidor para o campo em português. */
  error?: string;
}

interface TranslationTabsProps {
  /** Línguas extra ativas (Definições → Línguas da carta). Vazio = só português, sem separadores. */
  locales: readonly TranslationLocale[];
  fields: readonly TranslationFieldConfig[];
  /** Texto atual em português. */
  ptValues: LocalizedTextFields;
  /** Traduções já gravadas. */
  translations: TranslationsMap;
  /** Erro do servidor nas traduções (ex.: texto demasiado comprido). */
  translationError?: string;
  /** Classes das caixas de texto, para seguir o estilo do formulário onde está. */
  inputClassName: string;
  labelClassName?: string;
}

/** Nome do campo no formulário: o português mantém `name`/`description`; o resto `name_es`… */
export function translationFieldName(key: FieldKey, locale: MenuLocale): string {
  return locale === 'pt' ? key : `${key}_${locale}`;
}

/**
 * Nome e descrição em várias línguas, num só formulário com separadores em pílula
 * (Português | Inglês | Espanhol…). Só se vê a língua escolhida, por isso o formulário
 * tem sempre o mesmo tamanho, sejam quantas forem as línguas. Os campos das outras
 * línguas ficam no formulário (escondidos), por isso tudo é guardado de uma vez.
 * Um ponto no separador indica que falta a tradução.
 */
export function TranslationTabs({
  locales,
  fields,
  ptValues,
  translations,
  translationError,
  inputClassName,
  labelClassName = 'block text-xs font-medium text-stone-700',
}: TranslationTabsProps) {
  const baseId = useId();
  const allLocales: MenuLocale[] = ['pt', ...locales];
  const [active, setActive] = useState<MenuLocale>('pt');

  // Valores atuais (para os pontos de «falta tradução» e para mostrar o português como ajuda).
  const [values, setValues] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const locale of allLocales) {
      for (const field of fields) {
        const source = locale === 'pt' ? ptValues : translations[locale];
        initial[`${locale}.${field.key}`] = source?.[field.key] ?? '';
      }
    }
    return initial;
  });
  const valueOf = (locale: MenuLocale, key: FieldKey) => values[`${locale}.${key}`] ?? '';

  // Falta tradução quando há texto em português e a língua está vazia.
  const isMissing = (locale: TranslationLocale) =>
    fields.some((field) => valueOf('pt', field.key).trim() && !valueOf(locale, field.key).trim());

  const hasTabs = locales.length > 0;
  const shown = hasTabs && allLocales.includes(active) ? active : 'pt';

  return (
    <div className="space-y-3">
      {hasTabs && (
        <div role="tablist" aria-label="Língua do texto" className="flex flex-wrap gap-1.5">
          {allLocales.map((locale) => {
            const option = getMenuLocaleOption(locale);
            const selected = locale === shown;
            const missing = locale !== 'pt' && isMissing(locale);
            return (
              <button
                key={locale}
                type="button"
                role="tab"
                id={`${baseId}-tab-${locale}`}
                aria-selected={selected}
                aria-controls={`${baseId}-panel-${locale}`}
                onClick={() => setActive(locale)}
                className={`relative inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition ${
                  selected
                    ? 'border-[#B4412A] bg-[#B4412A] text-white'
                    : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50'
                }`}
              >
                {option.labelPt}
                {missing && (
                  <>
                    <span
                      aria-hidden="true"
                      data-missing-dot
                      className={`h-2 w-2 rounded-full ${selected ? 'bg-amber-200' : 'bg-amber-500'}`}
                    />
                    <span className="sr-only">(falta tradução)</span>
                  </>
                )}
              </button>
            );
          })}
        </div>
      )}

      {allLocales.map((locale) => {
        const option = getMenuLocaleOption(locale);
        const isPt = locale === 'pt';
        const languageName = option.labelPt.toLowerCase();
        return (
          <div
            key={locale}
            role={hasTabs ? 'tabpanel' : undefined}
            id={`${baseId}-panel-${locale}`}
            aria-labelledby={hasTabs ? `${baseId}-tab-${locale}` : undefined}
            hidden={locale !== shown}
            className="space-y-3"
          >
            {fields.map((field) => {
              const inputId = `${baseId}-${field.key}-${locale}`;
              const ptText = valueOf('pt', field.key).trim();
              const common = {
                id: inputId,
                name: translationFieldName(field.key, locale),
                lang: option.htmlLang,
                defaultValue: valueOf(locale, field.key),
                placeholder: field.placeholder?.[locale] ?? (isPt ? field.placeholder?.pt : ''),
                required: isPt && field.required,
                className: field.multiline
                  ? `${inputClassName} [field-sizing:content] min-h-[4.5rem] resize-y`
                  : inputClassName,
                onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
                  const next = event.target.value;
                  setValues((prev) => ({ ...prev, [`${locale}.${field.key}`]: next }));
                },
                // O português obrigatório pode estar escondido noutro separador: volta a ele
                // para o browser conseguir mostrar o aviso.
                onInvalid: isPt
                  ? () => {
                      if (shown !== 'pt') flushSync(() => setActive('pt'));
                    }
                  : undefined,
              };
              return (
                <div key={field.key}>
                  <label htmlFor={inputId} className={labelClassName}>
                    {isPt
                      ? `${field.label}${field.required ? ' *' : ''}`
                      : `${field.label} em ${languageName}`}
                  </label>
                  {!isPt && ptText && (
                    <p className="mt-0.5 truncate text-xs text-stone-500" lang="pt-PT">
                      Em português: <span className="text-stone-700">{ptText}</span>
                    </p>
                  )}
                  {field.multiline ? (
                    <textarea rows={2} {...common} />
                  ) : (
                    <input type="text" {...common} />
                  )}
                  {isPt && field.error && (
                    <p className="mt-1 text-xs text-red-600">{field.error}</p>
                  )}
                </div>
              );
            })}
            {!isPt && (
              <p className="text-xs text-stone-500">
                Se deixar em branco, a carta em {languageName} mostra o texto em português.
              </p>
            )}
          </div>
        );
      })}

      {translationError && <p className="text-xs text-red-600">{translationError}</p>}
    </div>
  );
}
