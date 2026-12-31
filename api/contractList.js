import express from 'express';
import { canAccessClients } from './clientCommission.js';

const LIMIT = 300;
const names = people => (Array.isArray(people) ? people : []).map(person => person?.nome).filter(Boolean).join(' e ');

// O mesmo alcance do download: contrato de cliente, para quem acessa os clientes; avulso, para quem criou e para o administrador.
const reach = user => [
  ...(canAccessClients(user) ? [{ client: { is: { excluidoEm: null } } }] : []),
  { clientId: null, ...(user.role === 'ADM' ? {} : { createdById: user.id }) },
];

/** Montado em /api/contracts, com o usuário já identificado. */
export function createContractListRouter(prisma) {
  const router = express.Router();

  // Os contratos gerados, do mais novo ao mais antigo, sem os documentos das pessoas.
  router.get('/', async (req, res) => {
    try {
      const contracts = await prisma.contract.findMany({
        where: { OR: reach(req.user) }, take: LIMIT, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        include: { client: { select: { id: true, nome: true } } },
      });
      res.json(contracts.map(({ contractData, client, financed: _financed, ...contract }) => ({
        ...contract,
        client,
        buyers: names(contractData?.compradores) || contract.buyerName,
        sellers: names(contractData?.vendedores),
        address: contractData?.imovel?.endereco || '',
        registry: contractData?.imovel?.cartorio || '',
      })));
    } catch (error) {
      console.error('Erro ao listar contratos:', error.code || error.name);
      res.status(500).json({ error: 'Não foi possível carregar os contratos.' });
    }
  });

  // Um contrato inteiro, para abrir de novo na página.
  router.get('/:id', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1 || id > 2147483647) return res.status(400).json({ error: 'ID do contrato inválido.' });
    try {
      const contract = await prisma.contract.findFirst({ where: { id, OR: reach(req.user) } });
      if (!contract) return res.status(404).json({ error: 'Contrato não encontrado.' });
      res.json(contract);
    } catch (error) {
      console.error('Erro ao abrir contrato:', error.code || error.name);
      res.status(500).json({ error: 'Não foi possível abrir o contrato.' });
    }
  });
  return router;
}
