import './processTrack.css';

/**
 * Trilho do processo: uma barra inclinada por fase (o desenho vem do logo), com quantos clientes
 * há em cada uma. `steps`: [{ label, short, count, alert }]; `alert` é o aviso em âmbar.
 * Na lista a fase escolhida filtra; no Kanban leva até a coluna.
 */
export default function ProcessTrack({ steps, activeIndex = null, onSelect, label, actionLabel }) {
    return (
        <div role="group" aria-label={label} className="process-track">
            {steps.map((step, index) => (
                <button
                    key={step.label}
                    type="button"
                    aria-pressed={activeIndex === index}
                    aria-label={`${step.label}: ${step.count} ${step.count === 1 ? 'cliente' : 'clientes'}${step.alert ? `, ${step.alert}` : ''}`}
                    title={actionLabel?.(step, activeIndex === index)}
                    data-empty={step.count === 0 || undefined}
                    onClick={() => onSelect(index)}
                    className="process-track-step"
                >
                    <span className="process-track-count">{step.count}</span>
                    <span className="process-track-text">
                        <span className="process-track-label process-track-label-full">{step.label}</span>
                        <span className="process-track-label process-track-label-short">{step.short || step.label}</span>
                        {step.alert && <span className="process-track-alert">{step.alert}</span>}
                    </span>
                </button>
            ))}
        </div>
    );
}

// O mesmo trilho em miniatura, para a linha de cada cliente.
export function ProcessSteps({ steps, current, attention = false, paused = false }) {
    if (current < 0) return null;
    return (
        <span className="process-steps" data-attention={attention || undefined} data-paused={paused || undefined} title={`Fase ${current + 1} de ${steps.length}: ${steps[current].label}`}>
            {steps.map((step, index) => <span key={step.label} aria-hidden="true" data-state={index < current ? 'done' : index === current ? 'current' : 'next'} />)}
            <span className="sr-only">Fase {current + 1} de {steps.length}: {steps[current].label}</span>
        </span>
    );
}
