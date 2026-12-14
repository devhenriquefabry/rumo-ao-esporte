import { doc, runTransaction, type Firestore } from 'firebase/firestore';
import type { ManualSettlement } from './manualSettlement';

export const SETTLEMENTS_COLLECTION = 'financial_manual_settlements';

/** Grava a baixa só se ainda não existir (transação): duas baixas simultâneas na mesma cobrança → uma é recusada. */
export async function saveSettlementOnce(db: Firestore, s: ManualSettlement): Promise<void> {
    const ref = doc(db, SETTLEMENTS_COLLECTION, s.paymentId);
    await runTransaction(db, async tx => {
        if ((await tx.get(ref)).exists()) throw new Error('Esta cobrança já possui baixa manual.');
        tx.set(ref, s);
    });
}
