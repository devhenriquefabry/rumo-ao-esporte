import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc, type Timestamp } from 'firebase/firestore';
import { CheckCircle2, Clock, MessageCircle, Trash2 } from 'lucide-react';
import { db } from '../firebase';
import { useDialog } from '../context/CustomDialogContext';
import { COLECAO_EXCLUSAO_CONTA } from '../config/privacidade';
import PageContainer from '../components/PageContainer';
import PageTitle from '../components/PageTitle';

interface Solicitacao {
    id: string;
    nomeResponsavel: string;
    nomeAluno?: string;
    telefone: string;
    email?: string;
    emailConta?: string | null;
    motivo?: string;
    origem?: string;
    status: 'pendente' | 'concluida';
    criadoEm?: Timestamp;
    concluidaEm?: Timestamp;
}

const formatarData = (data?: Timestamp) => (data ? data.toDate().toLocaleString('pt-BR') : '—');

const linkWhatsApp = (telefone: string) => {
    const digitos = telefone.replace(/\D/g, '');
    const comPais = digitos.startsWith('55') ? digitos : `55${digitos}`;
    return `https://wa.me/${comPais}`;
};

/**
 * Pedidos de exclusão de conta feitos pelo app ou por /excluir-conta.
 * A associação confirma a identidade, apaga/desativa o cadastro e marca como concluído.
 */
export default function AdminSolicitacoesExclusao() {
    const { showConfirm, showAlert } = useDialog();
    const [itens, setItens] = useState<Solicitacao[]>([]);
    const [carregando, setCarregando] = useState(true);

    useEffect(() => {
        const q = query(collection(db, COLECAO_EXCLUSAO_CONTA), orderBy('criadoEm', 'desc'));
        return onSnapshot(q, (snap) => {
            setItens(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Solicitacao, 'id'>) })));
            setCarregando(false);
        }, (erro) => {
            console.error('[Exclusão de conta] Falha ao carregar pedidos.', erro);
            setCarregando(false);
        });
    }, []);

    const concluir = (item: Solicitacao) => {
        showConfirm(
            `Marcar como concluído o pedido de ${item.nomeResponsavel}? Faça isso só depois de excluir ou anonimizar o cadastro e a conta de acesso.`,
            async () => {
                try {
                    await updateDoc(doc(db, COLECAO_EXCLUSAO_CONTA, item.id), { status: 'concluida', concluidaEm: serverTimestamp() });
                    showAlert('Pedido marcado como concluído.', 'success');
                } catch (erro) {
                    console.error(erro);
                    showAlert('Não foi possível atualizar o pedido.', 'error');
                }
            },
        );
    };

    const pendentes = itens.filter((i) => i.status !== 'concluida').length;

    return (
        <PageContainer>
            <PageTitle
                title="EXCLUSÃO DE CONTA"
                subtitle={`Pedidos feitos pelo app e pelo site · ${pendentes} pendente(s). Prazo: 15 dias.`}
            />

            {carregando && <p style={{ textAlign: 'center', color: '#666' }}>Carregando...</p>}
            {!carregando && itens.length === 0 && (
                <div className="native-card" style={{ padding: 24, textAlign: 'center', color: '#666' }}>
                    Nenhum pedido de exclusão até agora.
                </div>
            )}

            <div style={{ display: 'grid', gap: 14 }}>
                {itens.map((item) => {
                    const concluida = item.status === 'concluida';
                    return (
                        <div key={item.id} className="native-card" style={{ padding: 18, borderLeft: `5px solid ${concluida ? '#2e7d32' : '#c62828'}` }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                                <div>
                                    <strong style={{ fontSize: '1.05rem', color: '#17428f' }}>{item.nomeResponsavel}</strong>
                                    {item.nomeAluno && <div style={{ color: '#555' }}>Aluno(s): {item.nomeAluno}</div>}
                                </div>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 800, color: concluida ? '#2e7d32' : '#c62828' }}>
                                    {concluida ? <CheckCircle2 size={18} /> : <Clock size={18} />}
                                    {concluida ? 'Concluído' : 'Pendente'}
                                </span>
                            </div>
                            <div style={{ marginTop: 10, fontSize: '0.92rem', lineHeight: 1.6, color: '#333' }}>
                                <div>Telefone: {item.telefone}</div>
                                {item.email && <div>E-mail: {item.email}</div>}
                                {item.emailConta && item.emailConta !== item.email && <div>Login da conta: {item.emailConta}</div>}
                                {item.motivo && <div>Motivo: {item.motivo}</div>}
                                <div>Pedido em: {formatarData(item.criadoEm)} · Origem: {item.origem ?? '—'}</div>
                                {concluida && <div>Concluído em: {formatarData(item.concluidaEm)}</div>}
                            </div>
                            <div style={{ display: 'flex', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
                                <a
                                    href={linkWhatsApp(item.telefone)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="native-button touch-feedback"
                                    style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                                >
                                    <MessageCircle size={16} /> Confirmar pelo WhatsApp
                                </a>
                                {!concluida && (
                                    <button
                                        type="button"
                                        className="native-button native-button-primary touch-feedback"
                                        onClick={() => concluir(item)}
                                        style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                                    >
                                        <Trash2 size={16} /> Marcar como concluído
                                    </button>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </PageContainer>
    );
}
