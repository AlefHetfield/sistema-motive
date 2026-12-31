import { useDelayedFlag } from '../hooks/useDelayedFlag';
import { SLOW_CONNECTION_HINT_DELAY_MS } from '../config/api';
import './loading.css';

const BAR_WIDTHS = { sm: 8, md: 12, lg: 16, xl: 20 };

/**
 * Espera com as barras inclinadas do logo.
 * `slowHint`: explicação que aparece só se a espera passar de `slowHintDelay` ms.
 */
const LoadingAnimation = ({
  size = 'md',
  message = 'Carregando...',
  fullScreen = false,
  showMessage = true,
  slowHint,
  slowHintDelay = SLOW_CONNECTION_HINT_DELAY_MS,
}) => {
  const showSlowHint = useDelayedFlag(Boolean(slowHint), slowHintDelay);
  return (
    <div className={fullScreen ? 'fixed inset-0 z-50 flex items-center justify-center bg-background' : 'flex items-center justify-center py-16'}>
      <div className="flex flex-col items-center gap-5 text-center">
        <span aria-hidden="true" className="loading-bars text-primary" style={{ '--bar': `${BAR_WIDTHS[size] || BAR_WIDTHS.md}px` }}>
          {[0, 1, 2, 3, 4].map(index => <span key={index} style={{ '--index': index }} />)}
        </span>
        {showMessage && (
          <div>
            <p className="text-sm font-medium text-gray-700">{message}</p>
            {/* A região existe desde o início para o leitor de tela anunciar o aviso quando ele entrar. */}
            {slowHint && (
              <div aria-live="polite">
                {showSlowHint && <p className="mx-auto mt-3 max-w-xs text-sm leading-6 text-gray-600">{slowHint}</p>}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default LoadingAnimation;
