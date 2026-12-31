// Medidas da faixa das etapas. `grow` é a parte da largura de cada etapa (o CSS garante o mínimo para o nome caber);
// `alertShare`, de 0 a 1, é quanto dela está parado ou com pendência.
export function trackSegments(steps) {
  const empty = steps.every(step => !step.count);
  return steps.map(({ count, alertCount = 0 }) => ({
    grow: empty ? 1 : count,
    alertShare: count ? Math.min(1, alertCount / count) : 0,
  }));
}
