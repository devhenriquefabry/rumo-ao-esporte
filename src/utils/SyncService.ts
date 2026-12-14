import { collection, query, where, getDocs, getDoc, doc, setDoc, deleteDoc, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';

const COLLECTION_NAME = 'financial_payments';

export const SyncService = {
    /**
     * Propaga um pagamento do Asaas para o Firestore
     */
    async savePaymentToFirestore(payment: any, studentId: string) {
        if (!payment || !payment.id) return;

        const ref = doc(db, COLLECTION_NAME, payment.id);

        // Normaliza os dados para garantir consistência
        const dataToSave = {
            id: payment.id,
            studentId: studentId, // Link vital para nossa busca local
            customer: payment.customer || payment.customerId || null,
            value: payment.value || 0,
            netValue: payment.netValue || 0,
            dueDate: payment.dueDate || null,
            status: payment.status || 'UNKNOWN',
            description: payment.description || '',
            billingType: payment.billingType || null,
            invoiceUrl: payment.invoiceUrl || null,
            externalReference: payment.externalReference || null,
            // Código PIX copia e cola (EMV) e imagem do QR: sem persistir aqui, a tela
            // do responsável não teria como oferecer o pagamento direto pelo PIX.
            pixQrCode: payment.pixQrCode || null,
            pixQrCodeUrl: payment.pixQrCodeUrl || null,
            discount: payment.discount || null,
            fine: payment.fine || null,
            interest: payment.interest || null,
            originalValue: payment.originalValue || null,
            dateCreated: payment.dateCreated || new Date().toISOString(),
            paymentDate: payment.paymentDate || null,
            lastUpdate: new Date().toISOString()
        };

        await setDoc(ref, dataToSave, { merge: true });
        console.log(`[Sync] Pagamento ${payment.id} salvo no Firestore.`);
    },

    /**
     * Salva multiplos pagamentos (Batch)
     */
    async saveBatchPaymentsToFirestore(payments: any[], studentId: string) {
        if (!payments.length) return;

        const batch = writeBatch(db);

        payments.forEach(payment => {
            if (!payment.id) return;
            const ref = doc(db, COLLECTION_NAME, payment.id);
            const dataToSave = {
                ...payment,
                studentId: studentId,
                lastUpdate: new Date().toISOString()
            };
            batch.set(ref, dataToSave, { merge: true });
        });

        await batch.commit();
        console.log(`[Sync] Batch de ${payments.length} pagamentos salvo.`);
    },

    /**
     * Remove do Firestore
     */
    async deletePaymentFromFirestore(paymentId: string) {
        if (!paymentId) return;
        await deleteDoc(doc(db, COLLECTION_NAME, paymentId));
        console.log(`[Sync] Pagamento ${paymentId} removido do Firestore.`);
    },

    /**
     * Remove vários documentos do cache de uma vez (em lotes, limite de 500 do Firestore).
     */
    async deletePaymentsFromFirestore(paymentIds: string[]) {
        const ids = paymentIds.filter(Boolean);
        for (let i = 0; i < ids.length; i += 400) {
            const batch = writeBatch(db);
            ids.slice(i, i + 400).forEach(id => batch.delete(doc(db, COLLECTION_NAME, id)));
            await batch.commit();
        }
        if (ids.length > 0) console.log(`[Sync] ${ids.length} cobrança(s) removida(s) do cache.`);
    },

    /**
     * Dono (studentId) gravado no cache para uma fatura, ou null se ela nunca foi gravada.
     * Usado para impedir que um irmão "puxe" a cobrança manual do outro.
     */
    async getPaymentOwner(paymentId: string): Promise<string | null> {
        try {
            const snap = await getDoc(doc(db, COLLECTION_NAME, paymentId));
            return snap.exists() ? (snap.data().studentId as string) || null : null;
        } catch (error) {
            console.error("[Sync] Erro ao ler dono da cobrança:", error);
            return null;
        }
    },

    /**
     * Estratégia Cache-First:
     * 1. Busca no Firestore pelo studentId
     * 2. Se tiver dados, retorna eles
     * 3. Se não, retorna null (sinalizando que deve buscar no Asaas)
     */
    async getCachedPayments(studentId: string) {
        try {
            const q = query(
                collection(db, COLLECTION_NAME),
                where("studentId", "==", studentId)
            );
            const snapshot = await getDocs(q);

            if (snapshot.empty) return null;

            // O id do documento é o id da fatura; garante o campo mesmo em docs antigos sem `id`.
            return snapshot.docs.map(d => ({ ...d.data(), id: d.id }));
        } catch (error) {
            console.error("[Sync] Erro ao ler cache:", error);
            return null;
        }
    },

    /**
     * Remove todas as cobranças de um aluno do cache local
     */
    async clearStudentPayments(studentId: string) {
        try {
            const q = query(
                collection(db, COLLECTION_NAME),
                where("studentId", "==", studentId)
            );
            const snapshot = await getDocs(q);

            if (snapshot.empty) return;

            const batch = writeBatch(db);
            let deleteCount = 0;
            snapshot.docs.forEach(d => {
                const payment = d.data();
                const isLegacyImport =
                    payment.importedFromLegacySystem === true ||
                    String(payment.importBatch || '').startsWith('financeiro-legado-');

                // O histórico migrado não pertence ao cache do provedor e precisa
                // sobreviver às sincronizações futuras.
                if (isLegacyImport) return;

                batch.delete(d.ref);
                deleteCount++;
            });

            if (deleteCount === 0) return;

            await batch.commit();
            console.log(`[Sync] Cache limpo para aluno ${studentId}: ${deleteCount} cobrança(s) do provedor removida(s).`);
        } catch (error) {
            console.error("[Sync] Erro ao limpar cache:", error);
        }
    }
};
