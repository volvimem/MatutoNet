# Avisos diários no plano Spark

O GitHub Actions consulta o Realtime Database e envia pelo Firebase Cloud Messaging. O horário programado é 11h15 UTC (08h15 em São Paulo, UTC−3). O GitHub pode atrasar execuções e desativar o cron em repositórios públicos após 60 dias de inatividade. O painel interno independe dessa rotina.

## Ativação

- Mantenha o repositório público e o executor padrão ubuntu-latest. Confira se o Actions está habilitado.
- Nas configurações do Firebase, em Cloud Messaging, confirme a API FCM v1 e obtenha a chave **pública** dos certificados Web Push. Salve a chave em push-config.json somente depois de concluir os testes de acesso.
- No Realtime Database confira as regras atuais, inclusive permissões herdadas da raiz. Integre o trecho abaixo à seção rules existente. No simulador, confira se uma conta autenticada pode cadastrar e remover seus próprios aparelhos e se outras contas e visitantes têm leitura e escrita negadas. Preserve as regras de clientes, histórico e configurações.

```json
"alertasAparelhos": {
  "$uid": {
    ".read": "auth != null && auth.uid === $uid",
    "$marca": {
      ".write": "auth != null && auth.uid === $uid && $marca.matches(/^[a-f0-9-]{36}$/)",
      ".validate": "newData.hasChildren(['token'])",
      "token": { ".validate": "newData.isString() && newData.val().length >= 32 && newData.val().length <= 4096" },
      "$outro": { ".validate": false }
    }
  }
}
```

- Crie uma conta de serviço dedicada sem chaves privadas. Conceda somente leitura ao Realtime Database e permissão de envio FCM (cloudmessaging.messages.create). A leitura pode abranger o banco inteiro, embora a rotina consulte clientes e histórico somente das contas inscritas.
- Configure a federação OIDC do GitHub no Google Cloud. Restrinja o provedor aos identificadores numéricos do proprietário e do repositório, à referência refs/heads/main, ao workflow volvimem/MatutoNet/.github/workflows/avisos.yml@refs/heads/main e aos eventos schedule ou workflow_dispatch. Atribua roles/iam.workloadIdentityUser nessa conta de serviço somente ao identificador do repositório nesse provedor.
- Nas variáveis do repositório em Settings → Secrets and variables → Actions → Variables, informe MATUTONET_CONTA (e-mail da conta de serviço) e MATUTONET_WIF (nome completo do provedor). Sem MATUTONET_WIF o agendamento é ignorado.
- Execute o fluxo manualmente com o envio desmarcado para verificar a conexão. Depois publique a chave pública, inscreva um aparelho na conta de teste com uma mensalidade vencida e execute o fluxo com envio habilitado. Faça o teste antes de cadastrar aparelhos de produção, pois o envio percorre todas as contas inscritas. Verifique o aviso com o app fechado e o filtro que se abre ao tocar nele.

Documentação: [autenticação federada](https://cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines), [cobrança do GitHub Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions).
