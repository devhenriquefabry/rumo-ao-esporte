# Baixa manual de cobranças + recibo — Design

Data: 2026-12-08 · Status: implementado e testado no emulador (Cora simulado)

## Intenção e porquê
Hoje o sistema cobra por boleto/Pix do **Cora**. Alguns responsáveis pagam por fora
(Pix direto no CNPJ da associação, dinheiro em promoção etc.) e a cobrança continua
"em aberto" no sistema. O cliente quer **dar baixa manualmente**, informando o **motivo**,
**emitir recibo** para o responsável e ter, no sistema, o controle correto de quem pagou
e quem não pagou.

## O que já existe (e por que não resolve)
- "Receber em dinheiro" (`CashPaymentModal`, `handleReceiveInCash`, `FinancialHistorySection`):
  chama `POST /payments/:id/receive-in-cash` no worker. Para faturas Cora (`inv_…`) o worker
  responde **422** fora do stage (`whatsapp-proxy/src/index.js` ~l.820) — só o Asaas suportava.
- A sincronização (`syncStudentFinancialData`) **apaga** os pagamentos do aluno em
  `financial_payments` e regrava a partir do Cora (`SyncService.clearStudentPayments`).
  Qualquer baixa só local seria desfeita na próxima sync.
- Cora mapeia `CANCELED` → `DELETED` (`normalizeCoraStatus`); a sync ignora `DELETED`.
- Recibo PDF já existe (`receiptGenerator.ts`), mas só conhece Boleto/Pix/Dinheiro e não tem motivo.
- Status "pago" está hardcoded (`RECEIVED, CONFIRMED, RECEIVED_IN_CASH, DONE`) em ~15 pontos.

## Objetivos
1. Admin dá baixa numa cobrança em aberto: forma (Dinheiro / Pix direto na conta da associação /
   Transferência / Outro), **motivo/observação obrigatório**, data do recebimento e valor
   (padrão = valor da cobrança; editável para parcial/juros).
2. **Decisão do cliente: ao dar baixa, o boleto/Pix aberto no Cora é cancelado**
   (evita pagamento em duplicidade).
3. A cobrança passa a contar como **paga** em todas as telas (financeiro, status do aluno,
   relatórios, portal do responsável) e **sobrevive à sincronização**.
4. Gera **recibo PDF** (mesmo layout atual) com forma de pagamento, motivo e nº do recibo;
   pode ser reemitido depois pelo histórico.
5. Trilha de auditoria: quem deu a baixa, quando, motivo.

## Não-objetivos (v1)
- Desfazer baixa (o boleto cancelado não volta; se errar, gera-se nova cobrança manual).
- Baixa em lote de várias faturas numa ação (uma por vez; avaliar depois).
- Conciliação automática com extrato/Pix do Cora.
- Envio automático do recibo por WhatsApp (v1: baixar/compartilhar o PDF; avaliar depois).

## Anti-objetivos
- A baixa não pode ser desfeita silenciosamente pela sincronização.
- Não pode haver baixa sem motivo, nem boleto Cora ainda pagável depois da baixa.
- Não cancelar a cobrança no Cora **antes** de garantir o registro da baixa (ver ordem abaixo).

## Abordagens consideradas
1. **Coleção própria `financial_manual_settlements` + sobreposição na sync (escolhida).**
   Cada baixa guarda um *snapshot* da cobrança + dados da baixa. A sync, depois de buscar do
   Cora, sobrepõe a baixa (status `RECEIVED_IN_CASH`, `paymentMethodManual`, motivo) e, se o
   Cora já não devolve a fatura (cancelada), reinjeta o snapshot. Reaproveita o status pago
   já usado nas ~15 telas. Custo: mexer na sync e cobrir com testes.
2. Só gravar o status em `financial_payments`. Descartada: a sync apaga e regrava → baixa perdida.
3. Usar a API do Cora para "receber em dinheiro". Descartada: não há equivalente
   (o próprio worker diz isso); só existe pagamento simulado no stage.
