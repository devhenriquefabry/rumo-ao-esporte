import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileText, PlusCircle, ShieldCheck, X } from 'lucide-react';
import {
    MANUAL_METHOD_LABELS,
    MONTH_SHORT_LABELS,
    buildMonthlyDescription,
    parseMoney,
    todayLocal,
    validateDirectPaymentInput,
    type DirectPaymentInput,
    type DirectPaymentKind,
    type ManualPaymentMethod,
} from '../../utils/manualSettlement';
import type { RegisterDirectPaymentResult } from '../../utils/manualSettlementService';
import { generatePaymentReceiptPDF } from '../../utils/receiptGenerator';

interface DirectPaidPaymentModalProps {
    isOpen: boolean;
    studentName: string;
    modality?: string;
    responsibleName?: string;
    /** Valor mensal padrão do plano em reais (ex.: 50). */
    defaultMonthlyValue?: number;
    /** Dia padrão de vencimento do aluno/plano (ex.: 10). */
    defaultPaymentDay?: number;
    /** Pagamentos atuais do aluno para alertar sobre duplicidade no mês escolhido. */
    existingPayments?: Array<{
        status?: string;
        dueDate?: string;
        externalReference?: string;
    }>;
    onClose: () => void;
    onConfirm: (input: DirectPaymentInput) => Promise<RegisterDirectPaymentResult | null>;
}

const MONTH_FULL_NAMES = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const QUICK_REASONS = [
    'Pix enviado direto na conta da Associação',
    'Pago anteriormente (sem cobrança no sistema)',
];

const PAID_STATUSES = ['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH', 'DONE'];
const INACTIVE_STATUSES = ['DELETED', 'REFUNDED', 'REMOVED_BY_RECEIVER', 'CANCELLED', 'CANCELED'];

const formatCurrency = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);

const fieldLabel: React.CSSProperties = {
    display: 'block',
    fontSize: '0.72rem',
    fontWeight: 800,
    color: '#64748b',
    marginBottom: '6px',
    textTransform: 'uppercase',
};

const fieldInput: React.CSSProperties = {
    width: '100%',
    padding: '10px 12px',
    border: '1.5px solid #cbd5e1',
    borderRadius: '8px',
    fontSize: '0.92rem',
    color: '#1e293b',
    boxSizing: 'border-box',
    outline: 'none',
    background: '#fff',
};

