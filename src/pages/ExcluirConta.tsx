import { useState } from 'react';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { signOut } from 'firebase/auth';
import { auth, db } from '../firebase';
import { useDialog } from '../context/CustomDialogContext';
import { COLECAO_EXCLUSAO_CONTA, CONTATO_PRIVACIDADE } from '../config/privacidade';
import { IS_NATIVE_APP, NATIVE_PLATFORM } from '../native/plataforma';
import '../styles/paginasLegais.css';

/**
 * Pedido de exclusão de conta e dados.
 * URL pública: https://rumoaoesporte.com.br/excluir-conta
 * Exigida pela Google Play (formulário "Segurança dos dados") e pela App Store
 * (diretriz 5.1.1(v)). Os pedidos aparecem em /admin/solicitacoes-exclusao.
 */
export default function ExcluirConta() {
    const navigate = useNavigate();
    const { showAlert, showConfirm } = useDialog();
    const usuario = auth.currentUser;

    const [nomeResponsavel, setNomeResponsavel] = useState('');
    const [nomeAluno, setNomeAluno] = useState('');
    const [telefone, setTelefone] = useState('');
    const [email, setEmail] = useState(usuario?.email && !usuario.email.endsWith('.local') ? usuario.email : '');
    const [motivo, setMotivo] = useState('');
    const [ciente, setCiente] = useState(false);
    const [enviando, setEnviando] = useState(false);
    const [enviado, setEnviado] = useState(false);

    const c = CONTATO_PRIVACIDADE;

    const voltar = () => {
        if (window.history.length > 1) navigate(-1);
        else navigate('/aluno/login');
    };

    const enviar = async () => {
        setEnviando(true);
        try {
            await addDoc(collection(db, COLECAO_EXCLUSAO_CONTA), {
                nomeResponsavel: nomeResponsavel.trim(),
                nomeAluno: nomeAluno.trim(),
                telefone: telefone.trim(),
                email: email.trim().toLowerCase(),
                motivo: motivo.trim(),
                uid: usuario?.uid ?? null,
                emailConta: usuario?.email ?? null,
                origem: IS_NATIVE_APP ? `app-${NATIVE_PLATFORM}` : 'web',
                status: 'pendente',
                criadoEm: serverTimestamp(),
            });
            setEnviado(true);
        } catch (erro) {
            console.error('[ExcluirConta] Falha ao registrar pedido.', erro);
            showAlert(`Não foi possível enviar o pedido agora. Tente de novo ou fale com a associação pelo WhatsApp ${c.whatsapp}.`, 'error');
        } finally {
            setEnviando(false);
        }
    };

    const aoEnviar = (evento: React.FormEvent) => {
        evento.preventDefault();
        if (nomeResponsavel.trim().length < 5) {
            showAlert('Informe o nome completo do responsável pela conta.', 'warning');
            return;
        }
        if (telefone.replace(/\D/g, '').length < 10) {
            showAlert('Informe um telefone/WhatsApp com DDD para confirmarmos o pedido.', 'warning');
            return;
        }
        if (!ciente) {
            showAlert('Confirme que leu as informações sobre a exclusão.', 'warning');
            return;
        }
        showConfirm('Confirma o pedido de exclusão da conta e dos dados? Depois de concluída, a exclusão não pode ser desfeita.', () => {
            void enviar();
        });
    };

    const sair = async () => {
        await signOut(auth).catch(() => { /* já deslogado */ });
        ['rae_student_auth', 'rae_teacher_auth', 'rae_admin_auth', 'teacherName'].forEach((chave) => localStorage.removeItem(chave));
        navigate('/aluno/login', { replace: true });
    };

    return (
        <main className="rae-legal">
            <article className="rae-legal__card">
                <button type="button" className="rae-legal__voltar" onClick={voltar}>
                    <ArrowLeft size={18} /> Voltar
                </button>

                <header className="rae-legal__topo">
                    <img src="/pwa/icon-192.png" alt="" />
                    <div>
                        <h1>Excluir minha conta</h1>
                        <p className="rae-legal__sub">Aplicativo Rumo ao Esporte · {c.controlador}</p>
                    </div>
                </header>

                {enviado ? (
                    <>
                        <div className="rae-legal__sucesso">
                            <strong>Pedido recebido.</strong> A associação vai confirmar a sua identidade pelo telefone informado
                            e concluir a exclusão em até <strong>15 dias</strong>. Você receberá a confirmação quando terminar.
                        </div>
                        {usuario && (
                            <form onSubmit={(e) => { e.preventDefault(); void sair(); }}>
                                <button type="submit" className="rae-legal__botao rae-legal__botao--secundario">Sair da conta</button>
                            </form>
                        )}
                    </>
                ) : (
                    <>
                        <p>
                            Por aqui você pede a exclusão da sua conta de acesso e dos dados pessoais do responsável e do(s)
                            aluno(s) no sistema e no aplicativo <strong>Rumo ao Esporte</strong>.
                        </p>

                        <h2>O que será apagado</h2>
                        <ul>
                            <li>Login e senha de acesso ao aplicativo.</li>
                            <li>Dados de cadastro do responsável e do aluno (contato, endereço, foto, informações de saúde).</li>
                            <li>Carteirinha digital, histórico de presença e de acessos na portaria.</li>
                        </ul>

                        <h2>O que pode ser mantido</h2>
                        <p>
                            Registros financeiros (mensalidades e pagamentos), contratos e documentos assinados são guardados
                            apenas pelo prazo exigido em lei (legislação fiscal e civil) e depois eliminados.
                        </p>

                        <div className="rae-legal__aviso">
                            A exclusão encerra o acesso ao aplicativo. Se o aluno ainda estiver matriculado, o desligamento da
                            associação e eventuais mensalidades em aberto seguem o contrato de matrícula.
                        </div>

                        <form onSubmit={aoEnviar}>
                            <div>
                                <label htmlFor="exc-resp">Nome completo do responsável *</label>
                                <input id="exc-resp" value={nomeResponsavel} onChange={(e) => setNomeResponsavel(e.target.value)} autoComplete="name" />
                            </div>
                            <div>
                                <label htmlFor="exc-aluno">Nome do(s) aluno(s)</label>
                                <input id="exc-aluno" value={nomeAluno} onChange={(e) => setNomeAluno(e.target.value)} />
                            </div>
                            <div>
                                <label htmlFor="exc-tel">Telefone / WhatsApp com DDD *</label>
                                <input id="exc-tel" type="tel" inputMode="tel" value={telefone} onChange={(e) => setTelefone(e.target.value)} autoComplete="tel" />
                            </div>
                            <div>
                                <label htmlFor="exc-email">E-mail</label>
                                <input id="exc-email" type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
                            </div>
                            <div>
                                <label htmlFor="exc-motivo">Motivo (opcional)</label>
                                <textarea id="exc-motivo" rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
                            </div>
                            <label className="rae-legal__check">
                                <input type="checkbox" checked={ciente} onChange={(e) => setCiente(e.target.checked)} />
                                Li as informações acima e quero excluir minha conta e meus dados.
                            </label>
                            <button type="submit" className="rae-legal__botao" disabled={enviando}>
                                <Trash2 size={18} style={{ verticalAlign: '-3px', marginRight: 8 }} />
                                {enviando ? 'Enviando...' : 'Pedir exclusão da conta'}
                            </button>
                        </form>

                        <p style={{ marginTop: 22 }}>
                            Também é possível pedir pelo e-mail <a href={`mailto:${c.email}`}>{c.email}</a> ou pelo WhatsApp{' '}
                            <a href={c.whatsappLink}>{c.whatsapp}</a>. Veja a <Link to="/privacidade">Política de Privacidade</Link>.
                        </p>
                    </>
                )}
            </article>
        </main>
    );
}
