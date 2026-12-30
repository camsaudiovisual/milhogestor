# Distribuição do MilhoGestor no Android

O APK de ensaio contém o aplicativo web e os dados fictícios da Fazenda Santa Rita. A distribuição comercial em preparação exige sessão válida e compra confirmada e vigente da própria conta. Um plano atribuído manualmente não comprova compra. O banco e as fotos ficam no IndexedDB do WebView de cada instalação, em dois perfis separados. Os identificadores locais permitem restaurar o backup no perfil correspondente de outro aparelho. O JSON leva só os registros, e o ZIP leva também as fotos. Qualquer pessoa que receba o backup consegue ler os registros. Guarde-o em lugar seguro.

O pacote usa o [SDK mínimo](https://developer.android.com/guide/topics/manifest/uses-sdk-element) 26, Android 8.0, e o SDK de destino 36. Não inclui bibliotecas específicas de processador. A interface requer Android System WebView ou Chrome na versão 111 ou mais recente. A instalação de APKs de fora da loja pode ser limitada pelas políticas do aparelho. A validação em emulador não cobre todas as combinações de fabricante, WebView e sistema.

## Distribuição privada e atualizações

As versões públicas até 0.1.28 consultam o GitHub. Com os downloads fechados, elas não recebem atualizações automáticas. Para mudar de canal, faça backup com fotos, entre na conta compradora pelo navegador e abra **Meu plano > Baixar para Android** quando o canal estiver disponível. Instale por cima da versão atual, com o mesmo pacote, certificado e número de versão superior. Evite desinstalar, pois isso apaga os perfis locais.

A nova versão consulta `GET /android/versao` ao entrar na conta e ao voltar ao app, em geral uma vez por hora. A opção **Mais > Dados e atualizações > Verificar atualização** consulta na hora. A resposta contém apenas versão e tamanho. Se houver uma versão mais nova, o app solicita `GET /android/download`. Ambos os caminhos usam a origem HTTPS fixa do servidor de contas. O app envia o token de acesso no cabeçalho, recusa redirecionamentos e limpa a autorização ao sair.

O servidor confere a sessão, a conta, o pedido pago, o ambiente e o vencimento a cada solicitação. O dia da aprovação conta como o primeiro dos 30 dias do plano. Um estorno, uma contestação ou o vencimento bloqueia novos downloads. A pausa de novas vendas mantém o acesso de quem já tem compra vigente. Instalações e arquivos já copiados não podem ser recolhidos por esse controle.

### Publicar uma versão depois da homologação

1. Siga o [roteiro comercial](lancamento/ativacao.md). Mantenha desativado o workflow remoto antigo que publicava APKs. A alteração local no fluxo deixa apenas a verificação do APK e a publicação web. Não use Releases, artefatos públicos, a pasta `public` nem URLs de armazenamento abertas para distribuir o instalador.
2. Com o login ativo, a origem HTTPS do Worker, `VITE_COMERCIAL=sim` e os contatos aprovados, rode `npm run android -- N`. Use N inteiro superior ao último distribuído. A versão será `0.1.N` e o código será `1000 + N`. Preserve o pacote, a origem local do WebView e o certificado.
3. Assine fora do Git com a chave de distribuição. Confira pacote e versão com `aapt2 dump badging` e o certificado com `apksigner verify --verbose --print-certs`. Não envie pacote sem assinatura nem de teste ao armazenamento de produção.
4. Guarde o arquivo assinado como `MilhoGestor-0.1.N.apk`, de até 60.000.000 bytes, no [bucket R2 privado](https://developers.cloudflare.com/r2/buckets/public-buckets/). Mantenha `r2.dev` e domínios públicos desativados. Vincule `ANDROID_APK` ao Worker de produção e ajuste `ANDROID_VERSAO` para `0.1.N` só depois do envio. Em homologação, use exclusivamente `ANDROID_APK_TESTE` em outro bucket, com arquivo de ensaio e `MP_AMBIENTE=teste`. A configuração de pausa inicial dispensa bucket e dados de cobrança.
5. Confira `/readyz`, a consulta autenticada de versão e a atualização em aparelho de teste. A falta de sessão deve retornar 401. Conta sem compra válida recebe 403. Ausência do arquivo para uma compra válida gera 503. Se for necessário suspender a entrega de uma versão defeituosa, restaure a referência à versão estável anterior. Para corrigir quem já instalou, publique um número maior.

O login abre no navegador e volta por `br.com.camsaudiovisual.milhogestor://entrar`. A edição comercial dispensa serviços externos de clima e cotação. A compilação Play não inclui o instalador próprio e deve continuar apenas para testes internos enquanto a distribuição depender da compra.

O APK novo fica no cache do app. Antes de instalar, o app confere tamanho, pacote e versão, e o Android recusa outra assinatura ou versão menor. Proteja a chave de assinatura e o acesso de escrita ao bucket e ao Worker.

Instalar fecha o app. Por isso, a troca em silêncio só acontece com o app fora da tela, sem formulário ou relatório aberto e sem câmera, seletor de arquivos ou outra tela à espera de resposta. Ela usa [`setRequireUserAction`](https://developer.android.com/reference/android/content/pm/PackageInstaller.SessionParams#setRequireUserAction(int)), do Android 12 em diante. Nas versões anteriores, ou se o fabricante recusar, o Android pede a confirmação com o app aberto. Em 29/12/2026, o emulador Android 16 instalou a 0.1.30 sobre a 0.1.29 com certificado de ensaio. Uma atividade de teste usou o atualizador do projeto e a API local com sessões e pedido fictícios. O Básico recebeu 403. A conta paga baixou o arquivo, a renovação do token preservou o pacote e a saída da conta o removeu antes de uma nova transferência e instalação. Falta testar a distribuição com a chave definitiva e uma compra de homologação em celular físico.

As permissões de localização aproximada e de avisos só são pedidas quando a pessoa toca no botão correspondente. A voz abre o reconhecimento do próprio celular, sem permissão de microfone para o app. Os avisos saem perto das 6h30, com horário aproximado, e são reagendados ao ligar o aparelho e ao atualizar o app.

## Gerar e verificar localmente

Use Node.js 26, JDK 21 e SDK Android com `platforms;android-36` e `build-tools;36.0.0`. Configure `JAVA_HOME` e `ANDROID_HOME`. O comando a seguir usa N igual a zero para um teste anterior à primeira versão pública.

```sh
npm ci
npm run typecheck
npm run lint
npm test
npm run android -- 0
```

O arquivo `android/build/MilhoGestor-sem-assinatura.apk` ainda requer [assinatura com apksigner](https://developer.android.com/tools/apksigner). Para validar as telas do pacote com o Playwright instalado e Chromium disponível, rode `python -X utf8 testes/e2e/android.py`. Esses testes também funcionam depois de `npm run android:web`, sem SDK. O arquivo `testes/e2e/android_google.py` confere a conta do Google e mostra no início como gerar o pacote dele.

### Repetir a revisão no Android 16

Use um emulador de teste com o APK local assinado. Preserve a chave de teste entre versões para atualizar sem apagar registros. Não instale a versão pública sobre uma compilação com outra assinatura.

No Android Studio, abra **Device Manager** e inicie o dispositivo virtual. A rodada de 28/12/2026 usou `MilhoGestor-Android16`, Pixel 7 com Android 16, API 36, Google APIs x86_64 e idioma pt-BR. A instalação mantida nesse emulador é local, com dados de teste. Para ativar o cadastro com senha no pacote conectado, veja [acesso por e-mail](acesso-email.md).

1. Abra uma fazenda com talhão e altere o tamanho da fonte do Android para 200%. Volte ao topo de **Início**. Rode `python -X utf8 testes/android/fonte_grande.py emulator-5554` com o identificador mostrado por `adb devices`. O teste lê a tela e confere se cada rótulo cabe no próprio botão. Confira o saldo e **Registrar** visualmente. Restaure o tamanho original da fonte.
2. Em **Mais > Relatórios**, toque em **Baixar PDF**, salve em Downloads e toque imediatamente em **Compartilhar PDF**. O Android deve abrir a lista de aplicativos no primeiro toque. Volte sem enviar. Ao cancelar um novo download, não deve aparecer outra confirmação de sucesso.
3. Com uma versão de teste anterior à publicação e acesso à rede, toque em **Agora não** no pedido de atualização. Feche o processo e abra o app dentro de uma hora. O pedido não deve voltar. Acesse **Mais > Dados e atualizações > Verificar atualização** e confirme que o pedido reaparece. Repita fechando a pergunta com o botão Voltar do Android.
4. Em um perfil de teste, salve uma chuva com foto sem rede. Exporte o ZIP pelo perfil e restaure-o em um perfil de teste vazio. Confira quantidade, foto, talhão e saldo. Instale um APK local mais novo com a mesma assinatura e confira os mesmos dados.

## Chave de distribuição

A [assinatura de aplicativos Android](https://developer.android.com/studio/publish/app-signing) permite instalar uma nova versão sobre a anterior. O certificado público de distribuição tem impressão SHA-256 `6fe03bf0a2695e7f1f2e0173b6d7de2729eb3c64c48725cab05d4f6d2f42e9ea`.

O fluxo antigo usava os [segredos do GitHub Actions](https://docs.github.com/en/actions/concepts/security/secrets) `MILHOGESTOR_CHAVE_BASE64` (PKCS#12, alias `milhogestor`) e `MILHOGESTOR_SENHA`. O fluxo web preparado não recebe esses segredos. Não envie esses valores, credenciais, bancos ou arquivos de teste pessoais ao repositório. Restrinja escrita em `main` e revise qualquer alteração do fluxo antes de integrá-la. Mantenha uma cópia protegida da chave e da senha fora do repositório.

Antes de distribuir, instale uma versão anterior em celular ou emulador de teste, salve um registro com foto e feche o app. Reabra com internet, permita a instalação, saia do app e espere a troca. Confira a versão, o registro, a foto, o backup e um relatório.
