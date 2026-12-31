# Prévia visual dos contratos

A API gera o mesmo DOCX do download e o converte localmente com LibreOffice.
O navegador desenha o PDF em canvas (sem camada de texto selecionável).
Nenhum contrato é salvo no banco e nenhum serviço externo recebe o documento.
Arquivos temporários ficam em uma pasta exclusiva e são removidos ao terminar.

## Desenvolvimento Windows

Instale LibreOffice, ou extraia uma distribuição oficial em
`.local/tools/libreoffice` (com `program/soffice.exe`). Alternativamente configure
`LIBREOFFICE_PATH` com o caminho absoluto do executável e reinicie a API.

## Produção

A API roda em Docker no AWS Lightsail. O [Dockerfile](../Dockerfile) já inclui o
LibreOffice e fontes de substituição compatíveis. A publicação está descrita no
[guia de publicação](../BACKEND_DEPLOY.md).

## Limites e validação

- Convertido só em "Ver páginas"; o texto ao lado dos campos é instantâneo e não passa pela API.
- Somente uma conversão simultânea por processo API.
- Tempo máximo de 45 s. API responde 429 quando o conversor está ocupado, e a tela tenta de novo sozinha.
- Sem conversor: erro explicativo; o download Word não é afetado.
- Fontes, formas e paginação dependem do LibreOffice. Não há garantia de
  igualdade pixel a pixel ao Word; verifique o modelo também em produção.
- Testes: `node --test scripts/verify-contract-preview.mjs`.
- Conversão real opcional: `CONTRACT_PDF_TEST=1 node --test scripts/verify-contract-preview.mjs`.
