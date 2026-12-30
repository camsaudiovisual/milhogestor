# Ativação da venda pelo site

A preparação local não muda as contas existentes. Só habilite venda depois de aprovar a oferta, o atendimento, os textos e o ensaio completo com comprador e vendedor de teste. O cenário de trabalho é o plano **Produtor pré-pago por 30 dias**, sem débito automático. O nome técnico legado `preco_mensal` guarda o preço desse período.

## Conferir a pausa no computador

Na raiz, com Node 26 e dependências do projeto já instaladas, rode `npm run previa`. Abra [a prévia](http://localhost:4174/). A entrada com Google usa uma tela local para preencher nome e e-mail fictícios. O servidor escuta só em 127.0.0.1, mantém contas em memória, não tem credenciais do provedor e desabilita o pagamento. A prévia usa os limites propostos. O cadastro por e-mail real não faz parte desse comando. Encerre com Ctrl+C. O navegador pode manter dados locais. Use uma janela privada exclusiva e feche depois.

A [demonstração na Cloudflare](https://milhogestor.pages.dev/) usa o servidor de contas existente. O [endereço anterior](https://camsaudiovisual.github.io/milhogestor/) tem armazenamento local separado. O site demonstrativo não oferece checkout nem distribuição comercial. A compilação de venda exige uma origem HTTPS própria na raiz. Na troca de origem, perfis locais e arquivos do navegador não acompanham o domínio. Avise com antecedência, mantenha a origem antiga acessível para exportação e verifique a cópia com fotos e a sincronização antes de migrar.

## Preparar homologação isolada

1. Crie um ambiente separado de Worker, objetos, D1, Firebase, OAuth e conta de vendedor de teste. Antes de alterar qualquer banco existente, confira [operações e recuperação](../operacao.md) e [e-mail](../acesso-email.md). O fluxo antigo de publicação foi suspenso. Não o reative com as etapas de envio do APK ao GitHub.
2. Aplique as migrações em ordem até [0006](../../servidor/migracoes/0006_aceite_cadastro.sql) no D1 de homologação. A 0006 registra o aceite pendente até a confirmação do e-mail. A [0004](../../servidor/migracoes/0004_pedidos.sql) cria pedidos, estornos, divergências e vínculo com a conta. A 0005 identifica o ambiente da compra. Pedidos antigos sem ambiente comprovado exigem conferência antes de liberar o instalador. Nenhuma delas ativa preços. Mantenha `VENDAS_WEB` desligada nessa etapa. Não faça downgrade do esquema para pausar as vendas.
3. Abra a simulação com os limites abaixo **somente no ambiente isolado**. Antes de repetir em produção, levante usuários do piloto com mais de uma fazenda ou cinco talhões, defina a transição e avise. A redução de limite não apaga cadastros, mas impede novos acima da cota. Dados ainda não enviados precisam ser conciliados primeiro.

```sql
UPDATE planos SET max_fazendas=1, max_talhoes=5, preco_mensal=0 WHERE id='basico';
UPDATE planos SET max_fazendas=3, max_talhoes=30, preco_mensal=29.90 WHERE id='produtor';
SELECT id, max_fazendas, max_talhoes, preco_mensal FROM planos ORDER BY ordem;
```

4. Cadastre o domínio do site em `ORIGENS` e a URL completa, com barra final, em `RETORNOS`. Confira também o callback do servidor no Google e domínios autorizados no Firebase. Preserve o retorno do Android. Verifique se o domínio e o certificado estão sob controle do responsável.
5. Defina no Worker as variáveis abaixo, fora do frontend. Cadastre segredos apenas no cofre do ambiente. Nunca os inclua em variáveis VITE, no repositório ou em logs.

| Variável do Worker | Valor ou origem |
| --- | --- |
| SITE_VENDAS | URL HTTPS da raiz do site, terminada em barra, sem caminho adicional |
| MP_AMBIENTE | `teste` em homologação. `producao` somente no ambiente autorizado |
| MP_RECEBEDOR | ID numérico do vendedor desse ambiente, como texto |
| MP_TOKEN | Segredo de acesso da aplicação Mercado Pago correspondente |
| MP_ASSINATURA | Segredo de assinatura do webhook do mesmo ambiente |
| VENDAS_WEB | `sim` libera novas preferências. Qualquer outro valor as bloqueia. Mantenha desligado enquanto os dados bancários e a homologação não estiverem prontos. |
| ANDROID_VERSAO | Versão cadastrada no [canal privado](../android.md), por exemplo `0.1.29`. A chave correspondente é `MilhoGestor-0.1.29.apk`. |
| ANDROID_APK_TESTE, ANDROID_APK | Vínculos R2 distintos para teste e produção. Não são URLs ou segredos. Com o provedor configurado, a prontidão e o checkout verificam a presença do arquivo no ambiente correto. |
| LOGIN_EMAIL | `sim` faz a verificação de prontidão exigir FIREBASE_API_KEY quando houver login por senha |

6. No painel de integrações do Mercado Pago, configure **Webhooks**, evento Pagamentos, para o caminho HTTPS `/pagamentos/mp` do Worker de homologação. Confira a URL efetivamente entregue, com `type=payment` e `data.id`. Não use IPN. O Worker verifica a assinatura e o horário da mensagem, consulta a transação e confere recebedor, referência, ambiente, valor e moeda. O retorno do navegador não comprova pagamento.
7. Configure as variáveis de compilação no processo de build. O projeto ignora arquivos .env locais no build. Use `npm run site` e entregue apenas `dist-site` ao ambiente de homologação autorizado. A publicação atual de demonstração e o APK direto não recebem essas variáveis de venda automaticamente.

| Variável pública | Finalidade |
| --- | --- |
| VITE_COMERCIAL | `sim` desliga integrações de clima e preços externos na edição comercial |
| VITE_VENDAS_ATIVAS | Somente `sim` habilita a oferta. A conta ainda depende da permissão de venda do Worker. |
| VITE_PRECO_PRODUTOR_CENTAVOS | `2990` para o cenário proposto. Obrigatório quando a oferta está habilitada. |
| VITE_LOGIN_GOOGLE, VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY | `sim`, origem HTTPS do Worker e chave pública indicada no [README](../../README.md). Não há banco Supabase. |
| VITE_LOGIN_EMAIL | `sim` somente com Firebase configurado e confirmação, recuperação e exclusão verificadas |
| VITE_RESPONSAVEL, VITE_IDENTIFICACAO | Nome do fornecedor e identificação pública aprovada, incluindo documento e endereço comercial adequados |
| VITE_CONTATO_PRIVACIDADE, VITE_SUPORTE | E-mails reais e monitorados. Os endereços de teste da prévia não podem ir ao ar. |
| VITE_WHATSAPP | Opcional. Número comercial autorizado com 55 e DDD, só dígitos |

8. Verifique resposta 200 da raiz e das rotas `/plano`, `/privacidade`, `/termos` e `/excluir-conta` em navegação direta. Confira `_headers`, `_redirects`, HTTPS, cache do service worker, CSP e o bloqueio de incorporação em sites terceiros. Se a hospedagem não aplicar esses arquivos, defina os cabeçalhos e a reescrita no provedor. Verifique `/readyz` e `/healthz` no Worker. A sonda não substitui uma compra nem o login real.

O download usa a origem de `VITE_SUPABASE_URL`. Nunca configure uma URL pública do APK. A sessão e a compra da própria conta são verificadas tanto em `/android/versao` quanto em `/android/download`.

## Critérios de liberação

- Confirmar que a página, a FAQ, os artefatos de CI e o armazenamento não expõem um instalador. Sem sessão, a API deve recusar com 401. Com sessão, perfis gratuitos, planos concedidos manualmente, aprovações de outro ambiente ou de outra conta, cancelamentos, estornos e pedidos vencidos devem receber 403.
- Abrir o app com um pedido pago e a venda pausada. Validar a versão, o download privado e a instalação por cima da versão anterior. Encerrar a sessão em um dos aparelhos deve bloquear o token daquele aparelho, preservando o outro.

- Criar duas contas de teste distintas. Abrir o Básico e conferir que é possível salvar uma fazenda e cinco talhões. Confirmar a recusa do sexto, mantendo os dados existentes. Conferir acesso offline e envio de foto depois da reconexão.
- Fazer uma compra de teste com os meios disponíveis ao vendedor. Conferir Pix e cartão **separadamente**, incluindo tarifas e disponibilidade. Não anunciar um meio antes dessa confirmação. O checkout é hospedado pelo Mercado Pago. O site não recebe os dados do cartão.
- Testar abandono, recusa, pagamento pendente e aprovação após fechar o navegador. Ao aprovar, verificar histórico, acesso no segundo aparelho e vencimento no 30º dia, contando a data da aprovação em Brasília. Não aceitar uma tela de sucesso como prova. Verificar também se uma notificação repetida não concede dias extras.
- Confirmar que o acesso volta ao Básico no vencimento e em um estorno. Fazer nova compra após vencer e confirmar que uma notificação da anterior não revoga a seguinte. Uma contestação ou estorno parcial exige conferência humana.
- Conferir suporte, cancelamento, desistência, recibo, emissão fiscal, política de retenção e cópia segura das informações obrigatórias. Excluir a conta apaga seus pedidos no D1 em cascata. Antes de vender, definir com os responsáveis fiscal e jurídico quais documentos precisam permanecer em sistema separado.
- Validar o [ensaio de recuperação](../operacao.md), inclusive reprocessar exclusões e reconciliar o plano com o extrato do provedor antes de reabrir um banco restaurado. Confirmar alarmes de falha e ausência de backup.
- Somente após aprovação do responsável, repetir a configuração com credenciais reais no destino definitivo. Usar `VENDAS_WEB=sim` por último. Acompanhar a primeira venda diretamente com o cliente.

## Conferência e pausa

No início do piloto, confronte diariamente as transações do vendedor com os pedidos. Confira também compras pagas que não chegaram ao Worker. Uma referência desconhecida pode indicar conta já removida. Não exponha dados pessoais em chamados ou relatórios públicos.

```sql
SELECT estado, count(*) AS total FROM pedidos GROUP BY estado;
SELECT pedido_id, pagamento, motivo, criado_em FROM divergencias WHERE resolvido_em IS NULL;
SELECT id, pagamento, criado_em, expira_em, estado FROM pedidos
 WHERE estado='revisao' OR (estado='aberto' AND expira_em < strftime('%Y-%m-%dT%H:%M:%fZ','now'));
```

Em divergência, verifique o extrato autenticado e a conta correta antes de corrigir ou devolver. Não dê acesso por comprovante enviado em mensagem. Reenvie a notificação pelo provedor quando disponível. Pagamentos atrasados podem exigir tratamento manual. Registre a decisão e o motivo em canal restrito. O fechamento de uma divergência exige resolver o pedido correspondente. Não apague o histórico para liberar outra compra.

Para pausar, preserve os segredos, o ambiente do provedor, o webhook e o bucket de compras existentes. Mantenha `VENDAS_WEB` desligado e `VITE_VENDAS_ATIVAS` ausente ou diferente de `sim` na compilação seguinte. O checkout desaparece da interface. Links já emitidos podem continuar válidos por até 24 horas. Confira pendências, preserve direitos pagos e avise os clientes. Não reative a versão com clima ou cotações não autorizadas em um canal comercial.

## Fontes técnicas

[Preferências](https://www.mercadopago.com.br/developers/pt/reference/preferences/_checkout_preferences/post) · [Webhook e assinatura](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro-preferences/payment-notifications) · [Consulta da transação](https://www.mercadopago.com.br/developers/pt/reference/payments/_payments_id/get) · [Termos do Open-Meteo](https://open-meteo.com/en/terms)
