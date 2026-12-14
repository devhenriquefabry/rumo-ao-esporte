
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { SyncService } from './SyncService';
import { applySettlementsOverlay } from './manualSettlement';
import { getSettlementsByStudent, getSettlementsForPayments } from './manualSettlementStore';
import {
    DEFAULT_PAYMENT_PROVIDER_CONFIG,
    withPaymentProviderQuery,
    type PaymentProviderConfig
} from './paymentProviderConfig';
import {
    canClaimManualPayment,
    isLegacyImport,
    isManualReference,
    mergePaymentsById,
    selectCacheIdsToDelete,
    splitDuplicateGroups,
    type CachedPaymentLike
} from './financialSyncSafety';

/**
 * Calcula o status financeiro do aluno baseado na lista de pagamentos.
 * Replica a lógica "Deep Sync" localmente.
 */
export const calculateStatusFromPayments = (payments: any[]) => {
    const activePayments = payments.filter(p => !['DELETED', 'REFUNDED', 'REMOVED_BY_RECEIVER'].includes(p.status));
    const now = new Date();
    now.setHours(0, 0, 0, 0);

    // Get the end of the current month
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

    const overdue = activePayments.filter(p => {
        const isUnpaid = !['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH', 'DONE'].includes(p.status);
        const descLower = (p.description || '').toLowerCase();
        const isManual = p.externalReference?.startsWith('MANUAL_') || descLower.includes('uniforme') || descLower.includes('kit');
        const due = new Date(p.dueDate + 'T00:00:00');
        return isUnpaid && due < now && !isManual;
    }).sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()); // Ascending (oldest first)

    const pending = activePayments.filter(p => {
        const isUnpaid = !['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH', 'DONE'].includes(p.status);
        const descLower = (p.description || '').toLowerCase();
        const isManual = p.externalReference?.startsWith('MANUAL_') || descLower.includes('uniforme') || descLower.includes('kit');
        const due = new Date(p.dueDate + 'T00:00:00');
        return isUnpaid && due >= now && !isManual;
    }).sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()); // Ascending (earliest first)

    let newStatus = 'vazio';

    if (activePayments.length > 0) {
        // "Pendente" only if there's an unpaid charge due in the current month
        const hasUnpaidCurrentMonth = pending.some(p => new Date(p.dueDate + 'T00:00:00') <= endOfMonth);

        if (overdue.length > 0) newStatus = 'atrasado';
        else if (hasUnpaidCurrentMonth) newStatus = 'pendente';
        else newStatus = 'pago';
    }

    // Calculate Pending Amount & Description
    let pendingAmount = 0;
    let descriptionStr = 'EM DIA';
    let invoiceUrl = '';
    let dueDate = '';

    if (newStatus === 'atrasado') {
        // Overdue logic: sum all overdue
        pendingAmount = overdue.reduce((sum, p) => sum + (p.value || 0), 0);

        // Description: List months
        const months = overdue.map(p => {
            const d = new Date(p.dueDate + 'T00:00:00');
            const monthName = d.toLocaleDateString('pt-BR', { month: 'short' }).toUpperCase().replace('.', '');
            return monthName;
        });
        const uniqueMonths = [...new Set(months)];
        descriptionStr = `${overdue.length > 1 ? 'MÚLTIPLOS ATRASOS' : 'ATRASADO'}: ${uniqueMonths.join(', ')}`;
        invoiceUrl = overdue[0].invoiceUrl; // Oldest Invoice Link
        dueDate = overdue[0].dueDate;
    } else if (newStatus === 'pendente') {
        // Pending logic: Sum all pending in current month
        const currentMonthPending = pending.filter(p => new Date(p.dueDate + 'T00:00:00') <= endOfMonth);

        pendingAmount = currentMonthPending.reduce((sum, p) => {
            let val = p.value || 0;
            // Check discount logic locally
            if (p.discount && (p.discount.value || 0) > 0) {
                const due = new Date(p.dueDate + 'T23:59:59');
                if (due >= new Date()) { // Still valid
                    if (p.discount.type === 'PERCENTAGE') {
                        val -= (val * p.discount.value / 100);
                    } else { // FIXED
                        val -= p.discount.value;
                    }
                }
            }
            return sum + val;
        }, 0);

        if (currentMonthPending.length > 1) {
            descriptionStr = `${currentMonthPending.length} FATURAS (${new Date(currentMonthPending[0].dueDate).toLocaleDateString('pt-BR', { month: '2-digit' })})`;
        } else {
            const next = currentMonthPending[0];
            descriptionStr = `${next.description || 'Fatura'} (${new Date(next.dueDate).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })})`;
        }
        invoiceUrl = currentMonthPending[0].invoiceUrl;
        dueDate = currentMonthPending[0].dueDate;
    } else if (newStatus === 'vazio') {
        descriptionStr = 'Sem cobrança cadastrada';
    } else if (newStatus === 'pago') {
        descriptionStr = 'Em dia';
        pendingAmount = 0;
    }

    // Calculate TOTAL RECEIVED Amount
    const receivedPayments = activePayments.filter(p =>
        ['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH', 'DONE'].includes(p.status)
    );
    const receivedAmount = receivedPayments.reduce((sum, p) => sum + (p.value || 0), 0);

    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    // Mês anterior
    const lastMonthDate = new Date(currentYear, currentMonth - 1, 1);
    const lastYear = lastMonthDate.getFullYear();
    const lastMonth = lastMonthDate.getMonth();

    const isCurrentMonth = (dateStr: string) => {
        if (!dateStr) return false;
        const d = new Date(dateStr + 'T00:00:00');
        return d.getFullYear() === currentYear && d.getMonth() === currentMonth;
    };
    const isLastMonth = (dateStr: string) => {
        if (!dateStr) return false;
        const d = new Date(dateStr + 'T00:00:00');
        return d.getFullYear() === lastYear && d.getMonth() === lastMonth;
    };

    // RECEIVED THIS MONTH (usando paymentDate se disponível, senão dueDate)
    const receivedThisMonth = receivedPayments
        .filter(p => isCurrentMonth(p.paymentDate || p.clientPaymentDate || p.dueDate))
        .reduce((sum, p) => sum + (p.value || 0), 0);

    // RECEIVED LAST MONTH
    const receivedLastMonth = receivedPayments
        .filter(p => isLastMonth(p.paymentDate || p.clientPaymentDate || p.dueDate))
        .reduce((sum, p) => sum + (p.value || 0), 0);

    // PENDING THIS MONTH (faturas em aberto com vencimento neste mês)
    const unpaidPayments = activePayments.filter(p => {
        const isUnpaid = !['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH', 'DONE'].includes(p.status);
        const descLower = (p.description || '').toLowerCase();
        const isManual = p.externalReference?.startsWith('MANUAL_') || descLower.includes('uniforme') || descLower.includes('kit');
        return isUnpaid && !isManual;
    });
    const pendingThisMonth = unpaidPayments
        .filter(p => isCurrentMonth(p.dueDate))
        .reduce((sum, p) => sum + (p.value || 0), 0);

    // PENDING LAST MONTH (faturas em aberto ou atrasadas com vencimento no mês anterior)
    const pendingLastMonth = unpaidPayments
        .filter(p => isLastMonth(p.dueDate))
        .reduce((sum, p) => sum + (p.value || 0), 0);

    // VALOR DO ÚLTIMO PAGAMENTO RECEBIDO
    const lastPayment = receivedPayments.sort((a, b) => {
        const dateA = new Date(a.paymentDate || a.clientPaymentDate || a.dueDate).getTime();
        const dateB = new Date(b.paymentDate || b.clientPaymentDate || b.dueDate).getTime();
        return dateB - dateA; // Descendente (mais recente primeiro)
    })[0];

    const financialLastPaymentValue = lastPayment ? (lastPayment.value || 0) : 0;

    return {
        status: newStatus,
        financialPendingAmount: pendingAmount,
        financialPendingDescription: descriptionStr,
        financialInvoiceUrl: invoiceUrl,
        financialDueDate: dueDate,
        financialReceivedAmount: receivedAmount,
        financialReceivedThisMonth: receivedThisMonth,
        financialReceivedLastMonth: receivedLastMonth,
        financialPendingThisMonth: pendingThisMonth,
        financialPendingLastMonth: pendingLastMonth,
        financialLastPaymentValue: financialLastPaymentValue
    };
};

