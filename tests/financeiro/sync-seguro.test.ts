import assert from 'node:assert/strict';
import * as S from '../../src/utils/financialSyncSafety';
import { applySettlementsOverlay } from '../../src/utils/manualSettlement';

const doc = (id: string, extra: Record<string, unknown> = {}) => ({ id, ...extra });

// --- Limpeza do cache: só com lista completa e filtro saudável ---
const cached = [doc('a'), doc('b'), doc('legado', { importedFromLegacySystem: true }), doc('lote', { importBatch: 'financeiro-legado-2025' })];

// Busca completa: apaga só o que o provedor deixou de ter; legado fica
assert.deepEqual(
    S.selectCacheIdsToDelete({ cached, keptIds: new Set(['a']), providerTotal: 5, fetchComplete: true }),
    ['b']
);
// Busca INCOMPLETA (página falhou / teto de páginas): não apaga nada
assert.deepEqual(
    S.selectCacheIdsToDelete({ cached, keptIds: new Set(['a']), providerTotal: 5, fetchComplete: false }),
    []
);
// Provedor devolveu faturas mas o filtro por nome zerou tudo (ex.: detalhe da fatura falhou): não apaga
assert.deepEqual(
    S.selectCacheIdsToDelete({ cached, keptIds: new Set(), providerTotal: 7, fetchComplete: true }),
    []
);
// Provedor realmente sem faturas e lista completa: limpa o que não é legado
assert.deepEqual(
    S.selectCacheIdsToDelete({ cached, keptIds: new Set(), providerTotal: 0, fetchComplete: true }),
    ['a', 'b']
);

// --- Cobrança manual: irmão não pode puxar a do outro ---
assert.equal(S.canClaimManualPayment(null, 'reg1'), true);
assert.equal(S.canClaimManualPayment(undefined, 'reg1'), true);
assert.equal(S.canClaimManualPayment('reg1', 'reg1'), true);
assert.equal(S.canClaimManualPayment('reg2', 'reg1'), false);

// --- Duplicadas: só entre faturas do plano; manuais iguais de irmãos NÃO são duplicata ---
const manual = (id: string) => ({ id, dueDate: '2026-12-10', value: 120, status: 'PENDING', externalReference: 'MANUAL_' + id });
const dup = S.splitDuplicateGroups([manual('m1'), manual('m2')]);
assert.deepEqual(dup.redundantIds, []);
assert.equal(dup.kept.length, 2);

const plano = (id: string, status: string) => ({ id, dueDate: '2026-12-10', value: 90, status, externalReference: 'reg_1_1' });
const withPaid = S.splitDuplicateGroups([plano('p1', 'PENDING'), plano('p2', 'RECEIVED'), plano('p3', 'PENDING')]);
assert.deepEqual(withPaid.kept.map(p => p.id), ['p2']);
assert.deepEqual(withPaid.redundantIds.sort(), ['p1', 'p3']);

// Duas PAGAS no mesmo dia e valor (ex.: mensalidade + taxa, ou baixa manual + Pix): as duas ficam.
// Só as não pagas repetidas são removidas; pago nunca some do histórico.
const duasPagas = S.splitDuplicateGroups([plano('d1', 'RECEIVED'), plano('d2', 'RECEIVED_IN_CASH'), plano('d3', 'PENDING')]);
assert.deepEqual(duasPagas.kept.map(p => p.id).sort(), ['d1', 'd2']);
assert.deepEqual(duasPagas.redundantIds, ['d3']);

const noPaid = S.splitDuplicateGroups([plano('q1', 'PENDING'), plano('q2', 'PENDING')]);
assert.deepEqual(noPaid.kept.map(p => p.id), ['q1']);
assert.deepEqual(noPaid.redundantIds, ['q2']);

// Vencimentos diferentes não são duplicata
const distintas = S.splitDuplicateGroups([
    { id: 'x1', dueDate: '2026-11-10', value: 90, status: 'PENDING', externalReference: 'r' },
    { id: 'x2', dueDate: '2026-12-10', value: 90, status: 'PENDING', externalReference: 'r' }
]);
assert.equal(distintas.kept.length, 2);
assert.deepEqual(distintas.redundantIds, []);

// --- Merge: o que veio fresco vence o cache ---
const merged = S.mergePaymentsById([{ id: 'a', status: 'RECEIVED' }], [{ id: 'a', status: 'PENDING' }, { id: 'b', status: 'PENDING' }]);
assert.equal(merged.length, 2);
assert.equal(merged.find(p => p.id === 'a')!.status, 'RECEIVED');

// --- Baixa manual + Deep Sync seguro, juntos ---
// Mensalidade com baixa manual (Pix direto na conta): a Cora devolve a cobrança CANCELADA.
// Taxa paga no Cora com o mesmo vencimento e valor. E uma cópia pendente duplicada.
const baixa = {
    paymentId: 'men', studentId: 'reg_1', origem: 'BAIXA_COBRANCA' as const,
    snapshot: { value: 90, dueDate: '2026-12-10', description: 'MENSALIDADE', customer: null, billingType: 'PIX', externalReference: 'reg_1_1', invoiceUrl: null },
    valorRecebido: 90, formaPagamento: 'PIX_DIRETO' as any, motivo: 'Pix direto na conta', dataRecebimento: '2026-12-09',
    criadoEm: '2026-12-09T10:00:00Z', criadoPor: { nome: 'Admin', email: 'a@a' }, reciboNumero: 'BM-1', coraCancelado: true, coraCancelError: null
};
const doProvedor = [plano('men', 'CANCELLED'), plano('taxa', 'RECEIVED'), plano('dup', 'PENDING')];
const comBaixa = applySettlementsOverlay(doProvedor, [baixa], { reinjectStudentId: 'reg_1' });
const juntos = S.splitDuplicateGroups(comBaixa);
assert.deepEqual(juntos.kept.map(p => p.id).sort(), ['men', 'taxa'], 'baixa manual e taxa paga ficam');
assert.deepEqual(juntos.redundantIds, ['dup'], 'só a pendente duplicada é removida; a fatura baixada nunca é cancelada');
assert.equal(juntos.kept.find(p => p.id === 'men')!.status, 'RECEIVED_IN_CASH');

// Cobrança baixada que a Cora nem devolve mais: volta pelo reinject e não é apagada do cache.
const semNoProvedor = S.splitDuplicateGroups(applySettlementsOverlay([plano('taxa', 'RECEIVED')], [baixa], { reinjectStudentId: 'reg_1' }));
const manter = new Set(semNoProvedor.kept.map(p => p.id));
assert.ok(manter.has('men'));
assert.deepEqual(
    S.selectCacheIdsToDelete({ cached: [doc('men'), doc('taxa')], keptIds: manter, providerTotal: 1, fetchComplete: true }),
    []
);

console.log('sync-seguro: todos os testes passaram');
