# Requisitos, contas e pendências

Cada linha liga um pedido do documento do MilhoGestor à tela que o atende e aos testes que o conferem.

- **REQ** identifica a seção correspondente do documento.
- **TST** identifica os testes. `TST-DOM` está em `testes/dominio.test.ts` e `testes/safra.test.ts`, `TST-SRV` em `testes/servidor.test.mjs` e `TST-E2E` em `testes/e2e`.
- **BKL** identifica as pendências no fim desta página.

## Pedidos

| REQ | Pedido | Onde está | Testes |
| --- | --- | --- | --- |
| REQ-01.1 | Nome, lema e as cinco cores da marca | Entrada, menu, ícone e PDF | TST-E2E-45, 70 |
| REQ-01.2 | Logotipo de espiga com folhas verdes | Entrada, menu, ícone e PDF | TST-E2E-45, 70. Redesenhado em 27/12/2026, veja BKL-01 |
| REQ-01.3 | Ícones e fotos do campo, botões arredondados, menu simples, sem excesso | Todas as telas | TST-E2E-40 a 43, 47, 48, 70 |
| REQ-02.1 | Cadastro com e-mail e senha, confirmação obrigatória, reenvio e recuperação, além do Google | Entrada, `/criar-conta` e `/entrar`, após [ativação](acesso-email.md) | TST-SRV-01, 09, 13, 14, 28 a 33, TST-E2E-29, 38, 39, 131 a 133 |
| REQ-02.5 | Criar conta e entrar com o Google, se a pessoa quiser. Pedido de 26/12/2026 | Entrada do site e do APK, depois de configurado. Veja BKL-15 | TST-SRV-01, 09, 13 e 14, TST-E2E-29, 38, 39, 49, 89, 93 a 95 |
| REQ-02.6 | Levar para a conta os registros feitos sem conta, com as fotos. Pedido de 26/12/2026 | Aviso no início e em `/perfil`, no APK e no site de demonstração, depois de entrar | TST-E2E-99 |
| REQ-02.2 | Perfil do produtor | `/perfil` | TST-E2E-30 |
| REQ-02.3 | Uma ou mais propriedades | `/fazendas` | TST-DOM-05, TST-E2E-24, 71 |
| REQ-02.4 | Cada produtor vê somente os próprios dados | Um banco por produtor na Cloudflare | TST-SRV-02, 05, 06, 08, 11, 15, TST-E2E-22, 28, 84, 86 |
| REQ-03.1 | Área total e plantada, talhões, gastos, produção estimada, produtividade | `/painel` | TST-DOM-01 a 03, TST-E2E-01 a 04, 70, 71, 75 |
| REQ-03.2 | Próximas atividades, alertas e notificações | `/painel`, `/alertas` | TST-DOM-07, 16, TST-E2E-72, 76 |
| REQ-03.3 | Estágio por talhão, gráficos da safra e do financeiro | `/painel`, `/financeiro`, `/colheitas` | TST-DOM-05, TST-E2E-03, 04, 74 |
| REQ-04 | Fazenda com município, estado e área; talhões com área, solo, histórico e observações | `/fazendas`, `/talhoes/...` | TST-E2E-01, 30, 32, 35, 70, 71 |
| REQ-05 | Safra, ano agrícola, fazenda, talhão, data, cultivar ou híbrido, sementes/ha, espaçamento, população desejada, adubação, quantidade de fertilizante e previsão de colheita. Consulta e edição | `/safras`, `/plantios` | TST-DOM-11, 15, TST-E2E-01, 30, 32, 70 |
| REQ-06.1 | Diário com dez tipos de operação, data, talhão, descrição, quantidade e observações | `/registrar`, `/diario` | TST-E2E-02, 10, 30, 72, 73 |
| REQ-06.2 | Até seis fotos por registro no diário | `/diario/novo` | TST-SRV-06, 25, TST-E2E-10, 18, 19, 60 a 65, 80 a 83, 88 |
| REQ-07 | Insumos com quantidade, unidade, preço, fornecedor e estoque disponível | `/insumos` | TST-DOM-06, 16, TST-E2E-02, 30, 72 |
| REQ-08.1 | Despesas por fazenda, safra e talhão, em doze categorias | `/financeiro`, `/despesas/nova` | TST-DOM-04, 05, 12, TST-SRV-19, 20, TST-E2E-02, 71 |
| REQ-08.2 | Custo total, por hectare, por talhão e por saca, vendas e lucro ou prejuízo | `/financeiro` | TST-DOM-01, 02, 04, 13, TST-E2E-02 a 04, 75 |
| REQ-08.3 | Preço da saca preenchido com o do estado da fazenda, pela Conab, e com o CEPEA do dia a um toque. Pedidos de 26/12/2026 | `/safras/nova` e `/safras/:id` | TST-DOM-23, 24, 25, TST-E2E-56, 57, 90, 96, 98 |
| REQ-09 | Sete estágios da lavoura, com observações, fotos e ocorrências | `/lavoura` | TST-DOM-08, TST-E2E-30, 74 |
| REQ-10.1 | Data, talhão, área colhida, sacas, quilos ou toneladas, peso da saca, sacas por hectare e preço de venda | `/colheitas` | TST-DOM-03, TST-SRV-07, 11, TST-E2E-03, 75 |
| REQ-10.2 | Comparação entre talhões e entre safras | `/colheitas` | TST-E2E-03, 04 |
| REQ-11.1 | Sete relatórios em PDF. Na demonstração, o nome do arquivo e cada página indicam dados fictícios | `/relatorios` | TST-DOM-17, 20 a 22, TST-E2E-50, 52, 53, 143 |
| REQ-11.2 | Filtro por período, fazenda, safra e talhão, com intervalo por extenso antes de gerar o PDF | `/relatorios` | TST-DOM-18, 19, TST-E2E-51, 71, 143 |
| REQ-12.1 | Celular, tablet e computador | Todas as telas | TST-E2E-40 a 48 |
| REQ-12.2 | Login, permissões por produtor e fotos privadas | `servidor`, `src/dados` | TST-SRV-01 a 18, 23 a 25, TST-E2E-13, 79, 84, 86 |
| REQ-12.3 | Backup e restauração com confirmação | `/perfil` exporta JSON ou ZIP com fotos. A [rotina externa do piloto](operacao.md) requer configuração e ensaio em produção | TST-DOM-36, TST-E2E-25, 64, 102, 116 e testes/operacao_test.py |
| REQ-12.4 | Instalação no aparelho | Botão "Instalar no aparelho" em Mais e Meu perfil, se disponível | TST-E2E-45, 46, 77 |
| REQ-12.5 | Uso sem internet, com envio depois | Todas as telas, `/envio` | TST-E2E-10 a 19, 23, 28, 60 a 65, 80 a 88 |
| REQ-12.6 | Preparado para crescer | Busca em partes, índices, listas aos poucos | TST-E2E-36, 53 |
| REQ-12.7 | Privacidade, aceite, acesso, cópia e exclusão dos dados. Revisão legal pendente | Aceite na primeira entrada, `/privacidade`, `/perfil` | TST-SRV-08, 09, 18, TST-E2E-25, 26, 29, 84 |
| REQ-12.8 | Acessar a demonstração sem conta e exigir login para o painel pessoal na web | `/` abre a apresentação. `/painel` pede acesso e `/painel?demo=1` abre a Fazenda Santa Rita somente para consulta. A demonstração mantém a sessão pessoal separada | TST-E2E-96, 100, 140 e 142 |
| REQ-12.9 | Escolher entre modo claro e escuro. Pedido de 26/12/2026 | Aparência em Mais e Meu perfil, e botão no topo no computador. Abre claro, e a escolha fica no aparelho | TST-E2E-45, 54 |
| REQ-12.10 | Visual inspirado nas cinco referências enviadas em 26/12/2026 | Barra flutuante, cartão de resultado, área colhida, faixa da semana no `/diario`, avisos e janelas | TST-DOM-10, TST-E2E-40 a 47, 55 |
| REQ-12.11 | Atualização automática do site e do APK, sem interromper um registro. Pedido de 26/12/2026 | `src/lib/versao.ts`, `android/Atualizacoes.java` | TST-E2E-46. O APK foi conferido à mão no emulador, conforme o [guia](android.md) |
| REQ-12.12 | Apresentar o app em movimento e explicar o custo por saca. Pedido de 27/12/2026 | [Apresentação](decisoes-design.md), ações com sombra, demonstração com pausa e ampliação, simulador sem perfil, custo no painel e busca em Registrar | TST-E2E-58, 59, 66 e 78 |
| REQ-13 | Básico, Produtor e Profissional, limites, vencimento e pagamentos, sem cobrança real | `/plano`, tabelas `planos` e `contas` | TST-SRV-03, 04, TST-DOM-07, TST-E2E-24, 76 |
| REQ-13.1 | Suspender novas compras e restringir instaladores e atualizações Android a compras confirmadas e vigentes da própria conta | `servidor/src/cobranca.js`, `servidor/src/conta.js`, `android/Atualizacoes.java`, `src/telas/conta.tsx` | `testes/cobranca.test.mjs`, `testes/servidor.test.mjs`, `testes/e2e/venda.py`, [canal Android](android.md) |
| REQ-14.1 | Tudo ligado ao banco, com contas automáticas, conferência dos campos e confirmação | Todas as telas | TST-DOM-09, 10, 14, TST-SRV-07, TST-E2E-01 a 05, 25, 30 a 35, 65 |
| REQ-14.2 | Simples para o produtor usar sozinho | Primeiros passos no início e botão Registrar | TST-E2E-01, 41, 44, 47, 48, 70, 73 |