4. Criar uma fatura nova já paga (padrão `createPaidReplacementPayment`). Descartada: duplica
   registros e não registra motivo/auditoria; no Cora não há como marcar como paga.

## Desenho (parte decidida)
**Dados** — `financial_manual_settlements/{paymentId}`:
`paymentId, studentId, snapshot{value,dueDate,description,customer,billingType,externalReference},
valorRecebido, formaPagamento, motivo, dataRecebimento, criadoEm, criadoPor{nome,email},
reciboNumero, coraCancelado(boolean)`.

**Fluxo ao confirmar a baixa** (ordem importa):
1. Grava o registro de baixa no Firestore (fonte da verdade do sistema).
2. Cancela a cobrança no Cora (`DELETE /payments/:id` já existente no worker). Se o cancelamento
   falhar, a baixa **permanece** (`coraCancelado=false`) e o admin é avisado para cancelar
   manualmente / tentar de novo — nunca perde-se a baixa.
3. Atualiza `financial_payments` (cache) com status `RECEIVED_IN_CASH` + campos da baixa e
   recalcula o status financeiro do aluno.
4. Oferece o recibo PDF.

**Sync**: após buscar do Cora, carrega as baixas do aluno e sobrepõe/reinjeta (status pago,
forma, motivo). Fatura cancelada pela baixa **não** é tratada como removida.

**UI**: o botão "Receber em dinheiro" vira **"Dar baixa"** (modal com forma, motivo
obrigatório, data, valor) para cobranças em aberto; cobrança baixada mostra selo
"PAGO – Pix direto/Dinheiro…" com motivo e botão "Recibo". O texto do modal avisa que o
boleto no Cora será **cancelado**. Para Asaas/qualquer provedor sem o fluxo, mantém o
comportamento atual.

**Recibo**: `generatePaymentReceiptPDF` ganha forma (incl. "Pix direto na conta da associação",
"Transferência", "Outro"), motivo, data do recebimento e nº sequencial/ID da baixa.

## Restrições
- Stack: React + Firebase (Firestore) + Cloudflare Worker (`whatsapp-proxy`).
- `firebase.json` hoje publica só `firestore.fase1.rules` (eventos); **não** publicar o
  `firestore.rules` completo sem decisão separada. A coleção nova deve seguir o que o ambiente
  de produção já aplica a `financial_payments`.
- Cancelar no Cora é irreversível; testar primeiro no **stage** do Cora.

## Fica para quem constrói
Escolha exata dos textos/rótulos; sequência do nº de recibo; permissão (proposta: quem já
acessa Financeiro e não está em modo somente leitura); impacto em `AdminReports`/dashboard
(garantir que baixas manuais somem em "recebido no mês" pela data do recebimento).

## Testes e entrega (pedido do cliente: testar antes de subir)
- Testes automatizados da sobreposição na sync (baixa sobrevive; fatura cancelada reinjetada;
  sem baixa nada muda) e do cálculo de status.
- Teste manual no stage/emulador: baixa → boleto cancelado → sync → continua pago → recibo.
- Só depois: publicar worker (Cloudflare) e front (Firebase Hosting) — **com sua confirmação
  no momento de subir**.

## Resultado da verificação (2026-12-09)
Emulador local do Firestore + Cora simulado (Playwright), nos dois pontos de entrada
(tela do aluno e gaveta do financeiro) e nos cenários do Cora devolvendo a fatura cancelada
(`DELETED`) ou omitindo-a: baixa registrada, boleto cancelado (DELETE), recibo PDF com forma,
motivo e nº, baixa mantida após recarregar/sincronizar, falha de cancelamento tratada
(baixa salva + aviso). Testes automatizados: `npm run test:financeiro`.
Não testado com o Cora real (credenciais não disponíveis nesta sessão).
