import { RotateCcw } from 'lucide-react';
import { ageOn, mcmvIncomeBand, monthsUntil80y6m } from '../../utils/housingSimulator';
import { dateToISO, maskDate, moneyField, municipalityOf, parseCurrency, wholeMoney } from '../../utils/simulatorForm';
import { maskMoney } from '../../utils/moneyInput';
import { BandToggle } from '../ui/Band';
import Button from '../ui/Button';
import CityField from './CityField';

function Fact({ id, label, note, error, className = '', children }) {
  const Label = id ? 'label' : 'span';
  return <div className={`fact ${className}`} data-invalid={error ? '' : undefined}>
    <Label htmlFor={id} aria-hidden={id ? undefined : true} className="fact-label">{label}</Label>
    {children}
    <p id={id && `${id}-note`} className="fact-note" role={error ? 'alert' : undefined}>{error || note}</p>
  </div>;
}

function birthNote(form) {
  const birth = dateToISO(form.birthDate);
  if (!birth) return '';
  const months = Math.min(420, monthsUntil80y6m(birth));
  return months < 1 ? `${ageOn(birth)} anos, acima do limite` : `${ageOn(birth)} anos, até ${months} meses`;
}

function incomeNote(form) {
  const band = mcmvIncomeBand(parseCurrency(form.income));
  if (!band) return '';
  return band === 'Não se enquadra' ? 'Acima do Minha Casa' : `${band} no Minha Casa`;
}

/** O que se sabe do cliente e do imóvel, no topo azul. Vale para todas as linhas. */
export default function Facts({ form, fieldError, onChange, onReset }) {
  const city = municipalityOf(form);
  const moneyInput = (key, id) => <div className="fact-control">
    <span aria-hidden="true">R$</span>
    <input id={id} inputMode="numeric" autoComplete="off" value={form[key]} aria-invalid={fieldError(key) ? true : undefined} aria-describedby={`${id}-note`} className="fact-input"
      onChange={event => onChange({ [key]: maskMoney(event.target.value, 13) ?? form[key] }, { typing: true })}
      onBlur={() => { if (form[key] && !moneyField(form[key])) onChange({ [key]: '' }); }} />
  </div>;

  return <div className="facts">
    <Fact id="sim-birth-date" label="Nascimento" note={birthNote(form)} error={fieldError('birthDate')}>
      <div className="fact-control"><input id="sim-birth-date" inputMode="numeric" autoComplete="off" placeholder="dd/mm/aaaa" value={form.birthDate} aria-invalid={fieldError('birthDate') ? true : undefined} aria-describedby="sim-birth-date-note" className="fact-input" onChange={event => onChange({ birthDate: maskDate(event.target.value) }, { typing: true })} /></div>
    </Fact>
    <Fact id="sim-income" label="Renda familiar bruta" note={incomeNote(form)} error={fieldError('income')}>{moneyInput('income', 'sim-income')}</Fact>
    <Fact id="sim-property-value" label="Valor do imóvel" error={fieldError('propertyValue')}>{moneyInput('propertyValue', 'sim-property-value')}</Fact>
    <Fact label="Imóvel">
      <BandToggle label="Condição do imóvel" value={form.propertyCondition} onChange={propertyCondition => onChange({ propertyCondition })} options={[{ value: 'Usado', label: 'Usado' }, { value: 'Novo', label: 'Novo' }]} />
    </Fact>
    <Fact id="sim-municipality" label="Município" note={city ? `Teto de ${wholeMoney(city.limit)}` : 'Só para o Minha Casa'} error={fieldError('municipality')}>
      <div className="fact-control"><CityField id="sim-municipality" city={city} invalid={Boolean(fieldError('municipality'))} describedBy="sim-municipality-note" className="fact-input" onChange={onChange} /></div>
    </Fact>
    <Fact label="3 anos de FGTS" note={form.fgts3y ? '' : 'Sem Pró-Cotista'}>
      <BandToggle label="Tem 3 anos de FGTS?" value={Boolean(form.fgts3y)} onChange={fgts3y => onChange({ fgts3y })} options={[{ value: true, label: 'Sim' }, { value: false, label: 'Não' }]} />
    </Fact>
    <Fact label="Já teve subsídio" note={form.previousSubsidy === 'yes' ? 'Minha Casa sem desconto' : ''}>
      <BandToggle label="Já recebeu subsídio habitacional?" value={form.previousSubsidy} onChange={previousSubsidy => onChange({ previousSubsidy })} options={[{ value: 'no', label: 'Não' }, { value: 'yes', label: 'Sim' }]} />
    </Fact>
    <Button variant="bandGhost" size="touch" className="fact-reset" title="Limpar simulação" aria-label="Limpar simulação" onClick={onReset}><RotateCcw size={18} aria-hidden="true" /></Button>
  </div>;
}
