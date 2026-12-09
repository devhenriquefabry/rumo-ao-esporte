import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { db } from '../firebase';
import { withPaymentProviderQuery, type PaymentProviderConfig } from './paymentProviderConfig';
import type { ManualSettlement } from './manualSettlement';
import type { DirectPaymentDeps, DirectPaymentManageDeps, SettleDeps } from './manualSettlementService';

import { SETTLEMENTS_COLLECTION, saveSettlementOnce } from './manualSettlementTx';

export { SETTLEMENTS_COLLECTION };
const PAYMENTS_COLLECTION = 'financial_payments';

export async function getSettlementsByStudent(studentId: string): Promise<ManualSettlement[]> {
    const snap = await getDocs(query(collection(db, SETTLEMENTS_COLLECTION), where('studentId', '==', studentId)));
    return snap.docs.map(d => d.data() as ManualSettlement);
}

/** Baixas das cobranças informadas, de qualquer matrícula (irmãos compartilham o CPF no provedor). */
export async function getSettlementsForPayments(paymentIds: string[]): Promise<ManualSettlement[]> {
    const ids = Array.from(new Set(paymentIds.filter(Boolean)));
    const snaps = await Promise.all(ids.map(id => getDoc(doc(db, SETTLEMENTS_COLLECTION, id))));
    return snaps.filter(sn => sn.exists()).map(sn => sn.data() as ManualSettlement);
}

export function createDirectPaymentDeps(): DirectPaymentDeps {
    return {
        async saveSettlement(s) {
            await saveSettlementOnce(db, s);
        },
        async saveCachedPayment(paymentId, payment) {
            await setDoc(doc(db, PAYMENTS_COLLECTION, paymentId), { ...payment, lastUpdate: new Date().toISOString() }, { merge: true });
        },
    };
}

export function createDirectPaymentManageDeps(): DirectPaymentManageDeps {
    return {
        async getExistingSettlement(paymentId) {
            const snap = await getDoc(doc(db, SETTLEMENTS_COLLECTION, paymentId));
            return snap.exists() ? (snap.data() as ManualSettlement) : null;
        },
        async updateSettlement(paymentId, patch) {
            await updateDoc(doc(db, SETTLEMENTS_COLLECTION, paymentId), patch);
        },
        async updateCachedPayment(paymentId, patch) {
            await setDoc(doc(db, PAYMENTS_COLLECTION, paymentId), { ...patch, lastUpdate: new Date().toISOString() }, { merge: true });
        },
        async removeSettlement(paymentId) {
            await deleteDoc(doc(db, SETTLEMENTS_COLLECTION, paymentId));
        },
        async removeCachedPayment(paymentId) {
            await deleteDoc(doc(db, PAYMENTS_COLLECTION, paymentId));
        },
    };
}

export function createSettleDeps(workerUrl: string, config: PaymentProviderConfig): SettleDeps {
    const paymentUrl = (id: string) => `${workerUrl}${withPaymentProviderQuery(`/payments/${encodeURIComponent(id)}`, config)}`;

    return {
        async getProviderStatus(paymentId) {
            try {
                const res = await fetch(paymentUrl(paymentId));
                if (!res.ok) return null;
                const data = await res.json();
                const status = data?.payment?.status ?? data?.status;
                return status ? String(status) : null;
            } catch {
                return null;
            }
        },

        async getExistingSettlement(paymentId) {
            const snap = await getDoc(doc(db, SETTLEMENTS_COLLECTION, paymentId));
            return snap.exists() ? (snap.data() as ManualSettlement) : null;
        },

        async saveSettlement(s) {
            await saveSettlementOnce(db, s);
        },

        async cancelInProvider(paymentId) {
            const res = await fetch(paymentUrl(paymentId), { method: 'DELETE' });
            let data: any = null;
            try { data = await res.json(); } catch { /* corpo vazio */ }
            if (!res.ok || data?.success === false) {
                throw new Error(data?.error || `Falha ao cancelar a cobrança (HTTP ${res.status}).`);
            }
        },

        async markCancelResult(paymentId, ok, error) {
            await updateDoc(doc(db, SETTLEMENTS_COLLECTION, paymentId), {
                coraCancelado: ok,
                coraCancelError: error,
            });
        },

        async removeSettlement(paymentId) {
            await deleteDoc(doc(db, SETTLEMENTS_COLLECTION, paymentId));
        },

        async updateCachedPayment(paymentId, fields) {
            await setDoc(doc(db, PAYMENTS_COLLECTION, paymentId), { ...fields, lastUpdate: new Date().toISOString() }, { merge: true });
        },
    };
}
