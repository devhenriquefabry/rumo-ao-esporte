import { useCallback, useState, useEffect } from 'react';
import { ChevronDown, ChevronUp, DollarSign, ShieldCheck, TrendingUp } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PaymentCard } from './PaymentCard';
import { ManualSettlementModal } from './admin/ManualSettlementModal';
import { DirectPaidPaymentModal } from './admin/DirectPaidPaymentModal';
import { useAdminPermissions } from '../hooks/useAdminPermissions';
import { deleteDirectPayment, registerDirectPayment, settlePayment, StatusUnconfirmedError } from '../utils/manualSettlementService';
import { createDirectPaymentDeps, createDirectPaymentManageDeps, createSettleDeps, getSettlementsByStudent } from '../utils/manualSettlementStore';
import { applySettlementsOverlay, isDirectHistoricalPayment, todayLocal, type DirectPaymentInput, type ManualSettlementInput } from '../utils/manualSettlement';
import { refreshRegistrationStatusFromCache, syncStudentFinancialData } from '../utils/financialSync';
import {
    DEFAULT_PAYMENT_PROVIDER_CONFIG,
    getPaymentProviderConfig,
    withPaymentProviderPayload,
    withPaymentProviderQuery,
    type PaymentProviderConfig
} from '../utils/paymentProviderConfig';

interface FinancialHistorySectionProps {
    id: string;
    cpf: string;
    workerUrl: string;
    plans: any[];
    currentPlanId: string;
    contractStatus?: string;
    responsibleName?: string;
    responsiblePhone?: string;
    onAddModality?: () => void;
    allRegistrations?: any[];
    canEdit?: boolean;
    filterModality?: string;
}

