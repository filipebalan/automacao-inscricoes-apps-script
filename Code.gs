// ============================================================================
// CONFIGURAÇÕES GERAIS — AUTOMAÇÃO DE INSCRIÇÕES E CREDENCIAMENTO
// ============================================================================
const PROPS = PropertiesService.getScriptProperties();

const CONFIG = {
  LIMITE_VAGAS_PAGANTES: 120,
  NOME_ABA: "Lista de inscritos",
  NOME_ABA_ESPERA: "Lista de Espera",
  NOME_EVENTO: PROPS.getProperty("NOME_EVENTO") || "Retiro Anual 2027",
  ORGANIZACAO: PROPS.getProperty("ORGANIZACAO") || "Organização do Evento",
  DATA_EVENTO: PROPS.getProperty("DATA_EVENTO") || "06 a 10 de Fevereiro de 2027",
  LOCAL_EVENTO: PROPS.getProperty("LOCAL_EVENTO") || "Local do Evento",
  PRELETOR: PROPS.getProperty("PRELETOR") || "Preletor Convidado",
  FORM_ID: PROPS.getProperty("FORM_ID") || "SEU_FORM_ID_AQUI",
  CHAVE_PIX: PROPS.getProperty("CHAVE_PIX") || "sua-chave-pix@exemplo.com",
  TITULAR_PIX: PROPS.getProperty("TITULAR_PIX") || "Titular da Conta Pix",
  RESPONSAVEIS_TERMO: "Equipe de Credenciamento"
};

const EMOJI = {
  folha: String.fromCodePoint(0x1F33F),
  alerta: String.fromCodePoint(0x26A0),
  ticket: String.fromCodePoint(0x1F39F),
  calendario: String.fromCodePoint(0x1F4C5),
  pin: String.fromCodePoint(0x1F4CD),
  microfone: String.fromCodePoint(0x1F3A4),
  onibus: String.fromCodePoint(0x1F68C),
  bebe: String.fromCodePoint(0x1F476),
  documento: String.fromCodePoint(0x1F4C4),
  dinheiro: String.fromCodePoint(0x1F4B0),
  chave: String.fromCodePoint(0x1F511),
  celular: String.fromCodePoint(0x1F4F2),
  cartao: String.fromCodePoint(0x1F4B3)
};

function aoEnviarFormulario(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(CONFIG.NOME_ABA) || ss.getSheets()[0];
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];

    const linhaAlvo = (e && e.range) ? e.range.getRow() : obterUltimaLinhaComNome(sheet, headers);
    const totalPagantes = contarInscritosPagantes(sheet, headers);
    const faixaLinha = lerCelulaPorCabecalho(sheet, linhaAlvo, headers, "Qual é a sua faixa etária (ou do inscrito)?");
    const ehIsento = ehFaixaIsenta(faixaLinha);

    processarLinha(sheet, linhaAlvo, headers, totalPagantes, ehIsento, true);
    atualizarDescricaoFormulario(totalPagantes);

    if (totalPagantes >= CONFIG.LIMITE_VAGAS_PAGANTES) {
      fecharFormularioPorLotacao();
    }
  } catch (erro) {
    console.error("Erro no processamento da inscrição:", erro);
  } finally {
    lock.releaseLock();
  }
}

function corrigirInscritosAtuais() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const abaEspera = ss.getSheetByName(CONFIG.NOME_ABA_ESPERA);
  if (abaEspera) {
    const urlFormEspera = abaEspera.getFormUrl();
    if (urlFormEspera) {
      FormApp.openByUrl(urlFormEspera).removeDestination();
    }
    ss.deleteSheet(abaEspera);
  }

  const sheet = ss.getSheetByName(CONFIG.NOME_ABA) || ss.getSheets()[0];
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const ultimaLinha = obterUltimaLinhaComNome(sheet, headers);

  let numeroVagaPagante = 0;
  for (let row = 2; row <= ultimaLinha; row++) {
    const nome = lerCelulaPorCabecalho(sheet, row, headers, "Nome Completo");
    if (!nome) continue;

    const faixa = lerCelulaPorCabecalho(sheet, row, headers, "Qual é a sua faixa etária (ou do inscrito)?");
    const status = lerCelulaPorCabecalho(sheet, row, headers, "Status Pagamento");
    const ehIsento = ehFaixaIsenta(faixa);

    if (!ehIsento && status.toLowerCase() !== "desistência") {
      numeroVagaPagante++;
    }

    processarLinha(sheet, row, headers, numeroVagaPagante, ehIsento, false);
  }

  atualizarDescricaoFormulario(numeroVagaPagante);
}

