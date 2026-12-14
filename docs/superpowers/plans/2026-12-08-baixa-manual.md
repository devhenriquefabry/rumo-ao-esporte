# Baixa manual de cobranças + recibo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permitir dar baixa manual (com forma, motivo e recibo) em cobranças do Cora, cancelando o boleto no Cora e mantendo a baixa após a sincronização.

**Architecture:** Cada baixa vira um documento em `financial_manual_settlements/{paymentId}` com snapshot da cobrança. A sincronização (`syncStudentFinancialData`) sobrepõe essas baixas ao que vem do Cora (status `RECEIVED_IN_CASH`) e reinjeta o snapshot se o Cora não devolver a fatura cancelada. A orquestração da baixa é uma função pura com dependências injetadas (testável sem Firebase).

**Tech Stack:** React 19 + TypeScript + Vite, Firestore, Cloudflare Worker (`whatsapp-proxy`, já tem `DELETE /payments/:id`), jsPDF. Testes: scripts `node:assert` empacotados com esbuild (padrão de `tests/eventos`).

**Spec:** `docs/superpowers/specs/2026-12-08-baixa-manual-design.md`

## Global Constraints

- Ao dar baixa, a cobrança aberta no Cora **é cancelada** (decisão do cliente); a baixa é gravada **antes** do cancelamento e **nunca** é perdida se o cancelamento falhar.
- Motivo é **obrigatório**; formas: `DINHEIRO`, `PIX_DIRETO` ("Pix direto na conta da associação"), `TRANSFERENCIA`, `OUTRO`.
- Status pago reaproveita `RECEIVED_IN_CASH` (já tratado como pago nas ~15 telas); **não** criar status novo.
- Doc id da baixa = id da cobrança (impede baixa dupla).
- Fluxo atual de "Receber em dinheiro" é mantido para provedor `asaas`; o novo fluxo vale para `cora`.
- Produção publica só `firestore.fase1.rules` (resto do banco aberto): **não** publicar `firestore.rules` completo. Publicar worker/site só com confirmação do usuário.
- Fora da v1: desfazer baixa, baixa em lote, envio automático do recibo por WhatsApp.
- Código e textos de UI em português, seguindo o estilo inline-style dos componentes existentes.

## Review Focus

1. Cobrança já paga no Cora com cache velho → abortar **sem** gravar baixa (evita duplicidade de pagamento).
2. Cancelamento no Cora falha (rede/422) → baixa permanece com `coraCancelado=false` e aviso ao admin.
3. Cora devolve a fatura cancelada como `DELETED` **ou** não a devolve → após sync continua paga.
4. Valor/data/motivo inválidos: vazio, `0`, negativo, texto, vírgula e ponto decimais, data futura, motivo só com espaços.
5. Segunda baixa na mesma cobrança (duplo clique/duas abas) → recusada.

---

### Task 1: Núcleo puro da baixa (tipos, validação, overlay)

**Files:**
- Create: `src/utils/manualSettlement.ts`
- Create: `tests/financeiro/baixa-manual.test.ts`
- Modify: `package.json` (script `test:financeiro`)

