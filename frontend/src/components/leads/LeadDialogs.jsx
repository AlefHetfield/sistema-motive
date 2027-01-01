import { useId, useState } from 'react';
import useUnsaved from '../../hooks/useUnsaved';
import { LOST_REASONS, OPEN_STAGES } from '../../utils/leadOptions';
import FormWindow from '../ui/FormWindow';
import { formLabelClass, textAreaClass } from '../ui/styles';
import { Choices, NextContact } from './parts';

/** `run` grava; o erro fica na janela, com o que foi escrito. */
function useSaving(run) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const submit = async () => {
    setBusy(true);
    setFailure('');
    try { await run(); } catch (problem) { setFailure(problem.message || 'Não foi possível salvar. Tente novamente.'); setBusy(false); }
  };
  return { busy, failure, submit };
}

/** O que foi conversado e quando falar de novo: sem escolher o dia (ou "Não marcar") não salva, para ninguém ser esquecido. */
export function ContactDialog({ lead, onSave, onClose, onUnsaved }) {
  const id = useId();
  const [text, setText] = useState('');
  useUnsaved(onUnsaved, text);
  const [stage, setStage] = useState(lead.stage);
  const [next, setNext] = useState(undefined);
  const [asked, setAsked] = useState(false);
  const saving = useSaving(() => onSave({ text: text.trim() || null, nextContactAt: next, ...(stage === lead.stage ? {} : { stage }) }));
  return <FormWindow title={`Contato com ${lead.name}`} action="Salvar contato" busy={saving.busy} failure={saving.failure} onClose={onClose} onSubmit={() => (next === undefined ? setAsked(true) : saving.submit())}>
    <div><label htmlFor={id} className={formLabelClass}>O que ficou combinado</label><textarea id={id} rows={3} maxLength={1000} value={text} onChange={event => setText(event.target.value)} placeholder="Ex.: gostou da casa, vai falar com a família" className={textAreaClass} /></div>
    <NextContact value={next} onChange={setNext} problem={asked && next === undefined ? 'Escolha um dia, ou "Não marcar".' : ''} />
    <div><p className={formLabelClass}>Etapa</p><Choices label="Etapa" options={OPEN_STAGES} value={stage} onChange={setStage} /></div>
  </FormWindow>;
}

export function LostDialog({ lead, onSave, onClose }) {
  const [reason, setReason] = useState('');
  const saving = useSaving(() => onSave({ stage: 'LOST', lostReason: reason || null }));
  return <FormWindow title={`${lead.name} desistiu`} action="Encerrar" busy={saving.busy} failure={saving.failure} onClose={onClose} onSubmit={saving.submit}>
    <div><p className={formLabelClass}>Por quê?</p><Choices label="Motivo" options={LOST_REASONS.map(value => ({ value, label: value }))} value={reason} onChange={value => setReason(current => (current === value ? '' : value))} /></div>
    <p className="text-sm leading-6 text-slate-600">O cadastro fica em Desistiram, e dá para retomar depois.</p>
  </FormWindow>;
}