/** Faturas por página. Pequeno de propósito: o Worker busca o detalhe de cada fatura Cora
 *  (1 chamada cada) e o plano gratuito da Cloudflare limita 50 subrequisições por chamada. */
const PAYMENTS_PAGE_SIZE = 40;
const PAYMENTS_MAX_PAGES = 10;

/**
 * Busca TODAS as faturas de um cliente, página a página.
 * Antes só vinha a primeira página (limit=100 fixo): responsável com dois filhos
 * passa de 100 faturas no ano e o restante simplesmente não existia para o sync.
 * `complete: false` avisa quem chama que a lista pode estar faltando itens.
 */
const fetchAllProviderPayments = async (
    workerUrl: string,
    customerId: string,
    paymentConfig: PaymentProviderConfig
): Promise<{ payments: any[]; complete: boolean }> => {
    const collected: any[] = [];
    const seen = new Set<string>();

    for (let page = 1; page <= PAYMENTS_MAX_PAGES; page++) {
        const paging = paymentConfig.provider === 'asaas'
            ? `&offset=${(page - 1) * PAYMENTS_PAGE_SIZE}`
            : `&page=${page}`;
        const path = `/payments?customer=${encodeURIComponent(customerId)}&limit=${PAYMENTS_PAGE_SIZE}${paging}`;

        let body: any;
        try {
            const res = await fetch(`${workerUrl}${withPaymentProviderQuery(path, paymentConfig)}`);
            if (!res.ok) return { payments: collected, complete: false };
            body = await res.json();
        } catch (error) {
            console.error(`[FinancialSync] Falha buscando página ${page} de ${customerId}:`, error);
            return { payments: collected, complete: false };
        }

        const items: any[] = Array.isArray(body?.data) ? body.data : [];
        let added = 0;
        for (const item of items) {
            if (item?.id && !seen.has(item.id)) {
                seen.add(item.id);
                collected.push(item);
                added++;
            }
        }

        // Página vazia, ou que não trouxe nada novo (provedor ignorou a paginação): acabou.
        if (items.length === 0 || added === 0) return { payments: collected, complete: true };
        if (paymentConfig.provider === 'asaas' && body?.hasMore === false) return { payments: collected, complete: true };
    }

    // Bateu no teto de páginas: não dá para garantir que a lista está completa.
    return { payments: collected, complete: false };
};

