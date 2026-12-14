import { useEffect, useId, useRef, useState } from 'react';
import { Images, Stamp, WandSparkles } from 'lucide-react';

// "Baixar fotos" com a escolha entre as realçadas, as realçadas com marca d'água e as originais. Sem a opção realçada
// (navegador sem suporte), o botão baixa as originais direto. options: { enhanced, watermark, original } com a
// explicação de cada uma (sem watermark, a opção não aparece).
// Escape fecha só o menu (a galeria ou a janela por baixo continuam abertas); setas andam entre as opções.
export default function PhotoDownloadMenu({ options, onDownload, disabled = false, side = 'bottom', align = 'right', className = '', buttonClassName = '', label, title, children }) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const wrapperRef = useRef(null);
  const buttonRef = useRef(null);
  const itemsRef = useRef([]);

  useEffect(() => {
    if (!open) return undefined;
    itemsRef.current[0]?.focus();
    const outside = event => { if (!wrapperRef.current?.contains(event.target)) setOpen(false); };
    // Na janela, antes de tudo: a ficha e a galeria também fecham com Escape, e aqui ele é só do menu.
    const escape = event => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('keydown', escape, true);
    };
  }, [open]);

  const close = (focusButton = true) => {
    setOpen(false);
    if (focusButton) buttonRef.current?.focus();
  };
  const choose = kind => {
    close();
    onDownload(kind);
  };
  const handleKey = event => {
    const items = itemsRef.current.filter(Boolean);
    const index = items.indexOf(document.activeElement);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
    } else if (event.key === 'Tab') {
      close(false);
    }
  };

  const items = [
    { kind: 'enhanced', icon: WandSparkles, title: 'Realçadas', text: options?.enhanced, accent: true },
    options?.watermark && { kind: 'watermark', icon: Stamp, title: "Com marca d'água", text: options.watermark },
    { kind: 'original', icon: Images, title: 'Originais', text: options?.original },
  ].filter(Boolean);

  return <div ref={wrapperRef} className={`relative ${className}`} onKeyDown={open ? handleKey : undefined}>
    <button ref={buttonRef} type="button" disabled={disabled} aria-label={label} title={title}
      aria-haspopup={options ? 'menu' : undefined} aria-expanded={options ? open : undefined} aria-controls={options && open ? menuId : undefined}
      onClick={() => (options ? setOpen(value => !value) : onDownload('original'))} className={buttonClassName}>
      {children}
    </button>
    {open && <div id={menuId} role="menu" aria-label="Quais fotos baixar"
      className={`absolute ${align === 'left' ? 'left-0' : 'right-0'} z-30 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-1.5 text-left shadow-xl ${side === 'top' ? 'bottom-[calc(100%+8px)]' : 'top-[calc(100%+8px)]'}`}>
      {items.map(({ kind, icon, title: itemTitle, text, accent }, index) => { const Icon = icon; return <button key={kind} ref={element => { itemsRef.current[index] = element; }} type="button" role="menuitem"
        onClick={() => choose(kind)} className="flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40">
        <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg ${accent ? 'bg-primary/10 text-primary' : 'bg-slate-100 text-slate-600'}`}><Icon className="h-4 w-4" aria-hidden="true" /></span>
        <span className="min-w-0">
          <span className="block text-sm font-bold text-gray-900">{itemTitle}{accent && <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wide text-amber-800">recomendado</span>}</span>
          <span className="mt-0.5 block text-xs leading-5 text-gray-500">{text}</span>
        </span>
      </button>; })}
    </div>}
  </div>;
}
