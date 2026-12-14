'use client';

import { useActionState, useEffect, useState, useTransition } from 'react';
import Image from 'next/image';
import {
  ArrowDown,
  ArrowUp,
  Globe,
  ImagePlus,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  createCategoryAction,
  deleteCategoryAction,
  reorderCategoryAction,
  updateCategoryAction,
} from '@/app/actions/categories';
import {
  createDishAction,
  deleteDishAction,
  reorderDishAction,
  toggleDishAvailabilityAction,
  updateDishAction,
} from '@/app/actions/dishes';
import { INITIAL_ACTION_STATE } from '@/app/actions/types';
import { useCompressedPhotoSubmit } from '@/components/dashboard/use-compressed-photo-submit';
import { EU_ALLERGENS } from '@/lib/modules/allergens';
import { DISH_HIGHLIGHTS, getHighlightLabel } from '@/lib/modules/highlights';
import {
  countMissingTranslations,
  getMenuLocaleOption,
  isItemTranslated,
  parseTranslationsJson,
  type TranslatableItem,
} from '@/lib/modules/i18n';
import { TranslationTabs } from '@/components/dashboard/translation-tabs';
import { formatCentsToEuroInput, formatPriceCents } from '@/lib/utils/price';
import type { CategoryRow, DishRow, RestaurantModules, TranslationLocale } from '@/types/database';

const DISH_PHOTO_FIELDS = ['photo'] as const;

const FORM_INPUT =
  'mt-1 block w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-[#B4412A] focus:outline-none';

interface MenuManagerProps {
  restaurantId: string;
  categories: CategoryRow[];
  dishes: DishRow[];
  modules: RestaurantModules;
  /** Línguas extra ativas (Definições → Línguas da carta). */
  languages?: readonly TranslationLocale[];
}

/** Siglas das línguas com texto por traduzir, ex.: «EN, ES». Vazio = tudo traduzido. */
function missingLanguageCodes(
  item: TranslatableItem,
  languages: readonly TranslationLocale[],
): string {
  return languages
    .filter((locale) => !isItemTranslated(item, locale))
    .map((locale) => getMenuLocaleOption(locale).short)
    .join(', ');
}

/**
 * Aviso discreto no topo da lista: «Faltam 3 traduções em inglês.» por língua.
 * Conta as categorias e os pratos com nome ou descrição ainda por traduzir.
 */
export function MissingTranslationsNotice({
  categories,
  dishes,
  languages,
}: {
  categories: readonly CategoryRow[];
  dishes: readonly DishRow[];
  languages: readonly TranslationLocale[];
}) {
  const lines = languages
    .map((locale) => ({
      locale,
      count: countMissingTranslations([...categories, ...dishes], locale),
    }))
    .filter((line) => line.count > 0);

  if (lines.length === 0) {
    return null;
  }

  return (
    <div
      role="status"
      className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900"
    >
      <Globe className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <div className="space-y-0.5">
        {lines.map(({ locale, count }) => (
          <p key={locale}>
            Faltam {count} {count === 1 ? 'tradução' : 'traduções'} em{' '}
            {getMenuLocaleOption(locale).labelPt.toLowerCase()}.
          </p>
        ))}
        <p className="text-amber-800/80">
          Abra «Editar» e escolha a língua no topo do formulário. Até lá, a carta mostra o
          português.
        </p>
      </div>
    </div>
  );
}