/**
 * Sincroniza um aluno buscando dados reais (Deep Fetch) e atualiza Firestore.
 * Pode ser chamado do Admin ou do Portal do Aluno.
 *
 * Regra de ouro: este sync NUNCA apaga cache por causa de uma busca incompleta.
 * Ele grava primeiro (upsert) e só remove do cache o que o provedor, com a lista
 * completa, deixou de ter. Ver financialSyncSafety.ts.
 */
export const syncStudentFinancialData = async (
    registrationId: string,
    cpf: string,
    studentFullName: string,
    modality: string,
    workerUrl: string,
    paymentConfig: PaymentProviderConfig = DEFAULT_PAYMENT_PROVIDER_CONFIG
) => {
    if (!cpf) return null;

    try {
        const cleanCpf = cpf.replace(/\D/g, '');

        // 1. Get Customer ID
        const custRes = await fetch(`${workerUrl}${withPaymentProviderQuery(`/customers-by-cpf/${cleanCpf}`, paymentConfig)}`);
        if (!custRes.ok) throw new Error(`Busca de cliente falhou: ${custRes.status}`);
        const custData = await custRes.json();

        const allPayments: any[] = [];
        let fetchComplete = true;
        const customers = [];
        if (custData.customers && Array.isArray(custData.customers)) customers.push(...custData.customers);
        else if (custData.customer) customers.push(custData.customer);

        for (const customer of customers) {
            if (!customer?.id) continue;
            const result = await fetchAllProviderPayments(workerUrl, customer.id, paymentConfig);
            allPayments.push(...result.payments);
            if (!result.complete) fetchComplete = false;
        }

        // Cache atual deste aluno, lido ANTES de qualquer escrita.
        const cachedDocs = ((await SyncService.getCachedPayments(registrationId)) || []) as CachedPaymentLike[];
        const cachedIds = new Set(cachedDocs.map(d => d.id));

        // 2. Filter by Student Name & Modality
        const seen = new Set();
        let filteredPayments: any[] = [];
        const manualCandidates: any[] = [];
        const normalizedStudentName = studentFullName.toUpperCase().trim();
        const studentFirstName = normalizedStudentName.split(' ')[0];
        const normalizedModality = (modality || '').toUpperCase().trim();

        for (const p of allPayments) {
            if (!seen.has(p.id)) {
                seen.add(p.id);
                const desc = (p.description || '').toUpperCase();

                const nameMatch = desc.includes(normalizedStudentName) || (studentFirstName.length > 2 && desc.includes(studentFirstName));
                const modalityMatch = !normalizedModality || desc.includes(`(${normalizedModality})`) || desc.includes(normalizedModality);

                if (isManualReference(p.externalReference)) {
                    // Manual (uniforme/kit) chega para TODOS os irmãos do mesmo CPF: decide o dono do cache.
                    manualCandidates.push(p);
                } else if (nameMatch && modalityMatch) {
                    filteredPayments.push(p);
                } else if (!desc && p.externalReference?.includes(registrationId)) {
                    // Se não tiver descrição, tenta casar por externalReference (ID do aluno no nosso sistema)
                    filteredPayments.push(p);
                }
            }
        }

        const manualOwners = await Promise.all(
            manualCandidates.map(async p => ({
                payment: p,
                owner: cachedIds.has(p.id) ? registrationId : await SyncService.getPaymentOwner(p.id)
            }))
        );
        for (const { payment, owner } of manualOwners) {
            if (canClaimManualPayment(owner, registrationId)) filteredPayments.push(payment);
        }

        // Baixas manuais (recebido por fora do Cora): sobrepõe ao que o provedor devolveu.
        // Vem ANTES da deduplicação: uma fatura com baixa conta como paga e nunca é cancelada.
        // Se a leitura falhar, a sync aborta: regravar o cache sem as baixas as faria sumir.
        // Inclui baixas gravadas em outra matrícula (irmãos do mesmo CPF) para faturas deste aluno.
        const ownSettlements = await getSettlementsByStudent(registrationId);
        const ownIds = new Set(ownSettlements.map(s => s.paymentId));
        const siblingSettlements = await getSettlementsForPayments(
            filteredPayments.map(p => p.id).filter((pid: string) => !ownIds.has(pid))
        );
        filteredPayments = applySettlementsOverlay(
            filteredPayments,
            [...ownSettlements, ...siblingSettlements],
            { reinjectStudentId: registrationId }
        );

        // --- DEDUPLICATION LOGIC ---
        // Faturas do plano com mesmo vencimento e valor: mantém todas as pagas e remove só as não pagas repetidas.
        const { kept: finalPayments, redundantIds: toDeleteIds } = splitDuplicateGroups(filteredPayments);

        // Executar exclusões reais no provedor e Firestore
        if (toDeleteIds.length > 0) {
            console.log(`[Deduplicate] Removendo ${toDeleteIds.length} faturas duplicadas...`);
            for (const pId of toDeleteIds) {
                // 1. Tenta remover do provedor via Worker
                try {
                    await fetch(`${workerUrl}${withPaymentProviderQuery(`/payments/${pId}`, paymentConfig)}`, { method: 'DELETE' });
                } catch (err) {
                    console.error(`[Deduplicate] Erro ao remover fatura duplicada ${pId} no provedor:`, err);
                }

                // 2. Remove do Cache local (Firestore) - SEMPRE, para não mostrar duplicata na UI
                try {
                    await SyncService.deletePaymentFromFirestore(pId);
                } catch (err) {
                    console.error(`[Deduplicate] Erro ao remover fatura duplicada ${pId} no Firestore:`, err);
                }
            }
        }

        // 3. Atualiza o cache: grava primeiro, apaga depois (e só com a lista completa).
        if (finalPayments.length > 0) {
            await SyncService.saveBatchPaymentsToFirestore(finalPayments, registrationId);
        }

        const keptIds = new Set<string>(finalPayments.map(p => p.id));
        const removedIds = new Set<string>(toDeleteIds);
        const idsToDelete = selectCacheIdsToDelete({
            cached: cachedDocs.filter(d => !removedIds.has(d.id)),
            keptIds,
            providerTotal: allPayments.length,
            fetchComplete
        });
        await SyncService.deletePaymentsFromFirestore(idsToDelete);

        // 4. Calculate Status
        // Lista confiável = completa e sem filtro que zerou tudo. Se não for, o status é
        // calculado também sobre o cache preservado, para não declarar "em dia"/"vazio" por engano.
        const reliable = fetchComplete && !(allPayments.length > 0 && finalPayments.length === 0);
        const statusInput = reliable
            ? finalPayments
            : mergePaymentsById(
                finalPayments,
                cachedDocs.filter(d => !isLegacyImport(d) && !removedIds.has(d.id))
            );
        const statusData = calculateStatusFromPayments(statusInput);

        // 5. Update Registration Doc (sem dados confiáveis nem cache, não sobrescreve o resumo existente)
        if (reliable || statusInput.length > 0) {
            const regRef = doc(db, 'rumo_ao_esporte_2026_registrations', registrationId);
            await updateDoc(regRef, {
                status: statusData.status,
                financialPendingAmount: statusData.financialPendingAmount,
                financialPendingDescription: statusData.financialPendingDescription,
                financialInvoiceUrl: statusData.financialInvoiceUrl,
                financialDueDate: statusData.financialDueDate,
                financialReceivedAmount: statusData.financialReceivedAmount,
                financialReceivedThisMonth: statusData.financialReceivedThisMonth,
                financialReceivedLastMonth: statusData.financialReceivedLastMonth,
                financialPendingThisMonth: statusData.financialPendingThisMonth,
                financialPendingLastMonth: statusData.financialPendingLastMonth,
                financialLastPaymentValue: statusData.financialLastPaymentValue,
                lastDeepSync: new Date().toISOString()
            });
        }

        if (!reliable) {
            console.warn(`[FinancialSync] ${registrationId}: busca incompleta, cache preservado (nada foi apagado).`);
        }

        return {
            ...statusData,
            duplicatesRemoved: toDeleteIds.length,
            totalPayments: finalPayments.length,
            partial: !reliable
        };

    } catch (error) {
        console.error(`[FinancialSync] Erro sincronizando ${registrationId}:`, error);
        throw error;
    }
};

/**
 * Recalcula o status e totais financeiros da matrícula usando apenas o cache local + baixas manuais,
 * sem chamar o banco (ideal após registrar/editar/excluir um pagamento histórico sem boleto/Pix).
 */
export const refreshRegistrationStatusFromCache = async (registrationId: string) => {
    const [cached, settlements] = await Promise.all([
        SyncService.getCachedPayments(registrationId),
        getSettlementsByStudent(registrationId),
    ]);
    const activeCached = (cached || []).filter((p: any) =>
        p?.importedFromLegacySystem !== true && !String(p?.importBatch || '').startsWith('financeiro-legado-')
    );
    const merged = applySettlementsOverlay(activeCached, settlements, { reinjectStudentId: registrationId });
    const statusData = calculateStatusFromPayments(merged);

    const regRef = doc(db, 'rumo_ao_esporte_2026_registrations', registrationId);
    await updateDoc(regRef, {
        ...statusData,
        lastDeepSync: new Date().toISOString(),
    });

    return { statusData, payments: merged };
};
