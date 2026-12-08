import assert from 'node:assert/strict';
import * as S from '../../src/utils/financialSyncSafety';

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

console.log('sync-seguro: todos os testes passaram');
