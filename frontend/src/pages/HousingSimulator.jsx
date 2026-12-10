import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  AlertCircle,
  BadgeCheck,
  Check,
  Building2,
  Calculator,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Circle,
  CircleDollarSign,
  Clock3,
  Copy,
  FileDown,
  Home,
  Info,
  GitCompareArrows,
  Landmark,
  Percent,
  RotateCcw,
  Save,
  TriangleAlert,
  WalletCards,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { MUNICIPAL_LIMITS, MUNICIPAL_TABLE_EFFECTIVE_DATE } from '../data/municipalLimits';
import { ageOn, calculateHousingSimulation, estimateLastInstallment, mcmvIncomeBand, monthsUntil80y6m, programMaxTerm, PRO_COTISTA_RULES } from '../utils/housingSimulator';
import { productName } from '../utils/housingProduct';
import { SIMULATOR_BRADESCO_ENABLED } from '../config/features';
import SaveSimulationModal from '../components/SaveSimulationModal';
import FancySelect from '../components/FancySelect';
import Button from '../components/ui/Button';
import { controlClass, surfaceClass } from '../components/ui/styles';
import useMobileLayout from '../hooks/useMobileLayout';
import { useAuth } from '../context/AuthContext';

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const percent = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const wholePercent = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const bankName = bank => (bank === 'CAIXA' ? 'CAIXA' : 'Bradesco');
// "Na CAIXA" e "No Bradesco".
const inBank = bank => (bank === 'CAIXA' ? 'Na CAIXA' : 'No Bradesco');
const STATE_NAMES = {
  AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará',
  DF: 'Distrito Federal', ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão',
  MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais', PA: 'Pará',
  PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro',
  RN: 'Rio Grande do Norte', RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima',
  SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins',
};

const INITIAL_FORM = {
  bank: 'CAIXA',
  modality: 'SBPE',
  birthDate: '',
  income: '',
  // MCMV e Pró-Cotista: a maioria dos clientes tem 3 anos de FGTS, então a simulação já começa em "Sim".
  fgts3y: true,
  previousSubsidy: 'no',
  uf: '',
  municipality: '',
  propertyValue: '',
  downPayment: '',
  propertyCondition: 'Usado',
  system: 'SAC',
  term: '',
  targetInstallment: '',
  relationship: 'b1',
};

// Espera depois da última tecla antes de recalcular, para não piscar valores intermediários.
const RECALCULATE_DELAY = 300;

// Onde fica cada campo obrigatório, para levar o foco até ele.
const FIELD_SELECTORS = {
  birthDate: '#sim-birth-date',
  income: '#sim-income',
  uf: 'button[aria-haspopup="listbox"][aria-label="Estado"]',
  municipality: 'button[aria-haspopup="listbox"][aria-label="Município"]',
  propertyValue: '#sim-property-value',
  downPayment: '#sim-down-payment',
};
const REQUIRED_MESSAGES = {
  birthDate: 'Informe a data de nascimento.',
  income: 'Informe a renda familiar.',
  uf: 'Selecione o estado.',
  municipality: 'Selecione o município.',
  propertyValue: 'Informe o valor do imóvel.',
};

function parseCurrency(value) {
  if (typeof value === 'number') return value;
  const clean = String(value || '').replace(/[^\d,.-]/g, '');
  if (!clean) return 0;
  if (clean.includes(',')) return Number(clean.replace(/\./g, '').replace(',', '.')) || 0;
  const dots = clean.match(/\./g)?.length || 0;
  return Number(dots > 1 || /\.\d{3}$/.test(clean) ? clean.replace(/\./g, '') : clean) || 0;
}

function formatCurrencyField(value) {
  const number = parseCurrency(value);
  return number ? number.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
}

