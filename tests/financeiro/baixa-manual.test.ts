import assert from 'node:assert/strict';
import {
    parseMoney,
    validateSettlementInput,
    receiptNumber,
    buildSettlement,
    applySettlementsOverlay,
    paymentMethodLabel,
    type ManualSettlementInput,
} from '../../src/utils/manualSettlement';
import { settlePayment, StatusUnconfirmedError, type SettleDeps } from '../../src/utils/manualSettlementService';

// ---- parseMoney
assert.equal(parseMoney('1.234,56'), 1234.56);
assert.equal(parseMoney('150,5'), 150.5);
assert.equal(parseMoney('150.50'), 150.5);
assert.ok(Number.isNaN(parseMoney('abc')));
assert.ok(Number.isNaN(parseMoney('')));

// ---- validateSettlementInput
const TODAY = '2026-12-08';
const ok: ManualSettlementInput = { forma: 'PIX_DIRETO', motivo: 'Pix direto no CNPJ', dataRecebimento: TODAY, valor: 150 };
assert.equal(validateSettlementInput(ok, TODAY), null);
assert.equal(typeof validateSettlementInput({ ...ok, motivo: '   ' }, TODAY), 'string');
assert.equal(typeof validateSettlementInput({ ...ok, valor: 0 }, TODAY), 'string');
assert.equal(typeof validateSettlementInput({ ...ok, valor: -5 }, TODAY), 'string');
assert.equal(typeof validateSettlementInput({ ...ok, valor: NaN }, TODAY), 'string');
assert.equal(typeof validateSettlementInput({ ...ok, dataRecebimento: '2026-12-09' }, TODAY), 'string');
assert.equal(typeof validateSettlementInput({ ...ok, dataRecebimento: '' }, TODAY), 'string');

// ---- receiptNumber
assert.equal(receiptNumber('inv_abc123def456', '2026-12-08'), 'BM-20261208-DEF456');

// ---- buildSettlement / overlay
const op = { nome: 'Maria', email: 'maria@x.com' };
const cobranca = {
    id: 'inv_abc123def456', customer: 'cus_1', value: 150, dueDate: '2026-12-10',
    description: 'MENSALIDADE DEZ - JOAO (FUTSAL)', billingType: 'BOLETO',
    externalReference: 'ref1', invoiceUrl: 'http://x', status: 'PENDING',
};
const s = buildSettlement(cobranca, { ...ok, valor: 140 }, op, 'stu1', '2026-12-08T10:00:00.000Z');
assert.equal(s.paymentId, cobranca.id);
assert.equal(s.studentId, 'stu1');
assert.equal(s.valorRecebido, 140);
assert.equal(s.snapshot.value, 150);
assert.equal(s.snapshot.dueDate, '2026-12-10');
assert.equal(s.coraCancelado, false);
assert.equal(s.coraCancelError, null);
assert.equal(s.reciboNumero, 'BM-20261208-DEF456');
assert.deepEqual(s.criadoPor, op);

// (a) fatura do Cora PENDING com baixa
const [a] = applySettlementsOverlay([cobranca], [s]);
assert.equal(a.id, cobranca.id);
assert.equal(a.status, 'RECEIVED_IN_CASH');
assert.equal(a.value, 140);
assert.equal(a.originalValue, 150);
assert.equal(a.totalPaid, 140);
assert.equal(a.paymentDate, TODAY);
assert.equal(a.manualSettlement.reciboNumero, s.reciboNumero);
assert.equal(a.manualSettlement.forma, 'PIX_DIRETO');

// (b) fatura vinda como DELETED (cancelada no Cora) vira paga
const out = applySettlementsOverlay([{ ...cobranca, status: 'DELETED' }], [s]);
assert.equal(out.length, 1);
assert.equal(out[0].status, 'RECEIVED_IN_CASH');

// (c) baixa sem fatura correspondente é reinjetada do snapshot
const c = applySettlementsOverlay([], [s]);
assert.equal(c.length, 1);
assert.equal(c[0].id, cobranca.id);
assert.equal(c[0].studentId, 'stu1');
assert.equal(c[0].dueDate, '2026-12-10');
assert.equal(c[0].description, 'MENSALIDADE DEZ - JOAO (FUTSAL)');
assert.equal(c[0].status, 'RECEIVED_IN_CASH');

// (d) fatura sem baixa fica intocada
const outra = { ...cobranca, id: 'inv_other', status: 'PENDING' };
const d = applySettlementsOverlay([outra], [s]);
const outraRes = d.find(p => p.id === 'inv_other')!;
assert.equal(outraRes.status, 'PENDING');
assert.equal(outraRes.value, 150);

// (e) sem duplicar id
assert.equal(d.filter(p => p.id === cobranca.id).length, 1);
assert.equal(applySettlementsOverlay([cobranca], [s]).length, 1);

// ---- paymentMethodLabel
assert.equal(paymentMethodLabel({ billingType: 'BOLETO' }), 'Boleto');
assert.equal(paymentMethodLabel({ billingType: 'PIX' }), 'Pix');
assert.equal(paymentMethodLabel({ status: 'RECEIVED_IN_CASH' }), 'Dinheiro');
assert.equal(paymentMethodLabel({}), '-');
assert.equal(
    paymentMethodLabel({ billingType: 'BOLETO', status: 'RECEIVED_IN_CASH', manualSettlement: { forma: 'PIX_DIRETO' } }),
    'Pix direto na conta da associação'
);


