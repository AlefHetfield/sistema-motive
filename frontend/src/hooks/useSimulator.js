import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { SIMULATOR_BRADESCO_ENABLED } from '../config/features';
import { programMaxTerm } from '../utils/housingSimulator';
import { applyChange, dateToISO, INITIAL_FORM, readinessOf, restoreForm, simulate } from '../utils/simulatorForm';
import { compareLines, lineIdOf, lowestEntry, waysToFinanceMore } from '../utils/simulatorLines';

// Espera depois da última tecla antes de recalcular, para não piscar valores intermediários.
const RECALCULATE_DELAY = 300;
// Comparados com o valor do imóvel: no meio da digitação, o erro apareceria e sumiria.
const COMPARED = ['downPayment', 'financedAmount'];

const sameNumbers = (first, second) => ['requiredEntry', 'financed', 'term'].every(key => first[key] === second[key]) && first.installment.total === second.installment.total;

/** Os dados da simulação, o resultado da linha escolhida e a comparação entre as linhas, sempre em dia com os campos. */
export default function useSimulator() {
  const restored = useLocation().state?.housingSimulation;
  const [form, setForm] = useState(() => restoreForm(restored?.inputSnapshot, SIMULATOR_BRADESCO_ENABLED));
  // Os dados do cálculo acompanham o formulário com uma pequena espera enquanto se digita.
  const [calcForm, setCalcForm] = useState(form);
  // Simulação salva reaberta: vale o resultado gravado até a primeira alteração.
  const [saved, setSaved] = useState(restored?.resultSnapshot ? { result: restored.resultSnapshot, at: restored.createdAt ? new Date(restored.createdAt) : null } : null);
  const [showErrors, setShowErrors] = useState(false);

  useEffect(() => {
    if (calcForm === form) return undefined;
    const timer = window.setTimeout(() => setCalcForm(form), RECALCULATE_DELAY);
    return () => window.clearTimeout(timer);
  }, [form, calcForm]);

  const readiness = useMemo(() => readinessOf(form), [form]);
  const lines = useMemo(() => compareLines(calcForm, SIMULATOR_BRADESCO_ENABLED), [calcForm]);
  const live = useMemo(() => (readinessOf(calcForm).ready ? simulate(calcForm) : null), [calcForm]);
  const result = saved?.result || live;
  const savedFromBradesco = !SIMULATOR_BRADESCO_ENABLED && saved?.result.bank === 'BRADESCO';
  const tools = useMemo(() => ({
    entry: live && !live.fatal ? lowestEntry(calcForm) : 0,
    systems: { SAC: simulate({ ...calcForm, system: 'SAC' }), PRICE: simulate({ ...calcForm, system: 'PRICE' }) },
    ways: waysToFinanceMore(calcForm, live),
    // Sem a data de nascimento ainda não há limite pela idade.
    termLimit: dateToISO(calcForm.birthDate) ? simulate(calcForm).maxTerm : programMaxTerm(calcForm),
  }), [calcForm, live]);

  /** Escolhas (botões, listas, arrastar) recalculam na hora; com `typing`, só depois da pausa na digitação. */
  const change = (updates, { typing = false } = {}) => {
    const next = applyChange(form, updates);
    setForm(next);
    if (!typing) setCalcForm(next);
    setSaved(null);
  };

  const pending = calcForm !== form;
  return {
    form,
    calcForm,
    readiness,
    result,
    lines,
    // Resultado salvo no Bradesco à vista: nenhuma linha marcada, e escolher uma refaz a conta na CAIXA.
    selected: savedFromBradesco ? null : lineIdOf(form),
    pending,
    saved: saved && { at: saved.at, bradesco: savedFromBradesco, today: live && !savedFromBradesco && !sameNumbers(live, saved.result) ? live : null },
    tools,
    fieldError: key => (pending && COMPARED.includes(key) ? '' : readiness.errors[key]) || (showErrors && readiness.missing.find(item => item.key === key)?.message) || '',
    change,
    calculateNow: () => setCalcForm(form),
    showMissing: () => setShowErrors(true),
    refreshSaved: () => setSaved(null),
    reset: () => {
      setForm(INITIAL_FORM);
      setCalcForm(INITIAL_FORM);
      setSaved(null);
      setShowErrors(false);
    },
  };
}
