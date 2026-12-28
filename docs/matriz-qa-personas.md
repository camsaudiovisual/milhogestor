# Matriz de testes priorizada por perfil — MilhoGestor

## Escopo aplicado

A matriz aplica os dez perfis QA do documento de personas às funções que existem no MilhoGestor. Ela prioriza risco para quem usa o app, com foco em registrar a lavoura, preservar dados, trabalhar sem sinal, decidir com números corretos e conseguir usar o produto com autonomia.

**Fontes verificadas no código:** `src/telas`, `src/dados`, `src/dominio`, `servidor`, `testes/e2e` e `docs/requisitos.md`.

**Fixture dos perfis:** `testes/fixtures/personas-qa.json`.

## Prioridade

- **P0 — bloqueia release:** perda ou duplicação de registro, sincronização incorreta, acesso indevido, cálculo financeiro errado, fluxo principal impossível ou barreira severa de acessibilidade.
- **P1 — bloqueia a adoção:** tarefa frequente exige ajuda, gera retrabalho, confunde o estado do dado ou falha em dispositivo ou conexão comum.
- **P2 — melhora a decisão:** relatório, comparação, produtividade, custos e rastreabilidade funcionam, mas precisam de clareza e consistência.
- **P3 — acabamento:** detalhes visuais, preferências e recursos de menor frequência sem impacto na tarefa principal.

## Matriz priorizada