function buildDueDateForMonth(year: number, monthIndex0: number, preferredDay: number): string {
    const lastDay = new Date(year, monthIndex0 + 1, 0).getDate();
    const day = Math.min(Math.max(preferredDay || 10, 1), lastDay);
    return `${year}-${String(monthIndex0 + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function DirectPaidPaymentModal({
    isOpen,
    studentName,
    modality,
    responsibleName,
    defaultMonthlyValue,
    defaultPaymentDay = 10,
    existingPayments = [],
    onClose,
    onConfirm,
}: DirectPaidPaymentModalProps) {
    const today = todayLocal();
    const nowYear = Number(today.slice(0, 4));
    const nowMonth0 = Number(today.slice(5, 7)) - 1;

    const [tipo, setTipo] = useState<DirectPaymentKind>('MENSALIDADE');
    const [refYear, setRefYear] = useState<number>(nowYear);
    const [refMonth0, setRefMonth0] = useState<number>(nowMonth0);
    const [dueDate, setDueDate] = useState<string>(() => buildDueDateForMonth(nowYear, nowMonth0, defaultPaymentDay));
    const [descricao, setDescricao] = useState<string>('');
    const [customDesc, setCustomDesc] = useState<boolean>(false);
    const [forma, setForma] = useState<ManualPaymentMethod>('PIX_DIRETO');
    const [motivo, setMotivo] = useState<string>('');
    const [dataRecebimento, setDataRecebimento] = useState<string>(today);
    const [customPayDate, setCustomPayDate] = useState<boolean>(false);
    const [valorTxt, setValorTxt] = useState<string>('');
    const [error, setError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState<boolean>(false);
    const [result, setResult] = useState<RegisterDirectPaymentResult | null>(null);

    const resetForm = (preserveMonth?: { year: number; month0: number }) => {
        const y = preserveMonth ? preserveMonth.year : nowYear;
        const m0 = preserveMonth ? preserveMonth.month0 : nowMonth0;
        const initialDue = buildDueDateForMonth(y, m0, defaultPaymentDay);
        setTipo('MENSALIDADE');
        setRefYear(y);
        setRefMonth0(m0);
        setDueDate(initialDue);
        setDescricao(buildMonthlyDescription(initialDue, studentName, modality));
        setCustomDesc(false);
        setForma('PIX_DIRETO');
        setMotivo('');
        setDataRecebimento(initialDue <= today ? initialDue : today);
        setCustomPayDate(false);
        setValorTxt(
            defaultMonthlyValue && defaultMonthlyValue > 0
                ? defaultMonthlyValue.toFixed(2).replace('.', ',')
                : ''
        );
        setError(null);
        setSubmitting(false);
        setResult(null);
    };

    useEffect(() => {
        if (isOpen) {
            resetForm();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, studentName, modality, defaultMonthlyValue, defaultPaymentDay]);

    // Quando mudar mês/ano em MENSALIDADE, atualiza vencimento, descrição (se não editada manualmente) e data de pagamento sugerida.
    const handleMonthYearChange = (newYear: number, newMonth0: number) => {
        setRefYear(newYear);
        setRefMonth0(newMonth0);
        const nextDue = buildDueDateForMonth(newYear, newMonth0, defaultPaymentDay);
        setDueDate(nextDue);
        if (!customDesc) {
            setDescricao(buildMonthlyDescription(nextDue, studentName, modality));
        }
        if (!customPayDate) {
            setDataRecebimento(nextDue <= today ? nextDue : today);
        }
    };

    const handleTipoChange = (nextTipo: DirectPaymentKind) => {
        setTipo(nextTipo);
        setError(null);
        if (nextTipo === 'MENSALIDADE') {
            const nextDue = buildDueDateForMonth(refYear, refMonth0, defaultPaymentDay);
            setDueDate(nextDue);
            setDescricao(buildMonthlyDescription(nextDue, studentName, modality));
            setCustomDesc(false);
            if (!customPayDate) {
                setDataRecebimento(nextDue <= today ? nextDue : today);
            }
        } else {
            setDescricao('');
            setCustomDesc(true);
            setDueDate(today);
            if (!customPayDate) setDataRecebimento(today);
        }
    };

    // Detecta se já existe cobrança ativa (paga ou em aberto) para o mês escolhido em modo MENSALIDADE.
    const monthConflict = useMemo(() => {
        if (tipo !== 'MENSALIDADE' || !dueDate) return null;
        const ym = dueDate.slice(0, 7);
        const monthShort = MONTH_SHORT_LABELS[Number(dueDate.slice(5, 7)) - 1] || '';
        const activeInMonth = existingPayments.filter((p) => {
            if (!p || INACTIVE_STATUSES.includes(String(p.status || '').toUpperCase())) return false;
            if (p.externalReference?.startsWith('MANUAL_')) return false;
            return String(p.dueDate || '').slice(0, 7) === ym;
        });
        if (activeInMonth.length === 0) return null;
        const hasPending = activeInMonth.some((p) => !PAID_STATUSES.includes(String(p.status || '').toUpperCase()));
        return {
            hasPending,
            label: `${monthShort}/${dueDate.slice(0, 4)}`,
        };
    }, [tipo, dueDate, existingPayments]);

    if (!isOpen) return null;

    const handleSubmit = async () => {
        if (submitting) return;
        const input: DirectPaymentInput = {
            tipo,
            descricao: descricao.trim(),
            dueDate,
            forma,
            motivo,
            dataRecebimento,
            valor: parseMoney(valorTxt),
        };
        const invalid = validateDirectPaymentInput(input, todayLocal());
        if (invalid) {
            setError(invalid);
            return;
        }
        setError(null);
        setSubmitting(true);
        try {
            const res = await onConfirm(input);
            if (res) setResult(res);
        } finally {
            setSubmitting(false);
        }
    };

    const handleReceipt = async () => {
        if (!result) return;
        try {
            const { settlement } = result;
            await generatePaymentReceiptPDF(
                {
                    id: settlement.paymentId,
                    description: settlement.snapshot.description,
                    value: settlement.valorRecebido,
                    dueDate: settlement.snapshot.dueDate,
                    status: 'RECEIVED_IN_CASH',
                    externalReference: settlement.snapshot.externalReference ?? undefined,
                    paymentDate: settlement.dataRecebimento,
                    totalPaid: settlement.valorRecebido,
                    manualSettlement: {
                        forma: settlement.formaPagamento,
                        motivo: settlement.motivo,
                        reciboNumero: settlement.reciboNumero,
                    },
                },
                responsibleName
            );
        } catch (e) {
            console.error('Erro ao gerar recibo:', e);
            alert('Erro ao gerar o recibo. Tente novamente.');
        }
    };

    const handleRegisterAnother = () => {
        // Sugere o mês seguinte ao que acabou de ser lançado para facilitar sequências (ex.: Outubro -> Novembro)
        if (tipo === 'MENSALIDADE') {
            const nextDate = new Date(refYear, refMonth0 + 1, 1);
            resetForm({ year: nextDate.getFullYear(), month0: nextDate.getMonth() });
        } else {
            resetForm();
        }
    };

    const yearOptions = [nowYear - 1, nowYear, nowYear + 1];

    return (
        <div style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(0,0,0,0.6)', zIndex: 11000,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            backdropFilter: 'blur(5px)', padding: '16px'
        }}>
            <div style={{
                background: '#fff', borderRadius: '20px', padding: '26px',
                width: '100%', maxWidth: '470px', maxHeight: '92vh', overflowY: 'auto',
                boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)'
            }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                    <div>
                        <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#111', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <ShieldCheck size={22} color="#16a34a" />
                            REGISTRAR PAGAMENTO (SEM BANCO)
                        </h3>
                        <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '2px' }}>
                            {studentName}{modality ? ` · ${modality.toUpperCase()}` : ''}
                        </div>
                    </div>
                    <button onClick={onClose} aria-label="Fechar" style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#999' }}>
                        <X size={20} />
                    </button>
                </div>

                {result ? (
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#16a34a', fontWeight: 800, marginBottom: '10px', fontSize: '1rem' }}>
                            <CheckCircle2 size={22} /> Pagamento registrado no histórico!
                        </div>
                        <p style={{ color: '#475569', fontSize: '0.88rem', lineHeight: 1.5, margin: '0 0 14px' }}>
                            <strong>{result.settlement.snapshot.description}</strong>
                            <br />
                            Recibo nº <strong>{result.settlement.reciboNumero}</strong> · {formatCurrency(result.settlement.valorRecebido)}
                            <br />
                            Nenhuma cobrança foi gerada no banco. Já consta como <strong>PAGO</strong> no login do aluno e nas estatísticas.
                        </p>

                        <button
                            onClick={handleReceipt}
                            style={{
                                width: '100%', padding: '12px', background: '#16a34a', color: '#fff',
                                border: 'none', borderRadius: '10px', fontWeight: 800, cursor: 'pointer',
                                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px'
                            }}
                        >
                            <FileText size={18} /> Baixar recibo (PDF)
                        </button>

                        <button
                            onClick={handleRegisterAnother}
                            style={{
                                width: '100%', marginTop: '10px', padding: '12px', background: '#f0fdf4',
                                border: '1.5px solid #86efac', borderRadius: '10px', color: '#15803d',
                                fontWeight: 800, cursor: 'pointer',
                                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px'
                            }}
                        >
                            <PlusCircle size={18} /> Lançar outro pagamento
                        </button>

                        <button
                            onClick={onClose}
                            style={{
                                width: '100%', marginTop: '10px', padding: '11px', background: '#f1f5f9',
                                border: 'none', borderRadius: '10px', color: '#64748b', fontWeight: 700, cursor: 'pointer'
                            }}
                        >
                            Fechar
                        </button>
                    </div>
                ) : (
                    <div>
                        <div style={{
                            display: 'flex', gap: '8px', background: '#f0fdf4', border: '1px solid #bbf7d0',
                            color: '#166534', borderRadius: '10px', padding: '10px 12px', fontSize: '0.8rem',
                            lineHeight: 1.45, marginBottom: '14px'
                        }}>
                            <ShieldCheck size={17} style={{ flexShrink: 0, marginTop: '1px' }} />
                            <span>
                                Este registro <strong>não gera boleto nem Pix</strong> no banco. Serve para gravar no histórico como <strong>PAGO</strong> (aparece no login do aluno com recibo e entra nas estatísticas).
                            </span>
                        </div>

                        {/* Tipo: Mensalidade vs Avulso */}
                        <div style={{ display: 'flex', gap: '8px', marginBottom: '14px', background: '#f1f5f9', padding: '4px', borderRadius: '10px' }}>
                            {([
                                ['MENSALIDADE', 'Mensalidade'],
                                ['AVULSO', 'Avulso / Extra'],
                            ] as const).map(([key, label]) => (
                                <button
                                    key={key}
                                    type="button"
                                    onClick={() => handleTipoChange(key)}
                                    style={{
                                        flex: 1, padding: '8px 10px', borderRadius: '8px', border: 'none',
                                        background: tipo === key ? '#fff' : 'transparent',
                                        color: tipo === key ? '#16a34a' : '#64748b',
                                        fontWeight: 800, fontSize: '0.82rem', cursor: 'pointer',
                                        boxShadow: tipo === key ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                                    }}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            {tipo === 'MENSALIDADE' && (
                                <div style={{ display: 'flex', gap: '10px' }}>
                                    <div style={{ flex: 1.5 }}>
                                        <label style={fieldLabel}>Mês de referência</label>
                                        <select
                                            value={refMonth0}
                                            onChange={e => handleMonthYearChange(refYear, Number(e.target.value))}
                                            style={fieldInput}
                                        >
                                            {MONTH_FULL_NAMES.map((name, idx) => (
                                                <option key={name} value={idx}>{name}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div style={{ flex: 1 }}>
                                        <label style={fieldLabel}>Ano</label>
                                        <select
                                            value={refYear}
                                            onChange={e => handleMonthYearChange(Number(e.target.value), refMonth0)}
                                            style={fieldInput}
                                        >
                                            {yearOptions.map(y => (
                                                <option key={y} value={y}>{y}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                            )}

                            {monthConflict && (
                                <div style={{
                                    display: 'flex', gap: '8px', background: '#fffbeb', border: '1px solid #fcd34d',
                                    color: '#92400e', borderRadius: '10px', padding: '10px 12px', fontSize: '0.78rem', lineHeight: 1.4
                                }}>
                                    <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '1px' }} />
                                    <span>
                                        {monthConflict.hasPending
                                            ? `Já existe uma cobrança em aberto para ${monthConflict.label}. Se ela foi gerada no banco, prefira usar "Dar baixa" nela para cancelar o boleto/Pix.`
                                            : `Já existe um pagamento registrado para ${monthConflict.label} neste aluno. Confira antes de lançar novamente.`}
                                    </span>
                                </div>
                            )}

                            <div>
                                <label style={fieldLabel}>Descrição</label>
                                <input
                                    type="text"
                                    value={descricao}
                                    onChange={e => {
                                        setDescricao(e.target.value);
                                        setCustomDesc(true);
                                    }}
                                    placeholder={tipo === 'MENSALIDADE' ? 'Ex.: Mensalidade OUT - NOME (FUTEBOL)' : 'Ex.: Uniforme / Taxa de torneio'}
                                    style={fieldInput}
                                />
                            </div>

                            <div style={{ display: 'flex', gap: '10px' }}>
                                <div style={{ flex: 1 }}>
                                    <label style={fieldLabel}>Vencimento de referência</label>
                                    <input
                                        type="date"
                                        value={dueDate}
                                        onChange={e => {
                                            const v = e.target.value;
                                            setDueDate(v);
                                            if (tipo === 'MENSALIDADE' && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
                                                setRefYear(Number(v.slice(0, 4)));
                                                setRefMonth0(Number(v.slice(5, 7)) - 1);
                                                if (!customDesc) {
                                                    setDescricao(buildMonthlyDescription(v, studentName, modality));
                                                }
                                            }
                                        }}
                                        style={fieldInput}
                                    />
                                </div>
                                <div style={{ flex: 1 }}>
                                    <label style={fieldLabel}>Valor pago (R$)</label>
                                    <input
                                        type="text"
                                        inputMode="decimal"
                                        value={valorTxt}
                                        onChange={e => setValorTxt(e.target.value.replace(/[^\d.,]/g, ''))}
                                        placeholder="0,00"
                                        style={{ ...fieldInput, fontWeight: 700 }}
                                    />
                                </div>
                            </div>

                            <div style={{ display: 'flex', gap: '10px' }}>
                                <div style={{ flex: 1.3 }}>
                                    <label style={fieldLabel}>Forma de pagamento</label>
                                    <select
                                        value={forma}
                                        onChange={e => setForma(e.target.value as ManualPaymentMethod)}
                                        style={fieldInput}
                                    >
                                        {(Object.keys(MANUAL_METHOD_LABELS) as ManualPaymentMethod[]).map(k => (
                                            <option key={k} value={k}>{MANUAL_METHOD_LABELS[k]}</option>
                                        ))}
                                    </select>
                                </div>
                                <div style={{ flex: 1 }}>
                                    <label style={fieldLabel}>Data do pagamento</label>
                                    <input
                                        type="date"
                                        value={dataRecebimento}
                                        max={todayLocal()}
                                        onChange={e => {
                                            setDataRecebimento(e.target.value);
                                            setCustomPayDate(true);
                                        }}
                                        style={fieldInput}
                                    />
                                </div>
                            </div>

                            <div>
                                <label style={fieldLabel}>Motivo / Observação (obrigatório)</label>
                                <textarea
                                    value={motivo}
                                    onChange={e => setMotivo(e.target.value)}
                                    rows={2}
                                    placeholder="Ex.: Pix enviado direto na conta da Associação"
                                    style={{ ...fieldInput, resize: 'vertical', fontFamily: 'inherit' }}
                                />
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px' }}>
                                    {QUICK_REASONS.map(reason => (
                                        <button
                                            key={reason}
                                            type="button"
                                            onClick={() => setMotivo(reason)}
                                            style={{
                                                fontSize: '0.7rem', padding: '4px 8px', borderRadius: '999px',
                                                border: '1px solid #cbd5e1', background: '#f8fafc',
                                                color: '#475569', cursor: 'pointer', fontWeight: 600,
                                            }}
                                        >
                                            + {reason}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {error && (
                            <div role="alert" style={{ color: '#b91c1c', fontSize: '0.84rem', fontWeight: 700, marginTop: '12px' }}>
                                {error}
                            </div>
                        )}

                        <button
                            onClick={handleSubmit}
                            disabled={submitting}
                            style={{
                                width: '100%', marginTop: '16px', padding: '13px',
                                background: '#16a34a', color: '#fff', border: 'none',
                                borderRadius: '10px', fontWeight: 800, fontSize: '0.92rem',
                                cursor: submitting ? 'wait' : 'pointer', opacity: submitting ? 0.6 : 1
                            }}
                        >
                            {submitting ? 'Registrando…' : 'Gravar como PAGO no histórico'}
                        </button>
                        <button
                            onClick={onClose}
                            disabled={submitting}
                            style={{
                                width: '100%', marginTop: '8px', padding: '11px',
                                background: '#f1f5f9', border: 'none', borderRadius: '10px',
                                color: '#64748b', fontWeight: 700, cursor: 'pointer'
                            }}
                        >
                            Cancelar
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
