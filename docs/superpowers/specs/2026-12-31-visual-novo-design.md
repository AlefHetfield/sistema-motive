# Visual novo do sistema

Aprovado em 31/12/2026. Trabalho no branch `visual-novo`; nada vai para produção sem o ok do usuário.

## Intenção

Trocar por completo a aparência do sistema, hoje com cara de modelo pronto (menu azul-marinho flutuante, cartões brancos arredondados, ícones coloridos por grupo). O visual novo parte do que é só da Motive: a inclinação do logo e a faixa das etapas do processo.

O usuário não apontou problema de uso. Por isso, cada função fica onde está dentro das telas; só o menu muda de lugar.

## Objetivos

- Cor com significado: verde para o que anda e para a ação principal, laranja só para o que parou ou exige atenção. O resto é neutro.
- Menu no topo no computador, barra embaixo no celular.
- Faixa das etapas como peça principal do Dashboard e de Clientes: cada trecho cresce conforme o número de clientes, com a parte parada em laranja.
- Listas em folha contínua, separadas por espaço e tom, sem caixas dentro de caixas.
- Tema escuro e modo compacto continuam funcionando.

## Fora do escopo

- Logo, contratos, PDFs, recibos e capas de post gerados.
- API, permissões, regras de negócio e textos dos fluxos.
- Cores das cidades no mapa e cores que identificam bancos.

## O que faria isto falhar

- Sobrar tela com o azul antigo depois da última etapa.
- Alguma função ficar inacessível no menu novo, em qualquer perfil (ADM, ASSISTENTE, CORRETOR).
- Texto com contraste abaixo de 4,5:1, ou laranja usado como enfeite.

## Sistema visual

| Nome | Claro | Uso |
|---|---|---|
| Mata | `#0E4D45` | faixa, ação principal, item ativo |
| Menta | `#CFEBDD` | seleção e destaque suave |
| Grafite | `#343F4D` | texto (tom do logo) |
| Azul do logo | `#5A80A1` | só no logo |
| Névoa | `#EDF1F0` | fundo |
| Folha | `#FFFFFF` | superfície de leitura |
| Tijolo | `#C8501E` | parado, atrasado, atenção |

- Letra: Archivo variável. Larga (eixo de largura) em títulos e números de destaque; normal no texto; algarismos alinhados em tabelas.
- Forma: cantos discretos em controles, folha sem sombra. A inclinação do logo aparece só na faixa das etapas, na miniatura de etapa e no item ativo do menu.
- Sem etiquetas em maiúsculas espaçadas, sem degradês decorativos e sem ícone colorido por grupo.
- Alinhamento à esquerda; valores em dinheiro à direita.

## Abordagens

1. **Trocar só a paleta central.** Rápido, mas as cores estão escritas tela por tela (mais de 3.600 pontos) e sobrariam restos do visual antigo.
2. **Base nova e telas refeitas por etapas (escolhida).** Tokens, letra, menu, login, Dashboard e Clientes primeiro, para correção ao vivo; depois as demais telas.
3. **Refazer tudo e mostrar no fim.** Uma correção de direção custaria todas as telas.

## Etapas

1. Base (cores, letra, controles), menu, login, Dashboard e Clientes. Parada para o usuário ver em http://localhost:5173.
2. Tarefas, Agenda, Imóveis (mapa, engenharias, captação) e Notas.
3. Simulador, Recibos, Contratos, Capas, Editor de fotos, PDF, Matrículas e Configurações.

## Decisões a cargo de quem constrói

Tons intermediários, tema escuro equivalente, o que cabe direto no menu por perfil, e medidas.
