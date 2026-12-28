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

O site funciona no celular, no tablet e no computador. Com a [entrada com o Google](#publicar), o site e o APK sincronizam entre si. Depois do primeiro acesso online, você pode lançar atividades mesmo sem sinal. Com o app aberto, ele envia os registros assim que a conexão volta.

Veja os [requisitos do PDF, cálculos, testes e pendências](docs/requisitos.md). Esta versão é um MVP para avaliação. Ainda faltam os testes em aparelhos físicos.

## Ver no computador

Use o [Node.js](https://nodejs.org) 26. Abra um terminal na pasta do projeto. Na primeira vez, execute os dois comandos. Depois, basta `npm run local`.

```
npm install
npm run local
```

Abra [o app local](http://localhost:4173) e toque em **Continuar com o Google**. Uma tela de teste faz o papel do Google: digite qualquer nome e e-mail fictícios. O servidor é o mesmo da pasta `servidor`, só que neste computador e com os dados em memória. Eles somem quando você encerra o comando, e só este computador alcança o endereço.

Para abrir uma conta já cheia, com a Fazenda Santa Rita, instale o [Playwright](#conferir-depois-de-mudar) e execute em outro terminal, com o servidor ligado. Depois, entre com `produtor@exemplo.com`.

```
python -X utf8 testes/e2e/amostra.py http://localhost:4173
```

### Primeiro uso

1. Na conta nova, siga "Comece por aqui". Cadastre a fazenda, divida a área em talhões, crie a safra e informe o plantio.
2. Em **Registrar**, escolha uma operação. Dá para planejar atividades, anexar até seis fotos por registro do diário ou estágio e marcar tarefas como feitas.
3. Confira o envio pelo ícone de nuvem. Aguarde "Tudo enviado" antes de sair da conta ou limpar os dados do navegador.
4. Em **Mais**, consulte os custos, a colheita e os relatórios. No computador, use o menu lateral. Os sete PDFs respeitam os filtros escolhidos.
5. Em **Meu perfil**, baixe o backup, em JSON só com os registros ou em ZIP com as fotos. Ao restaurar na mesma conta, confirme a substituição dos registros presentes no arquivo. Os demais permanecem. O arquivo não contém as credenciais de acesso.

### No Android

Para testar a instalação e o uso offline no Android, use a versão publicada em HTTPS. Abra o app online, entre na conta e espere a sincronização. Se o navegador permitir, toque em **Mais** e **Instalar no aparelho**, ou use o menu do navegador. Abra de novo, desligue a rede, salve uma atividade com foto e reconecte. Confira o registro em outro navegador depois de "Tudo enviado". O compartilhamento de PDF depende do navegador. O download fica disponível no próprio relatório.

## Publicar

O site e o APK saem a cada envio para a `main`. Os passos abaixo ligam o botão **Continuar com o Google** e a conta na nuvem. Sem eles, o app funciona só com os perfis guardados no aparelho. O uso sem conta continua disponível depois, e a pessoa pode copiar os registros dele para a conta uma vez, com as fotos.

A conta fica no servidor da pasta [`servidor`](servidor), um Worker da Cloudflare que cabe no plano gratuito e responde às rotas que a biblioteca `supabase-js` usa no app. Por isso, as variáveis do passo 6 têm `SUPABASE` no nome. Nenhum projeto no Supabase é necessário. Cada produtor tem um banco só dele, com os registros e as fotos (Durable Object). Uma lista central guarda só as contas e os planos (D1).

Para consultar os cadastros ou oferecer **Criar conta** e **Entrar com e-mail** junto do Google, siga o [guia de acesso por e-mail](docs/acesso-email.md). Em bancos existentes, confira duplicatas e aplique a migração 0003 antes de atualizar o Worker, mesmo que o botão ainda esteja desligado. A senha, a confirmação e a recuperação usam o Firebase Authentication.

1. Na pasta `servidor`, com o [Wrangler](https://developers.cloudflare.com/workers/wrangler/) conectado à sua conta, rode `wrangler d1 create milhogestor`, copie o `database_id` para `wrangler.jsonc` e rode `wrangler d1 migrations apply milhogestor --remote`.
2. Rode `wrangler deploy`. O endereço que aparecer no fim é o do servidor. Se ele, o site ou o APK mudarem de endereço, atualize `RETORNOS` e `ORIGENS` em `wrangler.jsonc`.
3. No [Google Auth Platform](https://console.cloud.google.com/auth), crie um projeto e informe o nome do app e o e-mail de contato. Em **Clients**, crie um cliente do tipo **Web application**, inclusive para o APK. Em **Authorized redirect URIs**, use o endereço do servidor seguido de `/auth/v1/callback`. Peça só os escopos `openid`, `email` e `profile`.
4. Em **Audience**, toque em **Publish app** para qualquer pessoa com conta Google poder entrar.
5. Rode `wrangler secret put` para `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` e `SEGREDO`. O último é um texto aleatório com 32 caracteres ou mais, e trocá-lo encerra todas as sessões. Os três ficam só na Cloudflare. Não os coloque no app nem no GitHub.
6. No GitHub, em **Settings > Secrets and variables > Actions > Variables**, crie `VITE_LOGIN_GOOGLE` com o valor `sim`, `VITE_SUPABASE_URL` com o endereço do servidor, `VITE_SUPABASE_PUBLISHABLE_KEY` com o valor `publica`, `VITE_RESPONSAVEL` e `VITE_CONTATO_PRIVACIDADE`. Envie um novo commit para `main`, mesmo vazio, porque repetir a publicação do mesmo commit não gera outro APK.
7. Entre com uma conta Google no navegador e no APK. Confira o aceite da política, um registro nos dois lugares, a saída e a exclusão da conta.

### Antes de abrir para clientes

- **Backup do servidor.** Siga o [guia de operação e recuperação](docs/operacao.md) para configurar o piloto, confirmar os alertas e ensaiar a recuperação de contas e fotos. A exportação individual dos objetos precisa de outra estratégia para uso em escala.
- **Privacidade.** A política é um rascunho. Revise com um profissional a base legal, o atendimento ao titular, o acesso administrativo e a retenção. A cada mudança no texto, atualize `VERSAO_DOS_TERMOS` em `src/dados/conta.ts`.
- **Planos.** Os limites provisórios são uma fazenda e cinco talhões no Básico, três fazendas e 30 talhões no Produtor e uso sem esses limites no Profissional. Durante os testes, o Básico do servidor da Cloudflare está sem limite. Os preços ainda serão definidos. Não há cobrança real nem integração com meios de pagamento.

O produtor não consegue mudar o próprio plano. Na Cloudflare, os planos e as contas mudam com `wrangler d1 execute milhogestor --remote --command "..."`.

```sql
-- Encerra os testes: o Básico volta a uma fazenda e cinco talhões
update planos set max_fazendas = 1, max_talhoes = 5 where id = 'basico';

-- Preço e limites de um plano
update planos set preco_mensal = 49.90, max_fazendas = 3, max_talhoes = 30 where id = 'produtor';

-- Plano de um produtor. Planos: basico, produtor, profissional. Situações: teste, ativa, atrasada, cancelada.
update contas set plano_id = 'produtor', situacao = 'ativa', vence_em = '2027-12-31' where email = 'produtor@exemplo.com';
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
npx --no-install vite build --mode teste --outDir dist-local
python -X utf8 testes/e2e/rodar.py
npm run demonstracao
python -X utf8 testes/e2e/demonstracao.py
```

`npm test` confere os cálculos e o servidor da Cloudflare. Antes de publicar uma mudança em `servidor`, repita com `MINIFLARE` apontando para a pasta `node_modules/miniflare` de uma instalação do Wrangler, para usar o motor da Cloudflare: ele recusa coisas que o Node aceita. A suíte de navegador sobe esse mesmo servidor no computador, com dados temporários em memória. Ela exercita o Chromium com toque, vários tamanhos de tela, letra ampliada e cenários com e sem internet.

## QA centrado no usuário

A matriz priorizada por perfil está em [docs/matriz-qa-personas.md](docs/matriz-qa-personas.md). Os dados fictícios dos perfis ficam em `testes/fixtures/personas-qa.json`.

## Onde fica cada coisa

| Pasta | O que tem |
| --- | --- |
| `src/dominio` | Contas, regras dos campos e relatórios, sem nada de tela |
| `src/dados` | O que fica guardado no aparelho, a fila de envio, a conta e o backup |
| `src/telas` | As telas |
| `src/components` | Peças usadas em várias telas |
| `servidor` | Contas do Google ou com e-mail e senha, registros na Cloudflare. Usado pelo APK e pelo site de demonstração |
| `scripts` | Servidor de teste para este computador e geração do APK |
| `testes` | Cálculos, servidor e telas |

### Como funciona sem internet

Todo registro é gravado primeiro no aparelho e entra em uma fila de envio. Com sinal, a fila segue para o servidor, e o topo da tela mostra se falta enviar algo. Cada envio leva só os campos que mudaram. Se dois aparelhos mudarem campos diferentes do mesmo registro, as mudanças se juntam. Se mudarem o mesmo campo, vale a última que chegar.

## Fotos

A imagem da mão segurando o celular no milharal foi gerada por IA. O visor mostra capturas do próprio MilhoGestor com os dados fictícios da Fazenda Santa Rita. O [registro das decisões de design](docs/decisoes-design.md) explica a composição e como atualizar as telas.

As três fotografias abaixo são do Departamento de Agricultura dos Estados Unidos (USDA), em domínio público, via Wikimedia Commons.

- "Feed Corn Harvest at John N Mills & Sons (20130920-OC-LSC-0584)" aparece nas dúvidas e na tela de entrar de novo.
- "Century Farmstead in Dane County, Wisconsin (NRCSWI00118)", de Bob Nichols, USDA NRCS, aparece no aceite da política.
- "Planting in Indiana (20230504-NRCS-JT-0003)" aparece nos primeiros passos e no topo do Início no celular.
