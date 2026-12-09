// Ícone e tom de cada status, compartilhados pelo StatusBadge e pelos seletores.
import {
  AlertTriangle,
  Archive,
  BadgeCheck,
  CheckCircle2,
  CircleDot,
  Clock3,
  FileCheck2,
  FileWarning,
  Landmark,
  PauseCircle,
  Send,
  ShieldAlert,
  ShieldCheck,
  UserRound,
  XCircle,
} from 'lucide-react';

// Cor do ícone de cada tom, para listas sem a etiqueta completa.
export const statusToneIconClasses = {
  blue: 'text-blue-600',
  green: 'text-emerald-600',
  amber: 'text-amber-600',
  red: 'text-red-600',
  gray: 'text-gray-500',
  purple: 'text-purple-600',
  brown: 'text-amber-800',
};

const exactDefinitions = {
  'Documentação Recebida': { tone: 'blue', icon: FileCheck2 },
  Aprovado: { tone: 'green', icon: CheckCircle2 },
  'Solicitando Engenharia': { tone: 'amber', icon: Clock3 },
  'Engenharia Solicitada': { tone: 'amber', icon: Clock3 },
  'Baixando FGTS': { tone: 'blue', icon: Clock3 },
  'Preenchendo Fichas': { tone: 'blue', icon: FileCheck2 },
  'Assinando Fichas': { tone: 'purple', icon: FileCheck2 },
  Finalizando: { tone: 'purple', icon: FileCheck2 },
  'Aguardando Reserva': { tone: 'amber', icon: Clock3 },
  'Enviando para Conformidade': { tone: 'blue', icon: FileCheck2 },
  'Aguardando Conformidade': { tone: 'amber', icon: Clock3 },
  Inconforme: { tone: 'red', icon: AlertTriangle },
  'Conforme - Ag. Contrato': { tone: 'green', icon: CheckCircle2 },
  'Assinando Contrato': { tone: 'blue', icon: FileCheck2 },
  Assinado: { tone: 'green', icon: CheckCircle2 },
  'Assinado-Movido': { tone: 'green', icon: CheckCircle2, label: 'Assinado' },
  // Etapas depois da assinatura (aba Assinados).
  'Em Registro': { tone: 'blue', icon: Landmark },
  Exigência: { tone: 'amber', icon: FileWarning },
  'Garantia Enviada': { tone: 'purple', icon: Send },
  'Garantia Inconforme': { tone: 'red', icon: ShieldAlert },
  'Garantia Conforme': { tone: 'green', icon: BadgeCheck },
  Arquivado: { tone: 'gray', icon: Archive },
  'Em espera': { tone: 'amber', icon: PauseCircle },
  Disponível: { tone: 'blue', icon: CircleDot },
  'Com engenharia': { tone: 'brown', icon: Clock3 },
  'Em negociação': { tone: 'amber', icon: Clock3 },
  Indisponível: { tone: 'gray', icon: XCircle },
  'Confirmando disponibilidade': { tone: 'purple', icon: AlertTriangle },
  Ativo: { tone: 'green', icon: CheckCircle2 },
  Inativo: { tone: 'gray', icon: XCircle },
  Administrador: { tone: 'purple', icon: ShieldCheck },
  Assistente: { tone: 'amber', icon: UserRound },
  Corretor: { tone: 'blue', icon: UserRound },
};

export function getStatusDefinition(status) {
  if (exactDefinitions[status]) return exactDefinitions[status];
  const normalized = String(status || '').toLocaleLowerCase('pt-BR');
  if (/erro|falha|inconform/.test(normalized)) return { tone: 'red', icon: AlertTriangle };
  if (/conclu|aprova|assina|conforme|vendido|ativo/.test(normalized)) return { tone: 'green', icon: CheckCircle2 };
  if (/aguard|pendente|reserva|espera/.test(normalized)) return { tone: 'amber', icon: Clock3 };
  if (/arquiv|inativ|indispon/.test(normalized)) return { tone: 'gray', icon: Archive };
  if (/admin|finaliz/.test(normalized)) return { tone: 'purple', icon: ShieldCheck };
  return { tone: 'blue', icon: CircleDot };
}
