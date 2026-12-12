<div align="center">

# Sistema de Automação de Inscrições e Controle de Lotação

**Motor event-driven para gestão de credenciamento, controle de concorrência, regras de negócio e notificações multicanal no ecossistema Google Workspace.**

[![Google Apps Script](https://img.shields.io/badge/Google%20Apps%20Script-4285F4?style=for-the-badge&logo=google&logoColor=white)](https://developers.google.com/apps-script)
[![JavaScript](https://img.shields.io/badge/JavaScript%20(ES6+)-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)](https://developer.mozilla.org/pt-BR/docs/Web/JavaScript)
[![Google Sheets](https://img.shields.io/badge/Google%20Sheets-34A853?style=for-the-badge&logo=googlesheets&logoColor=white)](https://www.google.com/sheets/about/)
[![Google Forms](https://img.shields.io/badge/Google%20Forms-7248B9?style=for-the-badge&logo=googleforms&logoColor=white)](https://www.google.com/forms/about/)
[![WhatsApp API](https://img.shields.io/badge/WhatsApp%20Deep%20Link-25D366?style=for-the-badge&logo=whatsapp&logoColor=white)](https://faq.whatsapp.com/)

</div>

---

## Sobre o Projeto

Solução desenvolvida em **Google Apps Script** para automatizar de ponta a ponta o fluxo de inscrições de eventos presenciais com limite rígido de capacidade. O sistema elimina o controle manual de planilhas ao processar cada resposta submetida no **Google Forms**, aplicar regras de negócio (isenções, precificação escalonada, documentação de menores e lista de excedentes), atualizar o saldo de vagas em tempo real e gerar comprovantes imediatos por **E-mail** e **WhatsApp**.

---

## Arquitetura e Fluxo de Execução

O script opera de forma orientada a eventos (*Event-Driven*) por meio do gatilho `OnFormSubmit`, utilizando exclusão mútua para garantir integridade transacional na contagem de vagas:

```mermaid
flowchart TD
    A[Envio do Google Forms] -->|Trigger OnFormSubmit| B[LockService: Exclusão Mútua]
    B --> C[Leitura Dinâmica por Cabeçalho]
    C --> D{Faixa Etária Isenta?}
    D -->|0 a 7 anos| E[Cortesia: Não consome vaga]
    D -->|8+ anos| F[Contabiliza Vaga ou Excedente]
    E --> G[Gera Hiperlink WhatsApp na Planilha]
    F --> G
    G --> H[Envia Comprovante HTML via MailApp]
    H --> I[Atualiza Vagas Restantes no Forms]
    I --> J{Total >= Limite de Vagas?}
    J -->|Sim| K[Encerra Formulário Automaticamente]
    J -->|Não| L[Libera Lock]
    K --> L
```

---

## Principais Funcionalidades

* **Controle de Concorrência (`LockService`):** Implementa `getScriptLock()` com timeout de 30 segundos dentro de blocos `try...finally`, prevenindo *race conditions* e numeração duplicada caso múltiplos usuários enviem o formulário simultaneamente próximo ao encerramento das vagas.
* **Motor de Regras de Negócio:**
  * **Isenções e Precificação:** Diferencia automaticamente participantes isentos (0 a 7 anos, que não ocupam o limite de vagas pagantes) e aplica valores distintos por faixa etária (8 a 13 anos vs. 14+ anos).
  * **Conformidade para Menores de Idade:** Identifica menores de 18 anos, vincula o contato ao responsável legal e emite alertas condicionais exigindo Termo de Autorização quando desacompanhados.
  * **Gestão de Excedentes:** Caso o limite seja ultrapassado antes do fechamento, classifica a inscrição como excedente sem perder o registro.
* **Gestão Dinâmica de Capacidade (`FormApp`):** Atualiza automaticamente a descrição do formulário a cada nova inscrição exibindo quantas vagas restam e bloqueia novas respostas (`setAcceptingResponses(false)`) com mensagem personalizada ao atingir 100% da lotação.
* **Notificações Multicanal:**
  * **E-mail Transacional (`MailApp`):** Dispara comprovante estilizado em HTML com resumo da vaga, transporte e instruções de pagamento (Pix ou Cartão).
  * **Integração WhatsApp:** Sanitiza números brasileiros (`55 + DDD + Número`) e insere na planilha uma fórmula `=HYPERLINK(...)` com mensagem pré-formatada via `encodeURIComponent` para envio em um clique.
* **Auditoria e Reprocessamento Idempotente:** A rotina `corrigirInscritosAtuais()` percorre toda a base, desconsidera inscrições marcadas como `"Desistência"`, recalcula a fila de vagas e regenera os links de WhatsApp sem disparar e-mails duplicados.

---

## Estrutura Esperada da Planilha

O código localiza as colunas dinamicamente pelo nome do cabeçalho (tolerante à reordenação de colunas), exigindo a seguinte estrutura na aba principal:

| Coluna (Cabeçalho) | Tipo / Descrição |
| :--- | :--- |
| `Nome Completo` | Identificação principal do participante |
| `Qual é a sua faixa etária (ou do inscrito)?` | Define isenção (`0 a 7`), tarifa reduzida (`8 a 13`) ou integral (`14+`) |
| `Telefone / WhatsApp (com DDD)` | Contato principal do inscrito |
| `E-mail (Opcional)` | Destinatário do comprovante HTML transacional |
| `Nome Completo do Responsável Legal` | Obrigatório para menores de idade |
| `WhatsApp do Responsável` | Priorizado no envio do link de WhatsApp quando o inscrito é menor |
| `Situação do Menor de 18 anos / Termo de Autorização` | Define dispensa ou exigência de termo assinado |
| `Como você irá para o acampamento?` | Logística de transporte do participante |
| `Qual será a sua forma de pagamento?` | Pix ou Cartão de Crédito |
| `Situação do pagamento via Pix` | Status informado no ato da inscrição |
| `Em quantas vezes deseja passar no cartão?` | Parcelamento escolhido (quando aplicável) |
| `Status Pagamento` | Controle interno (ex.: `Desistência` libera vaga no recálculo) |
| `Comprovante WhatsApp` | Preenchida automaticamente pelo script com o botão `Enviar no WhatsApp` |

---

## Configuração e Deploy

1. **Vincular Planilha:** Crie um Google Forms e vincule as respostas a uma planilha no Google Sheets.
2. **Adicionar Script:** Na planilha, acesse **Extensões > Apps Script**, remova o conteúdo padrão e cole o arquivo [`Code.gs`](./Code.gs).
3. **Configurar Variáveis de Ambiente (`ScriptProperties`):** No editor do Apps Script, vá em **Configurações do Projeto > Propriedades do script** e cadastre as chaves abaixo (mantendo dados sensíveis fora do código-fonte):

| Propriedade | Exemplo de Valor | Descrição |
| :--- | :--- | :--- |
| `FORM_ID` | `1TWGeIFbZHtJcXSn8WJy...` | ID extraído da URL de edição do Google Forms |
| `CHAVE_PIX` | `financeiro@organizacao.org` | Chave Pix exibida nas instruções de pagamento |
| `TITULAR_PIX` | `Nome da Instituição` | Nome do recebedor para conferência |
| `NOME_EVENTO` | `Retiro Anual 2027` | Título exibido nos comprovantes e formulários |
| `ORGANIZACAO` | `Nome da Organização` | Nome institucional |
| `DATA_EVENTO` | `06 a 10 de Fevereiro de 2027` | Período de realização |
| `LOCAL_EVENTO` | `Local do Evento` | Endereço ou sítio |
| `PRELETOR` | `Convidado` | Informação complementar do evento |

4. **Ativar Gatilho (Trigger):** No menu lateral **Acionadores**, clique em **Adicionar acionador** e configure:
   * **Função:** `aoEnviarFormulario`
   * **Origem do evento:** `Da planilha`
   * **Tipo de evento:** `Ao enviar formulário`

---

## Autor

Desenvolvido por **Filipe Orlando Balan**  
[![LinkedIn](https://img.shields.io/badge/LinkedIn-0077B5?style=flat-square&logo=linkedin&logoColor=white)](https://linkedin.com/in/filipebalan)
[![GitHub](https://img.shields.io/badge/GitHub-100000?style=flat-square&logo=github&logoColor=white)](https://github.com/filipebalan)
