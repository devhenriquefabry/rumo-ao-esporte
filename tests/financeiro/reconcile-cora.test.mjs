import assert from 'node:assert/strict';
import worker from '../../whatsapp-proxy/src/index.js';

// ---------- Firestore REST em memória ----------
const store = { financial_payments: new Map(), rumo_ao_esporte_2026_registrations: new Map() };
const toFS = v => v === null || v === undefined ? { nullValue: null }
  : typeof v === 'string' ? { stringValue: v }
  : typeof v === 'boolean' ? { booleanValue: v }
  : typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v })
  : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toFS(x)])) } };
const fromFS = f => 'stringValue' in f ? f.stringValue : 'integerValue' in f ? Number(f.integerValue) : 'doubleValue' in f ? f.doubleValue : 'booleanValue' in f ? f.booleanValue : 'nullValue' in f ? null : undefined;
const asDoc = (col, id) => ({ name: `projects/p/databases/(default)/documents/${col}/${id}`, fields: Object.fromEntries(Object.entries(store[col].get(id)).map(([k, v]) => [k, toFS(v)])) });
const calls = { firestore: 0, cora: 0 };

globalThis.fetch = async (url, opts = {}) => {
  calls.firestore++;
  const u = new URL(url);
  const m = u.pathname.match(/documents\/([^/:]+)(?:\/([^/?]+))?/);
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
  if (u.pathname.endsWith(':runQuery')) {
    const q = JSON.parse(opts.body).structuredQuery;
    const sid = q.where.fieldFilter.value.stringValue;
    return json([...store.financial_payments.values()].filter(d => d.studentId === sid)
      .map(d => ({ document: asDoc('financial_payments', d.id) })));
  }
  const [, col, id] = m;
  if ((opts.method || 'GET') === 'GET') return store[col].has(id) ? json(asDoc(col, id)) : json({}, 404);
  if (opts.method === 'PATCH') {
    const fields = JSON.parse(opts.body).fields;
    const cur = store[col].get(id) || { id };
    for (const [k, v] of Object.entries(fields)) cur[k] = fromFS(v);
    store[col].set(id, cur);
    return json({});
  }
  throw new Error('fetch inesperado ' + url);
};

// ---------- Cora simulada ----------
const invoicesPaid = [
  { id: 'inv1', status: 'PAID', total_amount: 9000, payment_terms: { due_date: '2026-12-10' } }, // no cache como PENDING
  { id: 'inv2', status: 'PAID', total_amount: 9000, payment_terms: { due_date: '2026-11-10' } }, // no cache já RECEIVED
  { id: 'inv3', status: 'PAID', total_amount: 5000, payment_terms: { due_date: '2026-12-05' } }, // cache nunca viu
  { id: 'inv4', status: 'PAID', total_amount: 5000, payment_terms: { due_date: '2026-12-05' } }, // órfã (sem aluno)
];
const details = {
  inv3: { ...invoicesPaid[2], code: 'regB_SET2026', services: [{ description: 'Mensalidade SET - MARIA (Futebol)' }] },
  inv4: { ...invoicesPaid[3], code: 'RAE_123', services: [{ description: 'Avulsa' }] },
};
const coraFetcher = {
  fetch: async (url) => {
    calls.cora++;
    const u = new URL(url);
    const json = body => new Response(JSON.stringify(body), { status: 200 });
    if (u.pathname.endsWith('/token')) return json({ access_token: 't', expires_in: 3600 });
    if (u.pathname.startsWith('/v2/invoices/') && u.pathname.length > '/v2/invoices/'.length) return json(details[u.pathname.split('/').pop()]);
    assert.equal(u.searchParams.get('state'), 'PAID');
    return json({ data: u.searchParams.get('page') === '1' ? invoicesPaid : [] });
  }
};

const kvData = new Map();
const env = {
  PAYMENT_PROVIDER: 'cora', CORA_DEFAULT_ENVIRONMENT: 'production', CORA_PRODUCTION_CLIENT_ID: 'cid',
  CORA_PRODUCTION_CERT: coraFetcher, FIREBASE_PROJECT_ID: 'p', FIREBASE_API_KEY: 'k',
  RAE_STORAGE: { get: async (k, t) => kvData.has(k) ? (t === 'json' ? JSON.parse(kvData.get(k)) : kvData.get(k)) : null, put: async (k, v) => { kvData.set(k, v); } },
};

