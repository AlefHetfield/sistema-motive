import { useId, useRef, useState } from 'react';
import { Calculator, Copy, RotateCcw } from 'lucide-react';
import { ROOM_LABELS } from '../../utils/postCoverCarousel';
import { CAPTION_STYLES, MAX_CAPTION } from '../../utils/postCoverCaption';
import { COVER_TAGS, MAX_COVER_TAGS, toggleCoverTag } from '../../utils/postCover';
import Button from '../ui/Button';
import { compactControlClass, formLabelClass, optionClass, textAreaClass } from '../ui/styles';
import { CoverField } from './fields';
import SuggestConditions from './SuggestConditions';

function Section({ title, action, children }) {
  return <section className="space-y-3 border-t border-slate-200 py-5 first:border-t-0 first:pt-0">
    <div className="flex min-h-9 items-center justify-between gap-3"><h2 className="text-base font-semibold text-slate-900 font-wide">{title}</h2>{action}</div>
    {children}
  </section>;
}

export function Check({ label, checked, onChange, disabled }) {
  return <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-slate-800 lg:min-h-9">
    <input type="checkbox" checked={checked} disabled={disabled} onChange={event => onChange(event.target.checked)} className="h-4 w-4 rounded border-gray-300 accent-primary" />{label}
  </label>;
}

/** O nome do cômodo escrito embaixo da foto, na página aberta do carrossel. */
function PageName({ page, onChange }) {
  const id = useId();
  return <Section title="Esta página">
    <div><label htmlFor={id} className={formLabelClass}>Nome embaixo da foto</label>
      <input id={id} type="text" autoComplete="off" maxLength={40} placeholder="Sem nome: só a foto" value={page.label} onChange={event => onChange(event.target.value, true)} className={compactControlClass} /></div>
    <div className="flex flex-wrap gap-1.5">{ROOM_LABELS.map(label => <button key={label} type="button" aria-pressed={page.label === label} onClick={() => onChange(page.label === label ? '' : label)} className={`${optionClass(page.label === label)} min-h-10 px-3 text-[13px] font-medium text-slate-800 lg:min-h-8`}>{label}</button>)}</div>
  </Section>;
}