// ---- settlePayment (ordem e falhas), com dependências falsas
function fakeDeps(over: Partial<SettleDeps> = {}) {
    const calls: string[] = [];
    const deps: SettleDeps = {
        getProviderStatus: async () => { calls.push('getProviderStatus'); return 'PENDING'; },
        getExistingSettlement: async () => { calls.push('getExistingSettlement'); return null; },
        saveSettlement: async () => { calls.push('saveSettlement'); },
        cancelInProvider: async () => { calls.push('cancelInProvider'); },
        markCancelResult: async (_id, okc) => { calls.push(`markCancelResult(${okc})`); },
        updateCachedPayment: async () => { calls.push('updateCachedPayment'); },
        removeSettlement: async () => { calls.push('removeSettlement'); },
        ...over,
    };
    return { deps, calls };
}
const args = { payment: cobranca, input: ok, operator: op, studentId: 'stu1', today: TODAY, nowIso: '2026-12-08T10:00:00.000Z' };

{ // caminho feliz
    const { deps, calls } = fakeDeps();
    const r = await settlePayment(deps, args);
    assert.deepEqual(calls, ['getProviderStatus', 'getExistingSettlement', 'saveSettlement', 'cancelInProvider', 'markCancelResult(true)', 'updateCachedPayment']);
    assert.equal(r.coraCancelError, null);
    assert.equal(r.settlement.coraCancelado, true);
}
for (const st of ['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH']) { // já paga no provedor
    const { deps, calls } = fakeDeps({ getProviderStatus: async () => st });
    await assert.rejects(() => settlePayment(deps, args), /já está paga/);
    assert.ok(!calls.includes('saveSettlement'));
}
{ // já possui baixa
    const { deps, calls } = fakeDeps({ getExistingSettlement: async () => s });
    await assert.rejects(() => settlePayment(deps, args), /já possui baixa/);
    assert.ok(!calls.includes('saveSettlement'));
}
{ // falha no cancelamento não perde a baixa
    const { deps, calls } = fakeDeps({ cancelInProvider: async () => { throw new Error('422 x'); } });
    const r = await settlePayment(deps, args);
    assert.ok(calls.includes('saveSettlement'));
    assert.ok(calls.includes('markCancelResult(false)'));
    assert.ok(calls.includes('updateCachedPayment'));
    assert.equal(r.coraCancelError, '422 x');
    assert.equal(r.settlement.coraCancelado, false);
}
{ // entrada inválida: nenhuma dependência é chamada
    const { deps, calls } = fakeDeps();
    await assert.rejects(() => settlePayment(deps, { ...args, input: { ...ok, motivo: '' } }), /motivo/i);
    assert.deepEqual(calls, []);
}
{ // não consegue confirmar o status no banco: aborta sem gravar baixa
    const { deps, calls } = fakeDeps({ getProviderStatus: async () => null });
    await assert.rejects(() => settlePayment(deps, args), (e: unknown) => e instanceof StatusUnconfirmedError && /não foi possível confirmar/i.test((e as Error).message));
    assert.ok(!calls.includes('saveSettlement'));
}
{ // mesmo sem confirmar o status, o admin pode seguir explicitamente (ex.: cobrança antiga do Asaas)
    const { deps, calls } = fakeDeps({ getProviderStatus: async () => null });
    const r = await settlePayment(deps, { ...args, allowUnconfirmedStatus: true });
    assert.ok(calls.includes('saveSettlement'));
    assert.equal(r.settlement.paymentId, cobranca.id);
}
{ // paga no banco entre a checagem e o cancelamento: remove a baixa e avisa
    let n = 0;
    const { deps, calls } = fakeDeps({
        getProviderStatus: async () => (++n === 1 ? 'PENDING' : 'RECEIVED'),
        cancelInProvider: async () => { throw new Error('fatura paga'); },
    });
    await assert.rejects(() => settlePayment(deps, args), /paga no banco/i);
    assert.ok(calls.includes('saveSettlement'));
    assert.ok(calls.includes('removeSettlement'));
    assert.ok(!calls.includes('updateCachedPayment'));
}
{ // falha no cancelamento mas ainda pendente no banco: mantém a baixa (não remove)
    const { deps, calls } = fakeDeps({ cancelInProvider: async () => { throw new Error('422 x'); } });
    await settlePayment(deps, args);
    assert.ok(!calls.includes('removeSettlement'));
}

// ---- overlay: conflito (provedor diz pago) e escopo de reinjeção
{
    const conflito = applySettlementsOverlay([{ ...cobranca, status: 'RECEIVED', value: 150 }], [s])[0];
    assert.equal(conflito.status, 'RECEIVED');
    assert.equal(conflito.manualSettlementConflict, true);
    assert.equal(conflito.value, 150);
    // baixa de outro aluno (irmão, mesmo CPF): continua paga ao sincronizar a outra matrícula
    const doIrmao = applySettlementsOverlay([{ ...cobranca, status: 'DELETED' }], [s], { reinjectStudentId: 'stuB' });
    assert.equal(doIrmao.length, 1);
    assert.equal(doIrmao[0].status, 'RECEIVED_IN_CASH');
    // ...mas não é reinjetada na lista de outra matrícula quando o provedor não a devolve
    assert.equal(applySettlementsOverlay([], [s], { reinjectStudentId: 'stuB' }).length, 0);
    assert.equal(applySettlementsOverlay([], [s], { reinjectStudentId: 'stu1' }).length, 1);
    assert.equal(applySettlementsOverlay([], [s], { reinjectStudentId: null }).length, 0);
}

console.log('baixa-manual: OK');
