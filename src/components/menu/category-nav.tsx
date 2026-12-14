'use client';

import { useEffect, useRef, useState, type MouseEvent } from 'react';

interface CategoryNavItem {
  /** Id da secção na página (âncora legível, ex.: `peixe-bacalhau`). */
  anchor: string;
  name: string;
}

interface CategoryNavProps {
  items: readonly CategoryNavItem[];
  label: string;
}

export function CategoryNav({ items, label }: CategoryNavProps) {
  const [activeAnchor, setActiveAnchor] = useState(items[0]?.anchor ?? '');
  const listRef = useRef<HTMLUListElement>(null);
  const navRef = useRef<HTMLDivElement>(null);
  // A barra abre sempre no início: só acompanha a categoria ativa depois de a pessoa mexer na carta.
  const followActive = useRef(false);
  const signature = items.map((item) => item.anchor).join('|');

  // A categoria ativa é a última secção cujo topo já passou da barra (funciona com secções
  // curtas ou longas, ao contrário de medir quanto de cada secção se vê).
  useEffect(() => {
    const elements = items
      .map((item) => document.getElementById(item.anchor))
      .filter((element): element is HTMLElement => element !== null);

    if (elements.length === 0) {
      return;
    }

    let frame = 0;
    function update() {
      frame = 0;
      // A categoria muda quando o título chega a 40% da altura do ecrã (nunca acima da barra).
      const line = Math.max((navRef.current?.offsetHeight ?? 60) + 40, window.innerHeight * 0.4);
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      let current = elements[0];
      for (const element of elements) {
        if (element.getBoundingClientRect().top <= line) {
          current = element;
        }
      }
      if (atBottom && window.scrollY > 0) {
        current = elements[elements.length - 1];
      }
      if (current) setActiveAnchor(current.id);
    }
    function onScroll() {
      followActive.current = true;
      if (!frame) {
        frame = window.requestAnimationFrame(update);
      }
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [items, signature]);

  useEffect(() => {
    const list = listRef.current;
    const current = list?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!list || !current || !followActive.current) {
      return;
    }
    // Só mexe na barra se a categoria ativa não se vê toda, e o mínimo possível
    // (sem mexer no scroll da página).
    const padStart = 16;
    const padEnd = 48; // inclui o esbatido da ponta direita
    const left = current.offsetLeft;
    const right = left + current.offsetWidth;
    let target = list.scrollLeft;
    if (left < list.scrollLeft + padStart) {
      target = left - padStart;
    } else if (right > list.scrollLeft + list.clientWidth - padEnd) {
      target = right - list.clientWidth + padEnd;
    }
    if (target === list.scrollLeft) {
      return;
    }
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    list.scrollTo({ left: Math.max(0, target), behavior: reduceMotion ? 'auto' : 'smooth' });
  }, [activeAnchor]);

  // Faz scroll até à secção sem acrescentar `#...` ao endereço da carta.
  function handleClick(event: MouseEvent<HTMLAnchorElement>, anchor: string) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    const section = document.getElementById(anchor);
    if (!section) {
      return;
    }
    event.preventDefault();
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    section.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    followActive.current = true;
    setActiveAnchor(anchor);
  }

  if (items.length < 2) {
    return null;
  }

  return (
    <div ref={navRef} className="menu-nav">
      <div className="menu-nav-row">
        <nav aria-label={label} className="menu-nav-inner">
          <ul ref={listRef} className="menu-nav-scroll no-scrollbar">
            {items.map((item) => {
              const isActive = item.anchor === activeAnchor;
              return (
                <li key={item.anchor}>
                  <a
                    href={`#${item.anchor}`}
                    className="menu-pill"
                    aria-current={isActive ? 'true' : undefined}
                    onClick={(event) => handleClick(event, item.anchor)}
                  >
                    {item.name}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </div>
  );
}
