<p align="center">
  <img src="assets/icon.png" width="140" alt="Ícone do Minha Escala: sol e lua sobre um calendário de escala" />
</p>

<h1 align="center">Minha Escala</h1>

<p align="center">
  Calendário de escala de trabalho para Android: veja de relance os dias de trabalho,
  as folgas, os feriados, as horas e o clima dos dias de descanso.
</p>

<p align="center">
  <a href="https://minha-escala.bieelsilva2020.workers.dev/"><strong>⬇️ Baixar grátis para Android</strong></a>
  ·
  <a href="https://github.com/i3ieel/minha-escala/releases">Versões no GitHub</a>
  ·
  <a href="CHANGELOG.md">Histórico de atualizações</a>
</p>

---

## O que é

O **Minha Escala** é um aplicativo Android feito para quem trabalha em escala de revezamento
(5x2, 6x1, 6x2, 6x3, 4x2, 2x2, 12x36 e outras). Você informa a escala e a data de início
uma única vez e o calendário pinta sozinho todos os dias de trabalho e de folga, mês a mês,
ano a ano — sem precisar marcar dia por dia.

## Funcionalidades

- **Calendário da escala** — grade fixa de 42 dias, semana começando no domingo, dias de
  trabalho e folga em cores claras e distintas, com transição suave ao trocar de mês.
- **Escalas prontas** — 5x2, 6x1, 6x2, 6x3, 4x2, 2x2 e 12x36, com data de início editável
  em mini-calendário (sem digitar datas).
- **Feriados nacionais** — calculados automaticamente (fixos e móveis, como Carnaval e
  Páscoa); feriado trabalhado em vermelho, nome do feriado no detalhe do dia.
- **Datas extras** — marque dias especiais com selo "EXTRA", sem revelar se é trabalho ou folga.
- **Resumo** — dias trabalhados, folgas e feriados trabalhados no mês e no ano.
- **Horas** — entrada, saída (inclusive virando a noite) e pausa (almoço, janta ou ceia),
  com horas líquidas por dia, semana e mês.
- **Clima nas folgas** — previsão de 16 dias (Open-Meteo) para planejar o descanso,
  com todas as cidades do Brasil embutidas no aplicativo, instantâneas e offline.
- **Temas festivos** — Natal, Ano Novo, Carnaval, Páscoa, Festa Junina e Halloween mudam
  cores e cenário automaticamente conforme a época, com modo escuro próprio de cada tema.
- **Conta e nuvem** — login oficial com Google ou e-mail e senha (Firebase), sessão
  lembrada, recuperação de senha e dados salvos na nuvem, sincronizados entre aparelhos.
- **Tutorial guiado** — na primeira abertura depois de instalar, destaque dourado
  na tela real ensina em detalhes escala, trabalho/folga, círculos e
  configurações, com botão Pular sempre visível. Atualizar o aplicativo não
  reexibe; apagar e instalar de novo mostra outra vez. Rever em
  Configurações → “Como usar”.
- **Atualização no aplicativo** — versão nova lançada no GitHub aparece
  ao abrir o app, num card direto com as novidades e botões
  **Atualizar** / **Mais tarde**, e também na barra de notificações do
  celular. Atualizar baixa dentro do próprio app, com barrinha de
  progresso real; ao concluir, um card pergunta se quer instalar e o
  Android confirma a instalação por cima, mantendo conta e dados.
- **Fundo personalizado** — foto da galeria ou fundo do tema, animações
  do tema sobre a foto (opcional) e opacidade do calendário com prévia
  real enquanto desliza.
- **Lembretes** — aviso na véspera do trabalho e da folga, no horário que você escolher.
- **Backup** — exportação e importação dos dados em arquivo JSON.
- **Offline** — funciona sem internet (só o clima e a sincronização precisam de rede).

<p align="center">
  <img src="docs/login.png" width="260" alt="Tela de login do Minha Escala" />
  <img src="docs/virada-de-pagina.png" width="260" alt="Virada de página do calendário" />
</p>

## Como baixar e instalar

1. Abra a **[página oficial de download](https://minha-escala.bieelsilva2020.workers.dev/)**
   ou a [página de versões do GitHub](https://github.com/i3ieel/minha-escala/releases)
   e baixe o arquivo `Minha-Escala-vX.Y.Z.apk` mais recente.
2. Toque no arquivo baixado para instalar. Se o Android pedir, permita a instalação
   de aplicativos desta fonte (é o aviso normal para APK fora da Play Store).
3. Abra o Minha Escala, entre com sua conta Google ou crie uma conta com e-mail e senha,
   escolha sua escala e a data de início — pronto.

Para atualizar, basta baixar a versão nova e instalar por cima: sua conta e seus dados
são preservados. O próprio aplicativo também avisa ao abrir quando uma versão
nova é lançada no GitHub (e na barra de notificações) e baixa e instala ali
mesmo, sem precisar voltar aqui.

## Versões e atualizações

Cada compilação do aplicativo recebe uma **versão nova**, evidenciando a evolução do projeto:

- **Correções** sobem o último número (ex.: 1.0.0 → 1.0.1);
- **Novidades** sobem o número do meio (ex.: 1.0.0 → 1.1.0);
- **Mudanças grandes** sobem o primeiro número (ex.: 1.0.0 → 2.0.0).

O que mudou em cada versão fica registrado no **[CHANGELOG.md](CHANGELOG.md)**, o campo
dedicado às atualizações, e cada versão publicada tem seu APK na
[página de versões](https://github.com/i3ieel/minha-escala/releases).

| Versão | Estado | Destaques |
|---|---|---|
| **1.1.0** | Em preparação | Transição suave de mês, abertura rápida, círculos que acendem, ícone novo (sol e lua), tutorial guiado completo, voltar do Android por histórico, animações em telas/menus/tema, atualização dentro do aplicativo |
| **1.0.0** | Atual para baixar | Login oficial com Google, dados na nuvem, calendário completo da escala |

## Tecnologia

- [React Native](https://reactnative.dev/) + [Expo](https://expo.dev/) (TypeScript)
- [Firebase](https://firebase.google.com/) Authentication + Cloud Firestore (plano gratuito)
- Login Google nativo (`@react-native-google-signin/google-signin`)
- Clima: [Open-Meteo](https://open-meteo.com/) · Cidades: base do IBGE embutida
- Compilação Android via EAS Build, automatizada pelo GitHub Actions

## Desenvolvimento

```bash
npm install
npx tsc --noEmit      # verificação de tipos
npx expo start        # servidor de desenvolvimento
```

A compilação do APK é feita na nuvem (EAS) a cada envio para a branch `main`,
pelo fluxo em `.github/workflows/build-android.yml`.

## Privacidade

Os dados da sua escala ficam na sua conta (Firebase), acessíveis somente por você
(regras do Firestore: cada usuário lê e escreve apenas o próprio registro).
O aplicativo não vende nem compartilha dados pessoais.

---

Feito com carinho para quem vive de escala. ☀️🌙
