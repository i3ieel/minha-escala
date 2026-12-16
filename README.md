# Minha Escala — app nativo (React Native + Expo)

Versão nativa Android do calendário de escala do Gabriel, completa, sem cortes
em relação à versão web: login local, calendário 6×7 começando no domingo,
escalas (5×2, 6×1, 6×2, 6×3, 4×2, 2×2, 12×36), feriados nacionais,
datas extras neutras, Horas com pausa, Clima (Open-Meteo + IBGE),
temas festivos com banner puxado, modo escuro, Configurações com
Perfil e conta, backup exportar/importar e lembretes locais na véspera.

- Nome: Minha Escala · slug: `minha-escala`
- Pacote Android: `com.gabriel.minhasescala` · versão 1.0.0 (versionCode 1)
- Expo SDK 58 · React Native 0.88 · TypeScript
- Dados 100% offline no aparelho (AsyncStorage); internet só para clima.

## Estrutura

- `App.tsx` — telas e componentes (login, calendário, painéis, configurações)
- `src/lib.ts` — temas, feriados, escalas, horas, contas, clima
- `src/notifications.ts` — lembretes locais (expo-notifications)
- `app.json` / `eas.json` — configuração do app e dos builds EAS

## Verificação feita

```bash
npm install
npx tsc --noEmit        # ok, sem erros
npx expo-doctor         # 20/20 checks
npx expo export --platform android   # bundle gerado com sucesso
```

Não foi testado em aparelho/emulador Android neste ambiente; o primeiro
teste real é instalar o APK gerado pelo EAS.

## Gerar o APK no EAS (nuvem, sem computador)

Pré-requisitos do Gabriel (só pelo celular, guiado passo a passo):
1. Conta gratuita no GitHub (github.com) para guardar o código.
2. Conta gratuita no Expo (expo.dev) para compilar no EAS.

Depois, com o código no GitHub e o projeto ligado ao Expo:

```bash
npx eas-cli@latest login
npx eas-cli@latest build:configure   # cria o projectId no app.json
npx eas-cli@latest build --platform android --profile preview
```

O perfil `preview` gera um **APK** instalável direto no celular.
O perfil `production` gera **AAB** para a Play Store.
Na primeira build o EAS cria e guarda a chave de assinatura Android —
ela fica na conta Expo do Gabriel e deve ser mantida para atualizações.