**Interfaces:**
- Produces (todas exportadas de `src/utils/manualSettlement.ts`):
  - `type ManualPaymentMethod = 'DINHEIRO' | 'PIX_DIRETO' | 'TRANSFERENCIA' | 'OUTRO'` e `MANUAL_METHOD_LABELS: Record<ManualPaymentMethod, string>` (`Dinheiro`, `Pix direto na conta da associação`, `Transferência`, `Outro`)
  - `interface ManualSettlementInput { forma: ManualPaymentMethod; motivo: string; dataRecebimento: string /* YYYY-MM-DD */; valor: number }`
  - `interface ManualSettlement { paymentId; studentId; snapshot: { value:number; dueDate:string; description:string; customer:string|null; billingType:string|null; externalReference:string|null; invoiceUrl:string|null }; valorRecebido:number; formaPagamento:ManualPaymentMethod; motivo:string; dataRecebimento:string; criadoEm:string; criadoPor:{nome:string;email:string}; reciboNumero:string; coraCancelado:boolean; coraCancelError:string|null }`
  - `parseMoney(text: string): number` (NaN se inválido; aceita `1.234,56`, `150,5`, `150.50`)
  - `validateSettlementInput(input: ManualSettlementInput, today: string): string | null` (mensagem de erro ou `null`)
  - `receiptNumber(paymentId: string, dataRecebimento: string): string` → `BM-YYYYMMDD-<últimos 6 de paymentId em maiúsculas>`
  - `buildSettlement(payment: any, input: ManualSettlementInput, operator: {nome:string;email:string}, studentId: string, nowIso: string): ManualSettlement` (`coraCancelado:false`, `coraCancelError:null`)
  - `applySettlementsOverlay(providerPayments: any[], settlements: ManualSettlement[]): any[]`
  - `paymentMethodLabel(payment: any): string` → rótulo para recibo/telas: usa `payment.manualSettlement.forma` quando existe; senão Boleto/Pix/Dinheiro como em `receiptGenerator.ts`; `'-'` se desconhecido

- [ ] **Step 1: Write the failing test** — `tests/financeiro/baixa-manual.test.ts` (padrão `node:assert/strict`, importa `../../src/utils/manualSettlement`). Asserções:
  - `parseMoney('1.234,56') === 1234.56`, `parseMoney('150,5') === 150.5`, `parseMoney('150.50') === 150.5`, `Number.isNaN(parseMoney('abc'))`, `Number.isNaN(parseMoney(''))`
  - `validateSettlementInput` retorna mensagem (string) para: motivo `'   '`, valor `0`, valor `-5`, valor `NaN`, `dataRecebimento` posterior a `today`; retorna `null` para entrada válida (`today='2026-12-08'`, data `'2026-12-08'`, valor `150`, motivo `'Pix direto no CNPJ'`)
  - `receiptNumber('inv_abc123def456','2026-12-08') === 'BM-20261208-DEF456'`
  - `applySettlementsOverlay`: (a) fatura do Cora `PENDING` com baixa → mesma `id`, `status==='RECEIVED_IN_CASH'`, `value===valorRecebido`, `originalValue===snapshot.value`, `totalPaid`, `paymentDate===dataRecebimento`, `manualSettlement.reciboNumero`; (b) fatura vinda como `DELETED` → vira paga; (c) baixa sem fatura correspondente → reinjetada a partir do `snapshot` (com `id`, `studentId`, `dueDate`, `description`); (d) fatura sem baixa → intocada (mesma referência/valores); (e) sem duplicar `id`
  - `paymentMethodLabel({billingType:'BOLETO'})==='Boleto'`, `{status:'RECEIVED_IN_CASH'}==='Dinheiro'`, com `manualSettlement.forma='PIX_DIRETO'` → `'Pix direto na conta da associação'`

- [ ] **Step 2: Run to verify it fails** — `npm ci && npm run test:financeiro` (adicionar antes o script `"test:financeiro": "esbuild tests/financeiro/baixa-manual.test.ts --bundle --platform=node --format=esm --log-level=warning | node --input-type=module"`). Expected: falha de módulo `manualSettlement` inexistente.

- [ ] **Step 3: Implement** `src/utils/manualSettlement.ts` com as assinaturas acima. Sem imports de Firebase (precisa rodar em Node). `applySettlementsOverlay` indexa baixas por `paymentId`, aplica os campos listados e reinjeta as sem fatura.

- [ ] **Step 4: Run to verify it passes** — `npm run test:financeiro`. Expected: sai com código 0, sem erro de asserção.

- [ ] **Step 5: Commit** — `git add src/utils/manualSettlement.ts tests/financeiro package.json package-lock.json && git commit -m "feat: nucleo puro da baixa manual (validacao e overlay)"`

---

### Task 2: Orquestração `settlePayment` (ordem e falhas)

**Files:**
- Create: `src/utils/manualSettlementService.ts`
- Modify: `tests/financeiro/baixa-manual.test.ts`

