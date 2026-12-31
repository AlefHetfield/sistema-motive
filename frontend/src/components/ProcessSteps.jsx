import './processTrack.css';

/** A fase em que o cliente está, em miniatura: uma barrinha inclinada por fase. */
export default function ProcessSteps({ steps, current, attention = false }) {
    if (current < 0) return null;
    return (
        <span className="process-steps" data-attention={attention || undefined} title={`Fase ${current + 1} de ${steps.length}: ${steps[current].label}`}>
            {steps.map((step, index) => <span key={step.label} aria-hidden="true" data-state={index < current ? 'done' : index === current ? 'current' : 'next'} />)}
            <span className="sr-only">Fase {current + 1} de {steps.length}: {steps[current].label}</span>
        </span>
    );
}
