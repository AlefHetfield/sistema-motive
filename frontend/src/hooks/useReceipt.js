import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { fetchReceiptCompany } from '../services/api';
import { dateKey } from '../utils/agendaDates';
import { maskCnpj, validCnpj } from '../utils/cnpj';
import { emptyReceipt, hasReceiptContent, moveMonth, restoreReceipt } from '../utils/receipt';
import useSavedDraft, { readSavedDraft } from './useSavedDraft';

const keyOf = userId => `motive.receipt-draft.v1.${userId}`;
const NO_COMPANY = { empresa: '', endereco: '', cidade: '', cep: '' };
const IDLE = { state: 'idle', message: '' };
const UNDO_TIME = 10_000;

/**
 * O recibo em edição e a busca da empresa pelo CNPJ. Continua guardado depois de gerado: no mês seguinte a empresa e o
 * sócio já estão lá. `done`: o PDF foi baixado e nada mudou desde então.
 */
export default function useReceipt({ userId }) {
  const [receipt, setReceipt] = useState(() => { const month = dateKey(new Date()).slice(0, 7); return restoreReceipt(readSavedDraft(keyOf(userId)), month) || emptyReceipt(month); });
  const [lookup, setLookup] = useState(IDLE);
  // Os campos da empresa ficam fechados, com um resumo, até alguém pedir ou a busca falhar.
  const [companyOpen, setCompanyOpen] = useState(false);
  const [generated, setGenerated] = useState(null);
  // Só a última busca vale: a resposta de um CNPJ que já foi trocado é ignorada.
  const job = useRef(0);
  useEffect(() => () => { job.current += 1; }, []);

  const change = values => setReceipt(now => ({ ...now, ...values }));
  const replace = next => { job.current += 1; setLookup(IDLE); setReceipt(next); };

  const findCompany = async cnpj => {
    const mine = job.current += 1;
    setLookup({ state: 'loading', message: '' });
    try {
      const { nome, endereco, cidade, cep } = await fetchReceiptCompany(cnpj);
      if (mine !== job.current) return;
      change({ empresa: nome, endereco: endereco || '', cidade: cidade || '', cep: cep || '' });
      setLookup({ state: 'found', message: '' });
      setCompanyOpen(false);
    } catch (error) {
      if (mine !== job.current) return;
      setLookup({ state: 'failed', message: error.message || 'Não foi possível consultar o CNPJ.' });
      setCompanyOpen(true);
    }
  };

  const setCnpj = text => {
    const cnpj = maskCnpj(text);
    if (cnpj === receipt.cnpj) return;
    // Os dados são do CNPJ que estava escrito: não podem ficar no recibo de outro.
    const next = { ...receipt, ...(validCnpj(receipt.cnpj) ? NO_COMPANY : {}), cnpj };
    replace(next);
    if (validCnpj(cnpj) && !next.empresa.trim()) findCompany(cnpj);
  };

  const startOver = () => {
    const before = receipt;
    replace(emptyReceipt(receipt.mes));
    setCompanyOpen(false);
    toast.success('Recibo em branco.', { duration: UNDO_TIME, action: { label: 'Desfazer', onClick: () => replace(before) } });
  };

  const draft = useMemo(() => (hasReceiptContent(receipt) ? { receipt } : null), [receipt]);
  const draftFailed = useSavedDraft(keyOf(userId), draft);

  return {
    receipt, lookup, companyOpen, draftFailed, done: generated === receipt,
    change, setCnpj, startOver,
    openCompany: () => setCompanyOpen(true),
    findCompany: () => findCompany(receipt.cnpj),
    setMonth: month => setReceipt(now => moveMonth(now, month)),
    finish: () => setGenerated(receipt),
  };
}
