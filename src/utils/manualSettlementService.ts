// Orquestração da baixa manual. Sem imports de Firebase: as dependências são injetadas
// (ver manualSettlementStore.ts) para que a ordem das operações seja testável em Node.
import {
    buildDirectSettlement,
    buildSettlement,
    directSettlementToPayment,
    isDirectHistoricalPayment,
    settlementPaymentFields,
    validateDirectPaymentInput,
    validateSettlementInput,
    type DirectPaymentInput,
    type ManualSettlement,
    type ManualSettlementInput,
} from './manualSettlement';

export interface SettleDeps {
    getProviderStatus(paymentId: string): Promise<string | null>;
    getExistingSettlement(paymentId: string): Promise<ManualSettlement | null>;
    saveSettlement(s: ManualSettlement): Promise<void>;
    cancelInProvider(paymentId: string): Promise<void>;
    markCancelResult(paymentId: string, ok: boolean, error: string | null): Promise<void>;
    updateCachedPayment(paymentId: string, fields: Record<string, unknown>): Promise<void>;
    removeSettlement(paymentId: string): Promise<void>;
}

/** O banco não respondeu o status da cobrança: o admin pode seguir, mas precisa confirmar. */
export class StatusUnconfirmedError extends Error {
    constructor() {
        super('Não foi possível confirmar a situação da cobrança no banco.');
        this.name = 'StatusUnconfirmedError';
    }
}

export interface SettleArgs {
    payment: any;
    input: ManualSettlementInput;
    operator: { nome: string; email: string };
    studentId: string;
    today: string; // YYYY-MM-DD
    nowIso: string;
    /** Segue mesmo sem conseguir consultar o status no banco (confirmado pelo admin). */
    allowUnconfirmedStatus?: boolean;
}

export interface SettleResult {
    settlement: ManualSettlement;
    coraCancelError: string | null;
}

const PAID_STATUSES = ['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH', 'PAID', 'DONE'];

/**
 * Ordem: valida → confere status no provedor → recusa baixa duplicada → GRAVA a baixa →
 * cancela no provedor (falha vira aviso, nunca perde a baixa) → atualiza o cache.
 */
export async function settlePayment(deps: SettleDeps, args: SettleArgs): Promise<SettleResult> {
    const invalid = validateSettlementInput(args.input, args.today);
    if (invalid) throw new Error(invalid);

    const providerStatus = await deps.getProviderStatus(args.payment.id);
    if (!providerStatus && !args.allowUnconfirmedStatus) throw new StatusUnconfirmedError();
    if (providerStatus && PAID_STATUSES.includes(providerStatus.toUpperCase())) {
        throw new Error('Esta cobrança já está paga no banco. Atualize a tela e confira antes de dar baixa.');
    }

    if (await deps.getExistingSettlement(args.payment.id)) {
        throw new Error('Esta cobrança já possui baixa manual.');
    }

    const settlement = buildSettlement(args.payment, args.input, args.operator, args.studentId, args.nowIso);
    await deps.saveSettlement(settlement);

    let coraCancelError: string | null = null;
    try {
        await deps.cancelInProvider(args.payment.id);
    } catch (e: any) {
        coraCancelError = e?.message || 'Falha ao cancelar a cobrança no banco.';
        // O responsável pode ter pago o boleto entre a checagem e o cancelamento.
        const again = await deps.getProviderStatus(args.payment.id);
        if (again && PAID_STATUSES.includes(again.toUpperCase())) {
            await deps.removeSettlement(args.payment.id);
            throw new Error('Esta cobrança foi paga no banco enquanto a baixa era registrada. A baixa foi desfeita: devolva ao responsável o valor recebido por fora.');
        }
    }
    settlement.coraCancelado = coraCancelError === null;
    settlement.coraCancelError = coraCancelError;
    await deps.markCancelResult(args.payment.id, settlement.coraCancelado, coraCancelError);

    await deps.updateCachedPayment(args.payment.id, settlementPaymentFields(settlement));

    return { settlement, coraCancelError };
}