export function MenuManager({
  restaurantId,
  categories,
  dishes,
  modules,
  languages = modules.languages ? ['en'] : [],
}: MenuManagerProps) {
  const [showNewCategory, setShowNewCategory] = useState(categories.length === 0);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [addingDishCategoryId, setAddingDishCategoryId] = useState<string | null>(null);
  const [editingDishId, setEditingDishId] = useState<string | null>(null);
  // Prato com o menu «⋯» aberto (subir, descer, apagar).
  const [moreDishId, setMoreDishId] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [isMutating, startTransition] = useTransition();

  function runQuickFormAction(
    action: (fd: FormData) => Promise<{ status: string; message?: string }>,
    fd: FormData,
  ) {
    setFeedbackError(null);
    startTransition(async () => {
      const result = await action(fd);
      if (result.status === 'error' && result.message) {
        setFeedbackError(result.message);
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-[26px] leading-tight text-stone-900">
            Categorias e pratos
          </h2>
          <p className="text-sm text-stone-600">
            Organize as secções da carta, adicione fotografias e marque os pratos esgotados.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowNewCategory((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#B4412A] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_10px_30px_-18px_rgba(43,29,22,0.35)] transition hover:bg-[#9A3722]"
        >
          {showNewCategory ? (
            <>
              <X className="h-4 w-4" aria-hidden="true" />
              Fechar
            </>
          ) : (
            <>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Nova categoria
            </>
          )}
        </button>
      </div>

      {feedbackError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {feedbackError}
        </div>
      )}

      <MissingTranslationsNotice categories={categories} dishes={dishes} languages={languages} />

      {showNewCategory && (
        <CreateCategoryPanel
          restaurantId={restaurantId}
          languages={languages}
          onSuccess={() => setShowNewCategory(false)}
        />
      )}

      {categories.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center">
          <p className="text-lg font-medium text-stone-800">Ainda não tens categorias na ementa</p>
          <p className="mt-1 text-sm text-stone-500">
            Começa por criar secções como &ldquo;Entradas&rdquo;, &ldquo;Pratos Principais&rdquo; ou
            &ldquo;Sobremesas&rdquo;.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {categories.map((category, categoryIdx) => {
            const categoryDishes = dishes.filter((d) => d.category_id === category.id);
            const isEditingCategory = editingCategoryId === category.id;
            const isAddingDish = addingDishCategoryId === category.id;
            const catMissing = missingLanguageCodes(category, languages);

            return (
              <section
                key={category.id}
                aria-label={`Categoria ${category.name}`}
                className="rounded-2xl border border-stone-200 bg-white shadow-[0_10px_30px_-18px_rgba(43,29,22,0.35)]"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-100 p-5">
                  {isEditingCategory ? (
                    <EditCategoryInlineForm
                      restaurantId={restaurantId}
                      category={category}
                      languages={languages}
                      onClose={() => setEditingCategoryId(null)}
                    />
                  ) : (
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-semibold text-stone-900">{category.name}</h3>
                        <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-600">
                          {categoryDishes.length} {categoryDishes.length === 1 ? 'prato' : 'pratos'}
                        </span>
                        {catMissing && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                            <Globe className="h-3 w-3" aria-hidden="true" />
                            Sem tradução: {catMissing}
                          </span>
                        )}
                      </div>
                      {category.description && (
                        <p className="mt-1 text-sm text-stone-600">{category.description}</p>
                      )}
                    </div>
                  )}

                  {!isEditingCategory && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={categoryIdx === 0 || isMutating}
                        onClick={() => {
                          const fd = new FormData();
                          fd.set('restaurantId', restaurantId);
                          fd.set('categoryId', category.id);
                          fd.set('direction', 'up');
                          runQuickFormAction(reorderCategoryAction, fd);
                        }}
                        title="Subir categoria"
                        aria-label={`Mover categoria ${category.name} para cima`}
                        className="rounded-lg border border-stone-200 p-1.5 text-stone-600 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <ArrowUp className="h-4 w-4" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        disabled={categoryIdx === categories.length - 1 || isMutating}
                        onClick={() => {
                          const fd = new FormData();
                          fd.set('restaurantId', restaurantId);
                          fd.set('categoryId', category.id);
                          fd.set('direction', 'down');
                          runQuickFormAction(reorderCategoryAction, fd);
                        }}
                        title="Descer categoria"
                        aria-label={`Mover categoria ${category.name} para baixo`}
                        className="rounded-lg border border-stone-200 p-1.5 text-stone-600 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <ArrowDown className="h-4 w-4" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setEditingCategoryId(category.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        Editar
                      </button>

                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={() => {
                          if (
                            !window.confirm(
                              `Apagar a categoria «${category.name}» e todos os seus pratos? Não é possível desfazer.`,
                            )
                          ) {
                            return;
                          }
                          const fd = new FormData();
                          fd.set('restaurantId', restaurantId);
                          fd.set('categoryId', category.id);
                          runQuickFormAction(deleteCategoryAction, fd);
                        }}
                        aria-label={`Eliminar categoria ${category.name}`}
                        className="rounded-lg border border-stone-200 p-1.5 text-red-600 transition hover:border-red-200 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setAddingDishCategoryId(isAddingDish ? null : category.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#FBF6EC] px-3 py-1.5 text-xs font-semibold text-[#B4412A] ring-1 ring-inset ring-[#B4412A]/30 transition hover:bg-[#F2E6D0]"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Adicionar prato
                      </button>
                    </div>
                  )}
                </div>

                {isAddingDish && (
                  <div className="border-b border-stone-100 bg-stone-50/70 p-5">
                    <DishForm
                      mode="create"
                      restaurantId={restaurantId}
                      categories={categories}
                      defaultCategoryId={category.id}
                      modules={modules}
                      languages={languages}
                      onClose={() => setAddingDishCategoryId(null)}
                    />
                  </div>
                )}

                <div className="divide-y divide-stone-100">
                  {categoryDishes.length === 0 ? (
                    <p className="p-5 text-sm text-stone-500">
                      Nenhum prato nesta categoria. Carregue em <strong>Adicionar prato</strong>{' '}
                      para começar.
                    </p>
                  ) : (
                    categoryDishes.map((dish, dishIdx) => {
                      const isEditingThisDish = editingDishId === dish.id;

                      if (isEditingThisDish) {
                        return (
                          <div key={dish.id} className="bg-stone-50/70 p-5">
                            <DishForm
                              mode="edit"
                              restaurantId={restaurantId}
                              categories={categories}
                              defaultCategoryId={dish.category_id}
                              dish={dish}
                              modules={modules}
                              languages={languages}
                              onClose={() => setEditingDishId(null)}
                            />
                          </div>
                        );
                      }

                      const dishMissing = missingLanguageCodes(dish, languages);
                      const highlightText = modules.highlights
                        ? getHighlightLabel(dish.highlight, 'pt')
                        : null;
                      const allergenCount = modules.allergens ? (dish.allergens?.length ?? 0) : 0;
                      // Resumo numa linha: o detalhe (descrição, alergénios, línguas) está em «Editar».
                      const summary = [
                        highlightText,
                        dishMissing ? `Sem tradução: ${dishMissing}` : null,
                        allergenCount > 0
                          ? `${allergenCount} ${allergenCount === 1 ? 'alergénio' : 'alergénios'}`
                          : null,
                      ].filter(Boolean);
                      const isMoreOpen = moreDishId === dish.id;

                      return (
                        <div
                          key={dish.id}
                          className={`px-4 py-3 sm:px-5 ${!dish.available ? 'bg-stone-50/70' : ''}`}
                        >
                          <div className="flex items-center gap-3">
                            {dish.photo_url ? (
                              <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-stone-200 bg-stone-100">
                                <Image
                                  src={dish.photo_url}
                                  alt={dish.name}
                                  fill
                                  sizes="56px"
                                  className={`object-cover ${!dish.available ? 'opacity-60' : ''}`}
                                />
                              </div>
                            ) : (
                              <div
                                aria-hidden="true"
                                className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-dashed border-stone-200 bg-stone-50 text-stone-400"
                              >
                                <ImagePlus className="h-5 w-5" />
                              </div>
                            )}

                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-3">
                                <h4 className="min-w-0 font-medium leading-snug text-stone-900">
                                  {dish.name}
                                </h4>
                                <span
                                  className={`shrink-0 text-sm font-semibold tabular-nums ${
                                    dish.available
                                      ? 'text-stone-900'
                                      : 'text-stone-500 line-through'
                                  }`}
                                >
                                  {formatPriceCents(dish.price_cents)}
                                </span>
                              </div>
                              {summary.length > 0 && (
                                <p className="mt-0.5 truncate text-xs text-stone-500">
                                  {summary.join(' · ')}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="mt-2.5 flex items-center gap-2">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={dish.available}
                              aria-label={`${dish.name}: disponível`}
                              disabled={isMutating}
                              onClick={() => {
                                const fd = new FormData();
                                fd.set('restaurantId', restaurantId);
                                fd.set('dishId', dish.id);
                                fd.set('available', String(!dish.available));
                                runQuickFormAction(toggleDishAvailabilityAction, fd);
                              }}
                              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-stone-200 bg-white px-3 text-sm font-medium text-stone-800 transition hover:bg-stone-50 disabled:opacity-60"
                            >
                              <span
                                aria-hidden="true"
                                className={`relative h-5 w-9 rounded-full transition ${
                                  dish.available ? 'bg-[#2F6B4F]' : 'bg-stone-300'
                                }`}
                              >
                                <span
                                  className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
                                    dish.available ? 'left-[18px]' : 'left-0.5'
                                  }`}
                                />
                              </span>
                              {dish.available ? 'Disponível' : 'Esgotado'}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setMoreDishId(null);
                                setEditingDishId(dish.id);
                              }}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 text-sm font-medium text-stone-800 transition hover:bg-stone-50"
                            >
                              <Pencil className="h-4 w-4" aria-hidden="true" />
                              Editar
                            </button>

                            <button
                              type="button"
                              onClick={() => setMoreDishId(isMoreOpen ? null : dish.id)}
                              aria-expanded={isMoreOpen}
                              aria-controls={`dish-more-${dish.id}`}
                              aria-label={`Mais opções para ${dish.name}`}
                              className="ml-auto inline-flex h-11 w-11 items-center justify-center rounded-xl text-stone-500 transition hover:bg-stone-100 hover:text-stone-900"
                            >
                              <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
                            </button>
                          </div>

                          {isMoreOpen && (
                            <div
                              id={`dish-more-${dish.id}`}
                              className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-stone-100/70 p-2"
                            >
                              <button
                                type="button"
                                disabled={dishIdx === 0 || isMutating}
                                onClick={() => {
                                  const fd = new FormData();
                                  fd.set('restaurantId', restaurantId);
                                  fd.set('categoryId', category.id);
                                  fd.set('dishId', dish.id);
                                  fd.set('direction', 'up');
                                  runQuickFormAction(reorderDishAction, fd);
                                }}
                                aria-label={`Mover prato ${dish.name} para cima`}
                                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                <ArrowUp className="h-4 w-4" aria-hidden="true" />
                                Subir
                              </button>
                              <button
                                type="button"
                                disabled={dishIdx === categoryDishes.length - 1 || isMutating}
                                onClick={() => {
                                  const fd = new FormData();
                                  fd.set('restaurantId', restaurantId);
                                  fd.set('categoryId', category.id);
                                  fd.set('dishId', dish.id);
                                  fd.set('direction', 'down');
                                  runQuickFormAction(reorderDishAction, fd);
                                }}
                                aria-label={`Mover prato ${dish.name} para baixo`}
                                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                <ArrowDown className="h-4 w-4" aria-hidden="true" />
                                Descer
                              </button>
                              <button
                                type="button"
                                disabled={isMutating}
                                onClick={() => {
                                  if (
                                    !window.confirm(
                                      `Apagar «${dish.name}»? Não é possível desfazer.`,
                                    )
                                  ) {
                                    return;
                                  }
                                  const fd = new FormData();
                                  fd.set('restaurantId', restaurantId);
                                  fd.set('dishId', dish.id);
                                  runQuickFormAction(deleteDishAction, fd);
                                }}
                                aria-label={`Apagar prato ${dish.name}`}
                                className="ml-auto inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-red-700 transition hover:bg-red-50"
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                                Apagar prato
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function CreateCategoryPanel({
  restaurantId,
  languages,
  onSuccess,
}: {
  restaurantId: string;
  languages: readonly TranslationLocale[];
  onSuccess: () => void;
}) {
  const [state, formAction, isPending] = useActionState(createCategoryAction, INITIAL_ACTION_STATE);

  useEffect(() => {
    if (state.status === 'success') {
      onSuccess();
    }
  }, [state.status, onSuccess]);

  return (
    <form
      action={formAction}
      className="rounded-2xl border border-[#D5C6B3] bg-[#FBF6EC] p-5 shadow-[0_10px_30px_-18px_rgba(43,29,22,0.35)]"
    >
      <input type="hidden" name="restaurantId" value={restaurantId} />
      <h3 className="text-base font-semibold text-stone-900">Nova categoria</h3>

      {state.status === 'error' && state.message && (
        <p role="alert" className="mt-2 text-xs font-medium text-red-600">
          {state.message}
        </p>
      )}

      <div className="mt-3">
        <TranslationTabs
          locales={languages}
          ptValues={{}}
          translations={{}}
          translationError={state.fieldErrors?.translations?.[0]}
          inputClassName={FORM_INPUT}
          fields={[
            {
              key: 'name',
              label: 'Nome da categoria',
              required: true,
              placeholder: {
                pt: 'Ex.: Entradas, Peixe, Sobremesas',
                en: 'Ex.: Starters',
                es: 'Ej.: Entrantes',
                fr: 'Ex. : Entrées',
                de: 'Z. B.: Vorspeisen',
                it: 'Es.: Antipasti',
              },
              error: state.fieldErrors?.name?.[0],
            },
            {
              key: 'description',
              label: 'Nota (opcional)',
              placeholder: { pt: 'Ex.: Servidas com pão regional' },
            },
          ]}
        />
      </div>

      <div className="mt-4 flex justify-end gap-2">
        <button
          type="submit"
          disabled={isPending}
          className="rounded-xl bg-[#B4412A] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#9A3722] disabled:opacity-60"
        >
          {isPending ? 'A guardar...' : 'Guardar categoria'}
        </button>
      </div>
    </form>
  );
}

function EditCategoryInlineForm({
  restaurantId,
  category,
  languages,
  onClose,
}: {
  restaurantId: string;
  category: CategoryRow;
  languages: readonly TranslationLocale[];
  onClose: () => void;
}) {
  const [state, formAction, isPending] = useActionState(updateCategoryAction, INITIAL_ACTION_STATE);
  const existingTranslations = parseTranslationsJson(category.translations);

  useEffect(() => {
    if (state.status === 'success') {
      onClose();
    }
  }, [state.status, onClose]);

  return (
    <form action={formAction} className="w-full space-y-3">
      <input type="hidden" name="restaurantId" value={restaurantId} />
      <input type="hidden" name="categoryId" value={category.id} />

      <TranslationTabs
        locales={languages}
        ptValues={{ name: category.name, description: category.description ?? '' }}
        translations={existingTranslations}
        translationError={state.fieldErrors?.translations?.[0]}
        inputClassName={FORM_INPUT}
        fields={[
          {
            key: 'name',
            label: 'Nome da categoria',
            required: true,
            error: state.fieldErrors?.name?.[0],
          },
          { key: 'description', label: 'Nota (opcional)' },
        ]}
      />

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={isPending}
          className="rounded-lg bg-[#B4412A] px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
        >
          {isPending ? 'A guardar...' : 'Guardar'}
        </button>
      </div>
    </form>
  );
}

function DishForm({
  mode,
  restaurantId,
  categories,
  defaultCategoryId,
  dish,
  modules,
  languages,
  onClose,
}: {
  mode: 'create' | 'edit';
  restaurantId: string;
  categories: CategoryRow[];
  defaultCategoryId: string;
  dish?: DishRow;
  modules: RestaurantModules;
  languages: readonly TranslationLocale[];
  onClose: () => void;
}) {
  const actionFn = mode === 'create' ? createDishAction : updateDishAction;
  const [state, formAction, isActionPending] = useActionState(actionFn, INITIAL_ACTION_STATE);
  const { handleSubmit, isPreparingPhoto, isSubmitting, photoError } = useCompressedPhotoSubmit(
    formAction,
    DISH_PHOTO_FIELDS,
  );
  const isPending = isActionPending || isSubmitting;
  const isBusy = isPending || isPreparingPhoto;
  const photoFieldError = photoError ?? state.fieldErrors?.photo?.[0];
  const existingTranslations = parseTranslationsJson(dish?.translations);
  const selectedAllergens = new Set(dish?.allergens ?? []);
  const [chosenPhotoName, setChosenPhotoName] = useState('');

  useEffect(() => {
    if (state.status === 'success') {
      onClose();
    }
  }, [state.status, onClose]);

  return (
    <form onSubmit={handleSubmit} className="space-y-4" aria-busy={isBusy}>
      <input type="hidden" name="restaurantId" value={restaurantId} />
      {dish && <input type="hidden" name="dishId" value={dish.id} />}

      <div className="flex items-center justify-between">
        <h4 className="text-base font-semibold text-stone-900">
          {mode === 'create' ? 'Novo prato' : `Editar "${dish?.name}"`}
        </h4>
        <button
          type="button"
          onClick={onClose}
          className="text-xs font-medium text-stone-500 hover:text-stone-900"
        >
          Cancelar
        </button>
      </div>

      {state.status === 'error' && state.message && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
        >
          {state.message}
        </div>
      )}

      <TranslationTabs
        locales={languages}
        ptValues={{ name: dish?.name ?? '', description: dish?.description ?? '' }}
        translations={existingTranslations}
        translationError={state.fieldErrors?.translations?.[0]}
        inputClassName={FORM_INPUT}
        fields={[
          {
            key: 'name',
            label: 'Nome do prato',
            required: true,
            placeholder: {
              pt: 'Ex.: Bacalhau Assado com Broa',
              en: 'Ex.: Roasted Cod with Cornbread Crust',
              es: 'Ej.: Bacalao asado con borona',
              fr: 'Ex. : Morue rôtie en croûte de pain de maïs',
              de: 'Z. B.: Gebackener Kabeljau mit Maisbrotkruste',
              it: 'Es.: Baccalà al forno con crosta di pane di mais',
            },
            error: state.fieldErrors?.name?.[0],
          },
          {
            key: 'description',
            label: 'Descrição / ingredientes',
            multiline: true,
            placeholder: {
              pt: 'Ex.: Lombo de bacalhau com crosta de broa de milho, grelos e batata a murro.',
            },
            error: state.fieldErrors?.description?.[0],
          },
        ]}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-medium text-stone-700">Preço (€) *</label>
          <input
            name="price"
            type="text"
            inputMode="decimal"
            required
            defaultValue={dish ? formatCentsToEuroInput(dish.price_cents) : ''}
            placeholder="14,50"
            className="mt-1 block w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-[#B4412A] focus:outline-none"
          />
          {state.fieldErrors?.priceCents?.[0] && (
            <p className="mt-1 text-xs text-red-600">{state.fieldErrors.priceCents[0]}</p>
          )}
        </div>

        <div>
          <label className="block text-xs font-medium text-stone-700">Categoria</label>
          <select
            name="categoryId"
            defaultValue={defaultCategoryId}
            className="mt-1 block w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-[#B4412A] focus:outline-none"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-2">
          <p className="block text-xs font-medium text-stone-700">Fotografia</p>
          <div className="mt-1 flex items-center gap-3">
            {dish?.photo_url && !chosenPhotoName && (
              <Image
                src={dish.photo_url}
                alt=""
                width={56}
                height={56}
                sizes="56px"
                className="h-14 w-14 shrink-0 rounded-xl object-cover"
              />
            )}
            {/* O seletor do browser fica escondido; o botão é o rótulo do campo. */}
            <input
              id={`dish-photo-${dish?.id ?? 'new'}`}
              name="photo"
              type="file"
              accept="image/*"
              disabled={isBusy}
              aria-describedby={`dish-photo-help-${dish?.id ?? 'new'}`}
              onChange={(event) => setChosenPhotoName(event.target.files?.[0]?.name ?? '')}
              className="peer sr-only"
            />
            <label
              htmlFor={`dish-photo-${dish?.id ?? 'new'}`}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[#B4412A]/30 bg-[#FBF6EC] px-4 text-sm font-semibold text-[#B4412A] transition hover:bg-[#F2E6D0] peer-focus-visible:ring-2 peer-focus-visible:ring-[#B4412A]/40"
            >
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
              {dish?.photo_url ? 'Trocar fotografia' : 'Tirar ou escolher fotografia'}
            </label>
          </div>
          {chosenPhotoName && (
            <p className="mt-1 truncate text-xs text-stone-700">Escolhida: {chosenPhotoName}</p>
          )}
          <p
            id={`dish-photo-help-${dish?.id ?? 'new'}`}
            aria-live="polite"
            className="mt-1 text-xs text-stone-500"
          >
            {isPreparingPhoto
              ? 'A otimizar a fotografia…'
              : 'A foto é reduzida automaticamente antes de ser enviada.'}
          </p>
          {photoFieldError && (
            <p role="alert" className="mt-1 text-xs text-red-600">
              {photoFieldError}
            </p>
          )}
        </div>
      </div>

      {modules.highlights && (
        <div>
          <label className="block text-xs font-medium text-stone-700">
            Selo no prato (opcional)
          </label>
          <select
            name="highlight"
            defaultValue={dish?.highlight ?? ''}
            className="mt-1 block w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-[#B4412A] focus:outline-none sm:max-w-xs"
          >
            <option value="">Sem selo especial</option>
            {DISH_HIGHLIGHTS.map((h) => (
              <option key={h.code} value={h.code}>
                {h.label.pt}
              </option>
            ))}
          </select>
        </div>
      )}

      {modules.allergens && (
        <fieldset className="rounded-xl border border-stone-200 bg-white p-4">
          <legend className="px-1 text-xs font-semibold text-stone-800">
            Alergénios presentes neste prato (14 da UE)
          </legend>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {EU_ALLERGENS.map((allergen) => (
              <label
                key={allergen.code}
                className="flex cursor-pointer items-center gap-2 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs text-stone-700 hover:bg-stone-50 has-[:checked]:border-[#B4412A]/50 has-[:checked]:bg-[#FBF6EC]"
              >
                <input
                  type="checkbox"
                  name="allergens"
                  value={allergen.code}
                  defaultChecked={selectedAllergens.has(allergen.code)}
                  className="h-3.5 w-3.5 rounded border-stone-300 text-[#B4412A] focus:ring-[#B4412A]"
                />
                <span>
                  <strong className="font-mono text-[#B4412A]">{allergen.number}.</strong>{' '}
                  {allergen.label.pt}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {/* Barra de guardar fixa no fundo do ecrã: o formulário é comprido no telemóvel. */}
      <div className="sticky bottom-0 z-10 -mx-5 flex flex-wrap items-center justify-between gap-4 border-t border-stone-200 bg-white/95 px-5 py-3 backdrop-blur">
        <div className="flex flex-wrap items-center gap-5">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-stone-800">
            <input
              type="checkbox"
              name="available"
              defaultChecked={dish ? dish.available : true}
              className="h-4 w-4 rounded border-stone-300 text-[#B4412A] focus:ring-[#B4412A]"
            />
            Disponível para servir
          </label>

          {mode === 'edit' && dish?.photo_url && (
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-red-700">
              <input
                type="checkbox"
                name="removePhoto"
                className="h-4 w-4 rounded border-stone-300 text-red-600 focus:ring-red-600"
              />
              Remover fotografia atual
            </label>
          )}
        </div>

        <button
          type="submit"
          disabled={isBusy}
          className="rounded-xl bg-[#B4412A] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#9A3722] disabled:opacity-60"
        >
          {isPreparingPhoto
            ? 'A otimizar fotografia…'
            : isPending
              ? 'A guardar...'
              : mode === 'create'
                ? 'Adicionar prato'
                : 'Guardar alterações'}
        </button>
      </div>
    </form>
  );
}
