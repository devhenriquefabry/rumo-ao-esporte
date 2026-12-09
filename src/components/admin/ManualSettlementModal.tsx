import { useEffect, useState } from 'react';
import { X, Wallet, FileText, AlertTriangle, CheckCircle2 } from 'lucide-react';
import {
    MANUAL_METHOD_LABELS,
    parseMoney,
    settlementPaymentFields,
    todayLocal,
    validateSettlementInput,
    type ManualPaymentMethod,
    type ManualSettlementInput
} from '../../utils/manualSettlement';
import type { SettleResult } from '../../utils/manualSettlementService';
import { generatePaymentReceiptPDF } from '../../utils/receiptGenerator';

interface ManualSettlementModalProps {
    isOpen: boolean;
    payment: { id: string; description?: string; value: number; dueDate: string; [key: string]: any } | null;
    responsibleName?: string;
    onClose: () => void;
    onConfirm: (input: ManualSettlementInput) => Promise<SettleResult | null>;
}

const formatCurrency = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);

const fieldLabel = { display: 'block', fontSize: '0.7rem', fontWeight: 800, color: '#64748b', marginBottom: '6px', textTransform: 'uppercase' } as const;
const fieldInput = { width: '100%', padding: '10px 12px', border: '2px solid #cbd5e1', borderRadius: '8px', fontSize: '0.95rem', color: '#334155', boxSizing: 'border-box' } as const;

