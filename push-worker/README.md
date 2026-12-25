# Avisos instantâneos de atualização

Worker do Cloudflare (`minha-escala-push`) que guarda os aparelhos
registrados (KV `PUSH_TOKENS`) e, quando uma versão nova é publicada
no GitHub, manda a notificação para todos via Firebase Cloud Messaging
(entrega do Expo Push Service sobre o FCM).

- `POST /register` — o aplicativo registra o token do aparelho.
- `POST /notify` — chamado pelo fluxo de publicação do GitHub com o
  segredo `NOTIFY_SECRET` (o mesmo guardado nos secrets do repositório
  como `PUSH_NOTIFY_SECRET`); corpo `{ "version": "1.5.0" }`.

Para a entrega funcionar, a chave de serviço do Firebase (FCM V1)
precisa estar configurada nas credenciais do projeto no Expo
(Project settings → Credentials → Android → FCM V1 service account key).
Sem ela, o registro acontece, mas o Firebase não entrega o aviso; a
verificação de 15 minutos dentro do aplicativo continua avisando.
