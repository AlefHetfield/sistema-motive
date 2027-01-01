import { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';

/**
 * Botão de copiar que confirma nele mesmo: no celular, um aviso no alto da tela ficaria em cima do X da ficha. `done` é o texto
 * depois de copiar; sem texto (só o ícone), ele é lido pelo leitor de tela.
 */
export default function CopyAction({ as = 'button', text, done = 'Copiado', icon: Icon = Copy, size = 16, children, ...props }) {
  const Tag = as;
  const [copied, setCopied] = useState('');
  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(''), 2200);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = async () => { try { await navigator.clipboard.writeText(text); setCopied(text); } catch { toast.error('Não foi possível copiar.'); } };
  // Outro registro aberto enquanto a confirmação está à vista: ela não vale para ele.
  const confirmed = Boolean(copied) && copied === text;
  const Mark = confirmed ? Check : Icon;
  return <Tag type="button" onClick={copy} {...props}><Mark size={size} aria-hidden="true" className="shrink-0" />{children && (confirmed ? done : children)}<span role="status" className="sr-only">{confirmed ? done : ''}</span></Tag>;
}