// ---------- Cenário ----------
const today = new Date(); const mk = (d) => d.toISOString().slice(0, 10);
store.rumo_ao_esporte_2026_registrations.set('regA', { id: 'regA', status: 'pendente' });
store.rumo_ao_esporte_2026_registrations.set('regB', { id: 'regB', status: 'pendente' });
const due = (iso) => iso;
store.financial_payments.set('inv1', { id: 'inv1', studentId: 'regA', status: 'PENDING', description: 'Mensalidade DEZ - JOAO (Futebol)', value: 90, dueDate: '2026-12-10', externalReference: 'regA_SET2026', invoiceUrl: 'http://x' });
store.financial_payments.set('inv2', { id: 'inv2', studentId: 'regA', status: 'RECEIVED', description: 'Mensalidade NOV - JOAO (Futebol)', value: 90, dueDate: '2026-11-10' });

const cron = { cron: '*/3 * * * *' };

// 1ª execução
await worker.scheduled(cron, env, {});
const inv1 = store.financial_payments.get('inv1');
assert.equal(inv1.status, 'RECEIVED', 'inv1 deve ser baixada');
assert.equal(inv1.description, 'Mensalidade DEZ - JOAO (Futebol)', 'descrição NÃO pode ser sobrescrita pela listagem da Cora');
assert.equal(inv1.externalReference, 'regA_SET2026');
assert.match(inv1.paymentDate, /^\d{4}-\d{2}-\d{2}$/);

const inv3 = store.financial_payments.get('inv3');
assert.ok(inv3, 'inv3 (desconhecida) deve entrar no cache');
assert.equal(inv3.studentId, 'regB', 'sufixo SET2026 deve resolver o cadastro');
assert.equal(inv3.status, 'RECEIVED');
assert.equal(inv3.description, 'Mensalidade SET - MARIA (Futebol)');

assert.equal(store.financial_payments.has('inv4'), false, 'órfã não grava nada');

// Resumo dos alunos afetados foi recalculado
assert.equal(store.rumo_ao_esporte_2026_registrations.get('regA').status, 'pago', 'regA: tudo pago -> pago');
assert.ok(store.rumo_ao_esporte_2026_registrations.get('regB').lastWebhookSync);

// KV guarda os 4 ids tratados
assert.deepEqual(JSON.parse(kvData.get('cora:reconcile:paid-ids')).sort(), ['inv1', 'inv2', 'inv3', 'inv4']);

// 2ª execução: nada novo => zero escrita no Firestore
const before = calls.firestore;
await worker.scheduled(cron, env, {});
assert.equal(calls.firestore, before, 'sem baixa nova não pode haver nenhuma chamada ao Firestore');

// Orçamento: backlog grande é fatiado, nunca passa de 50 subrequisições
kvData.clear();
for (let i = 0; i < 60; i++) {
  const id = 'bulk' + i;
  invoicesPaid.push({ id, status: 'PAID', total_amount: 9000, payment_terms: { due_date: '2026-12-10' } });
  store.financial_payments.set(id, { id, studentId: 'regA', status: 'PENDING', description: 'x', value: 90, dueDate: '2026-12-10' });
}
calls.firestore = 0; calls.cora = 0;
await worker.scheduled(cron, env, {});
assert.ok(calls.firestore + calls.cora <= 50, `estourou orçamento: ${calls.firestore + calls.cora}`);
const done = JSON.parse(kvData.get('cora:reconcile:paid-ids')).filter(i => i.startsWith('bulk')).length;
assert.ok(done > 0 && done < 60, `deveria processar parte do backlog, processou ${done}`);
// roda de novo até esvaziar
for (let i = 0; i < 10; i++) await worker.scheduled(cron, env, {});
assert.equal([...store.financial_payments.values()].filter(d => d.id.startsWith('bulk') && d.status === 'RECEIVED').length, 60);

// Provedor Asaas: não faz nada
const r = await worker.fetch(new Request('https://w/cora/reconcile'), { ...env, PAYMENT_PROVIDER: 'asaas' }, {});
assert.equal((await r.json()).skipped, 'provedor-ativo-nao-e-cora');

console.log('reconcile Cora: todos os cenários passaram');