export function ManualSettlementModal({ isOpen, payment, responsibleName, onClose, onConfirm }: ManualSettlementModalProps) {
    const [forma, setForma] = useState<ManualPaymentMethod>('PIX_DIRETO');
    const [motivo, setMotivo] = useState('');
    const [data, setData] = useState(todayLocal());
    const [valorTxt, setValorTxt] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [result, setResult] = useState<SettleResult | null>(null);

    useEffect(() => {
        if (isOpen && payment) {
            setForma('PIX_DIRETO');
            setMotivo('');
            setData(todayLocal());
            setValorTxt(String(payment.value ?? '').replace('.', ','));
            setError(null);
            setSubmitting(false);
            setResult(null);
        }
    }, [isOpen, payment]);

    if (!isOpen || !payment) return null;

    const handleSubmit = async () => {
        if (submitting) return;
        const input: ManualSettlementInput = { forma, motivo, dataRecebimento: data, valor: parseMoney(valorTxt) };
        const invalid = validateSettlementInput(input, todayLocal());
        if (invalid) { setError(invalid); return; }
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
            await generatePaymentReceiptPDF(
                { ...payment, ...settlementPaymentFields(result.settlement) } as any,
                responsibleName
            );
        } catch (e) {
            console.error('Erro ao gerar recibo:', e);
            alert('Erro ao gerar o recibo. Tente novamente.');
        }
    };

    return (
        <div style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(0,0,0,0.6)', zIndex: 11000,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            backdropFilter: 'blur(5px)'
        }}>
            <div style={{
                background: '#fff', borderRadius: '20px', padding: '28px',
                width: '95%', maxWidth: '440px', maxHeight: '92vh', overflowY: 'auto',
                boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)'
            }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                    <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#111', display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <Wallet size={22} color="#16a34a" />
                        DAR BAIXA
                    </h3>
                    <button onClick={onClose} aria-label="Fechar" style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#999' }}>
                        <X size={20} />
                    </button>
                </div>

                {result ? (
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#16a34a', fontWeight: 800, marginBottom: '12px' }}>
                            <CheckCircle2 size={22} /> Baixa registrada
                        </div>
                        <p style={{ color: '#475569', fontSize: '0.9rem', lineHeight: 1.5, margin: '0 0 12px' }}>
                            Recibo nº <strong>{result.settlement.reciboNumero}</strong> · {formatCurrency(result.settlement.valorRecebido)}
                        </p>
                        {result.coraCancelError && (
                            <div style={{ display: 'flex', gap: '8px', background: '#fffbeb', border: '1px solid #fcd34d', color: '#92400e', borderRadius: '10px', padding: '12px', fontSize: '0.85rem', marginBottom: '12px' }}>
                                <AlertTriangle size={18} style={{ flexShrink: 0 }} />
                                <span>A baixa foi registrada, mas não foi possível cancelar a cobrança no banco: {result.coraCancelError}. Cancele-a manualmente no app do banco para o pai não pagar em duplicidade.</span>
                            </div>
                        )}
                        <button onClick={handleReceipt} style={{ width: '100%', padding: '12px', background: '#16a34a', color: '#fff', border: 'none', borderRadius: '10px', fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                            <FileText size={18} /> Baixar recibo
                        </button>
                        <button onClick={onClose} style={{ width: '100%', marginTop: '10px', padding: '12px', background: '#f1f5f9', border: 'none', borderRadius: '10px', color: '#64748b', fontWeight: 700, cursor: 'pointer' }}>
                            Fechar
                        </button>
                    </div>
                ) : (
                    <div>
                        <p style={{ color: '#666', fontSize: '0.9rem', margin: '0 0 12px', lineHeight: 1.5 }}>
                            Cobrança: <strong>{payment.description || 'Mensalidade'}</strong> · {formatCurrency(payment.value)}
                        </p>

                        <div style={{ display: 'flex', gap: '8px', background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', borderRadius: '10px', padding: '10px 12px', fontSize: '0.8rem', marginBottom: '14px' }}>
                            <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '1px' }} />
                            <span>Ao confirmar, o boleto/Pix desta cobrança será <strong>cancelado</strong> no banco. Isso não pode ser desfeito.</span>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            <div>
                                <label style={fieldLabel}>Forma de pagamento</label>
                                <select value={forma} onChange={e => setForma(e.target.value as ManualPaymentMethod)} style={fieldInput}>
                                    {(Object.keys(MANUAL_METHOD_LABELS) as ManualPaymentMethod[]).map(k => (
                                        <option key={k} value={k}>{MANUAL_METHOD_LABELS[k]}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label style={fieldLabel}>Motivo (obrigatório)</label>
                                <textarea value={motivo} onChange={e => setMotivo(e.target.value)} rows={2} placeholder="Ex.: Pix enviado direto ao CNPJ da associação" style={{ ...fieldInput, resize: 'vertical', fontFamily: 'inherit' }} />
                            </div>
                            <div style={{ display: 'flex', gap: '10px' }}>
                                <div style={{ flex: 1 }}>
                                    <label style={fieldLabel}>Data do recebimento</label>
                                    <input type="date" value={data} max={todayLocal()} onChange={e => setData(e.target.value)} style={fieldInput} />
                                </div>
                                <div style={{ flex: 1 }}>
                                    <label style={fieldLabel}>Valor recebido (R$)</label>
                                    <input type="text" inputMode="decimal" value={valorTxt} onChange={e => setValorTxt(e.target.value.replace(/[^\d.,]/g, ''))} placeholder="0,00" style={fieldInput} />
                                </div>
                            </div>
                        </div>

                        {error && <div role="alert" style={{ color: '#b91c1c', fontSize: '0.85rem', fontWeight: 700, marginTop: '12px' }}>{error}</div>}

                        <button onClick={handleSubmit} disabled={submitting} style={{ width: '100%', marginTop: '16px', padding: '13px', background: '#16a34a', color: '#fff', border: 'none', borderRadius: '10px', fontWeight: 800, cursor: submitting ? 'wait' : 'pointer', opacity: submitting ? 0.6 : 1 }}>
                            {submitting ? 'Registrando…' : 'Confirmar baixa e cancelar boleto'}
                        </button>
                        <button onClick={onClose} disabled={submitting} style={{ width: '100%', marginTop: '10px', padding: '12px', background: '#f1f5f9', border: 'none', borderRadius: '10px', color: '#64748b', fontWeight: 700, cursor: 'pointer' }}>
                            Cancelar
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
