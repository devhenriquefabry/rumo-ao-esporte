import assert from 'node:assert/strict';
import {
    parseMoney,
    validateSettlementInput,
    validateDirectPaymentInput,
    receiptNumber,
    buildSettlement,
    buildDirectSettlement,
    buildMonthlyDescription,
    buildDirectExternalReference,
    directSettlementToPayment,
    isDirectHistoricalPayment,
    applySettlementsOverlay,
    paymentMethodLabel,
    type DirectPaymentInput,
    type ManualSettlementInput,
} from '../../src/utils/manualSettlement';
import {
    deleteDirectPayment,
    registerDirectPayment,
    settlePayment,
    StatusUnconfirmedError,
    updateDirectPayment,
    type DirectPaymentDeps,
    type DirectPaymentManageDeps,
    type SettleDeps,
} from '../../src/utils/manualSettlementService';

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

// ---- registro direto já pago (sem cobrança no banco)
assert.equal(
    buildMonthlyDescription('2026-10-10', 'Guilherme Augusto Guedes', 'futebol'),
    'Mensalidade OUT - GUILHERME AUGUSTO GUEDES (FUTEBOL)'
);
assert.equal(
    buildMonthlyDescription('2026-11-10', 'Guilherme Augusto Guedes'),
    'Mensalidade NOV - GUILHERME AUGUSTO GUEDES'
);

const refMensal = buildDirectExternalReference('MENSALIDADE', 'stu1', '2026-10-10', 1700000000000);
assert.ok(refMensal.startsWith('ARENA2026_HIST_'));
assert.ok(refMensal.endsWith('_OUT2026'));
assert.ok(!refMensal.startsWith('MANUAL_'));

const refAvulso = buildDirectExternalReference('AVULSO', 'stu1', '2026-10-10', 1700000000000);
assert.ok(refAvulso.startsWith('MANUAL_HIST_'));

const directInput: DirectPaymentInput = {
    tipo: 'MENSALIDADE',
    descricao: 'Mensalidade OUT - GUILHERME AUGUSTO GUEDES (FUTEBOL)',
    dueDate: '2026-10-10',
    forma: 'PIX_DIRETO',
    motivo: 'Pix enviado direto na conta da Associação',
    dataRecebimento: '2026-10-10',
    valor: 50,
};
assert.equal(validateDirectPaymentInput(directInput, TODAY), null);
assert.equal(typeof validateDirectPaymentInput({ ...directInput, descricao: '   ' }, TODAY), 'string');
assert.equal(typeof validateDirectPaymentInput({ ...directInput, dueDate: '' }, TODAY), 'string');
assert.equal(typeof validateDirectPaymentInput({ ...directInput, dataRecebimento: '2026-12-09' }, TODAY), 'string');
assert.equal(typeof validateDirectPaymentInput({ ...directInput, valor: 0 }, TODAY), 'string');
assert.equal(typeof validateDirectPaymentInput({ ...directInput, motivo: '' }, TODAY), 'string');

const directSettlement = buildDirectSettlement(
    directInput,
    { studentId: 'stu1', studentName: 'Guilherme Augusto Guedes', modality: 'futebol' },
    op,
    '2026-12-08T15:00:00.000Z',
    'abc123'
);
assert.equal(directSettlement.origem, 'REGISTRO_DIRETO');
assert.ok(directSettlement.paymentId.startsWith('hist_'));
assert.ok(directSettlement.reciboNumero.startsWith('RP-20261010-'));
assert.equal(directSettlement.snapshot.billingType, null);
assert.equal(directSettlement.snapshot.invoiceUrl, null);
assert.equal(isDirectHistoricalPayment(directSettlement), true);
assert.equal(isDirectHistoricalPayment(s), false);

const directPaymentDoc = directSettlementToPayment(directSettlement);
assert.equal(directPaymentDoc.status, 'RECEIVED_IN_CASH');
assert.equal(directPaymentDoc.value, 50);
assert.equal(directPaymentDoc.paymentDate, '2026-10-10');
assert.equal(directPaymentDoc.dueDate, '2026-10-10');
assert.equal(directPaymentDoc.manualSettlement.origem, 'REGISTRO_DIRETO');
assert.equal(isDirectHistoricalPayment(directPaymentDoc), true);

// Sobrevive à sync quando o banco não tem essa cobrança (nunca existiu no Cora)
const overlaidDirect = applySettlementsOverlay([outra], [directSettlement], { reinjectStudentId: 'stu1' });
assert.equal(overlaidDirect.length, 2);
const reinjected = overlaidDirect.find(p => p.id === directSettlement.paymentId)!;
assert.equal(reinjected.status, 'RECEIVED_IN_CASH');
assert.equal(reinjected.manualSettlement.origem, 'REGISTRO_DIRETO');
assert.equal(reinjected.description, directInput.descricao);
assert.equal(paymentMethodLabel(reinjected), 'Pix direto na conta da associação');

// registerDirectPayment: grava settlement e cache na ordem, sem tocar no banco
{
    const calls: string[] = [];
    const saved: Record<string, any> = {};
    const deps: DirectPaymentDeps = {
        saveSettlement: async (st) => { calls.push('saveSettlement'); saved.settlement = st; },
        saveCachedPayment: async (_id, pay) => { calls.push('saveCachedPayment'); saved.payment = pay; },
    };
    const res = await registerDirectPayment(deps, {
        input: directInput,
        target: { studentId: 'stu1', studentName: 'Guilherme Augusto Guedes', modality: 'futebol' },
        operator: op,
        today: TODAY,
        nowIso: '2026-12-08T15:00:00.000Z',
        nonce: 'xyz789',
    });
    assert.deepEqual(calls, ['saveSettlement', 'saveCachedPayment']);
    assert.equal(res.settlement.paymentId, saved.payment.id);
    assert.equal(res.payment.status, 'RECEIVED_IN_CASH');
}

// updateDirectPayment & deleteDirectPayment: só permitem registros diretos (recusam baixa vinculada ao banco)
{
    const calls: string[] = [];
    const manageDeps = (existing: any): DirectPaymentManageDeps => ({
        getExistingSettlement: async () => existing,
        updateSettlement: async () => { calls.push('updateSettlement'); },
        updateCachedPayment: async () => { calls.push('updateCachedPayment'); },
        removeSettlement: async () => { calls.push('removeSettlement'); },
        removeCachedPayment: async () => { calls.push('removeCachedPayment'); },
    });

    await updateDirectPayment(manageDeps(directSettlement), directSettlement.paymentId, {
        description: 'Mensalidade NOV - GUILHERME AUGUSTO GUEDES (FUTEBOL)',
        value: 55,
        dueDate: '2026-11-10',
    });
    assert.deepEqual(calls, ['updateSettlement', 'updateCachedPayment']);

    await assert.rejects(
        () => updateDirectPayment(manageDeps(s), s.paymentId, { description: 'X', value: 50, dueDate: '2026-10-10' }),
        /editados localmente/
    );

    calls.length = 0;
    await deleteDirectPayment(manageDeps(directSettlement), directSettlement.paymentId);
    assert.deepEqual(calls, ['removeSettlement', 'removeCachedPayment']);

    await assert.rejects(
        () => deleteDirectPayment(manageDeps(s), s.paymentId),
        /vinculada a uma cobrança do banco/
    );
}

console.log('baixa-manual: OK');
