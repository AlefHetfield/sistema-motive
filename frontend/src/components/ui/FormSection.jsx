import { useId } from 'react';

/**
 * Parte de uma ficha: o nome fica à esquerda no computador e em cima no celular; o conteúdo, ao lado, em duas
 * colunas (`columns={1}` para uma só). As partes se separam por uma linha, dentro da mesma folha branca.
 * `wide`: coluna do nome mais larga, para nomes compridos com explicação (Configurações).
 */
export default function FormSection({ id, title, description, columns = 2, wide = false, className = '', children }) {
  const titleId = useId();
  return (
    <section id={id} aria-labelledby={titleId} className={`grid gap-4 border-t border-slate-100 px-4 py-5 first:border-t-0 sm:px-6 lg:py-6 compact:py-5 ${wide ? 'lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-10' : 'lg:grid-cols-[8.5rem_minmax(0,1fr)] lg:gap-6'} ${className}`}>
      <div>
        <h2 id={titleId} className="text-base font-semibold text-slate-900 font-wide">{title}</h2>
        {description && <p className="mt-1 text-xs leading-5 text-slate-500">{description}</p>}
      </div>
      <div className={`grid min-w-0 content-start gap-4 ${columns === 2 ? 'sm:grid-cols-2' : ''}`}>{children}</div>
    </section>
  );
}
