# Relatórios automáticos de clientes

A API gera e envia dois relatórios em Excel, no horário de Brasília. O código fica em [reportGenerator.js](../api/reportGenerator.js) e [emailSender.js](../api/emailSender.js).

| Relatório | Quando sai | Período |
|---|---|---|
| Mensal | Dia 1, às 09:00 | O mês que acabou de fechar |
| Semanal | Segunda, às 09:05 | Os últimos 7 dias |

Os arquivos levam dados pessoais dos clientes, como o CPF. Confira os destinatários em `REPORT_TO` antes de mudar a configuração.

## O que vem em cada um

**Mensal:** a lista completa de clientes e um resumo do período, com novos, assinados, ativos, arquivados, taxa de conversão e média de dias até a assinatura.

**Semanal:** o e-mail traz o resumo da semana e a tabela de clientes novos. O anexo traz todos os clientes, as métricas e os novos da semana.

## Envio

O sistema usa o Resend quando `RESEND_API_KEY` e `REPORT_TO` estão definidas. Sem o Resend, usa o SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`). Sem nenhum dos dois, salva o arquivo em `reports/`, no servidor.

`REPORT_FROM` define o remetente. A lista completa de variáveis está no [guia de publicação](../BACKEND_DEPLOY.md#variáveis-de-ambiente).

## Gerar à mão

Só administradores, com a sessão aberta no navegador. **Abrir estes endereços envia o e-mail de verdade** se o envio estiver configurado:

```
/api/reports/monthly/run?month=11&year=2026
/api/reports/weekly/run?start=2026-11-16&end=2026-11-23
```

Sem mês e ano, o mensal usa o mês atual. Sem datas, o semanal usa os últimos 7 dias.
