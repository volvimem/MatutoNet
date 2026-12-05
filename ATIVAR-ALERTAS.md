# Ativação no Firebase do MatutoNet

Os avisos internos funcionam com o histórico já usado pelo app. A rotina diária considera o horário de São Paulo. Mensalidades sem baixa desde o primeiro vencimento entram como pendentes. Antes de ativar o envio, confira no Controle alguns clientes antigos e registre pagamentos feitos fora do aplicativo.

## Push em segundo plano

1. No projeto Firebase `matutonett`, confira o plano de faturamento e aprove eventuais custos de Cloud Functions e Cloud Scheduler antes de publicar.
2. Confira as regras existentes do Realtime Database. O ramo `internoAlertasV1` precisa negar leitura e escrita a todos os clientes, inclusive autenticados. As funções usam o Admin SDK. Uma permissão ampla na raiz também dá acesso aos descendentes. Preserve o acesso por titular nos ramos existentes e teste o bloqueio no simulador antes da implantação.
3. Em Configurações do projeto → Cloud Messaging → Certificados Web Push, gere ou localize o par de chaves. Copie **apenas a chave pública** para o parâmetro `MATUTONET_VAPID_PUBLICA` solicitado na implantação. Confirme que a API FCM Registration está ativa.
4. Com Node 22 e uma conta autorizada no Firebase CLI, execute `npm install --prefix functions` e `firebase deploy --only functions:cobrancas --project matutonett` na raiz do repositório. A rotina diária é criada para 08h15.
5. Publique os arquivos da mesma revisão no GitHub Pages. Entre com uma conta de teste, ative as notificações no aparelho e permita o envio no navegador. Crie uma mensalidade de teste vencida, feche o aplicativo e valide a entrega e o clique. No histórico, dê baixa e confira a atualização do painel. O botão de desativação remove este aparelho.
