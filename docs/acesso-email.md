# Cadastros do MilhoGestor

## Onde consultar

Abra o [painel da Cloudflare](https://dash.cloudflare.com/), escolha a conta que hospeda o app e entre em **D1 SQL database > milhogestor > Console**. A [documentação do D1](https://developers.cloudflare.com/d1/get-started/) mostra a navegação. Para consultar os últimos 50 cadastros, execute esta consulta de leitura. Ela funciona antes e depois da migração.

```sql
SELECT email, plano_id, situacao, criado_em
FROM contas
ORDER BY criado_em DESC
LIMIT 50;
```

- **Conta do Google** aparece em `contas` no primeiro acesso bem-sucedido. O Google continua responsável pelo login.
- **Conta com senha** aparece primeiro no [Firebase](https://console.firebase.google.com/) em **Authentication > Users**. A linha no D1 só surge quando o produtor confirma o link e entra com a senha. Depois da migração, `firebase_uid` identifica esse acesso e `google` identifica o outro. O mesmo endereço não une duas contas.
- **Lavoura e fotos** ficam no banco individual do produtor na Cloudflare (Durable Object). A cópia local permite trabalhar sem rede. **Meus registros** e a fazenda de exemplo ficam no aparelho ou navegador. Esses perfis locais não aparecem na lista de contas.

O Worker encaminha a senha ao Firebase por HTTPS. Não grava a senha no MilhoGestor. O banco individual mantém a credencial de renovação do Firebase na sessão. O ZIP do produtor não contém sessões. Restrinja a consulta a quem administra o serviço e nunca peça a senha ao produtor.

## Como o produtor entra

1. Toque em **Criar conta**. Informe o e-mail e uma senha de 12 a 128 caracteres.
2. Abra o link recebido, volte ao MilhoGestor e entre com e-mail e senha. Em outro aparelho, use **Entrar com e-mail**.
3. Se o link não chegar, confira o endereço e o spam. **Reenviar confirmação** pede a senha. **Esqueci minha senha** permite escolher outra. Quem entrou pelo Google deve continuar pelo Google.

Só confirme um cadastro que você mesmo iniciou. Se receber uma confirmação inesperada, ignore-a. Para usar o endereço que já tem cadastro por senha, peça a recuperação e escolha uma senha sua. A resposta de envio não revela se o endereço está cadastrado.

## Ativação no servidor

Em 28/12/2026 a integração foi validada em ambiente local com identidades fictícias. Não houve envio de e-mail real, alteração no D1 remoto ou publicação desta versão.

1. Antes de publicar o Worker, faça uma [cópia de segurança](operacao.md) e confira o D1 de destino. Execute a consulta abaixo. Se houver duplicatas, interrompa a migração e confira cada identidade e seu banco individual. Não una registros nem troque o UUID pelo e-mail.

   ```sql
   SELECT lower(trim(email)) AS endereco, count(*) AS quantidade
   FROM contas
   GROUP BY lower(trim(email))
   HAVING count(*) > 1;
   ```

2. Em homologação, aplique `wrangler d1 migrations apply milhogestor --remote` na pasta `servidor` com a configuração do ambiente correto. Aplique também a [0006](../servidor/migracoes/0006_aceite_cadastro.sql) antes de atualizar o Worker. O cadastro envia a versão dos documentos. O aceite fica vinculado ao identificador do Firebase por sete dias. Depois disso, o primeiro acesso exige nova confirmação. A migração [0003](../servidor/migracoes/0003_acesso_email.sql) preserva os IDs e planos do Google e exige um único provedor por conta. **Este Worker precisa da migração mesmo com o botão desligado.** Confira as contagens, os planos e a entrada de uma conta antiga.
3. No projeto Firebase desse ambiente, mantenha o plano gratuito Spark e confira as [cotas de envio](https://firebase.google.com/docs/auth/limits). Ative **Authentication > Sign-in method > E-mail/senha**. Em **Authentication > Settings**, ative a proteção contra enumeração de e-mails e exija uma [política de senha](https://firebase.google.com/docs/auth/web/password-auth) de 12 a 128 caracteres, inclusive na redefinição. Confira domínios autorizados, remetente e modelos em português de confirmação e recuperação. Use o manipulador de links hospedado pelo Firebase. Não habilite serviços pagos.
4. Configure a chave de API Web do projeto como segredo no Worker com `wrangler secret put FIREBASE_API_KEY`. Restrinja o uso às APIs de autenticação e renovação necessárias à [integração REST](https://firebase.google.com/docs/reference/rest/auth). Nunca coloque essa chave em `VITE_*`, no Git ou nos logs. Mantenha os segredos do Google. Confira o identificador do limitador `POR_EMAIL` da conta Cloudflare e publique o Worker com `wrangler deploy`.
5. Ative `VITE_LOGIN_EMAIL=sim` junto de `VITE_LOGIN_GOOGLE=sim` na compilação de homologação. Teste o link numa caixa controlada, o bloqueio antes da confirmação, a recuperação, o segundo aparelho e a exclusão. Valide também a conta antiga do Google. Só então repita a preparação em produção e configure a variável em **GitHub > Settings > Secrets and variables > Actions > Variables** antes de [publicar site e APK](../README.md#publicar).

### Suporte e recuperação

- Se o cadastro existe somente no Firebase, confira se foi confirmado e se houve entrada posterior. Oriente a recuperar a senha sem criar outra conta no D1. Para remover um cadastro pendente, confirme a titularidade e a ausência de vínculo no D1 antes de agir.
- O Worker limita envios e entradas por IP e por endereço. Uma redefinição de senha invalida a renovação anterior no provedor. O acesso emitido pode continuar válido até a próxima renovação, por até uma hora. O aparelho pode conservar dados offline.
- A exclusão com senha exige nova autenticação. Depois de remover a identidade, o banco individual bloqueia o acesso e agenda a conclusão da limpeza em caso de falha. Monitore erros do Worker e as [retentativas do alarme](https://developers.cloudflare.com/durable-objects/api/alarms/). Se persistirem, confira o UUID e o estado nos três serviços antes de intervir.
- Na restauração, preserve o par `id` e `firebase_uid` e confira o projeto Firebase original. O backup de dados não recria identidades. Não reative cadastros excluídos depois da cópia.

## Repetir o teste sem contas reais

Com a CLI do Firebase disponível, execute na raiz do projeto em um terminal de teste. O [emulador de autenticação](https://firebase.google.com/docs/emulator-suite/connect_auth) fornece links locais e dispensa credenciais de produção.

```powershell
firebase emulators:start --only auth --project demo-milhogestor --config testes/firebase.json
```

Em outro terminal PowerShell, com dependências do app, Playwright e Chromium instalados, execute os cenários 131 a 133. Os testes redirecionam o endereço fictício do servidor para o Worker local. O pacote Android aqui usa uma ponte simulada no navegador.

```powershell
$env:FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099'
$env:VITE_LOGIN_EMAIL = 'sim'
$env:VITE_LOGIN_GOOGLE = 'sim'
$env:VITE_SUPABASE_URL = 'https://milho.supabase.co'
$env:VITE_SUPABASE_PUBLISHABLE_KEY = 'local'
$env:VITE_RESPONSAVEL = 'Teste'
$env:VITE_CONTATO_PRIVACIDADE = 'teste@exemplo.com'
node node_modules/vite/bin/vite.js build --mode demonstracao --outDir node_modules/.site-google/milhogestor
npm run android:web -- --outDir node_modules/.apk-google
$env:PACOTE_EMAIL = 'web'
python -X utf8 testes/e2e/acesso_email.py
$env:PACOTE_EMAIL = 'android'
python -X utf8 testes/e2e/acesso_email.py
```

Encerre o emulador com Ctrl+C e feche os terminais de teste para descartar essas variáveis. Para o resultado no APK instalado, veja a [matriz de QA](matriz-qa-personas.md).