| ID | Prioridade | Perfil | Tarefa real | Área/rota | Resultado esperado | Automação existente | Evidência obrigatória |
| --- | --- | --- | --- | --- | --- | --- | --- |
| QA-01 | P0 | João, Tereza, Samuel | Começar uma lavoura vazia | `/comecar`, `/fazendas`, `/talhoes/novo`, `/safras/nova`, `/plantios/novo` | Usuário cria fazenda, talhão, safra e plantio sem ajuda. Cada dado aparece depois no painel. | TST-E2E-01, 70, 71, 115 | Passos, tempo, ajuda solicitada e frase literal |
| QA-02 | P0 | João, Carlos, Tereza | Registrar atividade do campo | `/registrar`, `/diario/novo` | Atividade salva no talhão correto, com unidade e situação compreensíveis. | TST-E2E-02, 10, 30, 72, 73, 128, 129 | Registro reencontrado no diário |
| QA-03 | P0 | João, Carlos | Salvar sem sinal e reconectar | Todas, `/envio` | App informa que está salvo no aparelho, mantém fila e envia uma vez ao voltar a conexão. | TST-E2E-10–19, 23, 28, 60–65, 80–88 | Estado offline, fila antes/depois e ausência de duplicata |
| QA-04 | P0 | João, Júlia | Corrigir registro sem perder o original | `/diario`, detalhes do registro | Cancelar preserva o dado. Salvar altera só o campo esperado. | TST-E2E-80–82, 85, 109, 128 | Antes/depois e histórico quando disponível |
| QA-05 | P0 | João, Beatriz | Anexar fotos ao diário | `/diario/novo` | Até seis fotos ficam vinculadas ao registro. Falha em uma foto não trava os próximos registros. | TST-E2E-10, 18, 19, 60–65, 80–83, 88, 127 | Contagem de fotos, erro recuperado e registro íntegro |
| QA-06 | P0 | Rafael, Camila | Trocar propriedade ou conta | `/fazendas`, `Mais > Trocar de perfil` | Cada perfil vê somente seus dados. Troca não apaga itens pendentes. | TST-SRV-02, 05, 06, 08, 11, 15, TST-E2E-22, 28, 84, 86, 129 | Dados visíveis por conta e fila preservada |
| QA-07 | P0 | Lucas, Aline | Conferir custos e resultado | `/financeiro`, `/colheitas`, `/vendas` | Custo total, por hectare, por talhão, por saca, vendas e saldo batem com os lançamentos. Unidades ficam explícitas. | TST-DOM-01–05, 13, TST-E2E-02–04, 75, 104 | Cálculo independente e tela correspondente |
| QA-08 | P0 | Camila, Rafael | Exportar e conferir privacidade | `/relatorios`, `/perfil` | PDF/backup exporta apenas o escopo autorizado. Dados de outra conta não aparecem. | TST-SRV-08, 09, 18, TST-E2E-25, 26, 84, 86, 102, 116 | Arquivo, conta, filtros e tentativa negada |
| QA-09 | P0 | Samuel, Tereza | Completar fluxo com zoom e teclado | Todas, aceite, janelas, menu | Texto não corta, foco é visível, controles alcançáveis e confirmação não some da tela. | TST-E2E-40–48, 127, 128 | Captura em 200%, foco e tarefa concluída sem ajuda |
| QA-10 | P0 | João, Júlia | Recuperar trabalho após fechar ou atualizar | `/diario/novo`, atualização do app | Registro não some ao fechar logo após salvar. Atualização não interrompe edição. | TST-E2E-16, 34, 46, 87, 128, 129 | Estado antes/depois e console sem erro |
| QA-11 | P1 | Carlos, João | Registrar operação planejada e realizada | `/diario/novo`, `/insumos` | Planejada não reduz estoque. Realizada reduz uma vez, com quantidade e unidade corretas. | TST-E2E-02, 72 | Saldo antes/depois e texto da situação |
| QA-12 | P1 | Aline, Lucas | Comparar talhões e safras | `/`, `/financeiro`, `/colheitas`, `/talhoes/:id` | Filtros mantêm contexto. Comparação não mistura safras nem talhões. | TST-E2E-03, 04, 74, 75 | Filtros usados, números e talhão de origem |
| QA-13 | P1 | Beatriz, Rafael | Rastrear operação e ocorrência | `/diario`, `/lavoura`, `/talhoes/:id` | Usuário encontra data, talhão, fotos, estágio e descrição sem procurar em várias telas. | TST-E2E-30, 72–74 | Caminho percorrido e informação encontrada |
| QA-14 | P1 | Aline, Lucas | Gerar relatório filtrado | `/relatorios` | PDF respeita período, fazenda, safra e talhão. Título e unidade permitem leitura fora do app. | TST-DOM-17–22, TST-E2E-50–53, 71 | PDF salvo, filtros e leitura por segunda pessoa |
| QA-15 | P1 | João, Rafael | Usar previsão e localização com clareza | `/`, `/tempo`, `/diario/novo` | Pergunta de localização explica o uso. Município da fazenda continua disponível sem permissão. | TST-DOM-32, 37, TST-E2E-119–122, 125, 126 | Decisão do usuário e comportamento sem permissão |
| QA-16 | P1 | Júlia | Fazer backup e restaurar com segurança | `/perfil` | JSON e ZIP são identificados. Restauração explica substituição e preserva o que não está no arquivo. | TST-DOM-36, TST-E2E-25, 64, 102, 116 | Arquivos, confirmação e contagens antes/depois |
| QA-17 | P1 | Tereza, Samuel | Entender alertas e próximos passos | `/`, `/alertas` | Alerta informa motivo, prioridade, data e ação. Não depende só de cor ou ícone. | TST-DOM-07, 16, TST-E2E-72, 76 | Leitura literal do alerta e ação escolhida |
| QA-18 | P1 | Camila, Rafael | Usar dois aparelhos | Site e APK ou dois contextos | Registros chegam ao outro aparelho após “Tudo enviado”. Alterações em campos diferentes se juntam. | TST-E2E-05, 80–88, 93–95 | Ordem das sincronizações e resultado final |
| QA-19 | P2 | Beatriz, Lucas | Conferir colheita e produtividade | `/colheitas` | Sacas, toneladas, peso da saca, produtividade e preço ficam coerentes por talhão. | TST-DOM-03, TST-SRV-07, 11, TST-E2E-03, 75 | Conta independente e unidade mostrada |
| QA-20 | P2 | Júlia, Beatriz | Encontrar e corrigir dados incompletos | `/safras`, `/diario`, `/relatorios` | App aponta o dado que impede projeção ou relatório. Usuário sabe como corrigir. | TST-DOM-14, TST-E2E-01–05, 30–35 | Mensagem, campo apontado e recuperação |
| QA-21 | P2 | Aline, Camila | Usar celular, tablet e computador | Todas | Layout, navegação e filtros mantêm o mesmo significado nos tamanhos suportados. | TST-E2E-40–48 | Tamanho, rota e diferença observada |
| QA-22 | P2 | Samuel | Usar modo claro, escuro e contraste | `Mais`, `/perfil` | Preferência persiste no aparelho. Texto e controles continuam legíveis. | TST-E2E-45, 54 | Tema, zoom e contraste verificados |
| QA-23 | P3 | Carlos, Tereza | Usar voz para preencher | `/registrar` | Voz preenche o formulário sem salvar sozinha. Usuário revisa antes de confirmar. | TST-DOM-33, TST-E2E-123, 124 | Texto reconhecido, edição e confirmação |
| QA-24 | P3 | Aline, Beatriz | Compartilhar resumo e CSV | `/`, `/lavoura`, listas | Resumo e CSV carregam dados filtrados, unidades e período. | TST-DOM-34, 35, TST-E2E-114 | Arquivo ou compartilhamento e destinatário fictício |
| QA-25 | P3 | João, Tereza | Entender apresentação e simulador | `/apresentacao` | Demonstração pode pausar, ampliar e ser ignorada. Simulador deixa claro que não salva dados. | TST-E2E-58, 59, 66, 78 | Ação executada e entendimento declarado |

