# Agenda: página nova

Pedido de 2026-12-31: refazer a Agenda do zero, com liberdade para decidir a forma e os recursos. Continua no visual novo (azul do logo) e no branch `agenda-nova`. O Google Agenda segue como a única fonte dos compromissos.

## Ideia

A maior parte dos compromissos é de visitas a imóveis, em um horário e com um corretor. A grade de calendário escondia isso: quase vazia, com títulos cortados. Na página nova, **cada dia é uma rua**, das 8h às 21h, da esquerda para a direita, e os imóveis visitados ficam ao longo dela, com foto. A ponta da rua tem a inclinação do logo.

| Visão | O que mostra |
|---|---|
| Semana | Uma rua por dia, com o tempo previsto |
| Dia | Uma rua por corretor, para ver quem está livre |
| Mês | Uma linha por semana; o número do dia abre a visão Dia |
| Celular | A semana em lista ou o mês em pontos; os dias que passaram começam recolhidos |

A cor é a do tipo do compromisso, a mesma do Dashboard. A legenda também é o filtro.

## Recursos

- **Arrastar** muda a hora, o dia ou o corretor, com "Desfazer". No celular, e para quem usa o teclado, os botões da ficha fazem o mesmo ("1 hora depois", "Uma semana depois").
- **Achar horário**: horários livres dos próximos dias, por corretor, período e duração. Dá para copiar as opções para o cliente ou agendar uma delas.
- **Clicar em um trecho vazio** agenda naquele horário.
- **Percurso do dia** no Google Maps e **mensagem do dia** para o WhatsApp, de um corretor ou da equipe.
- **Próximo compromisso** sempre à vista, com quanto falta, Maps e a mensagem pronta.
- **Busca** em seis meses para trás e para a frente, inclusive pelo código do imóvel.
- **Formulário** com o dia em miniatura e os horários livres do corretor.
- A rua escurece no pôr do sol, para lembrar da luz em visitas à noite.

## Regras

- Compromissos a menos de 1h30 um do outro, do mesmo corretor ou sem corretor, recebem um aviso. Folga também avisa. Nenhum aviso impede de gravar.
- Um compromisso sem corretor ocupa o horário de todos em "Achar horário".
- Título escrito à mão não é refeito: quando cliente, corretor ou imóvel mudam, só o trecho igual ao antigo é trocado.
- Se o Google recusar uma mudança, o compromisso volta ao lugar. No formulário, o erro aparece ali e nada do que foi digitado se perde.
- A tela se atualiza ao voltar para ela (no máximo a cada 30 segundos) e a cada 2 minutos, menos com um painel aberto.
- Endereços: `?newProperty=ID` abre o formulário com o imóvel; `?date=AAAA-MM-DD&event=ID` abre a ficha no dia certo.

## O que mudou de lugar ou saiu

- A lista lateral "Próximos compromissos" virou a faixa do próximo compromisso.
- A janela do "+N mais" virou a visão Dia.
- No Dashboard, cada compromisso abre direto na ficha dele.

## Técnica

- `useAgenda` guarda os compromissos por período e grava em ordem; `useWeather` é o mesmo do Dashboard.
- Regras puras em `utils/agendaDates.js`, `agendaEvents.js` e `agendaTimeline.js`; `calendarRules.js` e `calendarEventTypes.js` continuam. A API e o banco não mudaram.
- Testes: `npm run test:calendar`. A página é testada com compromissos de exemplo e nunca fala com o Google.