function processarLinha(sheet, row, headers, numeroVagaPagante, ehIsento, enviarEmail) {
  const valoresLinha = sheet.getRange(row, 1, 1, headers.length).getValues()[0];
  const dados = {};
  headers.forEach((cabecalho, idx) => {
    dados[cabecalho.toString().trim()] = (valoresLinha[idx] || "").toString().trim();
  });

  const nomeInscrito = dados["Nome Completo"] || "Participante";
  const faixaEtaria = dados["Qual é a sua faixa etária (ou do inscrito)?"] || "";
  const telefoneInscrito = dados["Telefone / WhatsApp (com DDD)"] || "";
  const emailInscrito = dados["E-mail (Opcional)"] || "";
  const nomeResponsavel = dados["Nome Completo do Responsável Legal"] || "";
  const whatsappResponsavel = dados["WhatsApp do Responsável"] || "";
  const situacaoMenor = dados["Situação do Menor de 18 anos / Termo de Autorização"] || "";
  const transporte = dados["Como você irá para o acampamento?"] || "";
  const formaPagamento = dados["Qual será a sua forma de pagamento?"] || "";
  const situacaoPix = dados["Situação do pagamento via Pix"] || "";
  const parcelasCartao = dados["Em quantas vezes deseja passar no cartão?"] || "";

  const ehMenor =
    ehIsento ||
    faixaEtaria.toLowerCase().includes("8 a 13") ||
    faixaEtaria.toLowerCase().includes("14 a 17") ||
    faixaEtaria.toLowerCase().includes("menor") ||
    nomeResponsavel !== "";

  const vaiComOsPais =
    situacaoMenor.toLowerCase().includes("acompanhado") ||
    situacaoMenor.toLowerCase().includes("dispensa");

  let blocoMenorWhatsapp = "";
  let blocoMenorEmail = "";

  if (ehMenor) {
    if (vaiComOsPais) {
      blocoMenorWhatsapp =
        `\n${EMOJI.bebe} *Menor acompanhado dos pais:* Vinculado ao responsável *${nomeResponsavel}* (dispensa termo de autorização).`;
      blocoMenorEmail =
        `<p><strong>Menor acompanhado dos pais:</strong> Vinculado ao responsável <strong>${nomeResponsavel}</strong> (dispensa termo de autorização).</p>`;
    } else {
      blocoMenorWhatsapp =
        `\n${EMOJI.documento} *Atenção (Termo de Autorização):* Como o menor vai desacompanhado dos pais, lembre-se de entregar o Termo de Autorização assinado para *${CONFIG.RESPONSAVEIS_TERMO}*.`;
      blocoMenorEmail =
        `<p><strong>Atenção (Termo de Autorização):</strong> Como o menor vai desacompanhado dos pais, entregue o Termo de Autorização assinado para <strong>${CONFIG.RESPONSAVEIS_TERMO}</strong>.</p>`;
    }
  }

  const ehCrianca8a13 = faixaEtaria.toLowerCase().includes("8 a 13");
  const valorTexto = ehCrianca8a13 ? "R$ 100,00" : "R$ 150,00";

  let blocoPagamentoWhatsapp = "";
  let blocoPagamentoEmail = "";

  if (ehIsento) {
    blocoPagamentoWhatsapp = `\n${EMOJI.dinheiro} *Valor:* Isento (Criança de 0 a 7 anos — não ocupa vaga pagante).`;
    blocoPagamentoEmail = `<p><strong>Valor:</strong> Isento (Criança de 0 a 7 anos — não ocupa vaga pagante).</p>`;
  } else if (formaPagamento.toLowerCase().includes("pix")) {
    blocoPagamentoWhatsapp =
      `\n${EMOJI.dinheiro} *Pagamento:* Pix (${valorTexto})${situacaoPix ? ` — _${situacaoPix}_` : ""}` +
      `\n${EMOJI.chave} *Chave Pix:* ${CONFIG.CHAVE_PIX} (${CONFIG.TITULAR_PIX})` +
      `\n${EMOJI.celular} _Envie o comprovante por aqui assim que concluir!_`;
    blocoPagamentoEmail =
      `<p><strong>Pagamento:</strong> Pix (${valorTexto})${situacaoPix ? ` — ${situacaoPix}` : ""}<br>` +
      `<strong>Chave Pix:</strong> ${CONFIG.CHAVE_PIX} (${CONFIG.TITULAR_PIX})</p>`;
  } else {
    blocoPagamentoWhatsapp =
      `\n${EMOJI.cartao} *Pagamento:* ${formaPagamento} ${parcelasCartao ? `(${parcelasCartao})` : ""} — _Procure a equipe de inscrição para concluir no cartão._`;
    blocoPagamentoEmail =
      `<p><strong>Pagamento:</strong> ${formaPagamento} ${parcelasCartao ? `(${parcelasCartao})` : ""} — Procure a equipe de inscrição para concluir no cartão.</p>`;
  }

  const excedeuLimite = !ehIsento && numeroVagaPagante > CONFIG.LIMITE_VAGAS_PAGANTES;

  let statusVagaWhatsapp = "";
  let statusVagaEmail = "";

  if (ehIsento) {
    statusVagaWhatsapp = `\n${EMOJI.ticket} *Inscrição:* Criança de 0 a 7 anos (Isento — cortesia fora das ${CONFIG.LIMITE_VAGAS_PAGANTES} vagas pagantes).`;
    statusVagaEmail = `Criança de 0 a 7 anos (Isento — cortesia fora das ${CONFIG.LIMITE_VAGAS_PAGANTES} vagas pagantes)`;
  } else if (excedeuLimite) {
    statusVagaWhatsapp = `\n${EMOJI.alerta} *Aviso:* Atingimos o limite de ${CONFIG.LIMITE_VAGAS_PAGANTES} vagas pagantes! Sua inscrição ficou como excedente e avisaremos caso surja desistência.`;
    statusVagaEmail = `Excedente (#${numeroVagaPagante} — aguardando desistência)`;
  } else {
    statusVagaWhatsapp = `\n${EMOJI.ticket} *Vaga:* #${numeroVagaPagante} de ${CONFIG.LIMITE_VAGAS_PAGANTES} reservada!`;
    statusVagaEmail = `Pré-inscrito (#${numeroVagaPagante} de ${CONFIG.LIMITE_VAGAS_PAGANTES})`;
  }

  const mensagemWhatsapp =
    `${EMOJI.folha} *INSCRIÇÃO RECEBIDA — ${CONFIG.NOME_EVENTO.toUpperCase()}*\n\n` +
    `Olá, *${nomeInscrito}*! Sua pré-inscrição para o evento da *${CONFIG.ORGANIZACAO}* foi registrada:\n` +
    `${statusVagaWhatsapp}\n` +
    `${EMOJI.calendario} *Data:* ${CONFIG.DATA_EVENTO}\n` +
    `${EMOJI.pin} *Local:* ${CONFIG.LOCAL_EVENTO}\n` +
    `${EMOJI.microfone} *Preletor:* ${CONFIG.PRELETOR}\n` +
    `${EMOJI.onibus} *Transporte:* ${transporte}\n` +
    `${blocoMenorWhatsapp}` +
    `${blocoPagamentoWhatsapp}\n\n` +
    `_Qualquer dúvida, estamos à disposição!_`;

  const telefoneDestino = (ehMenor && whatsappResponsavel) ? whatsappResponsavel : telefoneInscrito;
  const numeroLimpo = formatarTelefoneBR(telefoneDestino);

  const colComprovanteIndex = headers.findIndex(
    (h) => h.toString().trim().toLowerCase() === "comprovante whatsapp"
  );

  if (colComprovanteIndex !== -1 && numeroLimpo) {
    const linkWa = `https://api.whatsapp.com/send?phone=${numeroLimpo}&text=${encodeURIComponent(mensagemWhatsapp)}`;
    const formula = `=HYPERLINK("${linkWa}"; "Enviar no WhatsApp")`;
    sheet.getRange(row, colComprovanteIndex + 1).setFormula(formula);
  }

  if (enviarEmail && emailInscrito && emailInscrito.includes("@")) {
    const corpoHtml =
      `<div style="font-family: Arial, sans-serif; color: #222; line-height: 1.5;">` +
      `<h2 style="color: #1e4620;">Inscrição Recebida — ${CONFIG.NOME_EVENTO}</h2>` +
      `<p>Olá, <strong>${nomeInscrito}</strong>!</p>` +
      `<p>Recebemos seus dados para o evento da <strong>${CONFIG.ORGANIZACAO}</strong> (${CONFIG.DATA_EVENTO}, em ${CONFIG.LOCAL_EVENTO}).</p>` +
      `<p><strong>Status da vaga:</strong> ${statusVagaEmail}</p>` +
      `<p><strong>Transporte:</strong> ${transporte}</p>` +
      `${blocoMenorEmail}` +
      `${blocoPagamentoEmail}` +
      `<hr style="border: none; border-top: 1px solid #ddd; margin: 16px 0;">` +
      `<p style="font-size: 12px; color: #666;">${CONFIG.ORGANIZACAO}</p>` +
      `</div>`;

    MailApp.sendEmail({
      to: emailInscrito,
      subject: `Confirmação de Inscrição — ${CONFIG.NOME_EVENTO} (${CONFIG.ORGANIZACAO})`,
      htmlBody: corpoHtml
    });
  }
}

