// Precisa do emulador do Firestore (porta 8089). Rodar com: npm run test:financeiro:emulador
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase/app';
import { getFirestore, connectFirestoreEmulator, getDoc, doc } from 'firebase/firestore';
import { saveSettlementOnce } from '../../src/utils/manualSettlementTx';
import { buildSettlement } from '../../src/utils/manualSettlement';

const app = initializeApp({ projectId: 'rumo-ao-esporte' }, 'tx-test');
const db = getFirestore(app);
connectFirestoreEmulator(db, '127.0.0.1', 8089);

const pay = { id: 'inv_race1', value: 150, dueDate: '2026-12-10', description: 'X' };
const op = { nome: 'A', email: 'a@x' };
const mk = (motivo: string) =>
    buildSettlement(pay, { forma: 'DINHEIRO', motivo, dataRecebimento: '2026-12-09', valor: 150 }, op, 'stu1', '2026-12-09T10:00:00Z');

// duas baixas simultâneas na mesma cobrança: só uma pode gravar
const results = await Promise.allSettled([saveSettlementOnce(db, mk('primeira')), saveSettlementOnce(db, mk('segunda'))]);
assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
const rejected = results.find(r => r.status === 'rejected') as PromiseRejectedResult;
assert.match(String(rejected.reason?.message), /já possui baixa/);
const saved = (await getDoc(doc(db, 'financial_manual_settlements', 'inv_race1'))).data()!;
assert.ok(['primeira', 'segunda'].includes(saved.motivo));

// uma terceira tentativa depois também é recusada
await assert.rejects(() => saveSettlementOnce(db, mk('terceira')), /já possui baixa/);

console.log('baixa-manual-emulador: OK');
process.exit(0);