function formatCurrencyTyping(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (!digits) return '';
  return (Number(digits) / 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function dateBRToISO(value) {
  const match = String(value).match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return '';
  const [, day, month, year] = match;
  const date = new Date(Number(year), Number(month) - 1, Number(day));
  if (date.getDate() !== Number(day) || date.getMonth() !== Number(month) - 1 || date.getFullYear() !== Number(year)) return '';
  return `${year}-${month}-${day}`;
}

function formatDateTyping(value) {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

// "420 meses" → "35 anos"; "167 meses" → "13 anos e 11 meses".
function formatYears(months) {
  const years = Math.floor(months / 12);
  const rest = months % 12;
  if (!years) return '';
  const yearText = `${years} ${years === 1 ? 'ano' : 'anos'}`;
  return rest ? `${yearText} e ${rest} ${rest === 1 ? 'mês' : 'meses'}` : yearText;
}

function municipalityFor(scenario) {
  const item = (MUNICIPAL_LIMITS[scenario.uf] || []).find(([name]) => name === scenario.municipality);
  return item ? { uf: scenario.uf, name: item[0], limit: item[1] } : null;
}

function simulateScenario(scenario) {
  return calculateHousingSimulation({
    ...scenario,
    birthDate: dateBRToISO(scenario.birthDate),
    income: parseCurrency(scenario.income),
    propertyValue: parseCurrency(scenario.propertyValue),
    downPayment: parseCurrency(scenario.downPayment),
    targetInstallment: parseCurrency(scenario.targetInstallment),
  }, municipalityFor(scenario));
}

function alternativeFor(scenario, currentResult) {
  const bank = currentResult.bank === 'CAIXA' ? 'BRADESCO' : 'CAIXA';
  return simulateScenario({ ...scenario, bank, modality: bank === 'CAIXA' ? 'SBPE' : scenario.modality });
}

// Dados necessários para calcular. O resultado aparece assim que todos estão completos.
function readinessOf(form) {
  const isMcmv = form.bank === 'CAIXA' && form.modality === 'MCMV';
  const birthValid = Boolean(dateBRToISO(form.birthDate));
  const propertyValue = parseCurrency(form.propertyValue);
  const items = [
    { key: 'birthDate', label: 'Data de nascimento', done: birthValid },
    { key: 'income', label: 'Renda familiar', done: parseCurrency(form.income) > 0 },
    ...(isMcmv ? [
      { key: 'uf', label: 'Estado do imóvel', done: Boolean(form.uf) },
      { key: 'municipality', label: 'Município do imóvel', done: Boolean(form.municipality) },
    ] : []),
    { key: 'propertyValue', label: 'Valor do imóvel', done: propertyValue > 0 },
  ];
  const errors = {};
  if (form.birthDate.length === 10 && !birthValid) errors.birthDate = 'Data de nascimento inválida. Use dia/mês/ano.';
  if (propertyValue > 0 && parseCurrency(form.downPayment) > propertyValue) errors.downPayment = 'A entrada não pode ser maior que o valor do imóvel.';
  const blocking = items.find(item => !item.done)?.key || Object.keys(errors)[0] || null;
  return { items, errors, blocking, ready: !blocking };
}

function buildShareSummary(result) {
  const product = productName(result);
  const generatedAt = new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date());

  return [
    '🏠 *SIMULAÇÃO HABITACIONAL*',
    '',
    `🏦 *Instituição:* ${result.bank === 'CAIXA' ? 'CAIXA' : 'Bradesco'}`,
    `📋 *Produto:* ${product}`,
    `📊 *Sistema:* ${result.system}`,
    '',
    '💰 *RESUMO FINANCEIRO*',
    `• Valor do imóvel: *${currency.format(result.propertyValue)}*`,
    `• Valor financiado: *${currency.format(result.financed)}*`,
    `• Entrada necessária: *${currency.format(result.requiredEntry)}*`,
    `• Valor parcela: *${currency.format(result.installment.total)}*`,
    '',
    '📌 *CONDIÇÕES DA SIMULAÇÃO*',
    `• Prazo: *${result.term} meses*`,
    `• Taxa efetiva: *${percent.format(result.rate.effective)}% a.a.*`,
    `• Cota utilizada: *${percent.format(result.quota)}%*`,
    '',
    '⚠️ _Valores estimados, sujeitos à análise de crédito, avaliação do imóvel e regras vigentes da instituição financeira._',
    `_Simulação gerada em ${generatedAt}._`,
  ].join('\n');
}

const fieldClass = controlClass;
const invalidClass = '!border-red-400 focus:!ring-red-100';

function Field({ label, hint, feedback, error, optional = false, children }) {
  return (
    <label className="block space-y-2">
      <span className="text-[13px] font-bold text-slate-700">{label}{optional && <span className="ml-1.5 text-[11px] font-medium text-slate-400">opcional</span>}</span>
      {children}
      <FieldNote hint={hint} feedback={feedback} error={error} />
    </label>
  );
}

// Abaixo do campo: erro, retorno ao vivo (idade, faixa, teto) ou dica, nessa ordem de prioridade.
function FieldNote({ hint, feedback, error }) {
  if (error) return <span className="flex items-start gap-1.5 text-xs font-medium leading-4 text-red-600"><AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />{error}</span>;
  if (feedback) {
    const warning = feedback.tone === 'warning';
    const Icon = warning ? TriangleAlert : Info;
    return <span className={`flex items-start gap-1.5 text-xs font-semibold leading-4 ${warning ? 'text-amber-700' : 'text-primary'}`}><Icon className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />{feedback.text}</span>;
  }
  return hint ? <span className="block text-[11px] leading-4 text-slate-500">{hint}</span> : null;
}

function SectionTitle({ icon, children }) {
  const Icon = icon;
  return <h2 className="flex items-center gap-2 text-sm font-bold text-slate-800"><Icon className="h-4 w-4 text-primary" aria-hidden="true" />{children}</h2>;
}

function CurrencyField({ id, value, onChange, placeholder, invalid = false }) {
  return (
    <div className="relative">
      <span className="absolute inset-y-0 left-3.5 flex items-center text-sm font-medium text-gray-400">R$</span>
      <input
        id={id}
        className={`${fieldClass} pl-10 ${invalid ? invalidClass : ''}`}
        inputMode="decimal"
        value={value}
        placeholder={placeholder}
        aria-invalid={invalid || undefined}
        onChange={(event) => onChange(formatCurrencyTyping(event.target.value))}
        onBlur={() => onChange(formatCurrencyField(value))}
      />
    </div>
  );
}

function ResponsiveSelect({ value, onChange, options, placeholder = 'Selecione', disabled = false, ariaLabel, typeahead = true, searchable = false, searchPlaceholder }) {
  return <FancySelect value={value} onChange={onChange} options={options} placeholder={placeholder} disabled={disabled} ariaLabel={ariaLabel} typeahead={typeahead} searchable={searchable} searchPlaceholder={searchPlaceholder} />;
}

// Tons do botão escolhido: azul cheio (banco e modalidade), vermelho (Bradesco) e leve (demais escolhas).
const CHOICE_TONES = {
  blue: 'border-primary/20 bg-primary text-white shadow-sm ring-1 ring-primary/10',
  red: 'border-red-200 bg-red-50 text-red-700 shadow-sm ring-1 ring-red-100',
  soft: 'border-primary/30 bg-primary/10 text-primary ring-1 ring-primary/20',
};

function Choice({ selected, onClick, children, tone = 'soft', disabled = false, title, fit = false }) {
  const active = CHOICE_TONES[tone] || CHOICE_TONES.soft;
  const isActive = selected && !disabled;
  return (
    <button type="button" onClick={onClick} disabled={disabled} title={title} aria-pressed={isActive} className={`min-h-11 min-w-0 ${fit ? 'flex-auto' : 'flex-1'} rounded-xl border px-3 py-2 text-sm font-bold leading-5 transition disabled:cursor-not-allowed disabled:border-transparent disabled:bg-slate-100 disabled:text-slate-400 ${isActive ? active : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'}`}>
      <span className="inline-flex items-center justify-center gap-1.5">
        {isActive && tone === 'soft' && <Check className="h-4 w-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />}
        {children}
      </span>
    </button>
  );
}

// Escolha entre poucas opções (Sim/Não, SAC/PRICE...) com botões em vez de lista.
// "fit": cada botão cresce a partir da largura do próprio texto, para rótulos de tamanhos diferentes caberem sem quebrar.
function ChoiceGroup({ label, hint, feedback, options, value, onChange, fit = false }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="space-y-2">
      <p id={id} className="text-[13px] font-bold text-slate-700">{label}</p>
      <div className="flex gap-2">
        {options.map(option => (
          <Choice key={String(option.value)} selected={value === option.value} tone={option.tone} disabled={option.disabled} title={option.title} fit={fit} onClick={() => onChange(option.value)}>
            {option.label}
          </Choice>
        ))}
      </div>
      <FieldNote hint={hint} feedback={feedback} />
    </div>
  );
}

const TERM_PRESETS = [240, 300, 360, 420];

// Prazo em botões; "Outro" abre um campo para qualquer número de meses.
function TermPicker({ value, maxTerm, custom, onCustomChange, onChoose, onType }) {
  const id = useId();
  const inputRef = useRef(null);
  const term = Number(value) || 0;
  const showCustom = custom || (term > 0 && !TERM_PRESETS.includes(term));
  const years = formatYears(maxTerm);
  const openCustom = () => {
    onCustomChange(true);
    window.requestAnimationFrame(() => inputRef.current?.focus());
  };
  return (
    <div role="group" aria-labelledby={id} className="space-y-2 sm:col-span-2">
      <p id={id} className="text-[13px] font-bold text-slate-700">Prazo</p>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        <Choice selected={!showCustom && !term} onClick={() => { onCustomChange(false); onChoose(''); }}>Máximo</Choice>
        {TERM_PRESETS.map(option => (
          <Choice key={option} selected={!showCustom && term === option} disabled={option > maxTerm} title={option > maxTerm ? `Prazo máximo disponível: ${maxTerm} meses` : undefined} onClick={() => { onCustomChange(false); onChoose(String(option)); }}>
            {option}
          </Choice>
        ))}
        <Choice selected={showCustom} onClick={openCustom}>Outro</Choice>
      </div>
      {showCustom && (
        <div className="relative max-w-[240px]">
          <Clock3 className="absolute left-3.5 top-3.5 h-4 w-4 text-gray-400" aria-hidden="true" />
          <input ref={inputRef} id="sim-term" aria-label="Prazo em meses" className={`${fieldClass} pl-10`} type="number" min="1" max={maxTerm || 420} placeholder="Meses" value={value} onChange={(event) => onType(event.target.value)} />
        </div>
      )}
      <FieldNote hint={maxTerm > 0 ? `Máximo disponível: ${maxTerm} meses${years ? ` (${years})` : ''}.` : ''} />
    </div>
  );
}

function Metric({ icon, label, value, hint }) {
  const Icon = icon;
  return (
    <div className="min-w-0 bg-white p-4">
      <div className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.08em] text-slate-500">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-500"><Icon className="h-3.5 w-3.5" /></span>
        <span className="min-w-0 leading-4">{label}</span>
      </div>
      <p className="truncate text-base font-bold tracking-tight text-slate-800" title={value}>{value}</p>
      {hint && <p className="mt-0.5 truncate text-xs text-slate-500" title={hint}>{hint}</p>}
    </div>
  );
}

// Destaque: o que o cliente pergunta primeiro — parcela, entrada e quanto o banco financia.
function ResultHighlight({ result }) {
  const last = estimateLastInstallment(result);
  const trend = result.system === 'SAC'
    ? `Diminui a cada mês até cerca de ${currency.format(last)} na última (SAC).`
    : `Praticamente estável; a última fica em cerca de ${currency.format(last)} (PRICE).`;
  return (
    <div className={`${result.bank === 'CAIXA' ? 'bg-secondary' : 'bg-red-800'} p-5 text-white sm:p-6`}>
      <div className="flex items-start justify-between gap-4">
        <div><p className="text-xs font-semibold uppercase tracking-wider text-white/70">Enquadramento</p><h2 className="mt-1 text-xl font-bold">{result.program}</h2></div>
        <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold backdrop-blur">{result.system}</span>
      </div>
      <div className="mt-5">
        <p className="text-sm text-white/75">1ª parcela</p>
        <p className="mt-1 text-3xl font-bold tracking-tight">{currency.format(result.installment.total)}</p>
        {last > 0 && <p className="mt-1 text-xs leading-5 text-white/75">{trend}</p>}
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-white/15 pt-4">
        <div className="min-w-0"><dt className="text-xs text-white/70">Entrada necessária</dt><dd className="mt-1 truncate text-lg font-bold tracking-tight">{currency.format(result.requiredEntry)}</dd></div>
        <div className="min-w-0"><dt className="text-xs text-white/70">Valor financiado</dt><dd className="mt-1 truncate text-lg font-bold tracking-tight">{currency.format(result.financed)}</dd></div>
      </dl>
    </div>
  );
}

// Texto do aviso com o detalhe que ajuda a explicar o número ao cliente.
function describeAlert(alert, result) {
  if (alert.code === 'income') {
    return `Limitado pela renda: a parcela pode ser de até ${currency.format(result.maxPayment)} (${Math.round(result.commitment * 100)}% da renda).`;
  }
  if (alert.code === 'term-max' && result.maxTerm === result.ageTerm && result.ageTerm < 420) {
    return `Prazo máximo de ${result.term} meses, limitado pela idade (o contrato precisa terminar até os 80 anos e 6 meses).`;
  }
  return alert.message;
}

const isGenericSuccess = alert => alert.code === 'ok' || (!alert.code && /^Simulação compatível/.test(alert.message));

// Diagnóstico no topo do resultado: o que mudou, por quê e quanto falta de entrada.
function ResultDiagnosis({ result, informedEntry }) {
  const errors = result.alerts.filter(alert => alert.type === 'error');
  const warnings = result.alerts.filter(alert => alert.type === 'warning');
  const reasons = [...errors, ...warnings].map(alert => describeAlert(alert, result));
  const entryGap = result.fatal ? 0 : result.requiredEntry - informedEntry;
  if (entryGap > .01) {
    reasons.push(informedEntry > 0
      ? `Entrada necessária de ${currency.format(result.requiredEntry)}: ${currency.format(entryGap)} a mais que os ${currency.format(informedEntry)} informados.`
      : `Entrada necessária de ${currency.format(result.requiredEntry)} (nenhuma entrada informada).`);
  }
  const notes = result.alerts
    .filter(alert => alert.type === 'info' || (alert.type === 'success' && !isGenericSuccess(alert)))
    .map(alert => describeAlert(alert, result));

  const diagnosis = errors.length || result.fatal
    ? { icon: AlertCircle, title: 'Fora dos parâmetros', text: 'Revise os impedimentos indicados.', className: 'border-red-200 bg-red-50 text-red-800' }
    : warnings.length
      ? { icon: TriangleAlert, title: 'Simulação com ajustes', text: 'A operação foi recalculada conforme os limites encontrados.', className: 'border-amber-200 bg-amber-50 text-amber-800' }
      : { icon: CheckCircle2, title: 'Dentro dos parâmetros', text: 'Os dados informados são compatíveis com esta simulação.', className: 'border-emerald-200 bg-emerald-50 text-emerald-800' };
  const Icon = diagnosis.icon;

  return (
    <div className="space-y-2.5">
      <div className={`flex items-start gap-3 rounded-xl border p-4 ${diagnosis.className}`} role="status">
        <div className="rounded-full bg-white/70 p-2"><Icon className="h-5 w-5" aria-hidden="true" /></div>
        <div className="min-w-0">
          <p className="font-bold">{diagnosis.title}</p>
          {reasons.length ? (
            <ul className="mt-1.5 space-y-1.5 text-sm leading-5" aria-label="Motivos">
              {reasons.map(reason => <li key={reason} className="flex gap-2"><span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-current" />{reason}</li>)}
            </ul>
          ) : <p className="mt-0.5 text-sm opacity-80">{diagnosis.text}</p>}
        </div>
      </div>
      {notes.length > 0 && (
        <ul className="space-y-1 px-1 text-xs leading-5 text-slate-500" aria-label="Observações">
          {notes.map(note => <li key={note} className="flex gap-1.5"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />{note}</li>)}
        </ul>
      )}
    </div>
  );
}

// Enquanto faltam dados: o que ainda precisa ser preenchido, com atalho para cada campo.
function PendingResult({ readiness, onFocusField }) {
  const remaining = readiness.items.filter(item => !item.done).length;
  const errors = Object.entries(readiness.errors);
  return (
    <div className={`overflow-hidden ${surfaceClass}`}>
      <div className="border-b border-slate-200 px-5 py-4"><p className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-400">Resumo financeiro</p><h2 className="mt-1 font-bold text-slate-900">Resultado da simulação</h2></div>
      <div className="p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><CircleDollarSign className="h-6 w-6" aria-hidden="true" /></div>
          <div>
            <h3 className="font-bold text-slate-800">{remaining ? `${remaining === 1 ? 'Falta 1 dado' : `Faltam ${remaining} dados`} para calcular` : readiness.ready ? 'Calculando…' : 'Revise os dados informados'}</h3>
            <p className="mt-1 text-sm leading-6 text-slate-500">O resultado aparece aqui e é atualizado a cada alteração.</p>
          </div>
        </div>
        <ul className="mt-5 space-y-2" aria-label="Dados necessários para o cálculo">
          {readiness.items.map(item => (
            <li key={item.key}>
              <button type="button" disabled={item.done} onClick={() => onFocusField(item.key)} className={`flex min-h-11 w-full items-center gap-3 rounded-xl border px-3.5 text-left text-sm transition ${item.done ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-slate-200 bg-white text-slate-700 hover:border-primary/30 hover:bg-primary/5'}`}>
                {item.done ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" /> : <Circle className="h-4 w-4 shrink-0 text-slate-300" aria-hidden="true" />}
                <span className="flex-1 font-medium">{item.label}</span>
                <span className={item.done ? 'sr-only' : 'text-xs font-bold text-primary'}>{item.done ? 'preenchido' : 'Preencher'}</span>
              </button>
            </li>
          ))}
        </ul>
        {errors.length > 0 && (
          <ul className="mt-3 space-y-2" aria-label="Dados a corrigir">
            {errors.map(([key, message]) => (
              <li key={key}>
                <button type="button" onClick={() => onFocusField(key)} className="flex w-full items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-left text-sm font-medium text-red-700 transition hover:bg-red-100">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{message}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// Quando não há financiamento possível: só os impedimentos e o que tentar em seguida.
function BlockedResult({ result, alternatives }) {
  return (
    <div className={`overflow-hidden ${surfaceClass}`}>
      <div className={`${result.bank === 'CAIXA' ? 'bg-secondary' : 'bg-red-800'} p-5 text-white sm:p-6`}>
        <p className="text-xs font-semibold uppercase tracking-wider text-white/70">Enquadramento</p>
        <h2 className="mt-1 text-xl font-bold">{result.program}</h2>
        <p className="mt-4 text-sm text-white/80">Não há financiamento possível com estes dados.</p>
      </div>
      <div className="space-y-4 p-4 sm:p-5">
        <ResultDiagnosis result={result} informedEntry={0} />
        {alternatives.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Simular com os mesmos dados</p>
            <div className="grid gap-2">
              {alternatives.map(option => (
                <Button key={option.label} onClick={option.onClick} variant="primarySoft" size="lg" className="w-full">
                  <GitCompareArrows className="h-4 w-4" /> {option.label}
                </Button>
              ))}
            </div>
          </div>
        )}
        <p className="text-xs leading-5 text-gray-400">Estimativa comercial sujeita à análise de crédito, avaliação do imóvel e regras vigentes da instituição.</p>
      </div>
    </div>
  );
}

// Itens comparados; "better" diz o que é melhor para o cliente (null = neutro).
const COMPARISON_ROWS = [
  { label: '1ª parcela', noun: 'parcela', get: r => r.installment.total, format: v => currency.format(v), better: 'lower' },
  { label: 'Entrada necessária', noun: 'entrada', get: r => r.requiredEntry, format: v => currency.format(v), better: 'lower' },
  { label: 'Valor financiado', noun: 'financiamento', get: r => r.financed, format: v => currency.format(v), better: 'higher' },
  { label: 'Taxa efetiva', noun: 'taxa', get: r => r.rate.effective, format: v => `${percent.format(v)}% a.a.`, diff: v => `${percent.format(v)} p.p.`, better: 'lower' },
  { label: 'Prazo', noun: 'prazo', get: r => r.term, format: v => `${v} meses`, diff: v => `${v} ${v === 1 ? 'mês' : 'meses'}`, better: null },
];

// Diferença do outro banco em relação à simulação atual, com o tom do ponto de vista do cliente.
function compareRow(row, current, alternative) {
  const delta = row.get(alternative) - row.get(current);
  if (Math.abs(delta) < .005) return { delta: 0 };
  const amount = (row.diff || row.format)(Math.abs(delta));
  const favorable = row.better === 'lower' ? delta < 0 : row.better === 'higher' ? delta > 0 : null;
  return {
    delta,
    text: `${row.noun} ${amount} ${delta > 0 ? 'maior' : 'menor'}`,
    signed: `${delta > 0 ? '+' : '−'}${amount}`,
    favorable,
  };
}

const toneChip = favorable => (favorable == null ? 'bg-slate-100 text-slate-600' : favorable ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700');
const toneText = favorable => (favorable == null ? 'text-slate-500' : favorable ? 'text-emerald-600' : 'text-red-600');

function ComparisonPanel({ current, alternative, onClose }) {
  const currentName = bankName(current.bank);
  const alternativeName = bankName(alternative.bank);
  const inAlternative = inBank(alternative.bank);
  const rows = COMPARISON_ROWS.map(row => ({ ...row, ...compareRow(row, current, alternative) }));
  const differences = rows.filter(row => row.delta);
  const blockers = alternative.alerts.filter(alert => alert.type === 'error');

  return (
    <section aria-labelledby="comparison-title" className="overflow-hidden rounded-xl border border-slate-200">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-3">
        <div className="min-w-0">
          <h3 id="comparison-title" className="flex items-center gap-2 text-sm font-bold text-slate-800"><GitCompareArrows className="h-4 w-4 text-primary" aria-hidden="true" /> {currentName} × {alternativeName}</h3>
          <p className="mt-0.5 text-xs text-slate-500">Mesmos dados aplicados às regras de cada banco.</p>
        </div>
        <button type="button" onClick={onClose} className="-mr-1 rounded-lg p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700" aria-label="Fechar comparação"><X className="h-4 w-4" /></button>
      </div>
      {alternative.fatal ? (
        <div className="px-4 py-3 text-sm">
          <p className="font-semibold text-slate-800">{inAlternative} não há financiamento possível com estes dados.</p>
          {blockers.length > 0 && <ul className="mt-1.5 space-y-1 text-slate-600">{blockers.map(alert => <li key={alert.message}>{describeAlert(alert, alternative)}</li>)}</ul>}
        </div>
      ) : (
        <>
          <div className="px-4 py-3">
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{inAlternative}</p>
            {differences.length ? (
              <ul className="mt-2 flex flex-wrap gap-1.5" aria-label={`Diferenças: ${inAlternative}`}>
                {differences.map(row => <li key={row.label} className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${toneChip(row.favorable)}`}>{row.text}</li>)}
              </ul>
            ) : <p className="mt-1 text-sm text-slate-600">Mesmas condições nos dois bancos.</p>}
          </div>
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th scope="col" className="px-4 py-2 text-left font-bold">Condição</th>
                <th scope="col" className="px-2 py-2 text-right font-bold">{currentName} <span className="font-medium normal-case tracking-normal text-slate-400">(atual)</span></th>
                <th scope="col" className="px-4 py-2 text-right font-bold">{alternativeName}</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-slate-100">
                <th scope="row" className="px-4 py-2.5 text-left font-medium text-slate-500">Produto</th>
                <td className="px-2 py-2.5 text-right font-semibold text-slate-700">{current.program}</td>
                <td className="px-4 py-2.5 text-right font-semibold text-slate-700">{alternative.program}</td>
              </tr>
              {rows.map(row => (
                <tr key={row.label} className="border-t border-slate-100 align-top">
                  <th scope="row" className="px-4 py-2.5 text-left font-medium text-slate-500">{row.label}</th>
                  <td className="whitespace-nowrap px-2 py-2.5 text-right font-bold text-slate-700">{row.format(row.get(current))}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right">
                    <span className="block font-bold text-slate-700">{row.format(row.get(alternative))}</span>
                    {row.delta !== 0 && <span className={`block text-[11px] font-semibold ${toneText(row.favorable)}`}>{row.signed}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="border-t border-slate-100 bg-slate-50 px-4 py-2.5 text-[11px] leading-4 text-slate-500">Verde é melhor para o cliente e vermelho é pior. Não representa aprovação de crédito.</p>
        </>
      )}
    </section>
  );
}

// Celular: barra fixa com o resultado ao vivo. Tocar abre o resultado completo ou leva ao dado que falta.
function MobileResultBar({ result, readiness, pending, tone, onOpen }) {
  const remaining = readiness.items.filter(item => !item.done).length;
  const pill = text => (
    <span className={`flex shrink-0 items-center gap-1 rounded-xl px-3.5 py-2.5 text-sm font-bold text-white ${tone === 'red' ? 'bg-red-600' : 'bg-primary'}`}>
      {text}<ChevronRight className="h-4 w-4" aria-hidden="true" />
    </span>
  );
  const status = (label, text) => (
    <span className="min-w-0 flex-1">
      <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</span>
      <span className="block truncate text-sm font-bold text-slate-800">{text}</span>
    </span>
  );
  let body;
  let ariaLabel;
  if (!result && readiness.ready) {
    body = <>{status('Resultado', 'Calculando…')}{pill('Ver')}</>;
    ariaLabel = 'Calculando. Ver resultado.';
  } else if (!result) {
    const text = remaining ? `${remaining === 1 ? 'Falta 1 dado' : `Faltam ${remaining} dados`} para calcular` : 'Revise os dados informados';
    body = <>{status('Resultado', text)}{pill(remaining ? 'Preencher' : 'Revisar')}</>;
    ariaLabel = `${text}. Ir para o próximo dado.`;
  } else if (result.fatal) {
    body = <>{status(result.program, 'Não há financiamento possível')}{pill('Ver motivos')}</>;
    ariaLabel = 'Não há financiamento possível. Ver motivos.';
  } else {
    const installment = currency.format(result.installment.total);
    const financed = currency.format(result.financed);
    body = (
      <>
        <span className={`grid min-w-0 flex-1 grid-cols-2 gap-3 transition-opacity ${pending ? 'opacity-60' : ''}`}>
          <span className="min-w-0"><span className="block text-[11px] font-semibold text-slate-500">1ª parcela</span><span className="block truncate text-base font-bold tracking-tight text-slate-900">{installment}</span></span>
          <span className="min-w-0"><span className="block text-[11px] font-semibold text-slate-500">Financiado</span><span className="block truncate text-base font-bold tracking-tight text-slate-900">{financed}</span></span>
        </span>
        {pill('Ver')}
      </>
    );
    ariaLabel = `Ver resultado completo: 1ª parcela ${installment}, financiado ${financed}.`;
  }
  return (
    <div className="mobile-safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white/95 px-4 py-3 shadow-[0_-8px_24px_rgba(15,23,42,0.12)] backdrop-blur">
      <button type="button" onClick={onOpen} aria-label={ariaLabel} data-result-bar className="mx-auto flex w-full max-w-2xl items-center gap-3 text-left">{body}</button>
    </div>
  );
}

function HousingSimulator() {
  const mobile = useMobileLayout();
  const location = useLocation();
  const restoredSimulation = location.state?.housingSimulation;
  const restoredInput = restoredSimulation?.inputSnapshot;
  // Com o Bradesco desligado, a simulação salva nele aparece como foi gravada, mas qualquer alteração recalcula na CAIXA.
  const restoredForm = restoredInput
    ? { ...INITIAL_FORM, ...restoredInput, ...(!SIMULATOR_BRADESCO_ENABLED && restoredInput.bank === 'BRADESCO' ? { bank: 'CAIXA', modality: 'SBPE' } : {}) }
    : INITIAL_FORM;
  const [form, setForm] = useState(restoredForm);
  // Dados usados no cálculo: acompanham o formulário com uma pequena espera enquanto se digita.
  const [calcForm, setCalcForm] = useState(restoredForm);
  // Simulação salva reaberta: mostra o resultado gravado até a primeira alteração.
  const [savedResult, setSavedResult] = useState(restoredSimulation?.resultSnapshot || null);
  const [showComparison, setShowComparison] = useState(false);
  const [showSaveModal, setShowSaveModal] = useState(false);
  // Salvar no cadastro exige acesso ao CRM; corretores ficam com PDF e resumo.
  const clientAccess = useAuth().canAccessClients();
  const [showErrors, setShowErrors] = useState(false);
  const [customTerm, setCustomTerm] = useState(false);
  const [mobilePane, setMobilePane] = useState(restoredSimulation?.resultSnapshot ? 'result' : 'data');
  const comparisonRef = useRef(null);

  useEffect(() => {
    if (calcForm === form) return undefined;
    const timer = window.setTimeout(() => setCalcForm(form), RECALCULATE_DELAY);
    return () => window.clearTimeout(timer);
  }, [form, calcForm]);

  const readiness = useMemo(() => readinessOf(form), [form]);
  const calcReady = useMemo(() => readinessOf(calcForm).ready, [calcForm]);
  const liveResult = useMemo(() => (calcReady ? simulateScenario(calcForm) : null), [calcForm, calcReady]);
  const result = savedResult || liveResult;
  const calcPending = calcForm !== form;
  const comparison = useMemo(() => (showComparison && result && !result.fatal ? alternativeFor(calcForm, result) : null), [showComparison, result, calcForm]);

  useEffect(() => {
    if (showComparison) comparisonRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
  }, [showComparison]);

  const municipalities = useMemo(() => MUNICIPAL_LIMITS[form.uf] || [], [form.uf]);

  // Campos digitados recalculam após a pausa; escolhas (botões e listas) recalculam na hora.
  const update = (updates, { immediate = true } = {}) => {
    const next = { ...form, ...updates };
    setForm(next);
    if (immediate) setCalcForm(next);
    setSavedResult(null);
  };
  const type = (field, value) => update({ [field]: value }, { immediate: false });
  const choose = (field, value) => update({ [field]: value });

  const fieldError = (key) => readiness.errors[key] || (showErrors && !readiness.items.find(item => item.key === key)?.done ? REQUIRED_MESSAGES[key] : '');

  const scrollToTop = () => document.querySelector('.workspace-canvas')?.scrollTo?.({ top: 0, behavior: 'smooth' });

  // Leva até o campo (voltando aos dados no celular) e coloca o cursor nele.
  const focusField = (key) => {
    if (mobile) setMobilePane('data');
    window.requestAnimationFrame(() => {
      const element = document.querySelector(FIELD_SELECTORS[key]);
      element?.focus({ preventScroll: true });
      element?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    });
  };

  const showMissing = () => {
    setShowErrors(true);
    focusField(readiness.blocking);
  };

  const openMobileResult = () => {
    if (!readiness.ready) {
      showMissing();
      return;
    }
    setCalcForm(form);
    setMobilePane('result');
    scrollToTop();
  };

  const backToData = () => {
    setMobilePane('data');
    scrollToTop();
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!readiness.ready) showMissing();
    else if (mobile) openMobileResult();
  };

  const copySummary = async () => {
    if (!result) return;
    const summary = buildShareSummary(result);
    try {
      await navigator.clipboard.writeText(summary);
      toast.success('Resumo copiado para a área de transferência.');
    } catch {
      const textArea = document.createElement('textarea');
      textArea.value = summary;
      textArea.style.position = 'fixed';
      textArea.style.opacity = '0';
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      textArea.remove();
      toast.success('Resumo copiado para a área de transferência.');
    }
  };

  const generatePdf = async () => {
    if (!result) return;
    try {
      // jsPDF e as fontes da Caixa só são baixados quando o PDF é pedido.
      const { downloadHousingSimulationPdf } = await import('../utils/housingSimulationPdf');
      downloadHousingSimulationPdf(result, new Date(), { ...calcForm, income: parseCurrency(calcForm.income) });
      toast.success('PDF da simulação gerado com sucesso.');
    } catch {
      toast.error('Não foi possível gerar o PDF da simulação.');
    }
  };

  const reset = () => {
    setForm(INITIAL_FORM);
    setCalcForm(INITIAL_FORM);
    setSavedResult(null);
    setShowComparison(false);
    setShowErrors(false);
    setCustomTerm(false);
    setMobilePane('data');
    scrollToTop();
  };

  const isCaixa = form.bank === 'CAIXA';
  const isMcmv = isCaixa && form.modality === 'MCMV';
  const isProCotista = isCaixa && form.modality === 'PROCOTISTA';
  const modality = isMcmv || isProCotista ? form.modality : 'SBPE';
  const proCotistaUsed = form.propertyCondition !== 'Novo';

  // Retorno enquanto preenche: idade e prazo máximo, faixa do MCMV pela renda e teto do município.
  const birthISO = dateBRToISO(form.birthDate);
  const productMaxTerm = programMaxTerm({ bank: form.bank, modality: form.modality, system: form.system });
  const termLimit = birthISO ? Math.min(productMaxTerm, monthsUntil80y6m(birthISO)) : productMaxTerm;
  const ageFeedback = birthISO ? (() => {
    const age = ageOn(birthISO);
    if (termLimit < 1) return { tone: 'warning', text: `${age} anos · acima da idade máxima para financiar (80 anos e 6 meses).` };
    return { text: `${age} anos · prazo máximo de ${termLimit} meses${termLimit < productMaxTerm ? ' pela idade' : ''}.` };
  })() : null;
  const incomeBand = isMcmv ? mcmvIncomeBand(parseCurrency(form.income)) : null;
  const incomeFeedback = isProCotista
    ? (proCotistaUsed && parseCurrency(form.income) > PRO_COTISTA_RULES.maxIncomeUsed ? { tone: 'warning', text: 'Renda acima do limite de R$ 12.000 do Pró-Cotista para imóvel usado.' } : null)
    : !incomeBand ? null : incomeBand === 'Não se enquadra'
      ? { tone: 'warning', text: 'Renda acima do limite do MCMV (R$ 13.000).' }
      : { text: `Pela renda: ${incomeBand} do MCMV.` };
  const fgtsFeedback = isProCotista && !form.fgts3y ? { tone: 'warning', text: 'Sem 3 anos de FGTS o cliente não pode usar o Pró-Cotista.' } : null;
  const selectedMunicipality = isMcmv ? municipalityFor(form) : null;
  const municipalityFeedback = selectedMunicipality
    ? { text: `Teto do MCMV em ${selectedMunicipality.name}: ${currency.format(selectedMunicipality.limit)}.` }
    : null;
  const propertyValueFeedback = isProCotista && parseCurrency(form.propertyValue) > PRO_COTISTA_RULES.maxPropertyValue
    ? { tone: 'warning', text: 'Acima do teto de R$ 1.000.000 do Pró-Cotista.' }
    : null;
  const proCotistaQuota = PRO_COTISTA_RULES.quota[proCotistaUsed ? 'Usado' : 'Novo'];
  const conditionFeedback = isProCotista ? { text: `Pró-Cotista: financia até ${proCotistaQuota.SAC}% no SAC e ${proCotistaQuota.PRICE}% no PRICE.` } : null;

  // Alternativas quando o MCMV ou o Pró-Cotista não se enquadram (renda, valor ou FGTS fora do programa).
  const programBlocked = result?.fatal && result.bank === 'CAIXA' && ['MCMV', 'PROCOTISTA'].includes(calcForm.modality)
    && result.alerts.some(alert => ['mcmv-income', 'mcmv-value', 'procotista-fgts', 'procotista-value', 'procotista-income'].includes(alert.code) || /ultrapassa o limite/.test(alert.message));
  // Fora do MCMV, o Pró-Cotista costuma ser a taxa mais baixa da CAIXA: só é oferecido se aceitar o cliente.
  const proCotistaFits = programBlocked && calcForm.modality === 'MCMV' && !simulateScenario({ ...calcForm, modality: 'PROCOTISTA' }).fatal;
  const blockedAlternatives = programBlocked
    ? [
      ...(proCotistaFits ? [{ label: 'Simular no Pró-Cotista', onClick: () => choose('modality', 'PROCOTISTA') }] : []),
      { label: 'Simular no SBPE da CAIXA', onClick: () => choose('modality', 'SBPE') },
      ...(SIMULATOR_BRADESCO_ENABLED ? [{ label: 'Simular no Bradesco', onClick: () => choose('bank', 'BRADESCO') }] : []),
    ]
    : [];
  // Simulação salva no Bradesco reaberta com o Bradesco desligado.
  const savedFromBradesco = !SIMULATOR_BRADESCO_ENABLED && savedResult?.bank === 'BRADESCO';

  const showBar = mobile && mobilePane === 'data';

  return (
    <div className={`min-h-full px-3 py-3 sm:px-7 sm:pb-7 sm:pt-3 ${showBar ? 'pb-28' : ''}`}>
      <div className="mx-auto max-w-[1600px]">
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.28fr)_minmax(400px,.72fr)]">
          <form id="housing-simulator-form" noValidate onSubmit={handleSubmit} className={`${mobile && mobilePane !== 'data' ? 'hidden' : ''} overflow-hidden ${surfaceClass}`}>
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 py-2.5 pl-5 pr-3 sm:pl-6">
              <h2 className="font-bold text-slate-900">Dados da simulação</h2>
              <Button onClick={reset} variant="ghost" size="sm"><RotateCcw className="h-4 w-4" /> Limpar simulação</Button>
            </div>

            <div className={`grid gap-4 border-b border-slate-200 bg-slate-50/70 px-5 py-4 sm:px-6 ${SIMULATOR_BRADESCO_ENABLED ? 'sm:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]' : ''}`}>
              {SIMULATOR_BRADESCO_ENABLED && (
                <ChoiceGroup
                  label="Banco"
                  value={form.bank}
                  onChange={value => choose('bank', value)}
                  options={[
                    { value: 'CAIXA', tone: 'blue', label: <span className="flex items-center justify-center gap-2"><Landmark className="h-4 w-4" aria-hidden="true" /> CAIXA</span> },
                    { value: 'BRADESCO', tone: 'red', label: <span className="flex items-center justify-center gap-2"><Building2 className="h-4 w-4" aria-hidden="true" /> Bradesco</span> },
                  ]}
                />
              )}
              <ChoiceGroup
                // Só a CAIXA no simulador: o banco aparece como etiqueta junto da modalidade, em vez de escolha.
                label={SIMULATOR_BRADESCO_ENABLED ? 'Modalidade' : (
                  <span className="flex items-center gap-2">
                    Modalidade
                    <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary"><Landmark className="h-3 w-3" aria-hidden="true" /> CAIXA</span>
                  </span>
                )}
                value={modality}
                onChange={value => choose('modality', value)}
                fit={mobile}
                options={[
                  { value: 'SBPE', tone: 'blue', label: 'SBPE' },
                  // No celular, três botões não comportam o nome inteiro do programa.
                  { value: 'MCMV', tone: 'blue', label: mobile ? 'MCMV' : 'Minha Casa, Minha Vida', disabled: !isCaixa, title: isCaixa ? (mobile ? 'Minha Casa, Minha Vida' : undefined) : 'Disponível só na CAIXA' },
                  { value: 'PROCOTISTA', tone: 'blue', label: 'Pró-Cotista', disabled: !isCaixa, title: isCaixa ? undefined : 'Disponível só na CAIXA' },
                ]}
              />
            </div>

            <section id="simulation-section-0" className="space-y-4 p-5 sm:px-6">
              <SectionTitle icon={WalletCards}>Cliente</SectionTitle>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Data de nascimento" hint="Use o formato dia/mês/ano." feedback={ageFeedback} error={fieldError('birthDate')}>
                  <div className="relative"><CalendarDays className="absolute left-3.5 top-3.5 h-4 w-4 text-gray-400" /><input id="sim-birth-date" className={`${fieldClass} pl-10 ${fieldError('birthDate') ? invalidClass : ''}`} aria-invalid={Boolean(fieldError('birthDate')) || undefined} inputMode="numeric" placeholder="DD/MM/AAAA" value={form.birthDate} onChange={(event) => type('birthDate', formatDateTyping(event.target.value))} /></div>
                </Field>
                <Field label="Renda familiar bruta" feedback={incomeFeedback} error={fieldError('income')}><CurrencyField id="sim-income" value={form.income} onChange={(value) => type('income', value)} invalid={Boolean(fieldError('income'))} /></Field>
                {(isMcmv || isProCotista) && (
                  <ChoiceGroup label="Possui 3 anos de FGTS?" feedback={fgtsFeedback} value={Boolean(form.fgts3y)} onChange={value => choose('fgts3y', value)} options={[{ value: false, label: 'Não' }, { value: true, label: 'Sim' }]} />
                )}
                {isMcmv && (
                  <ChoiceGroup label="Já recebeu subsídio habitacional?" value={form.previousSubsidy} onChange={value => choose('previousSubsidy', value)} options={[{ value: 'no', label: 'Não' }, { value: 'yes', label: 'Sim' }]} />
                )}
              </div>
            </section>

            <section id="simulation-section-1" className="space-y-4 border-t border-slate-100 p-5 sm:px-6">
              <SectionTitle icon={Home}>Imóvel</SectionTitle>
              <div className="grid gap-4 sm:grid-cols-2">
                {isMcmv && (
                  <>
                    <Field label="Estado" error={fieldError('uf')}>
                      <ResponsiveSelect typeahead searchable searchPlaceholder="Digite o estado ou a UF" ariaLabel="Estado" value={form.uf} onChange={(value) => update({ uf: value, municipality: '' })} options={Object.keys(MUNICIPAL_LIMITS).sort().map((uf) => ({ value: uf, label: uf, searchText: STATE_NAMES[uf] }))} />
                    </Field>
                    <Field label="Município" hint={`Tabela vigente desde ${MUNICIPAL_TABLE_EFFECTIVE_DATE}.`} feedback={municipalityFeedback} error={fieldError('municipality')}>
                      <ResponsiveSelect typeahead searchable searchPlaceholder="Digite a cidade" ariaLabel="Município" disabled={!form.uf} value={form.municipality} onChange={(value) => choose('municipality', value)} options={municipalities.map(([name]) => ({ value: name, label: name }))} />
                    </Field>
                  </>
                )}
                <Field label="Valor do imóvel" feedback={propertyValueFeedback} error={fieldError('propertyValue')}><CurrencyField id="sim-property-value" value={form.propertyValue} onChange={(value) => type('propertyValue', value)} invalid={Boolean(fieldError('propertyValue'))} /></Field>
                <ChoiceGroup label="Condição do imóvel" feedback={conditionFeedback} value={form.propertyCondition} onChange={value => choose('propertyCondition', value)} options={[{ value: 'Novo', label: 'Novo' }, { value: 'Usado', label: 'Usado' }]} />
              </div>
            </section>

            <section id="simulation-section-2" className="space-y-4 border-t border-slate-100 p-5 sm:px-6">
              <SectionTitle icon={Calculator}>Financiamento</SectionTitle>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Valor da entrada" optional hint="Se ficar vazio, o resultado mostra a entrada necessária." error={fieldError('downPayment')}><CurrencyField id="sim-down-payment" value={form.downPayment} onChange={(value) => type('downPayment', value)} invalid={Boolean(fieldError('downPayment'))} /></Field>
                <ChoiceGroup label="Sistema de amortização" hint={form.system === 'SAC' ? 'Parcelas começam maiores e diminuem a cada mês.' : 'Parcelas praticamente fixas.'} value={form.system} onChange={value => choose('system', value)} options={[{ value: 'SAC', label: 'SAC' }, { value: 'PRICE', label: 'PRICE' }]} />
                <TermPicker value={form.term} maxTerm={termLimit} custom={customTerm} onCustomChange={setCustomTerm} onChoose={value => choose('term', value)} onType={value => type('term', value)} />
                <Field label="Parcela desejada" optional hint="Limita o financiamento a esta parcela."><CurrencyField id="sim-target-installment" value={form.targetInstallment} onChange={(value) => type('targetInstallment', value)} /></Field>
                {isCaixa && form.modality === 'SBPE' && (
                  <Field label="Relacionamento CAIXA"><ResponsiveSelect ariaLabel="Relacionamento CAIXA" placeholder="" value={form.relationship} onChange={(value) => choose('relationship', value)} options={[{ value: 'none', label: 'Sem relacionamento' }, { value: 'b1', label: 'Bonificação 1' }, { value: 'b2', label: 'Bonificação 2 / Plus' }]} /></Field>
                )}
              </div>
              {!mobile && (
                <p className="flex items-center gap-2 rounded-xl bg-slate-50 px-4 py-3 text-xs leading-5 text-slate-500">
                  <Info className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  O resultado ao lado é recalculado automaticamente a cada alteração.
                </p>
              )}
            </section>
          </form>

          <aside aria-label="Resultado da simulação" className={`${mobile && mobilePane !== 'result' ? 'hidden' : ''} xl:sticky xl:top-4`}>
            {mobile && mobilePane === 'result' && (
              <Button onClick={backToData} variant="secondary" className="mb-3"><ChevronRight className="h-4 w-4 rotate-180" aria-hidden="true" /> Editar dados</Button>
            )}
            {!result ? (
              <PendingResult readiness={readiness} onFocusField={focusField} />
            ) : result.fatal ? (
              <BlockedResult result={result} alternatives={blockedAlternatives} />
            ) : (
              <div className={`overflow-hidden ${surfaceClass} transition-opacity duration-150 ${calcPending ? 'opacity-80' : ''}`} aria-busy={calcPending}>
                <ResultHighlight result={result} />
                <div className="space-y-5 p-4 sm:p-5">
                  {savedFromBradesco && (
                    <p className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs leading-5 text-slate-600" role="note">
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                      Simulação salva no Bradesco, que não faz mais parte do simulador. Ao alterar qualquer dado, ela é refeita na CAIXA.
                    </p>
                  )}
                  <ResultDiagnosis result={result} informedEntry={parseCurrency(calcForm.downPayment)} />
                  {SIMULATOR_BRADESCO_ENABLED && (
                    <div className="space-y-3">
                      <Button onClick={() => setShowComparison(value => !value)} aria-expanded={showComparison} aria-controls="simulation-comparison" variant="primarySoft" size="lg" className="w-full">
                        <GitCompareArrows className="h-4 w-4" /> {showComparison ? 'Ocultar comparação' : `Comparar com ${bankName(result.bank === 'CAIXA' ? 'BRADESCO' : 'CAIXA')}`}
                      </Button>
                      {comparison && <div id="simulation-comparison" ref={comparisonRef} className="scroll-mt-4"><ComparisonPanel current={result} alternative={comparison} onClose={() => setShowComparison(false)} /></div>}
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200">
                    <Metric icon={Clock3} label="Prazo" value={`${result.term} meses`} hint={formatYears(result.term)} />
                    <Metric icon={Percent} label="Taxa efetiva" value={`${percent.format(result.rate.effective)}% a.a.`} hint={result.bank === 'CAIXA' ? result.rate.label : ''} />
                    <Metric icon={BadgeCheck} label="Parte financiada" value={`${wholePercent.format(result.quota)}% do imóvel`} hint={result.quotaLimit ? `Máximo de ${result.quotaLimit}%` : ''} />
                    <Metric icon={WalletCards} label="Parcela máxima" value={currency.format(result.maxPayment)} hint={result.commitment ? `${Math.round(result.commitment * 100)}% da renda` : ''} />
                  </div>

                  <div className="rounded-xl border border-gray-100">
                    <div className="border-b border-gray-100 px-4 py-3"><h3 className="text-sm font-bold text-gray-800">Composição da 1ª parcela</h3></div>
                    <div className="divide-y divide-gray-100 px-4 text-sm">
                      {[['Amortização + juros', result.installment.base], ['Seguro MIP', result.installment.mip], ['Seguro DFI', result.installment.dfi], ['Tarifa administrativa', result.installment.adminFee]].map(([label, value]) => <div key={label} className="flex justify-between gap-4 py-2.5"><span className="text-gray-500">{label}</span><strong className="text-gray-700">{currency.format(value)}</strong></div>)}
                    </div>
                  </div>

                  {clientAccess && (
                    <Button onClick={() => setShowSaveModal(true)} variant="successSoft" size="lg" className="w-full">
                      <Save className="h-4 w-4" /> Salvar no cadastro do cliente
                    </Button>
                  )}
                  <div className="grid grid-cols-2 gap-2.5">
                    <Button onClick={copySummary} variant="secondary" size="lg" className="w-full px-3"><Copy className="h-4 w-4" /> Copiar resumo</Button>
                    <Button onClick={generatePdf} size="lg" className="w-full px-3"><FileDown className="h-4 w-4" /> Gerar PDF</Button>
                  </div>
                  <p className="text-xs leading-5 text-gray-400">Estimativa comercial sujeita à análise de crédito, avaliação do imóvel e regras vigentes da instituição.</p>
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>
      {showBar && <MobileResultBar result={result} readiness={readiness} pending={calcPending} tone={isCaixa ? 'blue' : 'red'} onOpen={openMobileResult} />}
      {showSaveModal && result && (
        <SaveSimulationModal
          simulationData={{ inputSnapshot: calcForm, resultSnapshot: result }}
          onClose={() => setShowSaveModal(false)}
          onSaved={(_, client) => {
            setShowSaveModal(false);
            toast.success(`Simulação salva no cadastro de ${client.nome || 'cliente'}.`);
          }}
        />
      )}
    </div>
  );
}

export default HousingSimulator;
