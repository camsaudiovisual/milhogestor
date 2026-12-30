# MilhoGestor

O MilhoGestor é um caderno de campo para quem planta milho. Registre plantios, chuva, tarefas, gastos e colheitas por talhão. Acompanhe o estoque, os custos e a estimativa de lucro de cada safra.

## Testar no navegador

**[Abrir o MilhoGestor](https://milhogestor.pages.dev/)**. A página inicial apresenta o app, mesmo com uma conta aberta. Para acessar [seu painel](https://milhogestor.pages.dev/painel), entre com Google ou e-mail e senha. Se já entrou, use **Voltar ao painel**.

Escolha **Explorar fazenda de exemplo** para [consultar a Fazenda Santa Rita](https://milhogestor.pages.dev/painel?demo=1) sem conta. A demonstração tem duas safras e três talhões, com dados fictícios separados dos seus. Para sair, use **Voltar à página inicial**.

Em **Ver como funciona**, você pode pausar, ampliar a tela ou escolher **Diário**, **Gastos** e **Resultado**. No simulador, **Começar com essa safra** mantém os valores na mesma aba por até 30 minutos. Ao entrar na conta, escolha **Usar simulação** para revisar os gastos e o preço no cadastro da primeira fazenda. A quantidade de sacas serve como referência. A produtividade por hectare é informada no plantio.

## Testar no Android

Novas compras e downloads públicos estão suspensos. O fluxo comercial em preparação libera **Meu plano > Baixar para Android** no site somente com sessão válida e pagamento confirmado da própria conta. O mesmo controle vale para atualizações durante a vigência do plano.

Para ensaios internos, gere um pacote local seguindo o [guia de compilação e assinatura](docs/android.md). Não distribua esse pacote sem a compra e a configuração comercial aprovadas.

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

A demonstração usa o [Cloudflare Pages](https://milhogestor.pages.dev/). O envio ao GitHub e a publicação são etapas separadas. Para atualizar a demonstração, configure as variáveis públicas do passo 6, deixe `VITE_VENDAS_ATIVAS` desligada, rode `npm run site` e publique só `dist-site` no projeto `milhogestor` do Pages com `wrangler pages deploy dist-site --project-name milhogestor --branch main`. Nunca envie um APK, AAB ou a pasta do projeto para essa hospedagem. Veja o [guia de distribuição privada](docs/android.md).

Quem usava o endereço anterior deve sincronizar a conta ou exportar os registros locais com as fotos antes de trocar de domínio. O navegador trata os dois sites como armazenamentos separados.

Os passos abaixo ativam **Continuar com o Google** e a conta na nuvem. O site sem login oferece a demonstração para consulta. No APK de teste, **Meus registros** guarda os dados no aparelho. Depois de entrar na conta, é possível copiar esses registros e as fotos uma vez.

A conta fica no servidor da pasta [`servidor`](servidor), um Worker da Cloudflare que cabe no plano gratuito e responde às rotas que a biblioteca `supabase-js` usa no app. Por isso, as variáveis do passo 6 têm `SUPABASE` no nome. Nenhum projeto no Supabase é necessário. Cada produtor tem um banco só dele, com os registros e as fotos (Durable Object). Uma lista central guarda só as contas e os planos (D1).

Para consultar os cadastros ou oferecer **Criar conta** e **Entrar com e-mail** junto do Google, siga o [guia de acesso por e-mail](docs/acesso-email.md). Em bancos existentes, confira duplicatas e aplique a migração 0003 antes de atualizar o Worker, mesmo que o botão ainda esteja desligado. A senha, a confirmação e a recuperação usam o Firebase Authentication.

1. Na pasta `servidor`, com o [Wrangler](https://developers.cloudflare.com/workers/wrangler/) conectado à sua conta, rode `wrangler d1 create milhogestor`, copie o `database_id` para `wrangler.jsonc` e rode `wrangler d1 migrations apply milhogestor --remote`.
2. Rode `wrangler deploy`. O endereço que aparecer no fim é o do servidor. Se ele, o site ou o APK mudarem de endereço, atualize `RETORNOS` e `ORIGENS` em `wrangler.jsonc`.
3. No [Google Auth Platform](https://console.cloud.google.com/auth), crie um projeto e informe o nome do app e o e-mail de contato. Em **Clients**, crie um cliente do tipo **Web application**, inclusive para o APK. Em **Authorized redirect URIs**, use o endereço do servidor seguido de `/auth/v1/callback`. Peça só os escopos `openid`, `email` e `profile`.
4. Em **Audience**, toque em **Publish app** para qualquer pessoa com conta Google poder entrar.
5. Rode `wrangler secret put` para `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` e `SEGREDO`. O último é um texto aleatório com 32 caracteres ou mais, e trocá-lo encerra todas as sessões. Os três ficam só na Cloudflare. Não os coloque no app nem no GitHub.
6. No ambiente que executa a compilação, defina `VITE_LOGIN_GOOGLE` com o valor `sim`, `VITE_SUPABASE_URL` com o endereço do servidor, `VITE_SUPABASE_PUBLISHABLE_KEY` com o valor `publica`, `VITE_RESPONSAVEL` e `VITE_CONTATO_PRIVACIDADE`. Use `VITE_LOGIN_EMAIL=sim` apenas quando o servidor estiver configurado para esse acesso. O build ignora arquivos de ambiente locais.
7. Entre com uma conta Google no navegador e no APK. Confira o aceite da política, um registro nos dois lugares, a saída e a exclusão da conta.

### Antes de abrir para clientes

- **Backup do servidor.** Siga o [guia de operação e recuperação](docs/operacao.md) para configurar o piloto, confirmar os alertas e ensaiar a recuperação de contas e fotos. A exportação individual dos objetos precisa de outra estratégia para uso em escala.
- **Privacidade.** A política é um rascunho. Revise com um profissional a base legal, o atendimento ao titular, o acesso administrativo e a retenção. A cada mudança no texto, atualize `VERSAO_DOS_TERMOS` em `src/dados/conta.ts`.
- **Planos.** A preparação comercial local documenta o Básico com uma fazenda e cinco talhões e o Produtor com três fazendas e 30 talhões por 30 dias. A integração hospedada do Mercado Pago, o webhook e o roteiro de homologação estão em [`docs/lancamento/ativacao.md`](docs/lancamento/ativacao.md). Nenhuma venda real fica ativa sem credenciais, aprovação comercial, política revisada e ensaio isolado.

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

Para conferir os 20 itens da auditoria de uso, execute estes comandos no PowerShell. Os testes usam contas fictícias no servidor local. O bloco restaura a configuração anterior ao encerrar.

```powershell
$loginAnterior = $env:VITE_LOGIN_EMAIL
try {
    $env:VITE_LOGIN_EMAIL = "sim"
    npx --no-install vite build --mode teste --outDir dist-local
    if ($LASTEXITCODE -eq 0) { python -X utf8 -B testes/e2e/auditoria.py }
} finally {
    $env:VITE_LOGIN_EMAIL = $loginAnterior
}
```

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