function Caption({ text, edited, style, contact, onText, onStyle, onContact, onCopy }) {
  const id = useId();
  return <Section title="Legenda" action={<Button variant="secondary" size="sm" onClick={onCopy} className="max-lg:h-11"><Copy size={15} aria-hidden="true" />Copiar</Button>}>
    <div role="group" aria-label="Estilo da legenda" className="grid grid-cols-3 gap-1.5">{CAPTION_STYLES.map(item => <button key={item.value} type="button" aria-pressed={item.value === style} onClick={() => onStyle(item.value)} className={`${optionClass(item.value === style)} min-h-11 px-2 text-center text-sm font-medium text-slate-800 lg:min-h-9`}>{item.label}</button>)}</div>
    <textarea id={id} aria-label="Legenda do post" rows={11} maxLength={MAX_CAPTION} value={text} onChange={event => onText(event.target.value)} className={textAreaClass} />
    <div className="flex min-h-9 items-center justify-between gap-3 text-[13px] leading-5 text-slate-600">
      {edited ? <button type="button" onClick={() => onText(null)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><RotateCcw size={14} aria-hidden="true" />Voltar à automática</button> : <span>Acompanha o que está na arte.</span>}
      <span className="tabular-nums">{text.length} de {MAX_CAPTION}</span>
    </div>
    <div className="grid grid-cols-[1fr_auto] items-end gap-3">
      <div><label htmlFor={`${id}-phone`} className={formLabelClass}>WhatsApp para contato</label>
        <input id={`${id}-phone`} type="tel" autoComplete="off" maxLength={24} value={contact.phone} onChange={event => onContact({ ...contact, phone: event.target.value })} className={compactControlClass} /></div>
      <Check label="Assinar" checked={contact.sign} onChange={sign => onContact({ ...contact, sign })} />
    </div>
    <p className="text-[13px] leading-5 text-slate-600">O número também vai no fechamento do carrossel. Fica guardado para as suas próximas capas.</p>
  </Section>;
}

/** Tudo o que se muda ao lado da arte. `change(fn, etiqueta)` é o da capa inteira (com desfazer). */
export default function CoverPanel({ design, change, property, page, onPageName, enhance, caption, contact, onContact, onCopyCaption }) {
  const [calculating, setCalculating] = useState(false);
  const calcRef = useRef(null);
  const { values, tags } = design;
  const sold = tags.vendido === true;
  const setValue = key => value => change(current => ({ ...current, values: { ...current.values, [key]: value } }), `text-${key}`);
  const set = (update, tag) => change(current => ({ ...current, ...update }), tag);
  const full = COVER_TAGS.filter(tag => tags[tag.id]).length >= MAX_COVER_TAGS;

  return <div>
    {page && <PageName page={page} onChange={onPageName} />}
    <Section title="Condições" action={property && !sold && <><Button ref={calcRef} variant="primarySoft" size="sm" aria-haspopup="dialog" aria-expanded={calculating} onClick={() => setCalculating(open => !open)} className="max-lg:h-11"><Calculator size={15} aria-hidden="true" />Calcular</Button>
      {calculating && <SuggestConditions property={property} anchorRef={calcRef} onClose={() => setCalculating(false)} onUse={conditions => change(current => ({ ...current, showEntrada: true, showParcelas: true, values: { ...current.values, ...conditions } }))} />}</>}>
      {sold ? <p className="text-sm leading-6 text-slate-600">Com “Vendido” ligado, a arte não mostra valor, entrada, parcelas nem selos.</p> : <div className="grid grid-cols-2 gap-x-3 gap-y-1">
        <CoverField field="entrada" placeholder="20.000" value={values.entrada} disabled={!design.showEntrada} onChange={setValue('entrada')} />
        <CoverField field="parcelas" placeholder="1.500" value={values.parcelas} disabled={!design.showParcelas} onChange={setValue('parcelas')} />
        <Check label="Mostrar entrada" checked={design.showEntrada} onChange={showEntrada => set({ showEntrada })} />
        <Check label="Mostrar parcelas" checked={design.showParcelas} onChange={showParcelas => set({ showParcelas })} />
      </div>}
    </Section>
    <Section title="Selos" action={<span className="text-[13px] text-slate-600">{sold ? '' : full ? 'Já são 3, o máximo' : 'Até 3 na arte'}</span>}>
      <div className="flex flex-wrap gap-1.5">
        {COVER_TAGS.map(tag => <button key={tag.id} type="button" aria-pressed={Boolean(tags[tag.id])} disabled={sold || (full && !tags[tag.id])} onClick={() => change(current => ({ ...current, tags: toggleCoverTag(current.tags, tag.id) }))} className={`${optionClass(Boolean(tags[tag.id]))} min-h-11 px-3 text-sm font-medium text-slate-800 lg:min-h-9`}>{tag.label}</button>)}
      </div>
      <Check label="Vendido: faixa sobre a foto" checked={sold} onChange={vendido => change(current => ({ ...current, tags: { ...current.tags, vendido } }))} />
    </Section>
    <Section title="Textos">
      <p className="!mt-0 text-[13px] leading-5 text-slate-600">Também dá para clicar no texto e escrever direto na arte.</p>
      <CoverField field="bairro" value={values.bairro} onChange={setValue('bairro')} />
      <div className="grid grid-cols-2 gap-3">
        <CoverField field="cidade" value={values.cidade} onChange={setValue('cidade')} />
        <CoverField field="preco" placeholder="360 Mil" value={values.preco} disabled={sold} onChange={setValue('preco')} />
      </div>
      <CoverField field="botao" value={values.botao} onChange={setValue('botao')} />
    </Section>
    {enhance.available && <Section title="Luz e cor">
      <Check label="Realçar as fotos" checked={design.enhance} onChange={on => set({ enhance: on })} />
      <p role="status" className="!mt-1 text-[13px] leading-5 text-slate-600">{enhance.text}</p>
    </Section>}
    <Caption text={caption.text} edited={design.caption !== null} style={design.captionStyle} contact={contact}
      onText={text => set({ caption: text }, text === null ? '' : 'caption')} onStyle={captionStyle => set({ captionStyle, caption: null })} onContact={onContact} onCopy={onCopyCaption} />
  </div>;
}
