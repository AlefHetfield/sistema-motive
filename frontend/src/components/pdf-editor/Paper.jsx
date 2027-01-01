import { quarterTurns, sheetSize } from '../../utils/pdfDesk';

/** A folha como vai sair: inteira no espaço que tiver e já na posição certa. */
export default function Paper({ page, source, url = '', failed = false, under = '' }) {
  const { width, height } = sheetSize(page, source);
  return <span className="pdf-paper" data-sideways={quarterTurns(page.turn) % 2 ? true : undefined} style={{ '--shown': width / height, '--turn': `${page.turn * 90}deg` }}>
    <span className="pdf-face" data-theme-surface="paper" data-waiting={(!url && !under && !failed) || undefined}>
      {(url || under) && <img src={url || under} alt="" draggable="false" />}
      {failed && <span className="absolute inset-0 grid place-items-center p-3 text-center text-[13px] leading-5 text-[#40566b]">A prévia não abriu</span>}
    </span>
  </span>;
}
