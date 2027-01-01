// O andamento nas palavras de quem está comprando: sem o nome interno das etapas, sem dias parados e sem o motivo da espera.
import { clientTab, formatDay, nextStage, stageName } from './clientPath.js';
import { taskToday } from './taskDates.js';

// `now`: o que está acontecendo. `next`: como a etapa é anunciada antes de chegar.
const STAGES = {
  'Documentação Recebida': { now: 'Recebemos a sua documentação e ela está em análise.', next: 'análise da documentação' },
  Aprovado: { now: 'O seu crédito foi aprovado.', next: 'aprovação do crédito' },
  'Solicitando Engenharia': { now: 'Estamos pedindo ao banco a avaliação do imóvel.', next: 'pedido de avaliação do imóvel ao banco' },
  'Engenharia Solicitada': { now: 'A avaliação do imóvel já foi pedida ao banco.', next: 'avaliação do imóvel pelo banco' },
  'Baixando FGTS': { now: 'Estamos cuidando da parte do FGTS.', next: 'parte do FGTS' },
  'Preenchendo Fichas': { now: 'Estamos preenchendo as fichas do financiamento.', next: 'preenchimento das fichas do financiamento' },
  'Assinando Fichas': { now: 'As fichas do financiamento estão prontas para você assinar.', next: 'assinatura das fichas' },
  Finalizando: { now: 'Estamos acertando os últimos detalhes para enviar o processo ao banco.', next: 'últimos detalhes antes de enviar o processo ao banco' },
  'Aguardando Reserva': { now: 'Estamos aguardando o banco reservar o valor do financiamento.', next: 'reserva do valor pelo banco' },
  'Enviando para Conformidade': { now: 'Estamos enviando o processo para a conferência final do banco.', next: 'envio para a conferência final do banco' },
  'Aguardando Conformidade': { now: 'O processo está na conferência final do banco.', next: 'conferência final do banco' },
  Inconforme: { now: 'O banco pediu um ajuste no processo, e a nossa equipe já está cuidando disso.' },
  'Conforme - Ag. Contrato': { now: 'O banco terminou a conferência e está tudo certo. Agora ele prepara o contrato.', next: 'preparação do contrato pelo banco' },
  'Assinando Contrato': { now: 'O contrato está pronto para a assinatura.', next: 'assinatura do contrato' },
  // Depois da assinatura.
  'Em Registro': { now: 'O contrato está no cartório para o registro.', next: 'registro do contrato no cartório' },
  Exigência: { now: 'O cartório pediu um complemento para registrar o contrato, e a nossa equipe já está cuidando disso.' },
  'Garantia Enviada': { now: 'O contrato já foi registrado e está no banco para a última conferência.', next: 'envio do contrato registrado ao banco' },
  'Garantia Inconforme': { now: 'O banco pediu um ajuste no contrato registrado, e a nossa equipe já está cuidando disso.' },
  'Garantia Conforme': { now: 'O banco confirmou o registro do contrato. Está tudo concluído!', next: 'confirmação do banco' },
};

function situation(client, today) {
  const tab = clientTab(client);
  if (client.emEspera) {
    const back = client.dataRetomada && new Date(client.dataRetomada).toISOString().slice(0, 10) >= today;
    return { now: `O seu processo está em pausa${back ? `, com retomada prevista para ${formatDay(client.dataRetomada)}` : ''}.` };
  }
  const next = nextStage(client);
  // Da assinatura em diante, o que vem é o cartório.
  const coming = next?.finish ? STAGES['Em Registro'].next : STAGES[next?.stage]?.next;
  if (tab === 'active') return { now: STAGES[client.status]?.now || `O seu processo está nesta etapa: ${stageName(client)}.`, next: coming };
  if (client.etapaPosAssinatura) return { now: STAGES[client.etapaPosAssinatura]?.now || `O seu processo está nesta etapa: ${client.etapaPosAssinatura}.`, next: coming };
  if (tab === 'archived' && !client.dataAssinaturaContrato) return { now: 'O seu processo está encerrado.' };
  return { now: `O seu contrato foi assinado${client.dataAssinaturaContrato ? ` em ${formatDay(client.dataAssinaturaContrato)}` : ''}. Parabéns!`, next: coming };
}

/** A mensagem para o próprio cliente. A do corretor é a `progressText`. */
export function clientProgressText(client, now = new Date()) {
  const [first] = String(client.nome || '').trim().split(/\s+/);
  const { now: current, next } = situation(client, taskToday(now));
  return [
    `Olá${first ? `, ${first}` : ''}! Aqui é da Motive Imóveis.`,
    ['Passando para contar como está o seu financiamento:', `*${current}*`, next && `Próximo passo: ${next}.`].filter(Boolean).join('\n'),
    'Qualquer dúvida, é só responder esta mensagem.',
  ].join('\n\n');
}
