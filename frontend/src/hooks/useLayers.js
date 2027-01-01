import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useBlocker, useLocation, useNavigate } from 'react-router-dom';

/**
 * O que abre por cima de uma tela fica no histórico do navegador: o "voltar" do celular fecha só a camada de cima, e sair para
 * outra tela e voltar encontra a ficha aberta. Cada camada é de um de dois tipos:
 * - com endereço, `push({ client: 5 })`: a ficha ou o cadastro. Vale também depois de recarregar e em um link;
 * - janela, `openDialog({ kind, … })`: o conteúdo fica só na memória, e a página do histórico guarda o nome dela (`dialog`).
 * `top` é a janela que criou a página do histórico; se ela não existe mais, a página é pulada. `layer` conta as camadas abertas
 * aqui: quem chegou por um link de outra tela não tem nenhuma, e voltar o leva para lá.
 * Uma tela usa este hook uma vez só: o navegador faz uma pergunta de descarte por vez.
 */
export default function useLayers() {
  const navigate = useNavigate();
  const location = useLocation();
  const [windows, setWindows] = useState({});
  // Ações que esperam o servidor terminam depois: elas precisam saber onde a pessoa está, não onde estava.
  const here = useRef(null);
  useLayoutEffect(() => { here.current = location; return () => { here.current = null; }; });
  const leaving = useRef('');
  // Chegou a outra página do histórico: a que estava saindo já saiu, e pode ser fechada de novo se a pessoa avançar até ela.
  useEffect(() => { leaving.current = ''; }, [location.key]);
  const unsaved = useRef(false);
  const blocker = useBlocker(useCallback(() => unsaved.current, []));

  const actions = useMemo(() => {
    const state = () => here.current?.state || {};
    const layer = () => state().layer || 0;
    const address = changes => {
      const next = new URLSearchParams(here.current.search);
      Object.entries(changes).forEach(([key, value]) => { if (value === null) next.delete(key); else next.set(key, value); });
      return { pathname: here.current.pathname, search: next.toString() };
    };
    const push = (changes, more) => { if (here.current) navigate(address(changes), { state: { ...state(), dialog: undefined, top: undefined, ...more, layer: layer() + 1 } }); };
    const replace = (changes, more) => { if (here.current) navigate(address(changes), { replace: true, state: { ...state(), ...more } }); };
    // Fecha `count` camadas, uma vez só mesmo com dois cliques. Sem camada aberta aqui, só arruma o endereço.
    const leave = (count, changes) => {
      if (!here.current || leaving.current === here.current.key) return;
      unsaved.current = false;
      leaving.current = here.current.key;
      if (layer()) navigate(-count); else navigate(address(changes), { replace: true });
    };
    const back = (changes = {}) => leave(1, changes);
    const remember = next => {
      const id = `${here.current.key}-${next.kind}`;
      setWindows(current => ({ ...current, [id]: next }));
      return id;
    };
    // Cada lugar (`slot`) tem uma janela. Fechar uma que não é a de cima a tira da vista, e a página dela no histórico é pulada.
    const open = (slot, next) => { if (!here.current) return; const id = remember(next); push({}, { dialog: state().dialog, [slot]: id, top: id }); };
    const close = slot => {
      const id = state()[slot];
      if (!id) return;
      setWindows(current => ({ ...current, [id]: undefined }));
      if (state().top === id) back();
    };
    return {
      push, replace, back, open, close,
      // Uma ficha no lugar da janela que está aberta; sem janela, por cima do que houver.
      pushOver: changes => { if (here.current && state().dialog && state().top === state().dialog) replace(changes, { dialog: undefined, top: undefined }); else push(changes); },
      closeAll: (changes = {}) => leave(layer(), changes),
      // As `count` camadas de cima, sem passar da tela.
      closeLast: (count, changes = {}) => leave(Math.min(count, layer()), changes),
      has: name => Boolean(here.current) && new URLSearchParams(here.current.search).has(name),
      openDialog: next => open('dialog', next),
      closeDialog: () => close('dialog'),
      // Outra janela no lugar da que está aberta, ou no lugar de uma camada com endereço.
      swapDialog: (next, changes = {}) => {
        if (!here.current) return;
        unsaved.current = false;
        const id = remember(next);
        replace(changes, { dialog: id, top: state().top === state().dialog ? id : state().top });
      },
      setUnsaved: value => { unsaved.current = value; },
    };
  }, [navigate]);

  const state = location.state || {};
  // Recarregou a página, ou voltou de outra tela, com uma janela marcada: ela não existe mais.
  const orphan = Boolean(state.top) && !windows[state.top];
  useEffect(() => { if (orphan) actions.back(); }, [orphan, location.key, actions]);

  return {
    ...actions, key: location.key, params: new URLSearchParams(location.search), state, layer: state.layer || 0,
    dialog: windows[state.dialog] || null, window: slot => windows[state[slot]] || null,
    // Sair com algo digitado pergunta antes.
    asking: blocker.state === 'blocked' ? {
      stay: () => { leaving.current = ''; if (blocker.state === 'blocked') blocker.reset(); },
      leave: () => { unsaved.current = false; blocker.proceed(); },
    } : null,
  };
}
