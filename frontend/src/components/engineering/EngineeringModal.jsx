import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, HardHat, Link2, Save, X } from 'lucide-react';
import Button from '../ui/Button';
import useDialog from '../ui/useDialog';
import ConfirmModal from '../ConfirmModal';
import { controlClass, formLabelClass, textAreaClass } from '../ui/styles';
import TaskPropertyPicker from '../TaskPropertyPicker';
import { engineeringApi } from '../../services/engineeringApi';
import { emptyEngineeringForm, engineeringDate, moneyInput, parseEngineeringMoney } from './engineeringForm';
import EngineeringMoneyInput from './EngineeringMoneyInput';
import EngineeringSituation from './EngineeringSituation';
import useEngineeringToday from '../../hooks/useEngineeringToday';
import { engineeringSituation, engineeringValidity } from '../../utils/engineeringValidity';
import { calculateEngineeringEntry, calculateEngineeringFinancing } from '../../utils/engineeringEntry';
import EngineeringPropertyPreview from './EngineeringPropertyPreview';

const searchEngineeringProperties = (term, { signal }) => engineeringApi(`/properties?q=${encodeURIComponent(term)}`, { signal });

const plainText = value => String(value || '').trim().toLocaleLowerCase('pt-BR');
const registrationKey = value => plainText(value).replace(/[^\p{L}\d]/gu, '');

// Engenharias ativas do mesmo imóvel: pelo vínculo com o mapa ou pela mesma matrícula na mesma cidade.
async function findDuplicates({ propertyId, matricula, cidade, ownId }, signal) {
  const registration = registrationKey(matricula);
  const searches = [];
  if (propertyId) searches.push(engineeringApi(`?propertyId=${propertyId}&pageSize=5`, { signal }).then(data => data.items));
  if (registration.length >= 3) {
    // A matrícula pode ter sido digitada com ou sem ponto.
    const spellings = new Set([matricula.trim(), registration, registration.replace(/\B(?=(\d{3})+$)/g, '.')]);
    for (const spelling of spellings) searches.push(engineeringApi(`?q=${encodeURIComponent(spelling)}&pageSize=20`, { signal })
      .then(data => data.items.filter(other => registrationKey(other.matricula) === registration
        && (!plainText(cidade) || !other.cidade || plainText(other.cidade) === plainText(cidade)))));
  }
  const found = (await Promise.all(searches)).flat().filter(other => other.id !== ownId);
  return [...new Map(found.map(other => [other.id, other])).values()];
}