## Correções da auditoria de uso

O [roteiro de regressão](../testes/e2e/auditoria.py) cobre os 20 achados de 29/12/2026. Os cenários 137 a 139 conferem a área de colheita, a confirmação de vendas, as mensagens de validação e a busca de venda e insumo. Os cenários 140 a 143 verificam sessão, simulação, orientação de acesso, navegação de consulta, datas e arquivos exportados. O [README](../README.md#conferir-depois-de-mudar) explica como executar o roteiro.

Os testes complementares verificam reentrada após perda de conexão (28, 39, 49), o menu de notebook (44), a troca de versão com formulário aberto em uma ou duas abas e a leitura de relatórios sem rede após a troca (46) e o contraste dos temas (45, 54 e 110).

## Testes bons

Estes testes falharam por um erro real do app, que foi corrigido em seguida. Foram achados no histórico de 26 e 27/12/2026. Não reduza nem exclua sem outra prova no lugar.

| Teste | O que pegou |
| --- | --- |
| TST-E2E-16 | Uma mudança atrasava a gravação, e fechar o app logo após Salvar perdia o registro |
| TST-E2E-40, 41, 48 | Letra de 10 px, área de toque pequena, texto cortado na borda calendário 16 px para fora e e-mail comprido estourando a tela do aceite com a letra em 200% |
| TST-E2E-23 | Ao sair, o Início da conta aparecia por um instante, com a pergunta da localização |
| TST-E2E-54 | Sair com duas abas abertas fazia a outra reabrir a conta |
| TST-E2E-44 | No WebKit, o Tab não chegava aos links do menu |
| TST-E2E-47 | A janela de confirmação se movia para quem pede menos movimento |
| TST-E2E-50 | Erro de ResizeObserver na tela de relatórios |
| TST-E2E-58 | A vitrine continuava animando fora da tela |
| TST-E2E-65 | Salvar durante a leitura da foto gravava o registro sem o anexo |
| TST-E2E-70 | Uma troca de texto na entrada apagou o lema da marca |
| TST-E2E-73 | O campo de quantidade da irrigação aparecia com o nome de outra atividade |
| TST-E2E-80, 81, 88 | Edição em duas abas ou dois aparelhos perdia foto ou correção, ou passava de seis fotos |
| TST-E2E-82, 85 | Descartar sem sinal ou perder a resposta do envio trazia de volta uma edição antiga |
| TST-E2E-83 | A falha no envio de uma foto segurava o registro seguinte |
| TST-E2E-84, 86 | Trocar de conta podia excluir a conta errada ou limpar registros por enviar |
| TST-E2E-87 | Uma atualização interrompida deixava de buscar os dados do outro aparelho |
| TST-E2E-104, 109 | O retorno da edição perdia a categoria e a mudança de semana mantinha um filtro de data invisível |
| TST-E2E-115 | A pergunta de localização cobria a confirmação do cadastro rápido |
| TST-E2E-127 | O botão de remover a quinta foto recebia o toque em Salvar |
| TST-E2E-128 | Faltava cancelar uma edição sem recuperar a alteração depois. Em 200%, o rascunho empurrava Salvar para fora da tela |
| TST-E2E-129 | Um novo registro podia usar talhões ou rascunhos de outra fazenda |

## Melhorias aprovadas em 27/12/2026

O Modo Equipe ficou de fora por decisão do pedido.

| REQ | Pedido | Onde está | Testes |
| --- | --- | --- | --- |
| REQ-15.1 | Vendas em lotes e contratos, com estoque, preço médio e confirmação de entrega acima do saldo livre | `/vendas` | TST-DOM-27, 28, 40, TST-SRV-22, TST-E2E-104, 138 |
| REQ-15.2 | Contas a pagar com vencimento, alerta e valor em sacas | `/financeiro`, `/despesas/nova` | TST-DOM-29, TST-SRV-22, TST-E2E-105 |
| REQ-15.3 | Ponto de equilíbrio e ranking de cultivares | `/painel`, `/financeiro`, `/colheitas` | TST-DOM-26, 27 |
| REQ-15.4 | Romaneio com impureza, umidade e grãos ardidos | `/colheitas/nova` | TST-DOM-31, TST-E2E-106 |
| REQ-15.5 | Fotos em despesas e colheitas | `/despesas/nova`, `/colheitas/nova` | TST-E2E-105 |
| REQ-15.6 | Chuva acumulada por talhão e por mês, com aviso de veranico | `/chuva` | TST-DOM-30, 39 |
| REQ-15.7 | Um lançamento para vários talhões, por hectare ou no total | `/diario/novo` | TST-DOM-39, TST-E2E-107 |
| REQ-15.8 | Lembretes do ciclo e várias ocorrências na mesma vistoria | `/plantios/novo`, `/lavoura/novo` | TST-DOM-32, TST-E2E-108 |
| REQ-15.9 | Registrar por voz e ditar observações. A pessoa confere o texto antes de salvar | `/registrar` e formulários. O APK usa o reconhecedor de voz do Android | TST-DOM-33, TST-E2E-123, 124 e `testes/e2e/exemplo_voz.py` |
| REQ-15.10 | Previsão de dez dias e condição para pulverizar. Usa o município da fazenda, e o painel pergunta uma vez se pode usar a localização do aparelho. Atualiza sozinha com o app aberto | `/painel`, `/tempo`, `/diario/novo` | TST-DOM-32, 37, TST-E2E-119 a 122, 125, 126 |
| REQ-15.11 | Avisos com o app fechado, no Android | Mais, no APK | TST-DOM-38, TST-E2E-124. Falta conferir em aparelho, veja BKL-22 |
| REQ-15.12 | Desfazer, semana com atrasos, foto em tela cheia e aparência Sol forte | `/diario`, fotos, Mais | TST-E2E-109 a 111 |
| REQ-15.13 | Trilha do ciclo que se toca e página do talhão | `/lavoura`, `/talhoes/:id` | TST-DOM-39, TST-E2E-112, 113 |
| REQ-15.14 | Resumo e ocorrência pelo WhatsApp. O botão de CSV informa que o arquivo inclui todas as safras | `/painel`, `/lavoura`, listas | TST-DOM-34, 35, TST-E2E-114 e 143 |
| REQ-15.15 | Cadastro rápido com gastos e preço da simulação, se a pessoa escolher usar o rascunho, disponível por 30 minutos na mesma aba | `/comecar` | TST-E2E-115, 118, 141 |
| REQ-15.16 | Histórico de versões dentro do app | `/novidades` | TST-E2E-117 |
| REQ-15.17 | Baixar só as tabelas que mudaram | `src/dados/armazem.ts`, `servidor` | TST-SRV-21, TST-E2E-101, 103 |

## O que o produtor pode registrar

| Módulo | Opções |
| --- | --- |
| Diário de campo | Preparo do solo, plantio, adubação, aplicação de defensivos, pragas e doenças, irrigação, chuva, tratos culturais, mão de obra, máquinas e equipamentos |
| Insumos | Sementes, fertilizantes, defensivos, tratamento de sementes, combustíveis e outros materiais |
| Despesas | Análise de solo, preparo do solo, sementes, adubação, defensivos, combustíveis, máquinas, mão de obra, colheita mecanizada, serviços terceirizados, transporte e frete, e outras despesas |
| Estágios | Emergência, desenvolvimento vegetativo, florescimento, formação de espigas, enchimento de grãos, maturação e colheita |
| Relatórios em PDF | Resumo da safra, despesas e receitas, consumo de insumos, operações realizadas, produtividade por talhão, custo por hectare e resultado financeiro |

## Como o app calcula

- **Sacas.** O app converte toneladas em quilos e divide os quilos pelo peso de cada saca. O perfil começa em 60 kg. Mudar o padrão não altera as colheitas anteriores.
- **Produtividade.** Antes da primeira colheita, a média das produtividades esperadas é ponderada pela área plantada. Depois, o app divide as sacas colhidas pela área efetivamente colhida.
- **Produção estimada.** À produção colhida, o app soma a área restante de cada talhão multiplicada pela produtividade esperada daquela safra. Marcar "Terminei a colheita deste talhão" zera a área restante, mesmo se houve perda. Uma área sem meta não entra na projeção. A estimativa fica incompleta até informar a produtividade ou concluir a colheita.
- **Custo por hectare.** O total de despesas é dividido pela área plantada.
- **Custo por talhão.** O app soma as despesas diretas e a parcela dos gastos comuns da fazenda, distribuída pela área plantada em cada safra. Sem plantio, mantém a parcela sem talhão. O rateio conserva o valor total.
- **Custo por saca.** O total de despesas é dividido pela produção estimada. Esse custo só aparece quando há produção positiva e nenhuma área por colher está sem estimativa.
- **Vendas e projeção.** A receita realizada soma os lotes de `/vendas`, com os contratos, às colheitas que têm preço próprio. A receita estimada inclui as vendas e aplica o preço previsto da safra ao que está no campo e à produção já colhida sem preço de venda.
- **Preço por estado.** O arquivo `PrecosSemanalUF.txt`, da Conab, traz o preço recebido pelo produtor, por quilo e por semana. O fluxo `precos.yml` resume o arquivo todo dia no ramo `precos`, e o app lê esse resumo. O quilo vem com duas casas, então a saca de 60 kg pode variar R$ 0,30. O app ignora preço com mais de trinta dias. Sem preço do estado, vale o do CEPEA. Com fazendas em mais de um estado, a pessoa escolhe.
- **Preço do CEPEA.** O Indicador do Milho ESALQ/BM&FBovespa vale para Campinas (SP), em saca de 60 kg, e sai nos dias úteis. O app converte para o peso da saca do perfil e ignora preço com mais de dez dias. Uma safra já salva só muda quando a pessoa toca no botão.
- **Resultado estimado.** O app subtrai as despesas da receita projetada. Quando falta preço ou produtividade para concluir a projeção, indica o dado ausente. Perda total confirmada significa zero sacas e prejuízo igual aos gastos.
- **Estoque.** Saldo inicial mais compras lançadas nas despesas, menos o consumo no diário. Atividades planejadas só descontam estoque depois de marcadas como feitas.
- **Contas a pagar.** Entram nos gastos desde o lançamento, pagas ou não. O valor combinado em sacas é só informativo.
- **Confirmação de entrega.** O saldo livre desconta as vendas e os contratos da fazenda e safra. Uma entrega acima desse saldo exige confirmação. Cancelar preserva os campos e não lança receita. O contrato com entrega futura pode ser registrado antes da colheita.
- **Ponto de equilíbrio.** Custo por hectare dividido pelo preço médio da saca. Se o volume vendido ultrapassar a produção estimada, o resultado identifica a receita excedente. A média usada no ponto de equilíbrio exclui essa parcela, calculada pelo preço médio dos lotes da mesma fazenda e safra.
- **Romaneio.** Desconta impureza, umidade e ardidos em sequência, cada um sobre o que sobrou do anterior, só no que passa do aceito.
- **Chuva.** A média da fazenda é ponderada pela área do talhão. Os dias sem chuva só contam onde já houve registro.
- **Condição para pulverizar.** Usa vento, umidade, temperatura e chuva da última previsão, se tiver menos de duas horas. É um apoio, e a bula e a medição no talhão prevalecem.
- **Relatórios por período.** As datas inicial e final entram no filtro. O financeiro mostra as operações realizadas no intervalo. O custo por hectare usa a área plantada da safra, mesmo que o plantio seja anterior ao período.

## O que foi verificado

Em 27/12/2026, a versão com e-mail e senha no Supabase saiu do projeto, porque nunca foi publicada. Os testes daquele banco saíram com ela. As mesmas regras continuam conferidas em `TST-SRV`, e os testes de navegador agora usam o servidor da Cloudflare rodando no computador. Passaram os 65 testes de cálculos e servidor, os 92 cenários principais do Chromium e os 19 dos pacotes do site e do APK, com e sem a conta do Google.

Os parágrafos seguintes registram verificações anteriores a essa mudança.

Em 27/12/2026, com as melhorias aprovadas nesse dia, passaram os 81 testes de cálculos, servidor e banco e os 93 cenários principais do Chromium. Passaram também os do pacote Android com a ponte simulada, os da conta do Google e os da demonstração.

Em 28/12/2026, o APK foi compilado e instalado no emulador Android 16. A [matriz por perfil](matriz-qa-personas.md) registra os cenários, correções e limites dessa rodada. O cadastro com confirmação usou o Firebase Auth Emulator e um servidor local.

Em 26/12/2026, passaram os 37 testes de cálculos e banco e os 66 cenários do Chromium da versão com contas. Também passaram a checagem de tipos, o lint e a geração dos pacotes local e de produção.

O ambiente local usa o servidor da pasta `servidor`, com os dados em memória. O Chromium executa os fluxos com toque simulado, teclado, perda de sinal, falhas no envio de fotos, duas abas, dois aparelhos simulados e contas distintas. A verificação de instalação cobre o manifesto, o serviço offline e a resposta a um evento de instalação simulado. A instalação pelo sistema operacional ainda exige um telefone real.

No [APK de teste](android.md), os cenários TST-E2E-90 a 92 verificam o isolamento dos perfis, a exclusão de um perfil, a abertura com preferências corrompidas, fotos e registros sem sincronização. No emulador Android 16, o APK assinado abriu a fazenda fictícia e guardou um lançamento com foto após fechar e reabrir sem rede. Também foram verificados o seletor de arquivos, o backup, o PDF, a troca de perfis e a abertura do compartilhamento do Android.

A entrada com o Google foi conferida com um servidor local no lugar do Google e do Supabase. No emulador Android 16, o app abriu o navegador, voltou sozinho, pediu o aceite, sincronizou depois do modo avião e terminou o login mesmo com o app encerrado no meio. Em 26/12/2026, uma conta Google de verdade entrou pelo servidor publicado na Cloudflare, gravou registros e uma foto de 5 MB e foi excluída. Falta repetir o login completo com o APK em um celular físico.

Na demonstração em execução no computador, uma nova sessão entrou na Fazenda Santa Rita, confirmou duas safras e três talhões, baixou o resumo da Safrinha 2025/2026 sem internet e reabriu o painel offline. No exemplo, R$ 439.680,00 em vendas menos R$ 187.800,00 de despesas resultaram em R$ 251.880,00. A reconexão terminou sem erros no navegador.

O WebKit no Windows passou por verificações parciais, incluindo anexos sem conexão, restauração, geração de PDFs e texto ampliado. Na primeira sincronização de 4.500 registros, uma execução de diagnóstico levou cerca de 69 segundos, acima do limite de 40 segundos do teste. Alguns cenários que simulam falhas de rede não interceptaram requisições no WebKit com o serviço offline ativo. Os testes no iPhone continuam pendentes.

## O que ficou para depois

| BKL | Pendência | Por quê |
| --- | --- | --- |
| BKL-01 | Conferir o logotipo com o da proposta | A espiga foi redesenhada, mas o arquivo da proposta não veio junto |
| BKL-03 | Revisar a política de privacidade e informar o responsável | O texto é um rascunho |
| BKL-04 | Homologar preço e pagamento em produção | A integração Mercado Pago, o plano de 30 dias e o ensaio local estão preparados em `docs/lancamento/ativacao.md`. Ainda faltam aprovação comercial, credenciais e ensaio de homologação.
| BKL-05 | Testar em aparelhos Android físicos | As verificações usam emulador Android 16 e navegadores com toque e tamanhos de tela simulados |
| BKL-13 | Encerrado: pedir novo aceite quando a política mudar | A versão dos termos agora é comparada no acesso comercial e o servidor aceita a nova versão apenas após o aceite.
| BKL-14 | Medir a sincronização em aparelhos reais com milhares de registros | O app agora baixa só as tabelas que mudaram. A primeira busca ainda traz tudo |
| BKL-15 | Entrar com o Google em um celular físico | O servidor e o cadastro no Google estão no ar. O login completo pelo APK só foi feito com um Google simulado |
| BKL-21 | Pedir ao Google a verificação da marca | Até lá, a tela do Google mostra `camsaudiovisual.workers.dev` no lugar de MilhoGestor |
| BKL-20 | Levar as fotos para o R2, restaurar uma conta e criar uma cópia de segurança fora da Cloudflare | O plano gratuito dá 5 GB para todas as contas juntas. O R2 pede cartão |
| BKL-18 | Pedir autorização ao CEPEA antes de cobrar pelo app | Os dados têm licença CC BY-NC 4.0, sem uso comercial. A exceção do quadro para outros sites precisa ser confirmada com eles |
| BKL-22 | Conferir em Android físico a câmera, o compartilhamento, a transcrição por voz, o GPS, os avisos em segundo plano e os arquivos | O emulador permite testar permissões, câmera virtual, abertura dos serviços e arquivos. O comportamento do fabricante e os sensores reais ainda exigem aparelho |
| BKL-25 | Ativar o cadastro com senha e validar a entrega de e-mail | A integração local passou. Falta a [configuração de produção](acesso-email.md), incluindo a migração 0003 |
| BKL-23 | Contratar o Open-Meteo ou trocar de fonte antes de cobrar pelo app | O acesso gratuito é [só para uso não comercial](https://open-meteo.com/en/terms), com menos de 10 mil consultas por dia. Os dados têm licença CC BY 4.0 |
| BKL-24 | Modo Equipe | Adiado a pedido em 27/12/2026 |
| BKL-19 | Registrar o app na [verificação de desenvolvedores do Android](https://developer.android.com/developer-verification) | O Google vai estender a regra a todos os apps em 2027. Sem o registro, instalar e atualizar o APK vai exigir o modo avançado do celular. A conta gratuita atende até 50 aparelhos |

BKL-02 e BKL-12 foram encerrados em 27/12/2026 com a retirada do cadastro por senha do Supabase. A integração de 28/12/2026 usa Firebase Authentication e está em BKL-25. A preparação comercial local de 29/12/2026 inclui oferta, checkout hospedado, webhook assinado, histórico de pedidos, exclusão pública, roteiro de piloto e materiais em `docs/lancamento`. Nenhuma venda real foi ativada.
