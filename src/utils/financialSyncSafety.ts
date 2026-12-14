/**
 * Regras puras de segurança do Deep Sync financeiro.
 *
 * O Deep Sync reconstrói o cache `financial_payments` a partir do provedor
 * (Cora/Asaas). Antes, ele apagava TODO o cache do aluno e regravava só o que
 * passou no filtro. Qualquer falha parcial (página não buscada, detalhe da fatura
 * que estourou o limite do Worker, nome que não casou) virava cobrança sumindo ou
 * voltando a "em aberto" no portal até alguém clicar em "Sincronizar" de novo.
 *
 * Aqui ficam as decisões que evitam isso, isoladas de Firebase/rede para serem
 * testadas (tests/financeiro/sync-seguro.test.ts).
 */

export const PAID_STATUSES = ['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH', 'DONE'] as const;

export interface CachedPaymentLike {
    id: string;
    status?: string;
    importedFromLegacySystem?: boolean;
    importBatch?: string;
    [key: string]: unknown;
}

export const isPaidStatus = (status?: string) =>
    PAID_STATUSES.includes(String(status || '').toUpperCase() as (typeof PAID_STATUSES)[number]);

export const isManualReference = (externalReference?: string | null) =>
    typeof externalReference === 'string' && externalReference.includes('MANUAL_');

/** O histórico migrado não pertence ao provedor e nunca deve ser apagado pelo sync. */
export const isLegacyImport = (payment: Pick<CachedPaymentLike, 'importedFromLegacySystem' | 'importBatch'>) =>
    payment.importedFromLegacySystem === true ||
    String(payment.importBatch || '').startsWith('financeiro-legado-');

export interface CleanupInput {
    /** Documentos hoje no cache deste aluno. */
    cached: CachedPaymentLike[];
    /** IDs que o provedor devolveu e que passaram no filtro deste aluno. */
    keptIds: Set<string>;
    /** Quantas faturas o provedor devolveu antes do filtro por aluno. */
    providerTotal: number;
    /** false se qualquer cliente/página falhou: a lista do provedor está incompleta. */
    fetchComplete: boolean;
}

/**
 * Decide quais documentos do cache podem ser apagados.
 *
 * Só apaga quando temos certeza de que a lista do provedor está completa E o
 * filtro não zerou tudo (provedor com faturas, nenhuma casou = filtro quebrado,
 * não "aluno sem cobranças"). Nos demais casos preserva o cache: dado velho é
 * melhor do que dado faltando.
 */
export function selectCacheIdsToDelete({ cached, keptIds, providerTotal, fetchComplete }: CleanupInput): string[] {
    if (!fetchComplete) return [];
    if (providerTotal > 0 && keptIds.size === 0) return [];

    return cached
        .filter(payment => !isLegacyImport(payment) && !keptIds.has(payment.id))
        .map(payment => payment.id);
}

/**
 * Cobrança manual (uniforme, kit...) não carrega o nome do aluno de forma
 * confiável e todas as do CPF do responsável chegam em cada sincronização.
 * Quem manda é o dono já gravado no cache: o irmão não pode puxá-la para si.
 *
 * @param ownerStudentId studentId já gravado no cache para esta fatura (ou null se nunca foi gravada).
 */
export function canClaimManualPayment(ownerStudentId: string | null | undefined, registrationId: string): boolean {
    return !ownerStudentId || ownerStudentId === registrationId;
}

/**
 * Remove duplicadas (mesmo vencimento + valor) só entre faturas do plano.
 * Só faturas NÃO pagas são removidas; todas as pagas do grupo são mantidas.
 * Cobranças manuais iguais de irmãos (ex.: dois uniformes de R$ 120 no mesmo dia)
 * NÃO são duplicata e não podem ser canceladas no provedor.
 */
export function splitDuplicateGroups<T extends { id: string; dueDate?: string; value?: number; status?: string; externalReference?: string | null }>(
    payments: T[]
): { kept: T[]; redundantIds: string[] } {
    const groups = new Map<string, T[]>();
    const kept: T[] = [];

    for (const payment of payments) {
        if (isManualReference(payment.externalReference)) {
            kept.push(payment);
            continue;
        }
        const key = `${payment.dueDate}_${Math.round((payment.value || 0) * 100)}`;
        const group = groups.get(key);
        if (group) group.push(payment);
        else groups.set(key, [payment]);
    }

    const redundantIds: string[] = [];
    for (const group of groups.values()) {
        if (group.length === 1) {
            kept.push(group[0]);
            continue;
        }
        // Todas as pagas ficam (ex.: mensalidade + taxa no mesmo dia/valor, ou baixa manual):
        // pago nunca some do histórico. Sem nenhuma paga, sobrevive a primeira.
        const paid = group.filter(payment => isPaidStatus(payment.status));
        const survivors = paid.length > 0 ? paid : [group[0]];
        const survivorIds = new Set(survivors.map(payment => payment.id));
        kept.push(...survivors);
        redundantIds.push(
            ...group.filter(payment => !survivorIds.has(payment.id) && !isPaidStatus(payment.status)).map(payment => payment.id)
        );
    }

    return { kept, redundantIds };
}

/**
 * Junta o que acabou de vir do provedor com o que ficou preservado no cache.
 * Usado para calcular o status quando a busca foi incompleta: sem isso, uma
 * página perdida faria o aluno aparecer "em dia" ou "sem cobrança" por engano.
 */
export function mergePaymentsById<T extends { id: string }>(fresh: T[], retained: T[]): T[] {
    const byId = new Map<string, T>();
    for (const payment of retained) byId.set(payment.id, payment);
    for (const payment of fresh) byId.set(payment.id, payment);
    return Array.from(byId.values());
}
