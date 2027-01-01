import { useEffect, useMemo, useState } from 'react';
import { fetchProperties } from '../../services/api';
import { propertyName } from '../../utils/clientPlace';
import { clientPropertyLabel, propertyOption } from '../../utils/clientProperty';
import FancySelect from '../FancySelect';
import { controlClass, optionClass } from '../ui/styles';

/**
 * O imóvel do cliente: um do mapa ou escrito à mão. `form` tem `propertyId`, `imovel` e `cidade`; escolher do mapa preenche os
 * três. `byMap` diz qual dos dois está valendo.
 */
export default function PropertyField({ form, byMap, onByMap, onChange }) {
  const [properties, setProperties] = useState({ list: null, failed: false });
  useEffect(() => {
    let current = true;
    fetchProperties()
      .then(list => { if (current) setProperties({ list: Array.isArray(list) ? list : [], failed: false }); })
      .catch(() => { if (current) setProperties({ list: [], failed: true }); });
    return () => { current = false; };
  }, []);
  const options = useMemo(() => {
    const list = (properties.list || []).map(propertyOption);
    // O imóvel já ligado continua escolhido mesmo que não esteja mais no mapa.
    if (form.propertyId && !list.some(item => item.value === String(form.propertyId))) list.unshift({ value: String(form.propertyId), label: form.imovel || 'Imóvel ligado a este cliente' });
    return list;
  }, [properties.list, form.propertyId, form.imovel]);
  const pick = value => {
    const property = properties.list?.find(item => String(item.id) === value);
    if (property) onChange({ propertyId: property.id, imovel: clientPropertyLabel(property), cidade: property.city || form.cidade });
  };

  return <>
    <div role="group" aria-label="Origem do imóvel" className="flex gap-2 sm:col-span-2">
      {[[true, 'Escolher do mapa'], [false, 'Digitar']].map(([value, label]) => <button key={label} type="button" aria-pressed={byMap === value} onClick={() => onByMap(value)} className={`${optionClass(byMap === value)} min-h-10 px-3 text-sm max-lg:min-h-11`}>{label}</button>)}
    </div>
    <div className="min-w-0 sm:col-span-2">{byMap ? <>
      <FancySelect searchable ariaLabel="Imóvel do cliente" value={form.propertyId ? String(form.propertyId) : ''} onChange={pick} disabled={!properties.list} placeholder={properties.list ? form.imovel || 'Escolha um imóvel' : 'Carregando imóveis…'} searchPlaceholder="Código, bairro, condomínio, proprietário ou valor" options={options} />
      {properties.failed && <p role="alert" className="mt-1.5 text-[13px] text-red-600">Não foi possível carregar os imóveis do mapa. Use “Digitar”.</p>}
    </> : <input id="imovel" value={form.imovel} onChange={event => onChange({ imovel: event.target.value })} onBlur={() => { if (propertyName(form.imovel) !== form.imovel) onChange({ imovel: propertyName(form.imovel) }); }} autoComplete="off" className={controlClass} aria-label="Imóvel" placeholder="Código, condomínio ou endereço" />}</div>
  </>;
}
