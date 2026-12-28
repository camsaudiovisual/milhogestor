# Distribuição do MilhoGestor no Android

O [APK de teste](https://github.com/camsaudiovisual/milhogestor/releases/latest/download/MilhoGestor.apk) contém o aplicativo web e os dados fictícios da Fazenda Santa Rita. O banco e as fotos ficam no IndexedDB do WebView de cada instalação, em dois perfis separados. Os identificadores locais permitem restaurar o backup no perfil correspondente de outro aparelho. O JSON leva só os registros, e o ZIP leva também as fotos. Qualquer pessoa que receba o backup consegue ler os registros. Guarde-o em lugar seguro.

O pacote usa o [SDK mínimo](https://developer.android.com/guide/topics/manifest/uses-sdk-element) 26, Android 8.0, e o SDK de destino 36. Não inclui bibliotecas específicas de processador. A interface requer Android System WebView ou Chrome na versão 111 ou mais recente. A instalação de APKs de fora da loja pode ser limitada pelas políticas do aparelho. A validação em emulador não cobre todas as combinações de fabricante, WebView e sistema.

## Publicar ajustes

1. Confira os testes e envie o commit para `main`. Acompanhe a [execução do GitHub Actions](https://github.com/camsaudiovisual/milhogestor/actions/workflows/android.yml). A publicação depende da checagem de tipos, lint, testes, compilação, assinatura e conferência do certificado.
2. O fluxo usa a contagem de commits no primeiro caminho de pais de `main` como N. A versão é `0.1.N`, com código Android `1000 + N`. Preserve o histórico dessa branch, o identificador do pacote, o domínio local do WebView e o certificado. Mudanças no formato dos dados precisam de migração compatível.
3. O GitHub publica uma versão estável com `MilhoGestor.apk` e a soma de verificação SHA-256. Se o envio for ultrapassado por outro mais recente antes da publicação, prevalece o mais novo. Um fluxo com erro mantém a última versão disponível. Reexecute a tarefa que falhou ou corrija o erro em novo commit.
4. Distribua o [link permanente da versão mais recente](https://github.com/camsaudiovisual/milhogestor/releases/latest/download/MilhoGestor.apk). O app consulta a API pública do GitHub ao abrir e ao voltar ao primeiro plano, no máximo uma vez por hora. A checagem manual fica em **Mais > Dados e atualizações**. Sem rede, o uso da lavoura continua disponível.
5. A atualização é automática a partir da versão 0.1.10. Versões anteriores pedem um último download manual. Na primeira atualização, a pessoa autoriza o MilhoGestor a instalar as próprias versões.

A página do app lê o preço do milho no quadro público do CEPEA e no ramo `precos` deste repositório, sem enviar registros. Para a previsão do tempo, envia ao Open-Meteo o município e a localização aproximada. Com as variáveis do login do Google no GitHub, acessa também o endereço do servidor gravado na compilação. Os outros endereços são recusados. O login abre no navegador do celular e volta por `br.com.camsaudiovisual.milhogestor://entrar`. O código recebido só vale no aparelho que começou o login. O [README](../README.md#publicar) traz a configuração.

A consulta de versões envia uma requisição HTTPS ao GitHub sem credenciais, fotos ou registros. O aplicativo aceita apenas versões estáveis no formato descrito, com o APK do próprio repositório.

O APK novo fica no cache do app. Antes de instalar, o app confere tamanho, pacote e versão, e o Android recusa outra assinatura ou versão menor. Quem controla a chave de distribuição e a branch `main` controla o que chega aos celulares, então proteja as duas.

Instalar fecha o app. Por isso, a troca em silêncio só acontece com o app fora da tela, sem formulário ou relatório aberto e sem câmera, seletor de arquivos ou outra tela à espera de resposta. Ela usa [`setRequireUserAction`](https://developer.android.com/reference/android/content/pm/PackageInstaller.SessionParams#setRequireUserAction(int)), do Android 12 em diante. Nas versões anteriores, ou se o fabricante recusar, o Android pede a confirmação com o app aberto. O caminho foi testado em emulador com Android 16, e falta conferir em celulares reais.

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

O fluxo de publicação usa os [segredos do GitHub Actions](https://docs.github.com/en/actions/concepts/security/secrets) `MILHOGESTOR_CHAVE_BASE64` (PKCS#12, alias `milhogestor`) e `MILHOGESTOR_SENHA`. Somente a etapa de assinatura recebe os dois, em uma máquina separada da compilação. Não envie esses valores, credenciais, bancos ou arquivos de teste pessoais ao repositório. Restrinja escrita em `main` e revise qualquer alteração do fluxo antes de integrá-la. Mantenha uma cópia protegida da chave e da senha fora do repositório.

Antes de distribuir, instale uma versão anterior em celular ou emulador de teste, salve um registro com foto e feche o app. Reabra com internet, permita a instalação, saia do app e espere a troca. Confira a versão, o registro, a foto, o backup e um relatório.