## Ordem de execução

### Lote 1 — portão de segurança e confiança

Executar QA-01 a QA-10 em Chromium com celular 390×844, conexão normal e conexão interrompida. Qualquer P0 falho interrompe a liberação.

### Lote 2 — adoção no trabalho diário

Executar QA-11 a QA-18 em celular e computador. Repetir QA-03, QA-04 e QA-18 com dois contextos limpos. Registrar tempo, ajuda e retrabalho.

### Lote 3 — decisão e acabamento

Executar QA-19 a QA-25 depois dos lotes anteriores. P2 e P3 não podem mascarar falha P0 ou P1.

## Dados de teste comuns

- Fazenda: `Boa Lua`, município `Vale`, UF `CE`, 12 ha.
- Talhões: `Norte` com 4 ha e `Sul` com 6 ha.
- Safra Verão: Norte 2 ha a 100 sc/ha, Sul 3 ha a 120 sc/ha.
- Safra Safrinha: Sul 4 ha a 90 sc/ha.
- Insumo: `NPK`, fertilizante, 110 kg após compra e 30 kg por operação realizada.
- Colheita: Norte 240 sacas a R$ 60 e Sul 320 sacas a R$ 80.
- Use somente emails da fixture. Não usar contas reais, dados de produtor real ou fotos pessoais.

## Critério de aprovação

A versão passa quando todos os P0 passam, nenhum P1 tem bloqueador, cada perfil consegue concluir suas tarefas críticas sem ajuda e toda falha registra evidência reproduzível. O resultado deve separar falha técnica, atrito de compreensão e necessidade ausente do produto.

## Revisão móvel de 28/12/2026

Revisão exploratória da versão local em janelas de 320 × 568, 375 × 700 e 390 × 844, com dados fictícios. O teste de rede usou Chromium com toque emulado e servidor local. A revisão não incluiu participantes externos nem aparelho físico.

| Fluxo | Evidência observada |
| --- | --- |
| QA-01 | O cadastro rápido concluiu três etapas. A quarta foi o plantio de 2 ha no Norte. A confirmação do cadastro agora aparece antes da pergunta sobre localização. |
| QA-02 | A busca por “chuvas” abriu Chuva. O Diário mostrou 7,5 mm em Norte. Ao mudar de semana, a seleção do dia anterior foi limpa. |
| QA-03 e QA-10 | Ao reabrir sem rede, um lançamento de 12 mm no Sul aguardava envio. Após reconectar, o servidor recebeu uma única linha. A atualização com formulário aberto foi verificada pelo TST-E2E-46. |
| QA-04 | Cancelar a edição de 7,5 para 55 mm preservou 7,5 mm e o filtro do dia. Voltar preservou um rascunho. Descartar o rascunho restaurou os valores gravados. |
| QA-05 | Em 375 × 700, tocar em (201, 654) antes removia a quinta foto. Depois, o toque salvou seis fotos. Na edição, foi possível avançar da terceira para a quarta. |
| QA-06 | Lagoa sem talhões ofereceu cadastrar o primeiro. Depois mostrou só Baixo. O rascunho de 11 mm reapareceu apenas ao retornar à Boa Lua. A troca para o perfil de exemplo mostrou Santa Rita. |
| QA-07 | A venda de 200 sacas a R$ 50 gerou R$ 10.000. Com R$ 2.100 em despesas, o saldo ficou em R$ 7.900 e o custo em R$ 10,50 por saca. A categoria continuou selecionada depois da edição. |
| QA-08 | O PDF de operações do Norte continha o plantio de 2 ha e a chuva de 13,5 mm. O ZIP do perfil tinha um JSON e cinco fotos na hora da exportação. O filtro do relatório não limita o backup do perfil. |
| QA-09 | Em 320 × 568 com texto a 200%, a confirmação de exclusão abriu com o título inteiro e foco em Cancelar. A barra do formulário e os controles de foto couberam na tela. |