export default function EngineeringModal({ item, initialProperty, onClose, onSaved, onOpenExisting }) {
  const titleId = useId();
  const formId = useId();
  const dialogRef = useRef(null);
  const inputRef = useRef(null);
  const savingRef = useRef(false);
  const [form, setForm] = useState(() => {
    const values = emptyEngineeringForm(item);
    if (item || !initialProperty) return values;
    return { ...values, propertyId: initialProperty.id, cidade: initialProperty.city || '', valorImovel: moneyInput(initialProperty.price) };
  });
  const [initialForm] = useState(form);
  const [property, setProperty] = useState(item ? item.property || null : initialProperty || null);
  const [manualEntry, setManualEntry] = useState(item?.valorEntradaManual !== null && item?.valorEntradaManual !== undefined);
  const [saving, setSaving] = useState(false);
  const [duplicates, setDuplicates] = useState({ key: '', items: [] });
  const [pendingLeave, setPendingLeave] = useState(null);
  const [error, setError] = useState('');
  const today = useEngineeringToday();
  const { expiresOn } = engineeringValidity(form.dataPedido, today);
  let calculatedEntry = null;
  let financedValue = null;
  try {
    const appraisal = parseEngineeringMoney(form.valorAvaliado);
    financedValue = calculateEngineeringFinancing(appraisal);
    calculatedEntry = calculateEngineeringEntry(parseEngineeringMoney(form.valorImovel), appraisal);
  } catch { /* Keep the entry empty until both amounts are valid. */ }
  const manualAtStart = item?.valorEntradaManual !== null && item?.valorEntradaManual !== undefined;
  const dirty = manualEntry !== manualAtStart || Object.keys(form).some(name => form[name] !== initialForm[name]);
  // Nada digitado se perde sem confirmação, seja por Esc, X, Cancelar ou ao abrir outra engenharia.
  const leave = action => { if (saving) return; if (dirty) setPendingLeave(() => action); else action(); };
  const close = () => leave(onClose);
  useDialog(dialogRef, { onClose: close, busy: saving, initialFocusRef: inputRef });

  const archived = Boolean(item?.archivedAt);
  const duplicateKey = useMemo(() => archived || (!form.propertyId && !form.matricula.trim()) ? ''
    : JSON.stringify({ propertyId: form.propertyId, matricula: form.matricula, cidade: form.cidade, ownId: item?.id }),
  [archived, form.propertyId, form.matricula, form.cidade, item?.id]);
  useEffect(() => {
    if (!duplicateKey) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      findDuplicates(JSON.parse(duplicateKey), controller.signal)
        .then(items => { if (!controller.signal.aborted) setDuplicates({ key: duplicateKey, items }); })
        .catch(() => { /* É só um aviso: se a consulta falhar, o cadastro continua normalmente. */ });
    }, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [duplicateKey]);
  const duplicate = duplicates.key === duplicateKey ? duplicates.items[0] : null;

  const entryValue = manualEntry ? form.valorEntradaManual : moneyInput(calculatedEntry);
  const set = (name, value) => setForm(current => ({ ...current, [name]: value }));
  const selectProperty = selected => {
    setProperty(selected);
    setForm(current => ({ ...current, propertyId: selected?.id || null,
      ...(selected ? { cidade: selected.city || current.cidade,
        valorImovel: selected.price == null ? current.valorImovel : moneyInput(selected.price) } : {}),
    }));
  };
  const save = async event => {
    event.preventDefault();
    if (savingRef.current) return;
    setError('');
    let payload;
    try {
      if (!form.imovel.trim()) { inputRef.current?.focus(); throw new Error('Informe o imóvel.'); }
      if (manualEntry && !form.valorEntradaManual.trim()) throw new Error('Informe o valor de entrada ou use o cálculo automático.');
      payload = { ...form, imovel: form.imovel.trim(), matricula: form.matricula.trim() || null,
        cidade: form.cidade.trim() || null, descricao: form.descricao.trim() || null,
        dataPedido: form.dataPedido || null,
        valorImovel: parseEngineeringMoney(form.valorImovel), valorAvaliado: parseEngineeringMoney(form.valorAvaliado),
        valorEntradaManual: manualEntry ? parseEngineeringMoney(form.valorEntradaManual) : null,
      };
    } catch (reason) { setError(reason.message); return; }
    savingRef.current = true;
    setSaving(true);
    try {
      const saved = await engineeringApi(item ? `/${item.id}` : '', { method: item ? 'PATCH' : 'POST', body: payload });
      onSaved(saved);
    } catch (reason) { setError(reason.message); }
    finally { savingRef.current = false; setSaving(false); }
  };
  return createPortal(<><div className="mobile-safe-overlay fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/50 p-3 backdrop-blur-sm sm:p-6">
    <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
        <div className="flex items-center gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><HardHat size={21} aria-hidden="true" /></span><div><h2 id={titleId} className="text-lg font-bold text-slate-900">{item ? 'Editar engenharia' : 'Nova engenharia'}</h2><p className="mt-0.5 text-xs text-slate-500">{item?.archivedAt ? 'Engenharia arquivada' : 'Controle do imóvel exclusivo e da avaliação.'}</p></div></div>
        <button type="button" disabled={saving} onClick={close} aria-label="Fechar engenharia" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:opacity-50"><X size={20} /></button>
      </header>
      <form id={formId} onSubmit={save} className="min-h-0 flex-1 overflow-y-auto">
        <fieldset disabled={saving} className="space-y-6 px-5 py-5 sm:px-6">
          {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4" aria-label="Vínculo com o mapa">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800"><Link2 size={16} aria-hidden="true" />Vincular imóvel do mapa <span className="text-xs font-normal text-slate-500">Opcional</span></h3>
            <p className="text-xs leading-5 text-slate-500">Ao selecionar, a cidade e o valor do imóvel são preenchidos. O nome do imóvel é informado manualmente.</p>
            <TaskPropertyPicker property={property} onSelect={selectProperty} showSelectedProperty={false} searchProperties={searchEngineeringProperties} showPropertyDetails />
            {property && <div className="rounded-xl border border-primary/20 bg-primary/5 p-3"><EngineeringPropertyPreview property={property} /><button type="button" onClick={() => selectProperty(null)} className="mt-2 inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-red-600 underline underline-offset-2"><X size={13} aria-hidden="true" />Remover vínculo</button></div>}
          </section>
          <div role="status" className={duplicate ? '' : 'hidden'}>{duplicate && <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
            <AlertTriangle size={18} className="mt-1 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-semibold">Este imóvel já tem uma engenharia ativa</p>
              <p className="break-words">{duplicate.imovel}. {engineeringSituation(duplicate, today).label}.{duplicates.items.length > 1 && ` Há mais ${duplicates.items.length - 1}.`}</p>
              {onOpenExisting && <button type="button" onClick={() => leave(() => onOpenExisting(duplicate))} className="min-h-9 rounded font-semibold underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50">Abrir a que já existe</button>}
            </div>
          </div>}</div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2"><label htmlFor={`${formId}-imovel`} className={formLabelClass}>Imóvel <span className="text-red-500">*</span></label><input ref={inputRef} id={`${formId}-imovel`} className={controlClass} value={form.imovel} onChange={event => set('imovel', event.target.value)} maxLength={250} required placeholder="Nome ou identificação do imóvel" /></div>
            <div className="grid gap-4 sm:col-span-2 sm:grid-cols-2"><div><label htmlFor={`${formId}-matricula`} className={formLabelClass}>Matrícula</label><input id={`${formId}-matricula`} className={controlClass} value={form.matricula} onChange={event => set('matricula', event.target.value)} maxLength={100} placeholder="Número da matrícula" /></div>
            <div><label htmlFor={`${formId}-cidade`} className={formLabelClass}>Cidade</label><input id={`${formId}-cidade`} className={controlClass} value={form.cidade} onChange={event => set('cidade', event.target.value)} maxLength={150} placeholder="Cidade do imóvel" /></div>
            <div><label htmlFor={`${formId}-dataPedido`} className={formLabelClass}>Data do pedido de engenharia</label><input type="date" id={`${formId}-dataPedido`} className={controlClass} value={form.dataPedido} onChange={event => set('dataPedido', event.target.value)} min="1900-01-01" max="9999-12-31" /></div>
            <div><label htmlFor={`${formId}-vencimento`} className={formLabelClass}>Vencimento da engenharia</label><input id={`${formId}-vencimento`} className={`${controlClass} bg-slate-50 text-slate-600`} value={expiresOn ? engineeringDate(expiresOn) : ''} readOnly placeholder="Vencimento não definido" aria-describedby={`${formId}-validade-hint`} /><p id={`${formId}-validade-hint`} className="mt-1.5 text-xs text-slate-500">180 dias corridos após o pedido.</p>{expiresOn && <div className="mt-2"><EngineeringSituation item={form} today={today} showDetail={false} /></div>}</div></div>
            <div><label htmlFor={`${formId}-valorImovel`} className={formLabelClass}>Valor final do imóvel (R$)</label><EngineeringMoneyInput id={`${formId}-valorImovel`} className={controlClass} value={form.valorImovel} onValueChange={value => set('valorImovel', value)} maxLength={24} placeholder="0,00" /><p className="mt-1.5 text-xs text-slate-500">Informe o valor final de venda usado para calcular a entrada.</p></div>
            <div><label htmlFor={`${formId}-valorAvaliado`} className={formLabelClass}>Valor avaliado (R$)</label><EngineeringMoneyInput id={`${formId}-valorAvaliado`} className={controlClass} value={form.valorAvaliado} onValueChange={value => set('valorAvaliado', value)} maxLength={24} placeholder="Preencher após avaliação" /><p className="mt-1.5 text-xs text-slate-500">Deixe em branco enquanto aguarda a avaliação.</p></div>
            <section aria-label="Entrada do imóvel" className="rounded-2xl border border-primary/20 bg-primary/5 p-4 sm:col-span-2">
              <div className="mb-4"><label htmlFor={`${formId}-valorFinanciado`} className={formLabelClass}>Valor financiado (80% da avaliação)</label><input id={`${formId}-valorFinanciado`} className={`${controlClass} font-semibold`} value={moneyInput(financedValue)} readOnly placeholder="Aguardando avaliação" /></div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><label htmlFor={`${formId}-valorEntrada`} className="text-sm font-bold text-primary">Valor de entrada (R$)</label><span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-primary">{manualEntry ? 'Preenchimento manual' : 'Cálculo automático'}</span></div>
              <EngineeringMoneyInput id={`${formId}-valorEntrada`} className={`${controlClass} h-14 !text-2xl font-bold text-primary`} value={entryValue} onValueChange={value => set('valorEntradaManual', value)} readOnly={!manualEntry} maxLength={24} placeholder={manualEntry ? '0,00' : 'Aguardando valores'} aria-describedby={`${formId}-entrada-hint`} />
              <p id={`${formId}-entrada-hint`} className="mt-2 text-xs leading-5 text-slate-500">{manualEntry ? 'O valor informado será mantido ao alterar o valor final do imóvel ou a avaliação.' : 'Entrada = valor final do imóvel − valor financiado, com mínimo de R$ 0,00.'}</p>
              <Button variant="ghost" size="sm" className="mt-2 px-0 text-primary" onClick={() => {
                if (manualEntry) { setManualEntry(false); set('valorEntradaManual', ''); }
                else { set('valorEntradaManual', moneyInput(calculatedEntry)); setManualEntry(true); }
              }}>{manualEntry ? 'Usar cálculo automático' : 'Preencher manualmente'}</Button>
            </section>
            <div className="sm:col-span-2"><label htmlFor={`${formId}-descricao`} className={formLabelClass}>Descrição</label><textarea id={`${formId}-descricao`} rows={4} className={textAreaClass} value={form.descricao} onChange={event => set('descricao', event.target.value)} maxLength={10000} placeholder="Informações e observações sobre a engenharia" /></div>
          </div>
        </fieldset>
      </form>
      <footer className="flex shrink-0 items-center justify-end gap-3 border-t border-slate-100 bg-slate-50 px-5 py-4 sm:px-6"><Button variant="secondary" onClick={close} disabled={saving}>Cancelar</Button><Button type="submit" form={formId} loading={saving} loadingLabel="Salvando…"><Save size={16} aria-hidden="true" />Salvar engenharia</Button></footer>
    </section>
  </div>
  <ConfirmModal isOpen={Boolean(pendingLeave)} title="Descartar alterações?" message="As alterações desta engenharia ainda não foram salvas." confirmText="Descartar alterações" cancelText="Continuar preenchendo" confirmColor="orange" onClose={() => setPendingLeave(null)} onConfirm={() => pendingLeave()} />
  </>, document.body);
}
