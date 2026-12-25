# Histórico de atualizações — Minha Escala

Este é o campo dedicado às atualizações do aplicativo. Cada compilação recebe uma
versão nova e entra aqui com o que mudou, evidenciando a evolução do projeto.

**Regra de versão:** correções sobem o último número (1.0.0 → 1.0.1), novidades sobem
o número do meio (1.0.0 → 1.1.0) e mudanças grandes sobem o primeiro (1.0.0 → 2.0.0).
O APK de cada versão publicada fica na
[página de versões](https://github.com/i3ieel/minha-escala/releases).

---

## [1.5.0] — 24 de dezembro de 2026

### Adições
- Aviso instantâneo de atualização: quando uma versão nova é publicada no GitHub, a notificação chega na barra do celular na hora, mesmo com o aplicativo fechado há dias (servidor no Cloudflare + Firebase). A verificação de 15 minutos continua como reserva.
- Anotação com calendário: ao escrever uma anotação, escolha no calendário o dia em que ela vai valer.

### Melhorias
- Limpeza interna: removido código antigo sem uso (login local antigo, expo-crypto, importações/estilos/imagens mortos, configuração duplicada e fluxo antigo de publicação), sem mudar nada do que você usa.

### Tutorial das novidades
- atualizacao: O aviso de nova versão agora também chega instantâneo na barra de notificações, mesmo com o aplicativo fechado. Aqui nas Configurações você continua vendo a versão e pode verificar na hora.
- anotacoes: Ao adicionar ou editar uma anotação no detalhe do dia, o calendário do editor deixa escolher o dia em que ela vai valer.

---

## [1.4.2] — 24 de dezembro de 2026

### Melhorias
- Anotação mais confortável de escrever: o editor abre em uma folha larga acima do teclado, as frases se ajustam à largura da tela e o texto escrito continua visível junto dos botões Salvar e Cancelar.
- Fechar o teclado também fecha a parte de escrever a anotação quando nada foi escrito; se houver texto, o editor continua aberto para não perder o que foi digitado.

---

## [1.4.1] — 24 de dezembro de 2026

### Melhorias
- Aviso de atualização mais confiável: verificação em segundo plano a cada 15 minutos (o menor intervalo que o Android aceita), botão para permitir o segundo plano sem a economia de bateria segurar e aviso nas Configurações se as notificações estiverem desligadas, com botão para ativar.
- Removida a opção de tornar o Minha Escala aplicativo padrão das Configurações.

---

## [1.4.0] — 24 de dezembro de 2026

### Adições
- Backup automático: suas alterações salvam sozinhas na conta, com último backup e restaurar da nuvem em Perfil e conta.
- Aplicativo padrão: opção nas Configurações para tornar o Minha Escala padrão no celular.
- Temas novos: Praia, Floresta, Espaço, Retrô, Pastel e Neon, em Tema e personalização.
- Cores próprias: escolha as cores de trabalho, folga, feriado e data extra.
- Efeito de vidro: calendário e cards transparentes sobre o fundo, com opção de ativar e desativar.
- Foto com moldura: molduras Dourada, Festiva ou Simples sobre sua foto de fundo.
- Feriados estaduais: usando a cidade e o estado do clima, o feriado do seu estado aparece no calendário e no detalhe do dia.
- Compartilhar e exportar: ícone ao lado da engrenagem para compartilhar imagem ou texto do mês e exportar PDF.
- Anotações no dia: pontinho discreto no dia anotado e anotação no detalhe, sem poluir a tela principal.

### Tutorial das novidades
- backup: Em Perfil e conta, o backup automático salva suas alterações sozinho na conta. Aqui você liga, desliga e restaura da nuvem.
- padrao: Nas Configurações, Aplicativo padrão abre os ajustes do Android para tornar o Minha Escala padrão no celular.
- temas: Em Tema e personalização chegaram temas novos: Praia, Floresta, Espaço, Retrô, Pastel e Neon.
- cores: Aqui você escolhe suas cores próprias de trabalho, folga, feriado e data extra, vendo o calendário mudar na hora.
- vidro: O efeito de vidro deixa o calendário e os cards transparentes sobre o fundo. Ligue ou desligue quando quiser.
- moldura: Com uma foto de fundo, escolha a moldura: Dourada, Festiva, Simples ou sem moldura.
- feriados: Os feriados estaduais usam a cidade e o estado do clima: o feriado do seu estado aparece no calendário e no detalhe do dia.
- compartilhar: Este ícone novo, ao lado da engrenagem, compartilha imagem ou texto do mês e exporta o PDF da sua escala.
- anotacoes: Toque num dia e, no detalhe, adicione uma anotação. No calendário fica só um pontinho discreto no dia anotado.

---

## [1.3.0] — 24 de dezembro de 2026

### Adições
- Reinício depois de atualizar: ao instalar a nova versão, o aplicativo fecha e abre de novo sozinho, já atualizado, mostrando o que mudou.
- Aviso de atualização em segundo plano: mesmo sem abrir o aplicativo por muito tempo, a notificação de nova versão aparece na barra do celular (permissão pedida no primeiro uso, uma vez por versão).

### Melhorias
- Opacidade por botões prontos: 60%, 75%, 90% e 100%, animados com anel luminoso igual aos círculos da página inicial, seguindo as cores do tema.

### Tutorial das novidades
- opacidade: A opacidade agora é por botões prontos: toque em 60%, 75%, 90% ou 100% e veja na prévia como fica sobre sua foto. O botão escolhido acende com anel luminoso.
- atualizacao: Quando sair uma versão nova, o aviso aparece na barra de notificações mesmo sem abrir o aplicativo. Depois de atualizar, ele fecha e abre de novo sozinho, já na versão nova.

---

## [1.2.3] — 24 de dezembro de 2026

### Melhorias
- Configurações mais simples: Atualização e Como usar viraram cards menores, lado a lado no final da página.
- Personalização sem travadas: deslize da opacidade liso, topo firme ao trocar entre fundo do tema e minha foto, e o card de opacidade só aparece com Minha foto.
- Voltar das opções de tema/fundo para as Configurações sem piscar as informações.
- Extras mais direto: removida a opção rápida de marcar o dia atual; datas extras são adicionadas manualmente.
- Troca de escala sem piscada no calendário, só uma transição bem discreta.

---

## [1.2.2] — 24 de dezembro de 2026

### Melhorias
- Ordem certa da atualização: primeiro o card de nova versão ao abrir, com aviso na barra de notificações; o card "O que mudou" só aparece depois de instalar a nova versão.
- Aviso de nova versão automático ao abrir e em segundo plano, sem precisar buscar nas Configurações.
- Card de nova versão menor, com rolagem para ver todas as informações.
- Tutorial protegido: não fecha mais o aplicativo, sem telas sobrepostas, inclusive abrindo pelas Configurações.

---

## [1.2.1] — 24 de dezembro de 2026

### Adições
- Opacidade do calendário: deixe o cartão do mês mais transparente para enxergar a foto ou o fundo do tema, sem perder a leitura.
- Animações do tema sobre a foto: escolha se a neve e os efeitos do tema continuam aparecendo sobre sua foto de fundo.
- Card "O que mudou": depois de atualizar, o app mostra as adições e melhorias da versão, com tutorial das funções novas.

### Melhorias
- Tutorial sem saltos: botão Pular livre, cada passo já entra enquadrado e a transição entre tópicos é suave, sem piscar nas Configurações.
- Opacidade com prévia real: deslize vendo o mini calendário sobre sua foto/fundo, sem travar nem pular.
- Atualização ao abrir o aplicativo: card direto da nova versão com Atualizar/Mais tarde, download dentro do app com progresso real, card para instalar por cima e aviso na barra de notificações do celular.
- Trocar o fundo para uma foto não faz mais o topo do aplicativo saltar.

### Tutorial das novidades
- opacidade: Este controle novo ajusta a opacidade do calendário: deslize para ver mais a foto/fundo ou mais leitura, vendo a prévia real na hora. Os números nunca somem.
- animacoes-foto: Aqui você escolhe se as animações do tema (neve, faíscas…) continuam sobre a sua foto de fundo ou se fica só a foto limpa.

---

## [1.2.0] — compilação de teste (não publicada)

### Adições
- Opacidade do calendário: deixe o cartão do mês mais transparente para enxergar a foto ou o fundo do tema, sem perder a leitura.
- Animações do tema sobre a foto: escolha se a neve e os efeitos do tema continuam aparecendo sobre sua foto de fundo.
- Card "O que mudou": depois de atualizar, o app mostra as adições e melhorias da versão, com tutorial das funções novas.

### Melhorias
- Tutorial mais suave: botão Pular livre, enquadramento melhor de cada parte e sem piscar nas Configurações.
- Trocar o fundo para uma foto não faz mais o topo do aplicativo saltar.

### Tutorial das novidades
- opacidade: Este controle novo ajusta a opacidade do calendário: deslize para ver mais a foto/fundo ou mais leitura. Os números nunca somem.
- animacoes-foto: Aqui você escolhe se as animações do tema (neve, faíscas…) continuam sobre a sua foto de fundo ou se fica só a foto limpa.

> **Registro de lançamento (regra permanente):** toda release no GitHub
> leva as seções **Adições**, **Melhorias** e, quando houver função nova
> com tutorial próprio, **Tutorial das novidades** (uma linha por função,
> `chave: texto`). O aplicativo lê esse registro depois de atualizar
> para montar o card "O que mudou" e o tutorial das novidades.
> Versão só de correções leva só **Melhorias**, sem tutorial inventado.

---

## [1.1.0] — em preparação (janeiro de 2027)

Próxima compilação, já implementada e em verificação:

- **Transição de mês suave** — sem folha/virada: o mês desliza na direção
  das setas com fade e leve escala, na linguagem das animações do app.
- **Abertura rápida** — o aplicativo abre direto no calendário, sem tela de
  carregamento, e sincroniza conta, dados e clima em segundo plano.
- **Alinhamento dos dias** — dias alinhados na troca de mês, sem pulinho.
- **Círculos que acendem** — Escala, Extras, Resumo, Horas e Clima ganham um anel
  luminoso na cor de cada um quando o painel está aberto.
- **Ícone novo** — sol dourado e lua sobre o calendário da escala (turnos dia e noite),
  com a sequência 6 dias de trabalho e 3 de folga desenhada nos dias.
- **Tutorial guiado completo (16 passos)** — tela escurece e destaca em
  dourado pulsante exatamente a parte explicada, com etiqueta “Você está
  vendo”, cartão animado e texto curto: calendário, Escala, cores, setas/Hoje,
  Extras, Resumo, Horas, Clima, legenda/detalhe e Configurações. Aparece ao
  instalar/reinstalar e ao sair da conta e conectar de novo, com boas-vindas
  de novo usuário ou de retorno; **Pular** sempre visível e rever em
  Configurações → “Como usar”.
- **Voltar do Android** — gesto/botão voltar retorna à página anterior em
  qualquer tela (fecha painel/tutorial antes); só fecha o app sem anterior.
- **Animações em tudo** — telas, menus, painéis, cards, login e troca de
  tema/modo escuro com fade/deslize/escala suaves, padrão para futuras telas.
- **Atualização dentro do aplicativo** — quando uma versão nova é lançada
  no GitHub (versões/releases), um card pequeno animado avisa no próprio aplicativo.
  Tocando em **Visualizar**, aparecem as informações da atualização e o
  aviso de que não atualizar pode causar mau funcionamento; em
  **Atualizar agora**, o download acontece ali mesmo, com a barrinha
  seguindo o download real (porcentagem e MB de verdade, com
  **Cancelar**); ao concluir, um card pergunta se quer instalar e o
  Android pede a confirmação final — na primeira vez, também a
  permissão para o Minha Escala instalar aplicativos. **Depois**
  dispensa aquela versão (ela não volta a avisar; só uma ainda mais
  nova avisa). Conta e dados são mantidos, sem precisar ir ao site ou
  ao GitHub para atualizar.
- **Aviso de nova versão** — além do card no aplicativo, uma notificação
  na barra do Android avisa da versão nova (permissão pedida uma vez;
  verificação em segundo plano), e Configurações mostra a versão atual
  com botão **Verificar agora**.
- **Fundo com sua foto** — em Tema e personalização, escolha fundo do
  tema ou uma foto da galeria, com véu ajustável para manter a leitura;
  os temas continuam valendo nas cores.
- **Loja do Gabriel** — o site de download virou uma loja de aplicativos com busca,
  avaliações e comentários com login Google.

## [1.0.0] — 17 de dezembro de 2026

Primeira versão oficial para baixar:

- **Login oficial com Google** — seletor de contas do Android, além de e-mail e senha,
  criação de conta e recuperação de senha.
- **Dados na nuvem** — escala, extras, horas, tema, cidade do clima e lembretes salvos
  na conta (Firebase) e sincronizados automaticamente; sessão lembrada ao reabrir.
- **Calendário completo da escala** — escalas 5x2, 6x1, 6x2, 6x3, 4x2, 2x2 e 12x36,
  grade fixa de 42 dias, feriados nacionais automáticos e datas extras com selo "EXTRA".
- **Círculos Escala, Extras, Resumo, Horas e Clima** — painéis suaves abaixo dos ícones;
  mini-calendários e mini-relógios para escolher datas e horários sem digitar.
- **Horas de trabalho** — entrada, saída (inclusive noturna) e pausa de almoço, janta
  ou ceia, com horas líquidas por dia, semana e mês.
- **Clima nas folgas** — previsão de 16 dias com todas as 5.571 cidades do Brasil
  embutidas no aplicativo, instantâneas e offline.
- **Temas festivos com cenário animado** — Natal, Ano Novo, Carnaval, Páscoa,
  Festa Junina e Halloween, com modo escuro próprio de cada tema.
- **Legenda sempre visível** ao lado do detalhe do dia, hoje sempre selecionado ao abrir
  e saudação festiva animada letra a letra.
- **Lembretes** na véspera do trabalho e da folga e **backup** exportável em JSON.
- **Página oficial de download** publicada:
  https://minha-escala.bieelsilva2020.workers.dev/

### Rodadas de construção até a 1.0.0 (dezembro de 2026)

- Primeira compilação nativa completa, sem cortes, a partir da versão web.
- Correções de painéis, halo do dia selecionado e banner festivo.
- Mini-calendários e mini-relógios nativos; pausas simplificadas.
- Cidades do clima embutidas (fim da espera na busca).
- Legenda fixa, hoje selecionado, cores de folga mais claras e cenários festivos animados.
- Virada de página do mês e botão "Hoje" verde e dourado.
- Login oficial com Google e dados na nuvem — testado e aprovado no aparelho.
