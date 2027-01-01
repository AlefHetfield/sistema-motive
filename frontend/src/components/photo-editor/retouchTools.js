import { Eraser, EyeOff, Sun } from 'lucide-react';
import { MAX_BLURS } from '../../utils/photoGeometry';
import { MAX_HEALS, MAX_LIGHTS } from '../../utils/photoRetouch';

/** As ferramentas de retoque. `field`: onde as áreas ficam nos ajustes da foto. `oval`: a área é uma elipse. */
export const RETOUCH_TOOLS = Object.freeze([
  { id: 'heal', field: 'heals', max: MAX_HEALS, oval: false, label: 'Apagar', detail: 'Fio solto, balde, produto na pia, adesivo', icon: Eraser,
    how: 'Marque bem rente ao objeto: o lugar é refeito com um pedaço parecido da própria foto. Se não combinar, arraste o quadro tracejado para outro ponto. Use em objeto solto, nunca para esconder um defeito do imóvel.' },
  { id: 'blur', field: 'blurs', max: MAX_BLURS, oval: false, label: 'Borrar', detail: 'Placa de carro, rosto, foto de família', icon: EyeOff,
    how: 'Arraste sobre o que não pode aparecer. O borrado entra antes de tudo, e nem aumentando a foto dá para ler.' },
  { id: 'light', field: 'lights', max: MAX_LIGHTS, oval: true, label: 'Clarear um canto', detail: 'Só naquela parte, com a borda suave', icon: Sun,
    how: 'Arraste sobre a parte escura, um pouco além dela. O controle também escurece, para um reflexo forte.' },
]);
export const retouchTool = id => RETOUCH_TOOLS.find(tool => tool.id === id) || RETOUCH_TOOLS[0];
