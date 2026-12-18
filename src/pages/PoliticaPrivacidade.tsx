import { ArrowLeft } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { CONTATO_PRIVACIDADE } from '../config/privacidade';
import '../styles/paginasLegais.css';

/**
 * Política de privacidade do sistema e do app das lojas.
 * URL pública: https://rumoaoesporte.com.br/privacidade
 * (é o link informado na Google Play e na App Store).
 */

const ATUALIZADA_EM = '18 de dezembro de 2026';

export default function PoliticaPrivacidade() {
    const navigate = useNavigate();
    const c = CONTATO_PRIVACIDADE;

    const voltar = () => {
        if (window.history.length > 1) navigate(-1);
        else navigate('/aluno/login');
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
                        <h1>Política de Privacidade</h1>
                        <p className="rae-legal__sub">Sistema e aplicativo Rumo ao Esporte · Atualizada em {ATUALIZADA_EM}</p>
                    </div>
                </header>

                <p>
                    Esta política explica quais dados pessoais o sistema e o aplicativo <strong>Rumo ao Esporte</strong> tratam,
                    para que servem e quais são os seus direitos, conforme a Lei Geral de Proteção de Dados
                    (Lei nº 13.709/2018, LGPD).
                </p>

                <h2>1. Quem é o responsável pelos dados</h2>
                <p>
                    O controlador dos dados é a <strong>{c.controlador}</strong>, CNPJ {c.cnpj}, com sede em {c.endereco}.
                    Contato para assuntos de privacidade: <a href={`mailto:${c.email}`}>{c.email}</a> ou
                    WhatsApp <a href={c.whatsappLink}>{c.whatsapp}</a>.
                </p>

                <h2>2. Quais dados coletamos</h2>
                <ul>
                    <li><strong>Dados do responsável:</strong> nome completo, CPF, data de nascimento, telefone/WhatsApp, e-mail e endereço.</li>
                    <li><strong>Dados do aluno ou atleta:</strong> nome, CPF, data de nascimento, sexo, foto, modalidade e turma.</li>
                    <li><strong>Informações de saúde informadas na inscrição:</strong> condições médicas relevantes, alergias e medicamentos de uso contínuo.</li>
                    <li><strong>Documentos e assinaturas:</strong> contratos, termos de autorização e assinatura digital.</li>
                    <li><strong>Dados financeiros:</strong> mensalidades, cobranças, comprovantes e situação de pagamento. Os pagamentos por Pix ou boleto são processados pelas instituições de pagamento parceiras; não armazenamos dados de cartão nem senhas bancárias.</li>
                    <li><strong>Frequência e acesso:</strong> presença nas aulas e registros de entrada na portaria (leitura do QR Code da carteirinha).</li>
                    <li><strong>Dados de acesso à conta:</strong> login, senha (guardada de forma criptografada pelo Google Firebase) e data dos acessos.</li>
                    <li><strong>Eventos:</strong> inscrições de equipes e atletas em campeonatos, torneios e corridas.</li>
                </ul>
                <p>
                    O aplicativo usa a <strong>câmera</strong> apenas quando você aciona a leitura de QR Code ou tira uma foto,
                    e acessa suas <strong>fotos/arquivos</strong> apenas quando você escolhe um arquivo para enviar.
                    O aplicativo não coleta sua localização, não exibe anúncios e não vende dados.
                </p>

                <h2>3. Para que usamos os dados</h2>
                <ul>
                    <li>Fazer a matrícula e administrar alunos, turmas, horários e frequência.</li>
                    <li>Emitir a carteirinha digital e controlar o acesso na portaria.</li>
                    <li>Gerar e cobrar mensalidades, registrar pagamentos e emitir recibos.</li>
                    <li>Cuidar da segurança do aluno durante as atividades (informações de saúde).</li>
                    <li>Enviar avisos, lembretes de pagamento e comunicados por WhatsApp.</li>
                    <li>Organizar inscrições em eventos esportivos.</li>
                    <li>Cumprir obrigações legais, contábeis e do Estatuto Social da associação.</li>
                </ul>
                <p>
                    As bases legais são a execução do contrato de matrícula, o cumprimento de obrigação legal, o legítimo
                    interesse da associação e, quando necessário (como nas informações de saúde e no uso de imagem),
                    o consentimento do responsável.
                </p>

                <h2>4. Dados de crianças e adolescentes</h2>
                <p>
                    O aplicativo é destinado aos responsáveis, professores e à administração da associação. Os dados de alunos
                    menores de idade são informados e gerenciados pelo responsável legal, sempre no melhor interesse da criança
                    ou do adolescente, conforme o art. 14 da LGPD.
                </p>

                <h2>5. Com quem compartilhamos</h2>
                <ul>
                    <li><strong>Google Firebase:</strong> hospedagem, banco de dados, armazenamento de arquivos e login.</li>
                    <li><strong>Cloudflare:</strong> servidor intermediário que gera cobranças e envia mensagens.</li>
                    <li><strong>Instituições de pagamento (Cora e Asaas):</strong> emissão de Pix e boletos.</li>
                    <li><strong>Serviço de mensagens via WhatsApp:</strong> envio de avisos e cobranças.</li>
                    <li>Autoridades públicas, quando exigido por lei.</li>
                </ul>
                <p>Não vendemos nem alugamos dados pessoais.</p>

                <h2>6. Por quanto tempo guardamos</h2>
                <p>
                    Mantemos os dados enquanto o aluno estiver vinculado à associação. Depois do desligamento ou de um pedido de
                    exclusão, os dados são apagados ou anonimizados, exceto os que precisamos guardar por obrigação legal
                    (por exemplo, registros financeiros e contratos, pelo prazo exigido na legislação fiscal e civil).
                </p>

                <h2>7. Segurança</h2>
                <p>
                    Os dados trafegam com criptografia (HTTPS) e ficam em servidores do Google Firebase com controle de acesso.
                    Apenas pessoas autorizadas da associação acessam as informações necessárias à sua função.
                </p>

                <h2>8. Seus direitos</h2>
                <p>
                    Você pode pedir a qualquer momento: confirmação e acesso aos dados, correção, anonimização ou eliminação,
                    portabilidade, informação sobre compartilhamentos e revogação do consentimento. Para isso, fale com a
                    associação pelos contatos do item 1.
                </p>

                <h2>9. Exclusão da conta</h2>
                <p>
                    Você pode pedir a exclusão da sua conta e dos seus dados pelo próprio aplicativo (Menu → Trocar Senha /
                    Configurações → Excluir minha conta) ou pela página{' '}
                    <Link to="/excluir-conta">rumoaoesporte.com.br/excluir-conta</Link>.
                </p>

                <h2>10. Alterações desta política</h2>
                <p>
                    Esta política pode ser atualizada. A versão em vigor fica sempre neste endereço, com a data da última
                    atualização no topo.
                </p>
            </article>
        </main>
    );
}
