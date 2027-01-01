# Interessados

Quem está procurando imóvel, antes de virar cliente. Hoje o sistema só conhece a pessoa quando o financiamento começa.

## Para que serve
Responder, ao abrir: **com quem eu falo hoje?** E não deixar ninguém esquecido.

## Quem vê
- Cada pessoa vê só os interessados que atende. Administradores veem todos, filtram por quem atende e passam de uma pessoa para outra.
- A regra vale na API: para quem não é administrador, o interessado de outra pessoa não existe (404). O assistente segue a mesma regra do corretor.
- Excluir de vez é só do administrador; os outros marcam "Desistiu".

## Dados
Nome (no padrão dos clientes), WhatsApp, de onde veio, tipo de imóvel, cidades, quartos, valor máximo, detalhes, renda, entrada, imóvel que chamou a atenção, etapa, próximo contato e quem atende. O histórico guarda contatos, mudanças de etapa e de quem atende.

Etapas: Novo, Em conversa, Visitando, Fechando; encerram em Virou cliente ou Desistiu (com motivo).

## Tela
- Abas: Em atendimento, Viraram clientes, Desistiram. Busca, etapas com a contagem e, para administradores, quem atende.
- Lista por próximo contato: atrasados, hoje, sem data marcada, próximos 7 dias, mais para a frente.
- Em cada linha, a frase do que a pessoa procura é o destaque; WhatsApp e "Registrar contato" ficam à mão.
- Registrar contato pede o que ficou combinado e quando falar de novo.
- Mesmo WhatsApp em dois interessados: aviso. Entre pessoas diferentes, só o administrador vê.

## Virar cliente
Quem acessa Clientes abre o cadastro já preenchido. Ao salvar, o interessado é encerrado na mesma gravação. O corretor passa a pessoa para "Fechando", e o administrador cadastra.

## Fora desta entrega
Cruzar com os imóveis, retorno de visita e mensagens de andamento.