**Interfaces:**
- Consumes: `buildSettlement`, `validateSettlementInput`, `ManualSettlement`, `ManualSettlementInput` (Task 1).
- Produces (de `manualSettlementService.ts`, sem imports de Firebase):
  - `interface SettleDeps { getProviderStatus(paymentId: string): Promise<string | null>; getExistingSettlement(paymentId: string): Promise<ManualSettlement | null>; saveSettlement(s: ManualSettlement): Promise<void>; cancelInProvider(paymentId: string): Promise<void>; markCancelResult(paymentId: string, ok: boolean, error: string | null): Promise<void>; updateCachedPayment(paymentId: string, fields: Record<string, unknown>): Promise<void> }`
  - `interface SettleArgs { payment: any; input: ManualSettlementInput; operator: {nome:string;email:string}; studentId: string; today: string; nowIso: string }`
  - `interface SettleResult { settlement: ManualSettlement; coraCancelError: string | null }`
  - `settlePayment(deps: SettleDeps, args: SettleArgs): Promise<SettleResult>`

- [ ] **Step 1: Write the failing tests** (mesmo arquivo, deps falsas que registram a ordem das chamadas num array `calls`):
  - caminho feliz → `calls` na ordem `getProviderStatus, getExistingSettlement, saveSettlement, cancelInProvider, markCancelResult(true), updateCachedPayment`; `result.coraCancelError===null`; `settlement.coraCancelado===true`
  - `getProviderStatus` devolve `'RECEIVED'` (ou `'CONFIRMED'`/`'RECEIVED_IN_CASH'`) → rejeita com mensagem contendo `já está paga`; `saveSettlement` **não** chamado
  - `getExistingSettlement` devolve baixa → rejeita com mensagem contendo `já possui baixa`; `saveSettlement` não chamado
  - `cancelInProvider` lança `Error('422 x')` → **não** rejeita; `saveSettlement` já foi chamado; `markCancelResult(false,'422 x')` chamado; `coraCancelError==='422 x'`; `updateCachedPayment` ainda chamado
  - entrada inválida (motivo vazio) → rejeita antes de qualquer dep ser chamada
  - `getProviderStatus` devolve `null` (não consegue consultar) → segue em frente (não bloqueia)

- [ ] **Step 2: Run to verify it fails** — `npm run test:financeiro`. Expected: FAIL (`settlePayment` não existe).

- [ ] **Step 3: Implement `settlePayment`** na ordem do spec: validar → status no provedor → baixa existente → `saveSettlement` → `cancelInProvider` (try/catch; erro vira `coraCancelError`) → `markCancelResult` → `updateCachedPayment(paymentId, fields)` onde `fields` = status `RECEIVED_IN_CASH`, `value`, `originalValue`, `totalPaid`, `paymentDate`, `manualSettlement{forma,motivo,reciboNumero,criadoPorNome,coraCancelado}`.

- [ ] **Step 4: Run to verify it passes** — `npm run test:financeiro`. Expected: exit 0.

- [ ] **Step 5: Commit** — `git commit -am "feat: orquestracao settlePayment com ordem segura e falha de cancelamento"` (incluir arquivos novos com `git add`).

---

### Task 3: Adaptadores Firestore/Worker e regras

**Files:**
- Create: `src/utils/manualSettlementStore.ts`
- Modify: `firestore.rules` (bloco Financeiro, após `financial_payments`)

**Interfaces:**
- Consumes: `SettleDeps` (Task 2), `ManualSettlement` (Task 1), `PaymentProviderConfig` + `withPaymentProviderQuery` (`src/utils/paymentProviderConfig.ts`), `db` (`src/firebase.ts`), coleção `financial_payments` (`SyncService`).
- Produces:
  - `getSettlementsByStudent(studentId: string): Promise<ManualSettlement[]>`
  - `createSettleDeps(workerUrl: string, config: PaymentProviderConfig): SettleDeps`
  - constante `SETTLEMENTS_COLLECTION = 'financial_manual_settlements'`