export default function FinancialHistorySection({ id, cpf, workerUrl, plans, currentPlanId, contractStatus, responsibleName, responsiblePhone, onAddModality, allRegistrations = [], canEdit = true, filterModality }: FinancialHistorySectionProps) {
    const navigate = useNavigate();
    const [history, setHistory] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [showFuture, setShowFuture] = useState(false);
    const [showPaid, setShowPaid] = useState(false);
    const [activeTab, setActiveTab] = useState<'plan' | 'manual'>('plan');
    const [paymentConfig, setPaymentConfig] = useState<PaymentProviderConfig>(DEFAULT_PAYMENT_PROVIDER_CONFIG);
    const [paymentConfigLoaded, setPaymentConfigLoaded] = useState(false);
    const { user: adminUser } = useAdminPermissions();
    const [settlingPayment, setSettlingPayment] = useState<any | null>(null);
    const [showDirectPaidModal, setShowDirectPaidModal] = useState(false);

    useEffect(() => {
        let active = true;
        getPaymentProviderConfig()
            .then(config => {
                if (!active) return;
                setPaymentConfig(config);
            })
            .finally(() => {
                if (active) setPaymentConfigLoaded(true);
            });

        return () => {
            active = false;
        };
    }, []);

    const fetchHistory = useCallback(async (config = paymentConfig) => {
        setLoading(true);
        try {
            let filtered: any[] = [];

            if (cpf && workerUrl) {
                try {
                    const custRes = await fetch(`${workerUrl}${withPaymentProviderQuery(`/customers-by-cpf/${cpf.replace(/\D/g, '')}`, config)}`);
                    const custData = await custRes.json();

                    if (custData.success && custData.customer) {
                        const payRes = await fetch(`${workerUrl}${withPaymentProviderQuery(`/payments?customer=${encodeURIComponent(custData.customer.id)}&limit=100`, config)}`);
                        const payData = await payRes.json();

                        // Filtrar apenas cobranças deste sistema (ARENA2026) E desta modalidade específica
                        const relevantModalities = (allRegistrations.length > 0 ? allRegistrations : [{ modalidade: (plans.find(p => p.id === currentPlanId)?.modalidade || '') }])
                            .map(r => r.modalidade?.toUpperCase())
                            .filter(Boolean);

                        filtered = (payData.data || []).filter((p: any) => {
                            const desc = (p.description || '').toUpperCase();

                            // Se houver filtro específico de modalidade (novo comportamento)
                            if (filterModality) {
                                const mod = filterModality.toUpperCase();
                                return desc.includes(`(${mod})`) || desc.includes(mod);
                            }

                            // Fallback para comportamento antigo (filtrar por todas as modalidades do aluno)
                            if (relevantModalities.length === 0) return true;
                            return relevantModalities.some(mod => desc.includes(`(${mod})`) || desc.includes(mod));
                        });
                    }
                } catch (providerErr) {
                    console.error('Error fetching provider history:', providerErr);
                }
            }

            // Baixas manuais e registros históricos sem banco: sempre sobrepõe/reinjeta mesmo sem cliente na Cora.
            const settlements = await getSettlementsByStudent(id);
            setHistory(applySettlementsOverlay(filtered, settlements, { reinjectStudentId: id }));
        } catch (error) {
            console.error('Error fetching history:', error);
        } finally {
            setLoading(false);
        }
    }, [allRegistrations, cpf, currentPlanId, filterModality, id, paymentConfig, plans, workerUrl]);

    useEffect(() => {
        if (paymentConfigLoaded) fetchHistory(paymentConfig);
    }, [fetchHistory, paymentConfig, paymentConfigLoaded]);

    useEffect(() => {
        const handleRefresh = () => fetchHistory(paymentConfig);
        window.addEventListener('refresh-financial-history', handleRefresh);
        return () => window.removeEventListener('refresh-financial-history', handleRefresh);
    }, [fetchHistory, paymentConfig]);

    const manualCharges = history.filter(p => p.externalReference?.includes('MANUAL_'));
    const planCharges = history.filter(p => !p.externalReference?.includes('MANUAL_'));
    const displayedHistory = activeTab === 'plan' ? planCharges : manualCharges;
    const parseLocalDate = (value?: string) => {
        if (!value) return null;
        const [year, month, day] = value.split('-').map(Number);
        if (!year || !month || !day) return null;
        return new Date(year, month - 1, day, 12, 0, 0, 0);
    };
    const now = new Date();
    const endOfCurrentMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    const isCurrentOrOverdue = (payment: any) => {
        const dueDate = parseLocalDate(payment.dueDate);
        return !!dueDate && dueDate <= endOfCurrentMonth;
    };

    const handleManualSettlement = async (paymentObj: any, input: ManualSettlementInput) => {
        try {
            const settleArgs = {
                payment: paymentObj,
                input,
                operator: { nome: adminUser?.nome || 'Administrador', email: adminUser?.email || '' },
                studentId: id,
                today: todayLocal(),
                nowIso: new Date().toISOString()
            };
            const deps = createSettleDeps(workerUrl, paymentConfig);
            let result: Awaited<ReturnType<typeof settlePayment>>;
            try {
                result = await settlePayment(deps, settleArgs);
            } catch (e) {
                if (!(e instanceof StatusUnconfirmedError)) throw e;
                if (!window.confirm("Não foi possível consultar o banco para confirmar se esta cobrança já foi paga.\n\nSe o responsável já pagou o boleto, haverá pagamento em duplicidade.\n\nDar baixa mesmo assim?")) return null;
                result = await settlePayment(deps, { ...settleArgs, allowUnconfirmedStatus: true });
            }
            // Recalcula o status financeiro da matrícula (lista do financeiro e relatórios).
            const reg = allRegistrations.find((r: any) => r.id === id);
            try {
                await syncStudentFinancialData(
                    id, cpf, reg?.alunos?.[0]?.nome || '', reg?.modalidade || filterModality || '', workerUrl, paymentConfig
                );
            } catch (syncError) {
                console.error('Baixa registrada, mas a sincronização da matrícula falhou:', syncError);
            }
            await fetchHistory(paymentConfig);
            return result;
        } catch (e: any) {
            alert(e.message || 'Erro ao registrar a baixa.');
            return null;
        }
    };

    const currentReg = allRegistrations.find((r: any) => r.id === id);
    const currentPlan = plans.find((p: any) => p.id === currentPlanId)
        || plans.find((p: any) => p.active && (p.modalidade || '').toLowerCase() === (filterModality || currentReg?.modalidade || '').toLowerCase());
    const studentNameForDirect = currentReg?.alunos?.[0]?.nome || responsibleName || '';
    const modalityForDirect = filterModality || currentReg?.modalidade || currentPlan?.modalidade || '';
    const defaultMonthlyValue = ((currentPlan?.valores?.mensalidade?.aposVencimento ?? currentPlan?.valor ?? 0) / 100) || undefined;
    const defaultPaymentDay = currentReg?.paymentDay || currentPlan?.paymentDay || 10;

    const handleRegisterDirectPayment = async (input: DirectPaymentInput) => {
        try {
            const result = await registerDirectPayment(createDirectPaymentDeps(), {
                input,
                target: {
                    studentId: id,
                    studentName: studentNameForDirect,
                    modality: modalityForDirect,
                },
                operator: { nome: adminUser?.nome || 'Administrador', email: adminUser?.email || '' },
                today: todayLocal(),
                nowIso: new Date().toISOString(),
            });
            try {
                await refreshRegistrationStatusFromCache(id);
            } catch (syncError) {
                console.error('Registro salvo, mas o recálculo de status falhou:', syncError);
            }
            setShowPaid(true);
            await fetchHistory(paymentConfig);
            return result;
        } catch (e: any) {
            alert(e.message || 'Erro ao gravar pagamento no histórico.');
            return null;
        }
    };

    const handleDeleteDirectPayment = async (paymentId: string) => {
        if (!window.confirm('Tem certeza que deseja excluir este registro de pagamento do histórico?\n\nNenhuma cobrança no banco será afetada.')) return;
        try {
            await deleteDirectPayment(createDirectPaymentManageDeps(), paymentId);
            await refreshRegistrationStatusFromCache(id);
            await fetchHistory(paymentConfig);
        } catch (e: any) {
            alert(e.message || 'Erro ao excluir registro.');
        }
    };

    return (
        <div style={{
            marginTop: '20px',
            padding: '20px',
            background: '#fff',
            borderRadius: '12px',
            boxShadow: '0 2px 10px rgba(0,0,0,0.05)',
            position: 'relative',
            border: '1px solid #fee2e2'
        }}>
            <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '15px',
                flexWrap: 'wrap',
                gap: '10px'
            }}>
                <h3 style={{ fontSize: '1.1rem', color: '#00a63a', display: 'flex', alignItems: 'center', gap: '8px', margin: 0, minWidth: 'fit-content' }}>
                    <TrendingUp size={20} /> Pagamentos {filterModality && <span style={{ fontSize: '0.8rem', background: '#00a63a', color: '#fff', padding: '2px 8px', borderRadius: '4px', marginLeft: '5px' }}>{filterModality.toUpperCase()}</span>}
                </h3>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', flex: 1, justifyContent: 'flex-end' }}>
                    {canEdit && (
                        <button
                            onClick={() => setShowDirectPaidModal(true)}
                            title="Gravar pagamento já recebido apenas no sistema, sem gerar boleto nem Pix no banco"
                            style={{
                                background: '#16a34a', color: '#fff', border: 'none',
                                padding: '8px 12px', borderRadius: '8px', cursor: 'pointer',
                                display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', fontWeight: 'bold',
                                whiteSpace: 'nowrap', justifyContent: 'center'
                            }}
                        >
                            <ShieldCheck size={14} /> + REGISTRAR PAGO
                        </button>
                    )}
                    <button
                        onClick={() => navigate(`/admin/financeiro?regId=${id}`)}
                        style={{
                            background: '#fff', color: '#00a63a', border: '1px solid #00a63a',
                            padding: '8px 12px', borderRadius: '8px', cursor: 'pointer',
                            display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', fontWeight: 'bold',
                            whiteSpace: 'nowrap', flex: 1, justifyContent: 'center', maxWidth: '200px'
                        }}
                    >
                        <DollarSign size={14} /> GERENCIAR
                    </button>

                    {onAddModality && canEdit && (
                        <button
                            onClick={onAddModality}
                            style={{
                                background: '#00a63a', color: '#fff', border: 'none',
                                padding: '8px 16px', borderRadius: '8px', cursor: 'pointer',
                                display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', fontWeight: 'bold',
                                whiteSpace: 'nowrap', flex: '1.5', justifyContent: 'center', maxWidth: '220px',
                                boxShadow: '0 2px 4px rgba(0, 125, 47, 0.2)'
                            }}
                        >
                            + NOVA MODALIDADE
                        </button>
                    )}
                </div>
            </div>

            {/* Current Plan Display */}
            {contractStatus === 'aprovado' && (
                <div className="native-card" style={{
                    marginBottom: '20px',
                    background: '#eef8ff',
                    border: '1px solid #fee2e2',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                    padding: '15px'
                }}>
                    <div>
                        <div className="section-title" style={{ marginBottom: '8px', fontSize: '0.7rem', color: '#00a63a' }}>MODALIDADES ATIVAS</div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            {(allRegistrations.length > 0 ? allRegistrations : [{ planId: currentPlanId, modalidade: '' }]).map((reg, idx) => {
                                const plan = plans.find(p => p.id === reg.planId);
                                return (
                                    <div key={reg.id || idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#fff', padding: '8px 12px', borderRadius: '6px', border: '1px solid #fee2e2' }}>
                                        <div style={{ fontWeight: 'bold', color: '#333', fontSize: '0.95rem' }}>
                                            <span style={{ color: '#00a63a', marginRight: '8px' }}>{reg.modalidade?.toUpperCase()}</span>
                                            {plan?.nome || 'Plano não encontrado'}
                                        </div>
                                        <div style={{ fontSize: '0.85rem', color: '#666' }}>
                                            R$ {plan?.valor?.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}

            {/* Tabs Interface */}
            <div style={{ display: 'flex', gap: '5px', marginBottom: '20px', borderBottom: '1px solid #eee', paddingBottom: '0' }}>
                <button
                    onClick={() => setActiveTab('plan')}
                    style={{
                        padding: '10px 15px',
                        fontSize: '0.75rem',
                        fontWeight: 'bold',
                        border: 'none',
                        background: 'none',
                        color: activeTab === 'plan' ? '#00a63a' : '#999',
                        borderBottom: activeTab === 'plan' ? '2px solid #00a63a' : '2px solid transparent',
                        cursor: 'pointer',
                        transition: 'all 0.2s',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px'
                    }}
                >
                    FATURAS DO PLANO ({planCharges.length})
                </button>
                <button
                    onClick={() => setActiveTab('manual')}
                    style={{
                        padding: '10px 15px',
                        fontSize: '0.75rem',
                        fontWeight: 'bold',
                        border: 'none',
                        background: 'none',
                        color: activeTab === 'manual' ? '#00a63a' : '#999',
                        borderBottom: activeTab === 'manual' ? '2px solid #00a63a' : '2px solid transparent',
                        cursor: 'pointer',
                        transition: 'all 0.2s',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px'
                    }}
                >
                    LANÇAMENTOS MANUAIS ({manualCharges.length})
                </button>
            </div>

            {loading ? (
                <div style={{ textAlign: 'center', padding: '30px', color: '#999' }}>Carregando...</div>
            ) : displayedHistory.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '30px', color: '#999', border: '1px dashed #ddd', borderRadius: '8px' }}>
                    Nenhum registro encontrado nesta aba.
                </div>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                    {(() => {
                        const pending = displayedHistory
                            .filter((p: any) => !['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH', 'DELETED', 'REFUNDED', 'REMOVED_BY_RECEIVER'].includes(p.status))
                            .sort((a: any, b: any) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());

                        const paid = displayedHistory
                            .filter((p: any) => ['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH'].includes(p.status))
                            .sort((a: any, b: any) => new Date(b.dueDate).getTime() - new Date(a.dueDate).getTime());

                        const open = pending.filter(isCurrentOrOverdue);
                        const future = pending.filter((p: any) => !isCurrentOrOverdue(p));

                        const renderP = (p: any, isCurrent: boolean) => (
                            <PaymentCard
                                key={p.id}
                                payment={p}
                                isAdmin={true}
                                isCurrentPayment={isCurrent}
                                showPaymentMethods={true}
                                responsibleName={responsibleName}
                                responsiblePhone={responsiblePhone}
                                onDelete={canEdit && isDirectHistoricalPayment(p) ? handleDeleteDirectPayment : undefined}
                                onReceiveInCash={paymentConfig.provider === 'cora' ? (canEdit ? () => setSettlingPayment(p) : undefined) : async () => {
                                    if (!window.confirm(`Confirmar recebimento em DINHEIRO no valor de R$ ${p.value.toFixed(2)}?`)) return;
                                    try {
                                        const payload = withPaymentProviderPayload({
                                            paymentDate: new Date().toISOString().split('T')[0],
                                            value: p.value,
                                            notify: false,
                                            stagePay: paymentConfig.provider === 'cora' && paymentConfig.environment === 'stage'
                                        }, paymentConfig);
                                        const res = await fetch(`${workerUrl}${withPaymentProviderQuery(`/payments/${p.id}/receive-in-cash`, paymentConfig)}`, {
                                            method: 'POST',
                                            body: JSON.stringify(payload),
                                            headers: { 'Content-Type': 'application/json' }
                                        });
                                        const data = await res.json();
                                        if (data.success) {
                                            alert('Recebido com sucesso!');
                                            fetchHistory();
                                        } else {
                                            alert(data.error || 'Erro ao receber');
                                        }
                                    } catch (e) { console.error(e); alert('Erro de conexão'); }
                                }}
                            />
                        );

                        return (
                            <>
                                {/* Fatura em Aberto */}
                                {open.length > 0 && (
                                    <div>
                                        <div style={{ padding: '4px 0', fontSize: '0.75rem', color: '#00a63a', textTransform: 'uppercase', fontWeight: 'bold', marginBottom: '8px', borderBottom: '1px solid #fee2e2' }}>
                                            {open.length > 1 ? `Faturas Em Aberto (${open.length})` : 'Fatura Em Aberto'}
                                        </div>
                                        <div style={{ border: '1px solid #fee2e2', borderRadius: '12px', overflow: 'hidden' }}>
                                            {open.map((p: any, idx: number) => renderP(p, idx === 0))}
                                        </div>
                                    </div>
                                )}

                                {/* Próximas */}
                                {future.length > 0 && (
                                    <div style={{ marginTop: '10px' }}>
                                        <div
                                            onClick={() => setShowFuture(!showFuture)}
                                            style={{ padding: '8px 0', fontSize: '0.75rem', color: '#666', textTransform: 'uppercase', fontWeight: 'bold', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', borderBottom: '1px solid #eee' }}
                                        >
                                            Próximas Faturas ({future.length})
                                            {showFuture ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                        </div>
                                        {showFuture && (
                                            <div style={{ border: '1px solid #eee', borderRadius: '12px', overflow: 'hidden', marginTop: '8px' }}>
                                                {future.map(p => renderP(p, false))}
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* Pagas */}
                                {paid.length > 0 && (
                                    <div style={{ marginTop: '10px' }}>
                                        <div
                                            onClick={() => setShowPaid(!showPaid)}
                                            style={{ padding: '8px 0', fontSize: '0.75rem', color: '#2e7d32', textTransform: 'uppercase', fontWeight: 'bold', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', borderBottom: '1px solid #eee' }}
                                        >
                                            Faturas Pagas ({paid.length})
                                            {showPaid ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                        </div>
                                        {showPaid && (
                                            <div style={{ border: '1px solid #eee', borderRadius: '12px', overflow: 'hidden', marginTop: '8px' }}>
                                                {paid.map(p => renderP(p, false))}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </>
                        );
                    })()}
                </div>
            )}
            <ManualSettlementModal
                isOpen={!!settlingPayment}
                payment={settlingPayment}
                responsibleName={responsibleName}
                onClose={() => setSettlingPayment(null)}
                onConfirm={(input) => handleManualSettlement(settlingPayment, input)}
            />
            <DirectPaidPaymentModal
                isOpen={showDirectPaidModal}
                studentName={studentNameForDirect}
                modality={modalityForDirect}
                responsibleName={responsibleName}
                defaultMonthlyValue={defaultMonthlyValue}
                defaultPaymentDay={defaultPaymentDay}
                existingPayments={history}
                onClose={() => setShowDirectPaidModal(false)}
                onConfirm={handleRegisterDirectPayment}
            />
        </div>
    );
}