export interface DirectPaymentDeps {
    saveSettlement(s: ManualSettlement): Promise<void>;
    saveCachedPayment(paymentId: string, payment: Record<string, unknown>): Promise<void>;
}

export interface RegisterDirectPaymentArgs {
    input: DirectPaymentInput;
    target: { studentId: string; studentName: string; modality?: string };
    operator: { nome: string; email: string };
    today: string; // YYYY-MM-DD
    nowIso: string;
    nonce?: string;
}

export interface RegisterDirectPaymentResult {
    settlement: ManualSettlement;
    payment: Record<string, any>;
}

/**
 * Registra um pagamento já quitado apenas no histórico do sistema, sem criar boleto/Pix no banco.
 * Ordem: valida → grava na coleção de baixas (fonte da verdade) → grava no cache financial_payments.
 */
export async function registerDirectPayment(
    deps: DirectPaymentDeps,
    args: RegisterDirectPaymentArgs
): Promise<RegisterDirectPaymentResult> {
    const invalid = validateDirectPaymentInput(args.input, args.today);
    if (invalid) throw new Error(invalid);

    const settlement = buildDirectSettlement(args.input, args.target, args.operator, args.nowIso, args.nonce);
    const payment = directSettlementToPayment(settlement);

    await deps.saveSettlement(settlement);
    await deps.saveCachedPayment(settlement.paymentId, payment);

    return { settlement, payment };
}

export interface DirectPaymentManageDeps {
    getExistingSettlement(paymentId: string): Promise<ManualSettlement | null>;
    updateSettlement(paymentId: string, patch: Record<string, unknown>): Promise<void>;
    updateCachedPayment(paymentId: string, patch: Record<string, unknown>): Promise<void>;
    removeSettlement(paymentId: string): Promise<void>;
    removeCachedPayment(paymentId: string): Promise<void>;
}

/** Remove um registro direto do histórico (somente registros sem cobrança no banco). */
export async function deleteDirectPayment(deps: DirectPaymentManageDeps, paymentId: string): Promise<void> {
    const existing = await deps.getExistingSettlement(paymentId);
    if (existing && !isDirectHistoricalPayment(existing)) {
        throw new Error('Esta baixa está vinculada a uma cobrança do banco e não pode ser removida por aqui.');
    }
    if (!existing && !String(paymentId || '').startsWith('hist_')) {
        throw new Error('Registro histórico não encontrado.');
    }
    await deps.removeSettlement(paymentId);
    await deps.removeCachedPayment(paymentId);
}

/** Atualiza descrição, valor e vencimento de um registro direto do histórico (sem tocar no banco). */
export async function updateDirectPayment(
    deps: DirectPaymentManageDeps,
    paymentId: string,
    patch: { description: string; value: number; dueDate: string }
): Promise<void> {
    const existing = await deps.getExistingSettlement(paymentId);
    if (!existing || !isDirectHistoricalPayment(existing)) {
        throw new Error('Somente registros lançados diretamente no histórico podem ser editados localmente.');
    }
    const cleanDescription = String(patch.description ?? '').trim();
    if (!cleanDescription) throw new Error('Informe a descrição do lançamento.');
    if (typeof patch.value !== 'number' || !Number.isFinite(patch.value) || patch.value <= 0) {
        throw new Error('Informe um valor válido maior que zero.');
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(patch.dueDate ?? ''))) {
        throw new Error('Informe uma data de vencimento válida.');
    }

    await deps.updateSettlement(paymentId, {
        'snapshot.description': cleanDescription,
        'snapshot.value': patch.value,
        'snapshot.dueDate': patch.dueDate,
        valorRecebido: patch.value,
    });
    await deps.updateCachedPayment(paymentId, {
        description: cleanDescription,
        value: patch.value,
        originalValue: patch.value,
        totalPaid: patch.value,
        dueDate: patch.dueDate,
    });
}