- [ ] **Step 1: Implement** `createSettleDeps`: `getProviderStatus` = `GET {workerUrl}/payments/:id` (via `withPaymentProviderQuery`) lendo `payment.status`, `null` em erro/rede; `cancelInProvider` = `DELETE /payments/:id` e lança `Error(data.error || status)` se `!ok` ou `success===false`; `saveSettlement`/`getExistingSettlement`/`markCancelResult` em `financial_manual_settlements/{paymentId}` (`setDoc`, `getDoc`, `updateDoc` com `coraCancelado`, `coraCancelError`); `updateCachedPayment` = `setDoc(doc(db,'financial_payments',id), fields, {merge:true})`. `getSettlementsByStudent` = `query(where('studentId','==',id))`.
- [ ] **Step 2: Add rule** em `firestore.rules`: `match /financial_manual_settlements/{id} { allow read, write: if isStaff(); }`. Nota no commit: produção segue `fase1`, nada a publicar.
- [ ] **Step 3: Verify** — `npx tsc -b` e `npm run lint -- src/utils/manualSettlementStore.ts` sem erros novos.
- [ ] **Step 4: Commit** — `git add src/utils/manualSettlementStore.ts firestore.rules && git commit -m "feat: adaptadores Firestore/Worker da baixa manual"`

---

### Task 4: Sincronização respeita as baixas

**Files:**
- Modify: `src/utils/financialSync.ts` (em `syncStudentFinancialData`, entre o filtro por nome/modalidade e a "DEDUPLICATION LOGIC", ~l.270 do bloco `filteredPayments`)

**Interfaces:**
- Consumes: `getSettlementsByStudent` (Task 3), `applySettlementsOverlay` (Task 1).

- [ ] **Step 1: Modify** — após montar `filteredPayments`, `const settlements = await getSettlementsByStudent(registrationId)` e `filteredPayments = applySettlementsOverlay(filteredPayments, settlements)` (trocar `const` por `let`). Se a leitura das baixas falhar, **abortar a sync** com erro (não regravar o cache sem as baixas). O overlay roda **antes** da deduplicação para a baixa contar como "paga" no grupo.
- [ ] **Step 2: Verify** — `npx tsc -b` e `npm run test:financeiro`.
- [ ] **Step 3: Commit** — `git commit -am "feat: sincronizacao preserva baixas manuais"`

---

### Task 5: Recibo PDF com forma, motivo e nº

**Files:**
- Modify: `src/utils/receiptGenerator.ts` (`ReceiptPayment` ~l.108; campos ~l.168; número ~l.145)

**Interfaces:**
- Consumes: `paymentMethodLabel` (Task 1).

- [ ] **Step 1: Modify** — `ReceiptPayment` ganha `manualSettlement?: { forma: string; motivo: string; reciboNumero: string }`; "Forma de pagamento" usa `paymentMethodLabel(payment)`; quando houver `manualSettlement`, número do recibo = `reciboNumero`, incluir linha `Motivo` (com `splitTextToSize` para textos longos) e "Data do pagamento" = `paymentDate`. Valor do recibo = `payment.value` (já é o recebido após overlay).
- [ ] **Step 2: Verify** — `npx tsc -b`; abrir o recibo de uma cobrança baixada no Task 7 e conferir os campos visualmente.
- [ ] **Step 3: Commit** — `git commit -am "feat: recibo mostra forma, motivo e numero da baixa manual"`

---

### Task 6: UI — modal "Dar baixa", ligação nas duas telas e selo no card

**Files:**
- Create: `src/components/admin/ManualSettlementModal.tsx`
- Modify: `src/pages/AdminFinanceiroComponents/useFinancialOperations.ts` (novo `handleManualSettlement`, exportado no retorno ~l.715)
- Modify: `src/pages/AdminFinanceiroComponents/FinanceDrawer.tsx` (prop nova `paymentProvider`, `cashPayment` abre o modal novo quando `cora`; ~l.96, l.258, l.725)
- Modify: `src/pages/AdminFinanceiro.tsx` (~l.485, passa `paymentProvider={paymentConfig.provider}` e `handleManualSettlement`)
- Modify: `src/components/FinancialHistorySection.tsx` (~l.281: usa o mesmo modal quando `paymentConfig.provider==='cora'`)
- Modify: `src/components/PaymentCard.tsx` (rótulo ~l.80 e botão ~l.396)

