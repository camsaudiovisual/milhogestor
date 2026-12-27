# MilhoGestor

O MilhoGestor é um caderno de campo para quem planta milho. Registre plantios, chuva, tarefas, gastos e colheitas por talhão. Acompanhe o estoque, os custos e a estimativa de lucro de cada safra.

## Testar no navegador

**[Abrir o MilhoGestor](https://camsaudiovisual.github.io/milhogestor/)**. Funciona no celular e no computador, sem instalar. Com **Continuar com o Google**, os registros ficam na sua conta e abrem em outro aparelho. Sem conta, eles ficam só no navegador usado. Limpar os dados do navegador apaga tudo, e o iPhone pode apagar sozinho os dados de um site que fica dias sem uso. Use dados fictícios e guarde um backup.

Na apresentação, escolha **Ver como funciona** para acompanhar 15 segundos da Fazenda Santa Rita. É possível pausar, ampliar a tela ou escolher **Diário**, **Gastos** e **Resultado**. Com movimento reduzido, selecione as cenas manualmente. Para calcular o custo por saca, troque os valores do simulador. Ele não cria perfil nem salva os números.

## Testar no Android

**[Baixar MilhoGestor.apk](https://github.com/camsaudiovisual/milhogestor/releases/latest/download/MilhoGestor.apk)** · [Histórico de versões](https://github.com/camsaudiovisual/milhogestor/releases)

1. No celular com Android 8 ou superior e Android System WebView atualizado, baixe e abra o APK. Se necessário, permita que o navegador instale esse arquivo. Você pode revogar essa permissão depois.
2. O app abre na tela de login. Para usar sem conta, toque em **Explorar fazenda de exemplo** para conhecer a Fazenda Santa Rita. Para começar com uma lavoura vazia, use **Meus registros**. Quem entrou com o Google vai direto para o início. Alterne em **Mais > Trocar de perfil**.
3. O APK funciona sem computador, login ou internet. Esses dois perfis ficam somente no celular e qualquer pessoa com acesso ao app pode abri-los. Use dados fictícios. Em **Meu perfil**, salve o backup em um local seguro. Ele contém os registros, com ou sem as fotos, e pode ser restaurado no mesmo tipo de perfil em outro Android.
4. As atualizações entram sozinhas. Na primeira, toque em **Permitir** e autorize o MilhoGestor a instalar as próprias versões. Depois, o app baixa a versão nova ao abrir com internet e instala quando você sai dele. Antes do Android 12, e em alguns celulares, o sistema ainda pede uma confirmação. Para procurar na hora, use **Mais > Dados e atualizações > Verificar atualização**. **Não desinstale a versão anterior**. Desinstalar ou limpar os dados do app apaga os perfis e as fotos.

Cada envio para a branch `main` inicia os [testes e a publicação do APK e do site](https://github.com/camsaudiovisual/milhogestor/actions/workflows/android.yml). O link de download acima sempre aponta para a última versão publicada. Consulte o [guia de compilação e assinatura](docs/android.md).

## Versão para navegadores

No celular, no tablet e no computador, a versão web usa contas e um banco separado. Depois do primeiro acesso online, você pode lançar atividades mesmo sem sinal. Com o app aberto, ele envia os registros assim que a conexão volta. O APK e o site de demonstração publicados funcionam sem conta e, com a [entrada com o Google](#3-entrada-com-o-google-opcional), sincronizam entre si.

Veja os [requisitos do PDF, cálculos, testes e pendências](docs/requisitos.md). Esta versão é um MVP para avaliação. Ainda faltam a configuração do serviço de produção e os testes em aparelhos físicos.

## Ver no computador

Use o [Node.js](https://nodejs.org) 26. Abra um terminal na pasta do projeto. Na primeira vez, execute os dois comandos. Depois, basta `npm run local`.

```
npm install
npm run local
```

Abra [o app local](http://localhost:4173) e crie uma conta de teste. O servidor usa PGlite na pasta `.dados-locais` e o navegador guarda uma cópia por conta. Use dados fictícios e uma senha exclusiva para o teste. O link de "Esqueci a senha" aparece no terminal do servidor local. Esse modo não envia e-mail.

Se a demonstração já estiver rodando em segundo plano, abra o endereço diretamente. Nessa execução, a saída do terminal fica em `milhogestor-local.log` na pasta do projeto. Mantenha o arquivo privado porque um pedido de recuperação gera um link de acesso. Depois de reiniciar o computador, use `npm run local` para reabrir os dados salvos.

Se a demonstração já estiver pronta, entre com `produtor@exemplo.com` e a senha `milho2026`. A Fazenda Santa Rita e seus lançamentos são fictícios. Para criar essa conta em um banco local novo, instale o [Playwright](#conferir-depois-de-mudar) e execute uma vez em outro terminal, com o servidor ligado.

```
python -X utf8 testes/e2e/amostra.py http://localhost:4173
```

### Primeiro uso

1. Na conta nova, siga "Comece por aqui". Cadastre a fazenda, divida a área em talhões, crie a safra e informe o plantio.
2. Em **Registrar**, escolha uma operação. Dá para planejar atividades, anexar até seis fotos por registro do diário ou estágio e marcar tarefas como feitas.
3. Confira o envio pelo ícone de nuvem. Aguarde "Tudo enviado" antes de sair da conta ou limpar os dados do navegador.
4. Em **Mais**, consulte os custos, a colheita e os relatórios. No computador, use o menu lateral. Os sete PDFs respeitam os filtros escolhidos.
5. Em **Meu perfil**, baixe o backup, em JSON só com os registros ou em ZIP com as fotos. Ao restaurar na mesma conta, confirme a substituição dos registros presentes no arquivo. Os demais permanecem. O arquivo não contém as credenciais de acesso.

### No Android, pelo mesmo Wi-Fi

Use uma rede privada de confiança e dados fictícios. Mantenha uma única instância do servidor por banco. Se você iniciou o app pelo terminal, encerre a execução anterior com Ctrl+C e rode o comando abaixo.

```
npm run local -- --rede
```

No Chrome do celular, abra o endereço da sua rede que aparecer no terminal. A opção `--rede` habilita endereços IPv4 privados do computador. Quem estiver na mesma rede poderá alcançar o servidor de teste via HTTP. O Google de teste só funciona neste computador. No celular, use e-mail e senha.

Para testar a instalação e o uso offline no Android, use a versão publicada em HTTPS. Abra o app online, entre na conta e espere a sincronização. Se o navegador permitir, toque em **Mais** e **Instalar no aparelho**, ou use o menu do navegador. Abra de novo, desligue a rede, salve uma atividade com foto e reconecte. Confira o registro em outro navegador depois de "Tudo enviado". O compartilhamento de PDF depende do navegador. O download fica disponível no próprio relatório.

## Publicar

As partes 1 e 2 são da versão completa, com e-mail e senha. O APK e o site de demonstração só precisam da parte 3.

### 1. Banco e login, no Supabase

1. Crie um projeto vazio no [Supabase](https://supabase.com). Para o teste no Brasil, prefira a região de São Paulo, se disponível.
2. No SQL Editor, execute uma vez a [migração inicial](supabase/migrations/0001_inicial.sql), depois a [segunda](supabase/migrations/0002_entrar_com_google.sql), a [terceira](supabase/migrations/0003_categorias_de_despesa.sql), a [quarta](supabase/migrations/0004_vendas_e_contas.sql) e a [quinta](supabase/migrations/0005_limite_das_fotos.sql). Ao atualizar um projeto existente, rode as que faltam e o `wrangler deploy` do servidor antes de publicar o app. A primeira cria as tabelas, as regras de acesso e o armazenamento privado das fotos.
3. Em **Connect** ou [Integrations > Data API](https://supabase.com/docs/guides/api/creating-routes), copie a URL do projeto. Mantenha a API ativa para o esquema `public` e o [limite de linhas por resposta](https://supabase.com/docs/reference/python/select) em pelo menos 1.000 para a paginação do app.
4. Copie a [chave publicável](https://supabase.com/docs/guides/getting-started/api-keys) em **Project Settings > API Keys**. Somente a chave `sb_publishable_...` deve ir para o aplicativo.
5. Configure [SMTP próprio](https://supabase.com/docs/guides/auth/auth-smtp) para entregar mensagens a produtores fora da equipe. Depois, traduza os [modelos de confirmação e recuperação de senha](https://supabase.com/docs/guides/auth/auth-email-templates).

### 2. App

1. Com o Node.js instalado, rode `npm install` na pasta do projeto. Copie [`.env.example`](.env.example) para `.env.local`. Preencha os quatro valores com a URL, a chave publicável, o nome do responsável e o contato de privacidade. Os valores `VITE_...` ficam públicos no navegador.
2. Rode `npm run build`. Se aparecer o aviso de configuração incompleta, preencha os valores e gere a pasta novamente antes de publicar.
3. Envie **somente a pasta `dist`**. Em [Netlify Drop](https://app.netlify.com/drop), [arraste a pasta](https://docs.netlify.com/start/quickstarts/netlify-drop-quickstart/) para a área de envio. No [Cloudflare Pages](https://developers.cloudflare.com/pages/get-started/direct-upload/), use **Workers & Pages > Create application** e o envio por arrastar arquivos. Guarde a URL HTTPS final.
4. Volte ao Supabase em [Authentication > URL Configuration](https://supabase.com/docs/guides/auth/redirect-urls). Em **Site URL**, informe a origem do app. Em **Redirect URLs**, inclua a origem e a rota `/nova-senha`, por exemplo `https://app.exemplo.com` e `https://app.exemplo.com/nova-senha`.
5. Abra `/cadastro` e recarregue a página. Confira a confirmação por e-mail, a recuperação de senha, duas contas distintas, o envio de uma foto, a restauração do backup e a instalação no Chrome para Android.

O pacote inclui `_headers` e a regra de navegação do Netlify em `_redirects`. O [Cloudflare Pages já atende rotas do app](https://developers.cloudflare.com/pages/configuration/serving-pages/) quando não há `404.html` na raiz. Se o aviso apontar somente para a regra `/* /index.html 200`, confira se `/cadastro` e `/nova-senha` abrem diretamente. Em outra hospedagem, configure HTTPS, rotas do aplicativo para `index.html` e revalidação de `sw.js`.

### 3. Entrada com o Google (opcional)

O botão **Continuar com o Google** só aparece depois destes passos. No APK e no site de demonstração, ele também liga a conta na nuvem. O uso sem conta continua disponível, e a pessoa pode copiar os registros dele para a conta uma vez, com as fotos.

A conta fica no servidor da pasta [`servidor`](servidor), um Worker da Cloudflare que cabe no plano gratuito e responde às mesmas rotas do Supabase que o app usa. Cada produtor tem um banco só dele, com os registros e as fotos (Durable Object). Uma lista central guarda só as contas e os planos (D1).

1. Na pasta `servidor`, com o [Wrangler](https://developers.cloudflare.com/workers/wrangler/) conectado à sua conta, rode `wrangler d1 create milhogestor`, copie o `database_id` para `wrangler.jsonc` e rode `wrangler d1 migrations apply milhogestor --remote`.
2. Rode `wrangler deploy`. O endereço que aparecer no fim é o do servidor. Se ele, o site ou o APK mudarem de endereço, atualize `RETORNOS` e `ORIGENS` em `wrangler.jsonc`.
3. No [Google Auth Platform](https://console.cloud.google.com/auth), crie um projeto e informe o nome do app e o e-mail de contato. Em **Clients**, crie um cliente do tipo **Web application**, inclusive para o APK. Em **Authorized redirect URIs**, use o endereço do servidor seguido de `/auth/v1/callback`. Peça só os escopos `openid`, `email` e `profile`.
4. Em **Audience**, toque em **Publish app** para qualquer pessoa com conta Google poder entrar.
5. Rode `wrangler secret put` para `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` e `SEGREDO`. O último é um texto aleatório com 32 caracteres ou mais, e trocá-lo encerra todas as sessões. Os três ficam só na Cloudflare. Não os coloque no app nem no GitHub.
6. No GitHub, em **Settings > Secrets and variables > Actions > Variables**, crie `VITE_LOGIN_GOOGLE` com o valor `sim`, `VITE_SUPABASE_URL` com o endereço do servidor, `VITE_SUPABASE_PUBLISHABLE_KEY` com o valor `publica`, `VITE_RESPONSAVEL` e `VITE_CONTATO_PRIVACIDADE`. Envie um novo commit para `main`, mesmo vazio, porque repetir a publicação do mesmo commit não gera outro APK.
7. Entre com uma conta Google no navegador e no APK. Confira o aceite da política, um registro nos dois lugares, a saída e a exclusão da conta.

O servidor não tem cadastro por e-mail e senha. A versão completa, com eles, continua usando o Supabase.

### 4. Antes de abrir para clientes

- **Backup do servidor.** Na Cloudflare, cada banco guarda [os últimos 30 dias](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/#pitr-point-in-time-recovery-api), mas o projeto ainda não tem como restaurá-los nem uma cópia fora dela. No Supabase, programe e teste a recuperação do banco e das fotos separadamente. Os [backups do banco](https://supabase.com/docs/guides/platform/backups) não incluem os arquivos do Storage. No [plano gratuito](https://supabase.com/kb/faqs/platform/free-plan-backups), mantenha cópias externas próprias.
- **Privacidade.** A política é um rascunho. Revise com um profissional a base legal, o atendimento ao titular, o acesso administrativo, a retenção e o [contrato de tratamento de dados](https://supabase.com/legal/customer-resources/data-processing-addendum). Consulte [Organization Settings > Legal Documents](https://supabase.com/docs/guides/security/soc-2-compliance). A cada mudança no texto, atualize `VERSAO_DOS_TERMOS` em `src/dados/conta.ts`.
- **Planos.** Os limites provisórios são uma fazenda e cinco talhões no Básico, três fazendas e 30 talhões no Produtor e uso sem esses limites no Profissional. Durante os testes, o Básico do servidor da Cloudflare está sem limite. Os preços ainda serão definidos. Não há cobrança real nem integração com meios de pagamento.

O produtor não consegue mudar o próprio plano. Na Cloudflare, os planos e as contas mudam com `wrangler d1 execute milhogestor --remote --command "..."`.

```sql
-- Encerra os testes: o Básico volta a uma fazenda e cinco talhões
update planos set max_fazendas = 1, max_talhoes = 5 where id = 'basico';

-- Plano de um produtor
update contas set plano_id = 'produtor', situacao = 'ativa', vence_em = '2027-12-31' where email = 'produtor@exemplo.com';
```

No Supabase, mudam no SQL Editor.

```sql
-- Preço e limites de um plano
update planos set preco_mensal = 49.90, max_fazendas = 3, max_talhoes = 30 where id = 'produtor';

-- Plano de um produtor. Planos: basico, produtor, profissional. Situações: teste, ativa, atrasada, cancelada.
update assinaturas set plano_id = 'produtor', situacao = 'ativa', vence_em = '2027-12-31'
where id = (select id from auth.users where email = 'produtor@exemplo.com');
```

Vencido ou cancelado, o plano volta aos limites do Básico. Nada do que já foi cadastrado some.

## Conferir depois de mudar

Instale o Python e prepare o navegador de teste uma vez.

```
python -X utf8 -m pip install playwright pypdf
python -X utf8 -m playwright install chromium
```

Na pasta do projeto, execute as verificações.

```
npm run typecheck
npm run lint
npm test
npm run build
npx --no-install vite build --mode teste --outDir dist-local
python -X utf8 testes/e2e/rodar.py
npm run demonstracao
python -X utf8 testes/e2e/demonstracao.py
```

`npm test` confere os cálculos, as regras do banco e o servidor da Cloudflare. Antes de publicar uma mudança em `servidor`, repita com `MINIFLARE` apontando para a pasta `node_modules/miniflare` de uma instalação do Wrangler, para usar o motor da Cloudflare: ele recusa coisas que o Node aceita. A suíte de navegador usa bases temporárias em memória, independentes da demonstração. Ela exercita o Chromium com toque, vários tamanhos de tela, letra ampliada e cenários com e sem internet.

## Onde fica cada coisa

| Pasta | O que tem |
| --- | --- |
| `src/dominio` | Contas, regras dos campos e relatórios, sem nada de tela |
| `src/dados` | O que fica guardado no aparelho, a fila de envio, a conta e o backup |
| `src/telas` | As telas |
| `src/components` | Peças usadas em várias telas |
| `servidor` | Conta do Google e registros na nuvem, na Cloudflare. Usado pelo APK e pelo site de demonstração |
| `supabase/migrations` | Tabelas, permissões e limites dos planos da versão completa |
| `scripts` | Servidores de teste para este computador. Não servem para atender produtores |
| `testes` | Contas, banco e telas |

### Como funciona sem internet

Todo registro é gravado primeiro no aparelho e entra em uma fila de envio. Com sinal, a fila segue para o servidor, e o topo da tela mostra se falta enviar algo. Cada envio leva só os campos que mudaram. Se dois aparelhos mudarem campos diferentes do mesmo registro, as mudanças se juntam. Se mudarem o mesmo campo, vale a última que chegar.

## Fotos

A imagem da mão segurando o celular no milharal foi gerada por IA. O visor mostra capturas do próprio MilhoGestor com os dados fictícios da Fazenda Santa Rita. O [registro das decisões de design](docs/decisoes-design.md) explica a composição e como atualizar as telas.

As três fotografias abaixo são do Departamento de Agricultura dos Estados Unidos (USDA), em domínio público, via Wikimedia Commons.

- "Feed Corn Harvest at John N Mills & Sons (20130920-OC-LSC-0584)" aparece nas dúvidas, na entrada por e-mail e na recuperação de senha.
- "Century Farmstead in Dane County, Wisconsin (NRCSWI00118)", de Bob Nichols, USDA NRCS, aparece no cadastro.
- "Planting in Indiana (20230504-NRCS-JT-0003)" aparece nos primeiros passos e no topo do Início no celular.
