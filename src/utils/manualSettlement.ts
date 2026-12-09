// Núcleo puro da baixa manual de cobranças (sem Firebase: roda em Node nos testes).

export type ManualPaymentMethod = 'DINHEIRO' | 'PIX_DIRETO' | 'TRANSFERENCIA' | 'OUTRO';

export const MANUAL_METHOD_LABELS: Record<ManualPaymentMethod, string> = {
    DINHEIRO: 'Dinheiro',
    PIX_DIRETO: 'Pix direto na conta da associação',
    TRANSFERENCIA: 'Transferência',
    OUTRO: 'Outro',
};

export type ManualSettlementOrigin = 'BAIXA_COBRANCA' | 'REGISTRO_DIRETO';
export type DirectPaymentKind = 'MENSALIDADE' | 'AVULSO';

export const MONTH_SHORT_LABELS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'] as const;

export interface ManualSettlementInput {
    forma: ManualPaymentMethod;
    motivo: string;
    dataRecebimento: string; // YYYY-MM-DD
    valor: number;
}

export interface DirectPaymentInput extends ManualSettlementInput {
    tipo: DirectPaymentKind;
    descricao: string;
    dueDate: string; // YYYY-MM-DD (vencimento de referência)
}

export interface ManualSettlement {
    paymentId: string;
    studentId: string;
    /** 'BAIXA_COBRANCA' = baixa de fatura existente no banco; 'REGISTRO_DIRETO' = lançado já pago sem gerar cobrança no banco. */
    origem?: ManualSettlementOrigin;
    snapshot: {
        value: number;
        dueDate: string;
        description: string;
        customer: string | null;
        billingType: string | null;
        externalReference: string | null;
        invoiceUrl: string | null;
    };
    valorRecebido: number;
    formaPagamento: ManualPaymentMethod;
    motivo: string;
    dataRecebimento: string;
    criadoEm: string;
    criadoPor: { nome: string; email: string };
    reciboNumero: string;
    coraCancelado: boolean;
    coraCancelError: string | null;
}

/** Data local de hoje em YYYY-MM-DD. */
export function todayLocal(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Converte texto digitado em número. Aceita "1.234,56", "150,5" e "150.50". NaN se inválido. */
export function parseMoney(text: string): number {
    const raw = String(text ?? '').trim().replace(/\s/g, '').replace(/^R\$/i, '');
    if (!raw) return NaN;
    let normalized: string;
    if (raw.includes(',')) {
        normalized = raw.replace(/\./g, '').replace(',', '.');
    } else {
        normalized = raw;
    }
    if (!/^\d+(\.\d+)?$/.test(normalized)) return NaN;
    return Number(normalized);
}

/** Mensagem de erro (pt-BR) ou null quando a entrada é válida. `today` em YYYY-MM-DD. */
export function validateSettlementInput(input: ManualSettlementInput, today: string): string | null {
    if (!input.forma || !(input.forma in MANUAL_METHOD_LABELS)) return 'Selecione a forma de pagamento.';
    if (!String(input.motivo ?? '').trim()) return 'Informe o motivo da baixa.';
    if (typeof input.valor !== 'number' || !Number.isFinite(input.valor) || input.valor <= 0) {
        return 'Informe um valor recebido maior que zero.';
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(input.dataRecebimento ?? ''))) return 'Informe a data do recebimento.';
    if (input.dataRecebimento > today) return 'A data do recebimento não pode ser futura.';
    return null;
}

/** Valida os dados de um registro direto já pago (sem cobrança no banco). */
export function validateDirectPaymentInput(input: DirectPaymentInput, today: string): string | null {
    if (input.tipo !== 'MENSALIDADE' && input.tipo !== 'AVULSO') return 'Selecione o tipo de lançamento.';
    if (!String(input.descricao ?? '').trim()) return 'Informe a descrição do lançamento.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(input.dueDate ?? ''))) return 'Informe a data de vencimento de referência.';
    return validateSettlementInput(input, today);
}

/** BM-YYYYMMDD-<últimos 6 caracteres do id da cobrança, maiúsculos> (ou RP- para registro direto). */
export function receiptNumber(paymentId: string, dataRecebimento: string, prefix: 'BM' | 'RP' = 'BM'): string {
    return `${prefix}-${dataRecebimento.replace(/-/g, '')}-${paymentId.slice(-6).toUpperCase()}`;
}