function atualizarDescricaoFormulario(totalPagantes) {
  try {
    const restantes = Math.max(0, CONFIG.LIMITE_VAGAS_PAGANTES - totalPagantes);
    const novaDescricao =
      `Bem-vindo(a) à inscrição para o ${CONFIG.NOME_EVENTO} (${CONFIG.ORGANIZACAO})!\n` +
      `Data: ${CONFIG.DATA_EVENTO}\n` +
      `Valores: 0 a 7 anos (Gratuito — não ocupa vaga pagante), 8 a 13 anos (R$ 100) e 14+ anos (R$ 150)\n` +
      `Pagamento: Pix ou Cartão de Crédito.\n\n` +
      `VAGAS PAGANTES PREENCHIDAS: ${totalPagantes} de ${CONFIG.LIMITE_VAGAS_PAGANTES} (Restam ${restantes} vagas!)`;

    const form = FormApp.openById(CONFIG.FORM_ID);
    form.setDescription(novaDescricao);
  } catch (e) {
    console.error("Erro ao atualizar descrição do formulário:", e);
  }
}

function fecharFormularioPorLotacao() {
  try {
    const form = FormApp.openById(CONFIG.FORM_ID);
    if (form.isAcceptingResponses()) {
      form.setAcceptingResponses(false);
      form.setCustomClosedFormMessage(
        `As ${CONFIG.LIMITE_VAGAS_PAGANTES} vagas pagantes para o ${CONFIG.NOME_EVENTO} foram totalmente preenchidas! Caso precise cadastrar criança de 0 a 7 anos de pais já inscritos, procure a organização.`
      );
    }
  } catch (e) {
    console.error("Não foi possível fechar o formulário automaticamente:", e);
  }
}

