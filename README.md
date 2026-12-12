# Automação de Inscrições e Controle de Lotação (Google Apps Script)

Solução orientada a eventos desenvolvida em **Google Apps Script (JavaScript)** integrando **Google Forms**, **Google Sheets** e **MailApp** para gerenciar inscrições de eventos presenciais com controle estrito de capacidade.

## Funcionalidades e Arquitetura

- **Controle de Concorrência (`LockService`):** Exclusão mútua com timeout de 30s para evitar *race conditions* e numeração duplicada de vagas durante envios simultâneos.
- **Motor de Regras de Negócio:**
  - Diferenciação automática entre faixas etárias pagantes e isentas (0 a 7 anos não consomem o limite de vagas).
  - Precificação escalonada por faixa etária e instruções dinâmicas de pagamento (Pix ou Cartão).
  - Validação documental automática para menores de idade (acompanhados vs. desacompanhados dos responsáveis).
  - Gestão de lista de excedentes e recálculo dinâmico em caso de desistências.
- **Controle Automático de Capacidade (`FormApp`):** Atualiza a descrição do Google Forms em tempo real com o contador de vagas restantes e encerra o formulário automaticamente ao atingir a lotação máxima.
- **Notificações Multicanal:**
  - Envio de comprovante formatado em HTML por e-mail via `MailApp`.
  - Geração automática de fórmula `=HYPERLINK(...)` na planilha com mensagem parametrizada e codificada (`encodeURIComponent`) para disparo rápido via WhatsApp.
- **Auditoria e Reprocessamento Idempotente:** Rotina `corrigirInscritosAtuais()` para reordenar numeração de vagas e regenerar links da base sem disparar e-mails duplicados.

## Configuração

1. Vincule um Google Forms a uma planilha no Google Sheets.
2. Abra **Extensões > Apps Script** e cole o conteúdo de `Code.gs`.
3. Em **Configurações do Projeto > Propriedades do script**, adicione as chaves:
   - `FORM_ID` (ID do formulário Google)
   - `CHAVE_PIX` e `TITULAR_PIX`
   - `NOME_EVENTO`, `ORGANIZACAO`, `DATA_EVENTO`, `LOCAL_EVENTO` e `PRELETOR`
4. Em **Acionadores (Triggers)**, crie um gatilho para a função `aoEnviarFormulario` com origem **Da planilha** e tipo de evento **Ao enviar formulário**.