## Revisão do APK no Android 16 em 28/12/2026

Marina, a PO fictícia, orientou a priorização dos cenários de campo, integridade e autonomia. Os dez perfis abaixo representam simulações. Não houve entrevistas nem medições com produtores reais. O APK foi aberto no Pixel 7 virtual `MilhoGestor-Android16`, API 36, em português. Os valores desta rodada são independentes dos exemplos do navegador.

| Perfis simulados | O que foi conferido | Resultado e correções |
| --- | --- | --- |
| João, Carlos, Júlia e Beatriz | Cadastrar Boa Lua, plantar no Norte, lançar 12 mm sem rede, tirar foto, editar para 55 mm e cancelar. Fechar e reabrir o app. | O diário manteve os 12 mm e a foto da câmera virtual. O cancelamento explícito protege o original. A ação de salvar deixou de disputar o toque com a remoção de fotos. |
| Lucas e Aline | Conferir venda de 400 sacas a R$ 50, despesa corrigida para R$ 2.100 e área de 4 ha. | O saldo foi R$ 17.900. O custo foi R$ 525/ha e R$ 5,25/saca. A categoria permaneceu na edição. |
| Camila e Rafael | Trocar para o exemplo Santa Rita, voltar, salvar PDF e CSV, exportar e restaurar o ZIP pelo seletor de arquivos. | Os perfis ficaram separados. O ZIP recuperou nove registros e uma foto. O aviso de PDF salvo passou para a página e **Compartilhar PDF** abriu no primeiro toque. **Relatórios** ganhou uma ação de voltar. |
| Tereza e Samuel | Aumentar a fonte do sistema, ler saldo, atalhos e menu. | A 200%, cinco rótulos ultrapassavam o próprio controle. Após a correção, os quatro atalhos e as cinco abas couberam. O saldo ficou legível. Confira [como repetir](android.md#repetir-a-revisão-no-android-16). |
| João e Júlia | Adiar a atualização, reabrir, verificar manualmente e atualizar o APK de teste de 0.1.0 para 0.1.1 com a mesma assinatura. | O pedido que voltava a cada abertura passou a aguardar uma hora. A consulta manual continuou disponível. A atualização local preservou o registro e a foto. |

As permissões de localização e notificações foram negadas e depois concedidas. A previsão usou coordenadas simuladas de Fortaleza. O reconhecimento de voz e o compartilhamento de foto e PDF abriram e foram cancelados sem gravar fala ou enviar arquivos.

### Cadastro opcional com confirmação

Em um APK de teste separado, o cadastro sem confirmação ficou bloqueado. Após usar o link local, foi possível aceitar os termos, reabrir sem rede, reconectar, sair e entrar novamente. O APK temporário foi removido. O emulador mantém a versão local com os perfis de teste.

No navegador, os cenários 131 a 133 também cobriram reenvio, segundo aparelho, renovação de sessão, recuperação de senha, exclusão e conflito com a identidade do Google. O teste do servidor verificou que a senha errada preserva a foto, que a migração conserva uma conta antiga e que a exclusão pode continuar se o D1 falhar. Consulte o [guia de cadastros](acesso-email.md).

### Resultado e limites

Passaram 207 execuções automatizadas, contando cada pacote separadamente. Foram 77 testes do Node, 9 de operação e 121 execuções no Chromium. Dessas 121, foram 95 da suíte principal, 5 do pacote Android local, 7 da demonstração, 8 com Google simulado e 6 com Firebase Auth Emulator. As verificações manuais acima ficam fora da contagem. Tipos, lint e compilação do APK passaram.

O teste usou um dispositivo virtual. Faltam a verificação de sensores, ditado, entrega de avisos em segundo plano, instalação da versão pública e entrada com Google em Android físico. A confirmação por e-mail real exige a configuração do Firebase e a publicação da integração. O Modo Equipe permanece adiado.