/** Retorna true quando o pagamento foi lançado direto no histórico, sem nunca gerar boleto/Pix no banco. */
export function isDirectHistoricalPayment(payment: any): boolean {
    if (!payment) return false;
    return (
        payment.manualSettlement?.origem === 'REGISTRO_DIRETO' ||
        payment.origem === 'REGISTRO_DIRETO' ||
        String(payment.id || payment.paymentId || '').startsWith('hist_')
    );
}

/** Descrição padrão de mensalidade no mesmo formato usado pelo sistema e pelos filtros do portal do aluno. */
export function buildMonthlyDescription(dueDate: string, studentName: string, modality?: string): string {
    const monthIndex = Number(String(dueDate || '').slice(5, 7)) - 1;
    const monthLabel = MONTH_SHORT_LABELS[monthIndex] || 'MES';
    const cleanName = String(studentName || '').trim().toUpperCase();
    const cleanMod = String(modality || '').trim().toUpperCase();
    const base = cleanName ? `Mensalidade ${monthLabel} - ${cleanName}` : `Mensalidade ${monthLabel}`;
    return cleanMod ? `${base} (${cleanMod})` : base;
}

/**
 * Referência externa do registro direto:
 * - MENSALIDADE: começa com ARENA2026 (portal do aluno) e termina com _MESANO (trava de duplicidade da geração mensal),
 *   SEM começar com MANUAL_ para entrar nas estatísticas como mensalidade da modalidade.
 * - AVULSO: começa com MANUAL_HIST_ para entrar como receita manual/avulsa.
 */
export function buildDirectExternalReference(
    tipo: DirectPaymentKind,
    studentId: string,
    dueDate: string,
    nowMs: number
): string {
    if (tipo === 'MENSALIDADE') {
        const monthIndex = Number(String(dueDate || '').slice(5, 7)) - 1;
        const monthLabel = MONTH_SHORT_LABELS[monthIndex] || 'MES';
        const year = String(dueDate || '').slice(0, 4) || String(new Date(nowMs).getFullYear());
        return `ARENA2026_HIST_${studentId}_${monthLabel}${year}`;
    }
    return `MANUAL_HIST_${studentId}_${nowMs}`;
}

export function buildDirectPaymentId(studentId: string, nowMs: number, nonce: string): string {
    const cleanStudent = String(studentId || 'reg').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'reg';
    const cleanNonce = String(nonce || '000000').replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).padEnd(6, '0');
    return `hist_${cleanStudent}_${nowMs.toString(36)}_${cleanNonce}`;
}

export function buildSettlement(
    payment: any,
    input: ManualSettlementInput,
    operator: { nome: string; email: string },
    studentId: string,
    nowIso: string
): ManualSettlement {
    return {
        paymentId: payment.id,
        studentId,
        origem: 'BAIXA_COBRANCA',
        snapshot: {
            value: payment.value ?? 0,
            dueDate: payment.dueDate ?? '',
            description: payment.description ?? '',
            customer: payment.customer ?? payment.customerId ?? null,
            billingType: payment.billingType ?? null,
            externalReference: payment.externalReference ?? null,
            invoiceUrl: payment.invoiceUrl ?? null,
        },
        valorRecebido: input.valor,
        formaPagamento: input.forma,
        motivo: input.motivo.trim(),
        dataRecebimento: input.dataRecebimento,
        criadoEm: nowIso,
        criadoPor: { nome: operator.nome, email: operator.email },
        reciboNumero: receiptNumber(payment.id, input.dataRecebimento),
        coraCancelado: false,
        coraCancelError: null,
    };
}

export function buildDirectSettlement(
    input: DirectPaymentInput,
    target: { studentId: string; studentName: string; modality?: string },
    operator: { nome: string; email: string },
    nowIso: string,
    nonce?: string
): ManualSettlement {
    const nowMs = Date.parse(nowIso) || Date.now();
    const effectiveNonce = nonce ?? Math.random().toString(36).slice(2, 8);
    const paymentId = buildDirectPaymentId(target.studentId, nowMs, effectiveNonce);
    const externalReference = buildDirectExternalReference(input.tipo, target.studentId, input.dueDate, nowMs);

    return {
        paymentId,
        studentId: target.studentId,
        origem: 'REGISTRO_DIRETO',
        snapshot: {
            value: input.valor,
            dueDate: input.dueDate,
            description: input.descricao.trim(),
            customer: null,
            billingType: null,
            externalReference,
            invoiceUrl: null,
        },
        valorRecebido: input.valor,
        formaPagamento: input.forma,
        motivo: input.motivo.trim(),
        dataRecebimento: input.dataRecebimento,
        criadoEm: nowIso,
        criadoPor: { nome: operator.nome, email: operator.email },
        reciboNumero: receiptNumber(paymentId, input.dataRecebimento, 'RP'),
        coraCancelado: false,
        coraCancelError: null,
    };
}