function ehFaixaIsenta(faixaEtaria) {
  const texto = (faixaEtaria || "").toString().toLowerCase();
  return texto.includes("0 a 7") || texto.includes("isento");
}

function contarInscritosPagantes(sheet, headers) {
  const colNome = headers.findIndex((h) => h.toString().trim().toLowerCase() === "nome completo") + 1;
  const colFaixa = headers.findIndex((h) => h.toString().trim().toLowerCase().includes("faixa etária")) + 1;
  const colStatus = headers.findIndex((h) => h.toString().trim().toLowerCase() === "status pagamento") + 1;

  if (colNome === 0 || sheet.getLastRow() < 2) return 0;

  const dados = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
  let pagantes = 0;

  for (let i = 0; i < dados.length; i++) {
    const nome = (dados[i][colNome - 1] || "").toString().trim();
    if (!nome) continue;

    const faixa = colFaixa > 0 ? (dados[i][colFaixa - 1] || "").toString().trim() : "";
    const status = colStatus > 0 ? (dados[i][colStatus - 1] || "").toString().trim().toLowerCase() : "";

    if (!ehFaixaIsenta(faixa) && status !== "desistência") {
      pagantes++;
    }
  }
  return pagantes;
}

function obterUltimaLinhaComNome(sheet, headers) {
  const colNome = headers.findIndex((h) => h.toString().trim().toLowerCase() === "nome completo") + 1;
  if (colNome === 0 || sheet.getLastRow() < 2) return 1;
  const valores = sheet.getRange(2, colNome, sheet.getLastRow() - 1, 1).getValues();
  for (let i = valores.length - 1; i >= 0; i--) {
    if (valores[i][0].toString().trim() !== "") return i + 2;
  }
  return 1;
}

function lerCelulaPorCabecalho(sheet, row, headers, titulo) {
  const col = headers.findIndex((h) => h.toString().trim().toLowerCase() === titulo.toLowerCase()) + 1;
  return col > 0 ? sheet.getRange(row, col).getValue().toString().trim() : "";
}

function formatarTelefoneBR(telefone) {
  let digitos = (telefone || "").toString().replace(/\D/g, "");
  if (!digitos) return "";
  if (digitos.startsWith("0")) digitos = digitos.substring(1);
  if (digitos.length === 10 || digitos.length === 11) {
    digitos = "55" + digitos;
  }
  return digitos;
}
