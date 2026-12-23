# App nas lojas (Google Play e App Store)

O **sistema** (portal do responsável, professor e admin) agora também roda como app nativo,
usando o [Capacitor](https://capacitorjs.com). O **site institucional (pasta `site/`) não vai para o app**.

| | Onde fica |
|---|---|
| Nome do pacote / Bundle ID | `br.com.rumoaoesporte.app` (permanente, já registrado na Google Play) |
| Configuração | `capacitor.config.ts` |
| Projeto Android | `android/` |
| Projeto iOS | `ios/` |
| Ajustes do sistema dentro do app | `src/native/` |
| Ícones e tela de abertura (fontes) | `assets/` |

O site e o PWA **não mudam**: `npm run build` / deploy do Firebase Hosting continuam iguais.

## O que o app faz diferente do navegador

Tudo em `src/native/initNativeApp.ts` e só vale dentro do app:

- Abre direto na tela de login (`/aluno/login`), que já leva cada perfil (responsável, professor, admin) para a área certa.
- PDFs, ZIPs e imagens "baixados" abrem a **folha de compartilhar** do celular (salvar em Arquivos, mandar no WhatsApp etc.).
- Links externos (WhatsApp, Instagram, Pix, etc.) abrem no app/navegador do celular.
- Botão voltar do Android navega entre telas e minimiza o app nas telas iniciais.
- Sem service worker, sem aviso de "Instalar App" e sem Google Analytics.
- Links que o admin copia para mandar a outras pessoas (chamada, evento, login) usam `https://rumoaoesporte.com.br`.

Limitação conhecida: os botões de **imprimir** do painel admin (janelas de impressão) não funcionam dentro do app; use o sistema no computador para isso.

## Páginas exigidas pelas lojas

Precisam estar **no ar** antes de enviar o app para revisão. Elas só ficam no ar depois de
publicar o hosting (`npm run build` + `firebase deploy --only hosting`):

- Política de privacidade: `https://rumoaoesporte.com.br/privacidade`
- Exclusão de conta: `https://rumoaoesporte.com.br/excluir-conta`
- Dentro do app: Menu → Trocar Senha (Configurações) → "Política de privacidade" / "Excluir minha conta".
- Os pedidos de exclusão aparecem no admin em **Cadastros → Pedidos de Exclusão** (`/admin/solicitacoes-exclusao`). Prazo prometido: 15 dias.

## Gerar o app

Requer **Node 24** (exigência do Capacitor 9).

```bash
npm run build:mobile
```

Isso gera `dist-mobile/` (só o sistema) e copia para `android/` e `ios/`. Rode de novo sempre que mudar o código.

### Android: chave de upload (uma vez só)

A Google Play exige que o arquivo `.aab` seja assinado com uma **chave de upload**. Crie uma vez e **guarde em local seguro**
(Google Drive pessoal, gerenciador de senhas). Ela **nunca** vai para o Git (`*.jks` está no `.gitignore`).

Com o Java instalado (vem junto com o Android Studio), no terminal:

```bash
keytool -genkeypair -v -keystore upload-key.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload
```

Anote a senha e o alias (`upload`). Se perder a chave, dá para pedir a troca no suporte da Play (o app usa "Assinatura de apps do Google Play").

### Android: gerar o `.aab`

**Opção A — GitHub Actions (não precisa instalar nada):**

1. No GitHub: *Settings → Secrets and variables → Actions → New repository secret*. Cadastre:
   - `ANDROID_KEYSTORE_BASE64`: o conteúdo do `upload-key.jks` em base64
     (Windows PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("upload-key.jks")) | Set-Clipboard`)
   - `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`upload`), `ANDROID_KEY_PASSWORD`
2. *Actions → "App Android (Google Play)" → Run workflow*. Informe o `versionCode` (1 no primeiro envio, depois 2, 3...).
3. Baixe o `.aab` em *Artifacts* no fim da execução.

**Opção B — Android Studio no computador:**

1. `npm run build:mobile android` e depois `npm run android:open`.
2. *Build → Generate Signed App Bundle / APK → Android App Bundle*, escolha o `upload-key.jks`.

> A cada novo envio para a Play, o `versionCode` precisa ser **maior** que o anterior (`android/app/build.gradle`).

### iOS

Não precisa de Mac: o workflow **App iPhone (App Store)** compila, assina e envia ao App Store Connect (TestFlight).

1. Com a conta Apple Developer ativa, registre o identificador `br.com.rumoaoesporte.app` e crie o app no App Store Connect.
2. App Store Connect > Usuários e acesso > Integrações > API do App Store Connect: crie uma chave com função **Admin**
   (o arquivo `.p8` só baixa uma vez; guarde junto com a chave do Android e nunca coloque no Git).
3. Cadastre no GitHub os secrets `APPLE_TEAM_ID`, `ASC_KEY_ID`, `ASC_ISSUER_ID` e `ASC_KEY_P8_BASE64`.
4. Actions > **App iPhone (App Store)** > Run workflow. O número do build aumenta sozinho.

Sem os secrets o workflow só confere se o projeto compila. O app é só para iPhone (no iPad roda em modo de compatibilidade),
o que dispensa capturas de tela de iPad.

## Respostas para o Play Console

- **Público-alvo:** 18 anos ou mais. **Anúncios:** não.
- **Detalhes do login:** conta de teste fictícia (responsável "Revisor Google Play" + senha). O app abre direto na tela de login.
- **Política de privacidade:** `https://rumoaoesporte.com.br/privacidade`
- **Segurança dos dados:**
  - Coleta dados? **Sim**. Criptografados em trânsito? **Sim**. O usuário pode pedir exclusão? **Sim** → `https://rumoaoesporte.com.br/excluir-conta`
  - Compartilha com terceiros? **Não** (Firebase, Cloudflare, Cora/Asaas e o envio de WhatsApp são prestadores de serviço, o que a Google não considera "compartilhamento").
  - Tipos coletados (todos **obrigatórios**, finalidades **Funcionalidade do app** e **Gerenciamento da conta**; WhatsApp também **Comunicações do desenvolvedor**):

| Categoria no formulário | Dados |
|---|---|
| Informações pessoais → Nome, E-mail, Endereço, Telefone | responsável e aluno |
| Informações pessoais → Outras informações | CPF, data de nascimento, sexo |
| Informações financeiras → Outras informações financeiras | mensalidades e pagamentos (Pix/boleto) |
| Saúde e condicionamento físico → Informações de saúde | condição médica, alergias, medicamentos |
| Fotos e vídeos → Fotos | foto do aluno |
| Arquivos e documentos | contratos e documentos enviados |
| Atividade no app → Outras ações | presença e acessos na portaria |
