import { useState } from 'react';
import { toast } from 'sonner';
import SaveSimulationModal from '../components/SaveSimulationModal';
import Adjustments, { Amounts } from '../components/simulator/Adjustments';
import Facts from '../components/simulator/Facts';
import LineTabs from '../components/simulator/LineTabs';
import LiveBar from '../components/simulator/LiveBar';
import PendingSheet from '../components/simulator/PendingSheet';
import ResultSheet from '../components/simulator/ResultSheet';
import '../components/simulator/simulator.css';
import { useAuth } from '../context/AuthContext';
import useMobileLayout from '../hooks/useMobileLayout';
import useSimulator from '../hooks/useSimulator';
import { parseCurrency, tooOld } from '../utils/simulatorForm';
import { buildShareSummary } from '../utils/simulatorSummary';

const FIELDS = {
  birthDate: 'sim-birth-date',
  income: 'sim-income',
  propertyValue: 'sim-property-value',
  municipality: 'sim-municipality',
  downPayment: 'sim-down-payment',
  financedAmount: 'sim-financed',
};

// O foco vai no próximo quadro, quando o campo já está na tela com o erro.
function goTo(id, { focus = true, block = 'center' } = {}) {
  window.requestAnimationFrame(() => {
    const element = document.getElementById(id);
    if (focus) element?.focus({ preventScroll: true });
    element?.scrollIntoView?.({ block, behavior: 'smooth' });
  });
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = Object.assign(document.createElement('textarea'), { value: text });
    area.style.cssText = 'position:fixed;opacity:0';
    document.body.append(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }
}

export default function HousingSimulator() {
  const mobile = useMobileLayout();
  // Salvar no cadastro exige acesso aos clientes; corretores ficam com o PDF e o resumo.
  const clientAccess = useAuth().canAccessClients();
  const simulator = useSimulator();
  const { form, calcForm, readiness, result, lines, selected, pending, tools, fieldError, change } = simulator;
  const [saving, setSaving] = useState(false);

  const showMissing = () => {
    simulator.showMissing();
    goTo(FIELDS[readiness.blocking]);
  };
  const openResult = () => {
    if (!readiness.ready) { showMissing(); return; }
    simulator.calculateNow();
    goTo('simulation-result', { focus: false, block: 'start' });
  };
  const submit = event => {
    event.preventDefault();
    if (!readiness.ready) showMissing();
    else if (mobile) openResult();
    else simulator.calculateNow();
  };
  // Com o resultado gravado diferente do de hoje, os ajustes não têm a menor entrada nem as parcelas dele.
  const adjusting = simulator.saved?.bradesco || simulator.saved?.today ? null : result;
  const amounts = <Amounts form={form} result={adjusting} tools={tools} fieldError={fieldError} onChange={change} />;
  const selectLine = line => {
    if (line.id !== selected) change({ bank: line.bank, modality: line.modality });
    if (line.status === 'city') goTo(FIELDS.municipality);
  };
  const reset = () => {
    simulator.reset();
    goTo(FIELDS.birthDate);
  };
  const copySummary = async () => {
    await copyText(buildShareSummary(result));
    toast.success('Resumo copiado.');
  };
  const generatePdf = async () => {
    try {
      // jsPDF e as fontes da CAIXA só são baixados quando o PDF é pedido.
      const { downloadHousingSimulationPdf } = await import('../utils/housingSimulationPdf');
      downloadHousingSimulationPdf(result, new Date(), { ...calcForm, income: parseCurrency(calcForm.income) });
      toast.success('PDF da simulação gerado.');
    } catch {
      toast.error('Não foi possível gerar o PDF da simulação.');
    }
  };

  return <div className={mobile ? 'pb-24' : ''}>
    <form id="housing-simulator-form" aria-label="Simulação de financiamento" noValidate onSubmit={submit}>
      <div className="process-band">
        <div className="mx-auto max-w-[1600px] px-3 pt-3 lg:px-7 lg:pt-5 compact:px-4 compact:pt-3">
          <Facts form={form} fieldError={fieldError} onChange={change} onReset={reset} />
          <LineTabs lines={lines} selected={selected} pending={pending} onSelect={selectLine} />
        </div>
      </div>
      <div className="mx-auto max-w-[1600px] px-3 pb-6 lg:px-7 lg:pb-7 compact:px-4">
        <div className="sheet">
          {mobile && amounts}
          <Adjustments form={form} result={adjusting} tools={tools} onChange={change}>{!mobile && amounts}</Adjustments>
          <section id="simulation-result" role="tabpanel" aria-label="Resultado da simulação" className="sheet-result">
            {result
              ? <ResultSheet result={result} form={calcForm} lines={lines} selected={selected} saved={simulator.saved} tools={tools} pending={pending} onChange={change} onSelect={selectLine} onRefresh={simulator.refreshSaved} onCopy={copySummary} onPdf={generatePdf} onSave={clientAccess ? () => setSaving(true) : null} />
              : <PendingSheet readiness={readiness} system={form.system} onFocusField={key => goTo(FIELDS[key])} />}
          </section>
        </div>
      </div>
    </form>
    {mobile && <LiveBar result={result} blocked={Boolean(result && (result.fatal || tooOld(result)))} readiness={readiness} pending={pending} onOpen={openResult} />}
    {saving && result && <SaveSimulationModal simulationData={{ inputSnapshot: calcForm, resultSnapshot: result }} onClose={() => setSaving(false)} onSaved={(_, client) => {
      setSaving(false);
      toast.success(`Simulação salva no cadastro de ${client.nome || 'cliente'}.`);
    }} />}
  </div>;
}
