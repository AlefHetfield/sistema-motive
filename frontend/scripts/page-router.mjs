// Abre uma tela dentro de um histórico de verdade, como o do navegador: as camadas (useLayers) dependem dele.
import React from 'react';

/** `path`: a rota da tela. `url`: onde ela abre. `before`: as páginas visitadas antes. Outras rotas mostram "Outra tela". */
export async function pageRouter({ element, path, url = path, before = [] }) {
  const { createMemoryRouter, RouterProvider } = await import('react-router-dom');
  const router = createMemoryRouter([{ path, element }, { path: '*', element: 'Outra tela' }], { initialEntries: [...before, url] });
  return { router, app: React.createElement(RouterProvider, { router }) };
}

/** O que os testes perguntam e fazem com o histórico. `perform` roda a ação e espera a tela se acertar. */
export const historyTools = (router, perform) => ({
  place: () => `${router.state.location.pathname}${router.state.location.search}`,
  visit: () => router.state.location,
  back: () => perform(() => { router.navigate(-1); }),
  forward: () => perform(() => { router.navigate(1); }),
  go: path => perform(() => { router.navigate(path); }),
});
