import ConfirmModal from '../ConfirmModal';

/** A pergunta de quem usa "voltar", ou um link, com algo digitado. `asking` vem do `useLayers`. */
export default function DiscardPrompt({ asking, message = 'O cadastro ainda não foi salvo.' }) {
  return asking && <ConfirmModal isOpen onClose={asking.stay} onConfirm={asking.leave} title="Descartar o que você digitou?" message={message} confirmText="Descartar" cancelText="Continuar preenchendo" confirmColor="red" />;
}