**Interfaces:**
- Consumes: `settlePayment`, `SettleResult` (Task 2), `createSettleDeps` (Task 3), `MANUAL_METHOD_LABELS`, `parseMoney`, `validateSettlementInput` (Task 1), `generatePaymentReceiptPDF` (Task 5), `useAdminPermissions().user` (nome/email do operador).
- Produces:
  - `ManualSettlementModal` props: `{ isOpen: boolean; payment: any | null; onClose(): void; onConfirm(input: ManualSettlementInput): Promise<SettleResult | null>; onReceipt(settlement: ManualSettlement): Promise<void> }`
  - `handleManualSettlement(paymentObj: any, input: ManualSettlementInput, reg: StudentData | null): Promise<SettleResult | null>` (em `useFinancialOperations`; mostra `showAlert`, faz `syncSingleRegistration` + `fetchHistory(reg, true)`; devolve `null` em erro)

- [ ] **Step 1: Modal** — campos: forma (select com `MANUAL_METHOD_LABELS`), motivo (textarea obrigatório), data (padrão hoje, `max`=hoje), valor (padrão `payment.value`, aceita vírgula via `parseMoney`); aviso fixo "O boleto/Pix no Cora será **cancelado**"; erro de validação inline (`validateSettlementInput`); botão desabilitado durante envio; após sucesso exibe "Baixa registrada" + botão **Baixar recibo** + (se `coraCancelError`) aviso amarelo "Baixa registrada, mas não foi possível cancelar no Cora: <erro>. Cancele manualmente."
- [ ] **Step 2: `handleManualSettlement`** — monta args (`today` local `YYYY-MM-DD`, `operator` do usuário logado, `studentId = reg.id`), chama `settlePayment(createSettleDeps(workerUrl, paymentConfig), args)`; erros de regra (fatura já paga/já baixada) viram `showAlert(msg,'error')` e retornam `null`.
- [ ] **Step 3: Fiação** — no `FinanceDrawer` e no `FinancialHistorySection`, quando `provider==='cora'` o botão carteira abre `ManualSettlementModal` (título "Dar baixa") e não o fluxo antigo; para `asaas` mantém `CashPaymentModal`. Trocar o `title` do botão do card para "Dar baixa".
- [ ] **Step 4: PaymentCard** — se `p.manualSettlement`: rótulo `PAGO · <paymentMethodLabel>` e linha pequena com o motivo e "Baixa por <criadoPorNome>".
- [ ] **Step 5: Verify** — `npx tsc -b && npm run lint` (sem erros novos) e `npm run test:financeiro`.
- [ ] **Step 6: Commit** — `git add -A src && git commit -m "feat: tela Dar baixa com recibo e selo de baixa manual"`

---

### Task 7: Verificação ponta a ponta e entrega

**Files:**
- Modify: `docs/superpowers/specs/2026-12-08-baixa-manual-design.md` (status → implementado, com resultado dos testes)

- [ ] **Step 1: Roteiro no modo local/stage** (emulador `npm run eventos:local` ou Cora stage, `paymentConfig.environment==='stage'`): criar cobrança → "Dar baixa" (Pix direto, motivo) → conferir: selo PAGO, registro em `financial_manual_settlements`, cobrança cancelada no provedor, recibo baixado com forma/motivo/nº → forçar sincronização do aluno → continua PAGO com o mesmo valor → tentar nova baixa na mesma cobrança → recusada → simular falha de cancelamento (worker offline) → baixa fica com aviso.
- [ ] **Step 2: Rodar** `npm run test:financeiro && npx tsc -b && npm run lint`; Expected: tudo verde.
- [ ] **Step 3: Pedir confirmação ao usuário** para publicar. Só então: `cd whatsapp-proxy && npx wrangler deploy` (não houve mudança no worker; pular se não houver) e build/deploy do site (`npm run build` + `firebase deploy --only hosting`). Nenhum deploy de regras.
- [ ] **Step 4: Commit** do doc e `git push`.
