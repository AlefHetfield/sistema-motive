export const formLabelClass = 'app-field-label mb-1.5 block text-[13px] font-medium text-gray-700';

export const controlClass = 'app-control h-11 w-full rounded-xl border border-gray-300 bg-white px-3.5 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 hover:border-gray-400 focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400';

export const compactControlClass = 'app-control h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 hover:border-gray-400 focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400';

export const textAreaClass = 'app-control w-full resize-y rounded-xl border border-gray-300 bg-white px-3.5 py-3 text-sm leading-6 text-gray-800 outline-none transition placeholder:text-gray-400 hover:border-gray-400 focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400';

/** Opção em forma de botão (uma entre poucas): a escolhida fica azul, sem depender só do contorno. */
export const optionClass = selected => `rounded-lg border text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-60 ${selected ? 'border-primary bg-primary/10' : 'border-slate-300 bg-white hover:bg-slate-50'}`;

/** Ação discreta, só com o texto (e às vezes um ícone). */
export const quietButton = 'inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-default disabled:opacity-45 disabled:hover:bg-transparent max-lg:min-h-11';
export const linkButton = quietButton.replace('text-slate-700', 'text-primary');
