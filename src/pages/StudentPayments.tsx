import { useEffect, useRef, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { fetchResponsavelRegistrations, getSessionStudentEmail } from '../utils/responsavelIdentity';
import { RefreshCw, ChevronDown, ChevronUp } from 'lucide-react';
import PageContainer from '../components/PageContainer';
import PageTitle from '../components/PageTitle';
import { PaymentCard } from '../components/PaymentCard';
import { syncStudentFinancialData } from '../utils/financialSync';
import { isPaidStatus } from '../utils/financialSyncSafety';

const workerUrl = import.meta.env.VITE_WORKER_URL;

export default function StudentPayments() {
    const [allRegistrations, setAllRegistrations] = useState<any[]>([]);
    const [payments, setPayments] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadingPayments, setLoadingPayments] = useState(false);
    const [showFuture, setShowFuture] = useState(false);
    const [expandedPaidRegs, setExpandedPaidRegs] = useState<Record<string, boolean>>({});

    // Listeners ao vivo (cobranças + cadastro). O Worker da Cora e o Deep Sync escrevem no
    // Firestore; com onSnapshot a baixa aparece na hora, sem recarregar a página.
    const liveUnsubsRef = useRef<Array<() => void>>([]);

    const stopLive = () => {
        liveUnsubsRef.current.forEach(unsub => unsub());
        liveUnsubsRef.current = [];
    };

    const startLive = (registrationDocs: Array<{ id: string; ref: any }>) => {
        stopLive();
        const byRegistration = new Map<string, any[]>();

        const publish = () => {
            const merged = new Map<string, any>();
            byRegistration.forEach(list => list.forEach(p => merged.set(p.id, p)));
            const sorted = Array.from(merged.values())
                .sort((a: any, b: any) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
            setPayments(sorted);
        };

        registrationDocs.forEach(regDoc => {
            liveUnsubsRef.current.push(onSnapshot(
                query(collection(db, 'financial_payments'), where('studentId', '==', regDoc.id)),
                snapshot => {
                    byRegistration.set(regDoc.id, snapshot.docs.map(d => ({ ...d.data(), id: d.id })));
                    publish();
                },
                error => console.error(`[Financeiro ao vivo] ${regDoc.id}:`, error)
            ));

            liveUnsubsRef.current.push(onSnapshot(
                regDoc.ref,
                (snapshot: any) => {
                    if (!snapshot.exists()) return;
                    setAllRegistrations(prev => prev.map(r => r.id === regDoc.id ? { ...r, ...snapshot.data() } : r));
                },
                (error: unknown) => console.error(`[Cadastro ao vivo] ${regDoc.id}:`, error)
            ));
        });
    };

    useEffect(() => {
        const unsubscribe = auth.onAuthStateChanged(async (user) => {
            const normalizedEmail = getSessionStudentEmail(user?.email);
            if (normalizedEmail) {
                try {
                    // 1. Get the registrations of THIS responsible only (email + identidade)
                    const registrationDocs = await fetchResponsavelRegistrations(normalizedEmail);

                    if (registrationDocs.length > 0) {
                        const regs = registrationDocs.map(d => ({ id: d.id, ...d.data() } as any));
                        setAllRegistrations(regs);

                        // 2. Mostra o que já está no Firestore AGORA e acompanha mudanças ao vivo.
                        startLive(registrationDocs);

                        // 3. Atualiza com o provedor em segundo plano (sem travar a tela).
                        // Passa "regs" diretamente em vez de usar o estado "allRegistrations":
                        // setAllRegistrations acima ainda não foi aplicado neste ponto (React
                        // atualiza o estado de forma assíncrona).
                        const firstWithCpf = regs.find(r => r.responsavel?.cpf);
                        if (firstWithCpf?.responsavel?.cpf) {
                            void fetchPayments(firstWithCpf.responsavel.cpf, regs);
                        }
                    }
                } catch (error) {
                    console.error("Error:", error);
                } finally {
                    setLoading(false);
                }
            } else {
                setLoading(false);
            }
        });

        return () => {
            unsubscribe();
            stopLive();
        };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const fetchPayments = async (cpf: string, registrations: any[] = allRegistrations) => {
        setLoadingPayments(true);
        try {
            // Deep Sync com o provedor: grava no Firestore, e os listeners acima atualizam a tela.
            // Um aluno por vez e com erro isolado: a falha de um não impede os demais.
            for (const reg of registrations) {
                try {
                    await syncStudentFinancialData(
                        reg.id,
                        cpf,
                        reg.alunos?.[0]?.nome || '',
                        reg.modalidade || '',
                        workerUrl
                    );
                } catch (e) {
                    console.error(`[SYNC ERROR] ${reg.id}:`, e);
                }
            }
        } finally {
            setLoadingPayments(false);
        }
    };

    if (loading) return <div style={{ padding: '40px', textAlign: 'center' }}>Carregando financeiro...</div>;

    if (allRegistrations.length === 0) return (
        <PageContainer>
            <div style={{ textAlign: 'center', padding: '50px' }}>
                <h2 style={{ color: '#00a63a' }}>Cadastro não encontrado.</h2>
            </div>
        </PageContainer>
    );

    return (
        <PageContainer>
            <PageTitle
                title="PAGAMENTOS"
                subtitle="Consulte suas faturas e histórico"
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '15px' }}>
                <button
                    onClick={() => {
                        const firstWithCpf = allRegistrations.find(r => r.responsavel?.cpf);
                        if (firstWithCpf?.responsavel?.cpf) fetchPayments(firstWithCpf.responsavel.cpf, allRegistrations);
                    }}
                    disabled={loadingPayments}
                    style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#666', display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.9rem' }}
                >
                    <RefreshCw size={18} className={loadingPayments ? 'spin' : ''} />
                    {loadingPayments ? 'Buscando...' : 'Atualizar'}
                </button>
            </div>

            {loadingPayments && (
                <div style={{ padding: '20px', textAlign: 'center', color: '#999' }}>
                    <RefreshCw size={24} className="spin" />
                    <p>Buscando suas faturas...</p>
                </div>
            )}

            {allRegistrations.map((registration, regIdx) => {
                const studentName = registration.alunos?.[0]?.nome || 'Atleta';
                const studentFirstName = studentName.split(' ')[0].toUpperCase();
                const studentFullName = studentName.toUpperCase();

                // Filter payments for THIS student AND modality
                const modalityNormalized = (registration.modalidade || '').toUpperCase();
                const studentPayments = payments.filter(p => {
                    if (p.studentId === registration.id && p.manualSettlement) return true;
                    const desc = (p.description || '').toUpperCase();
                    const nameMatch = desc.includes(studentFullName) || (studentFirstName.length > 2 && desc.includes(studentFirstName));
                    const modalityMatch = !modalityNormalized || desc.includes(`(${modalityNormalized})`) || desc.includes(modalityNormalized);

                    return nameMatch && modalityMatch;
                });

                // A matrícula vale pela PRÓPRIA fatura. `status` do cadastro não serve sozinho: o
                // Deep Sync o troca por pago/pendente/atrasado e a matrícula paga aparecia "PENDENTE".
                const matriculaPayment = studentPayments.find((p: any) =>
                    p.externalReference?.includes('_MATRICULA_') || /matr[ií]cula/i.test(p.description || '')
                );
                const isRegistrationPaid = matriculaPayment
                    ? isPaidStatus(matriculaPayment.status)
                    : ['confirmado', 'pago'].includes(registration.status);

                // Category sorting for this specific student
                const pending = studentPayments.filter((p: any) =>
                    !['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH', 'DONE', 'DELETED', 'REFUNDED', 'REMOVED_BY_RECEIVER'].includes(p.status)
                );

                const openPlanPayment = pending.find(p => !p.externalReference?.includes('MANUAL_'));
                const manualPayments = pending.filter(p => p.externalReference?.includes('MANUAL_'));

                const otherPending = pending.filter(p =>
                    !p.externalReference?.includes('MANUAL_') && p.id !== openPlanPayment?.id
                );
                const paidPayments = studentPayments.filter((p: any) =>
                    ['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH', 'DONE'].includes(p.status)
                ).sort((a: any, b: any) => new Date(b.dueDate).getTime() - new Date(a.dueDate).getTime());

                return (
                    <div key={registration.id} style={{ marginBottom: regIdx < allRegistrations.length - 1 ? '50px' : '20px' }}>
                        <div style={{
                            background: '#111',
                            color: '#fff',
                            padding: '12px 20px',
                            borderRadius: '12px 12px 0 0',
                            fontSize: '1rem',
                            fontWeight: '900',
                            borderLeft: '5px solid #00a63a',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center'
                        }}>
                            <span>{studentFullName}</span>
                            <span style={{ fontSize: '0.7rem', opacity: 0.7 }}>{registration.modalidade?.toUpperCase()}</span>
                        </div>

                        <div style={{
                            background: '#fff',
                            border: '1px solid #eee',
                            borderTop: 'none',
                            borderRadius: '0 0 12px 12px',
                            padding: '20px'
                        }}>
                            {/* Taxa de Matrícula */}
                            {(registration.amount || 0) > 0 && (
                                <div style={{
                                    padding: '15px',
                                    background: isRegistrationPaid ? '#f0fdf4' : '#fff7ed',
                                    borderRadius: '10px',
                                    marginBottom: '20px',
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    border: isRegistrationPaid ? '1px solid #dcfce7' : '1px solid #ffedd5'
                                }}>
                                    <div>
                                        <div style={{ fontSize: '0.7rem', color: isRegistrationPaid ? '#166534' : '#9a3412', fontWeight: 'bold' }}>TAXA DE MATRÍCULA {registration.ano}</div>
                                        <div style={{ fontSize: '1.1rem', fontWeight: '900', color: isRegistrationPaid ? '#166534' : '#9a3412' }}>
                                            {isRegistrationPaid ? 'PAGO' : 'PENDENTE'}
                                        </div>
                                    </div>
                                    <div style={{ textAlign: 'right' }}>
                                        <div style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>
                                            {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format((registration.amount || 0) / 100)}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Mensalidades e Outros */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                                {openPlanPayment && (
                                    <>
                                        <div style={{ padding: '4px 0', fontWeight: '900', color: '#00a63a', fontSize: '0.75rem', borderBottom: '1px solid #fee2e2', textTransform: 'uppercase' }}>
                                            Mensalidade Atual
                                        </div>
                                        <PaymentCard
                                            payment={openPlanPayment}
                                            isCurrentPayment={true}
                                            showPaymentMethods={true}
                                            responsibleName={registration.responsavel?.nome}
                                            responsiblePhone={registration.responsavel?.telefonePrincipal}
                                        />
                                    </>
                                )}

                                {manualPayments.length > 0 && (
                                    <div style={{ marginTop: '5px' }}>
                                        <div style={{ padding: '4px 0', fontWeight: '900', color: '#00a63a', fontSize: '0.75rem', borderBottom: '1px solid #fee2e2', textTransform: 'uppercase', marginBottom: '10px' }}>
                                            Cobranças Extras
                                        </div>
                                        {manualPayments.map(p => (
                                            <PaymentCard
                                                key={p.id}
                                                payment={p}
                                                isCurrentPayment={true}
                                                showPaymentMethods={true}
                                                responsibleName={registration.responsavel?.nome}
                                                responsiblePhone={registration.responsavel?.telefonePrincipal}
                                            />
                                        ))}
                                    </div>
                                )}

                                {otherPending.length > 0 && (
                                    <div style={{ marginTop: '5px' }}>
                                        <div
                                            onClick={() => setShowFuture(!showFuture)}
                                            style={{
                                                padding: '8px 0',
                                                fontWeight: 'bold',
                                                color: '#888',
                                                fontSize: '0.75rem',
                                                borderBottom: '1px solid #eee',
                                                textTransform: 'uppercase',
                                                cursor: 'pointer',
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                alignItems: 'center'
                                            }}
                                        >
                                            Próximas Faturas do Plano ({otherPending.length})
                                            {showFuture ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                                        </div>
                                        {showFuture && (
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
                                                {otherPending.map((p: any) => (
                                                    <PaymentCard
                                                        key={p.id}
                                                        payment={p}
                                                        isCurrentPayment={false}
                                                        showPaymentMethods={false}
                                                        responsibleName={registration.responsavel?.nome}
                                                        responsiblePhone={registration.responsavel?.telefonePrincipal}
                                                    />
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}

                                {paidPayments.length > 0 && (
                                    <div style={{ marginTop: '5px' }}>
                                        <div
                                            style={{
                                                padding: '8px 0',
                                                fontWeight: 'bold',
                                                color: '#2e7d32',
                                                fontSize: '0.75rem',
                                                borderBottom: '1px solid #dcfce7',
                                                textTransform: 'uppercase',
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                alignItems: 'center'
                                            }}
                                        >
                                            Histórico de Pagas ({paidPayments.length})
                                        </div>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
                                            {(expandedPaidRegs[registration.id] ? paidPayments : paidPayments.slice(0, 5)).map((p: any) => (
                                                <PaymentCard
                                                    key={p.id}
                                                    payment={p}
                                                    isCurrentPayment={false}
                                                    showPaymentMethods={false}
                                                    responsibleName={registration.responsavel?.nome}
                                                    responsiblePhone={registration.responsavel?.telefonePrincipal}
                                                />
                                            ))}
                                            {paidPayments.length > 5 && (
                                                <button
                                                    type="button"
                                                    onClick={() => setExpandedPaidRegs(prev => ({ ...prev, [registration.id]: !prev[registration.id] }))}
                                                    style={{
                                                        alignSelf: 'center',
                                                        marginTop: '4px',
                                                        background: '#f0fdf4',
                                                        color: '#15803d',
                                                        border: '1px solid #bbf7d0',
                                                        borderRadius: '8px',
                                                        padding: '8px 14px',
                                                        fontSize: '0.78rem',
                                                        fontWeight: 700,
                                                        cursor: 'pointer'
                                                    }}
                                                >
                                                    {expandedPaidRegs[registration.id]
                                                        ? 'Mostrar menos'
                                                        : `Ver todo o histórico (${paidPayments.length})`}
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                )}

                                {studentPayments.length === 0 && !loadingPayments && (
                                    <div style={{ padding: '20px', textAlign: 'center', color: '#999', fontSize: '0.85rem', fontStyle: 'italic' }}>
                                        Nenhuma mensalidade encontrada para este dependente.
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                );
            })}

            <style>{`
                .spin { animation: spin 1s linear infinite; }
                @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
            `}</style>
        </PageContainer>
    );
}
