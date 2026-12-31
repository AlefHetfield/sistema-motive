import { Link } from 'react-router-dom';
import { trackSegments } from '../utils/processTrack';
import './processTrack.css';

/**
 * Faixa das etapas: uma barra inclinada por fase, como as do logo. Cada uma cresce com o número de clientes,
 * e o traço laranja embaixo mostra que parte deles está parada.
 * `steps`: [{ label, short, count, alert, alertCount }]; `alert` é o aviso escrito e `alertCount`, quantos são.
 * Na lista a fase escolhida filtra; no Kanban leva até a coluna. Com `to` na fase, ela vira um link.
 */
export default function ProcessTrack({ steps, activeIndex = null, onSelect, label, actionLabel }) {
    const segments = trackSegments(steps);
    return (
        <div role="group" aria-label={label} className="process-track" data-choosing={activeIndex !== null || undefined}>
            {steps.map((step, index) => {
                const Step = step.to ? Link : 'button';
                const action = step.to ? { to: step.to } : { type: 'button', 'aria-pressed': activeIndex === index, onClick: () => onSelect(index) };
                return (
                <Step
                    key={step.label}
                    {...action}
                    aria-label={`${step.label}: ${step.count} ${step.count === 1 ? 'cliente' : 'clientes'}${step.alert ? `, ${step.alert}` : ''}`}
                    title={actionLabel?.(step, activeIndex === index)}
                    data-empty={step.count === 0 || undefined}
                    style={{ flexGrow: segments[index].grow, '--alert-share': `${segments[index].alertShare * 100}%` }}
                    className="process-track-step"
                >
                    <span className="process-track-count">{step.count}</span>
                    <span className="process-track-text">
                        <span className="process-track-label process-track-label-full">{step.label}</span>
                        <span className="process-track-label process-track-label-short">{step.short || step.label}</span>
                        {step.alert && <span className="process-track-alert">{step.alert}</span>}
                    </span>
                </Step>
                );
            })}
        </div>
    );
}

// A mesma faixa em miniatura, para a linha de cada cliente.
export function ProcessSteps({ steps, current, attention = false, paused = false }) {
    if (current < 0) return null;
    return (
        <span className="process-steps" data-attention={attention || undefined} data-paused={paused || undefined} title={`Fase ${current + 1} de ${steps.length}: ${steps[current].label}`}>
            {steps.map((step, index) => <span key={step.label} aria-hidden="true" data-state={index < current ? 'done' : index === current ? 'current' : 'next'} />)}
            <span className="sr-only">Fase {current + 1} de {steps.length}: {steps[current].label}</span>
        </span>
    );
}