/** Campos que tornam uma cobrança "paga" por baixa manual (usados no overlay e no cache). */
export function settlementPaymentFields(s: ManualSettlement): Record<string, unknown> {
    return {
        status: 'RECEIVED_IN_CASH',
        value: s.valorRecebido,
        originalValue: s.snapshot.value,
        totalPaid: s.valorRecebido,
        paymentDate: s.dataRecebimento,
        manualSettlement: {
            forma: s.formaPagamento,
            motivo: s.motivo,
            reciboNumero: s.reciboNumero,
            criadoPorNome: s.criadoPor.nome,
            coraCancelado: s.coraCancelado,
            origem: s.origem ?? 'BAIXA_COBRANCA',
        },
    };
}

/** Converte um registro de baixa/histórico em documento pronto para a coleção financial_payments. */
export function directSettlementToPayment(s: ManualSettlement): Record<string, any> {
    return {
        id: s.paymentId,
        studentId: s.studentId,
        customer: s.snapshot.customer,
        dueDate: s.snapshot.dueDate,
        description: s.snapshot.description,
        billingType: s.snapshot.billingType,
        externalReference: s.snapshot.externalReference,
        invoiceUrl: s.snapshot.invoiceUrl,
        dateCreated: s.criadoEm,
        lastUpdate: s.criadoEm,
        ...settlementPaymentFields(s),
    };
}

/**
 * Sobrepõe as baixas manuais ao que o provedor devolveu. Se o provedor não devolve
 * mais a fatura (cancelada) ou ela nunca existiu no banco (registro direto),
 * reinjeta a cobrança a partir do snapshot da baixa.
 */
export interface OverlayOptions {
    /**
     * Quem pode ter a fatura reinjetada quando o provedor não a devolve:
     * `undefined` = qualquer baixa; um id = só as baixas daquela matrícula; `null` = nenhuma.
     */
    reinjectStudentId?: string | null;
}

const PROVIDER_PAID = ['RECEIVED', 'CONFIRMED', 'PAID', 'DONE'];

export function applySettlementsOverlay(providerPayments: any[], settlements: ManualSettlement[], opts: OverlayOptions = {}): any[] {
    if (!settlements.length) return providerPayments;
    const byId = new Map(settlements.map(s => [s.paymentId, s]));
    const seen = new Set<string>();
    const result = providerPayments.map(p => {
        const s = byId.get(p.id);
        if (!s) return p;
        seen.add(p.id);
        // O provedor diz que foi pago de verdade: não esconder isso, sinalizar o conflito.
        if (PROVIDER_PAID.includes(String(p.status || '').toUpperCase())) {
            return { ...p, manualSettlementConflict: true };
        }
        return { ...p, ...settlementPaymentFields(s) };
    });
    for (const s of settlements) {
        if (seen.has(s.paymentId)) continue;
        if (opts.reinjectStudentId === null) continue;
        if (opts.reinjectStudentId !== undefined && s.studentId !== opts.reinjectStudentId) continue;
        result.push({
            id: s.paymentId,
            studentId: s.studentId,
            customer: s.snapshot.customer,
            dueDate: s.snapshot.dueDate,
            description: s.snapshot.description,
            billingType: s.snapshot.billingType,
            externalReference: s.snapshot.externalReference,
            invoiceUrl: s.snapshot.invoiceUrl,
            ...settlementPaymentFields(s),
        });
    }
    return result;
}

/** Rótulo da forma de pagamento para recibo e telas. */
export function paymentMethodLabel(payment: any): string {
    const forma = payment?.manualSettlement?.forma as ManualPaymentMethod | undefined;
    if (forma && forma in MANUAL_METHOD_LABELS) return MANUAL_METHOD_LABELS[forma];
    if (payment?.billingType === 'BOLETO') return 'Boleto';
    if (payment?.billingType === 'PIX') return 'Pix';
    if (payment?.status === 'RECEIVED_IN_CASH') return 'Dinheiro';
    return '-';
}
