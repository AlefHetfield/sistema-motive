import { useEffect, useRef } from 'react';

/** Uma arte desenhada no tamanho de saída do formato vezes `scale`. `draw(ctx, scale)` muda quando a arte muda. */
export default function CoverCanvas({ layout, scale = 1, draw, ...props }) {
  const ref = useRef(null);
  const width = Math.round(layout.outW * scale), height = Math.round(layout.outH * scale);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    draw(ctx, scale);
  }, [draw, scale, width, height]);
  return <canvas ref={ref} style={{ aspectRatio: `${layout.outW} / ${layout.outH}` }} {...props} />;
}
