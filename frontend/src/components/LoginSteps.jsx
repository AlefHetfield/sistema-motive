import { CLIENT_STATUS_PHASES } from '../utils/clientStatus';
import './loginSteps.css';

/**
 * Painel do login: as etapas de um financiamento, uma barra do logo para cada. Elas acendem conforme a pessoa
 * avança no formulário (`reached`, de 1 a 5) e chegam ao contrato quando o acesso é liberado.
 */
export default function LoginSteps({ reached }) {
  return (
    <section aria-hidden="true" className="login-steps">
      <p className="login-steps-title">Encontre. Acompanhe. Conclua.</p>
      <div className="login-steps-bars">
        {CLIENT_STATUS_PHASES.map(({ label, short = label }, index) => (
          <div key={label} data-lit={index < reached || undefined} style={{ '--index': index }} className="login-steps-bar">
            <span className="login-steps-label">{label}</span><span className="login-steps-short">{short}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
