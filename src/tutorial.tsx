// Tutorial guiado aprovado na prévia tutorial-previa.png: a tela real
// escurece, o elemento da vez fica aceso com contorno dourado e o cartão
// branco explica detalhadamente o que fazer e o que cada coisa significa.
// Visual idêntico ao da prévia: "N de 4", título, texto, Pular sempre
// visível, bolinhas de progresso e Próximo/Entendi. Regra de exibição
// (no App.tsx): aparece na primeira vez que esta instalação é aberta —
// primeira instalação ou apagar e instalar de novo — e nunca numa
// atualização do aplicativo. Pular fica visível em todos os passos.
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import type { Palette } from './lib';

export interface TutorialRect { x: number; y: number; width: number; height: number }

export const TUTORIAL_STEPS = [
  {
    title: 'Configure sua escala',
    text:
      'Toque no círculo Escala, destacado em dourado, para abrir a configuração.\n\n' +
      '1. Escolha o formato da sua escala: 5×2, 6×1, 6×2, 6×3, 4×2, 2×2 ou 12×36. ' +
      'O primeiro número é quantos dias você trabalha seguidos e o segundo, quantos dias folga seguidos. ' +
      'Na 12×36, você trabalha um dia e descansa no dia seguinte.\n\n' +
      '2. Depois toque em “Primeiro dia de trabalho da escala” e selecione no calendário a data em que a sua escala começa (o primeiro dia de trabalho do ciclo).\n\n' +
      'Pronto: o aplicativo calcula sozinho todos os dias de trabalho e de folga dos próximos meses. ' +
      'Se você errar o formato ou a data, é só voltar aqui e corrigir — o calendário se ajusta na hora.',
    placement: 'bottom' as const,
  },
  {
    title: 'Trabalho e folga',
    text:
      'Este é o calendário do mês. Cada quadradinho é um dia:\n\n' +
      '• Cor mais forte (verde): dia de trabalho.\n' +
      '• Cor mais suave (verde escuro): dia de folga.\n' +
      '• Vermelho forte: feriado que caiu em dia de trabalho.\n' +
      '• Vermelho claro com borda tracejada: feriado que caiu na sua folga.\n' +
      '• Selo “EXTRA”: uma data especial que você mesmo marcou.\n' +
      '• Dia apagado e tracejado: antes do início da sua escala, não entra na contagem.\n\n' +
      'Toque em qualquer dia para ver os detalhes dele logo abaixo do calendário: se é trabalho ou folga, ' +
      'se tem feriado, data extra e a previsão do tempo. Use as setinhas ‹ › para trocar de mês e o botão “Hoje” para voltar ao mês atual.',
    placement: 'top' as const,
  },
  {
    title: 'Tudo nos círculos',
    text:
      'Toque em um círculo para abrir o painel dele logo abaixo; o círculo aberto fica aceso. Toque em outro para trocar de painel.\n\n' +
      '• Escala: escolher o formato da escala e a data de início.\n' +
      '• Extras: marcar e remover datas especiais suas (elas ganham o selo EXTRA e não viram feriado).\n' +
      '• Resumo: quantos dias de trabalho, folgas, feriados trabalhados e datas extras no mês e no ano.\n' +
      '• Horas: informar entrada, saída e pausa (almoço, janta ou ceia) para ver as horas líquidas por dia, semana e mês.\n' +
      '• Clima: escolher seu estado e sua cidade (ou usar sua localização) para ver a previsão do tempo nos próximos 16 dias, com destaque para as folgas.',
    placement: 'below' as const,
  },
  {
    title: 'Configurações aqui',
    text:
      'Toque na engrenagem, no canto superior direito, para abrir as Configurações:\n\n' +
      '• Perfil e conta: seus dados, backup e opções da conta.\n' +
      '• Tema e personalização: cores das festas do ano e modo escuro.\n' +
      '• Lembretes: aviso na véspera, para você saber se amanhã é trabalho ou folga.\n' +
      '• Como usar: rever este tutorial quando quiser.\n\n' +
      'Este tutorial aparece só na primeira vez que o aplicativo é aberto depois de instalado. ' +
      'Se você concluir ou tocar em Pular, ele não aparece de novo nesta instalação — e atualizar o aplicativo também não faz ele voltar. ' +
      'Ele só aparece outra vez se você apagar o aplicativo e instalar de novo; nesse caso, é só tocar em Pular. ' +
      'Para rever quando quiser, toque em “Como usar”.',
    placement: 'bottom' as const,
  },
];

const GOLD = '#f2b705';
const DIM = 'rgba(3, 18, 12, 0.72)';

export function TutorialOverlay({ step, rect, pal, dark, reducedMotion, onNext, onSkip }: {
  step: number;
  rect: TutorialRect | null;
  pal: Palette;
  dark: boolean;
  reducedMotion: boolean;
  onNext: () => void;
  onSkip: () => void;
}) {
  const { width: W, height: H } = useWindowDimensions();
  const fade = useRef(new Animated.Value(0)).current;
  const rise = useRef(new Animated.Value(reducedMotion ? 0 : 14)).current;
  // Altura real do cartão (o texto detalhado muda de passo para passo):
  // medir evita o cartão sair da tela ou esconder o Pular em telas menores.
  const [cardH, setCardH] = useState(0);

  useEffect(() => {
    fade.setValue(0);
    rise.setValue(reducedMotion ? 0 : 14);
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: reducedMotion ? 1 : 350, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(rise, { toValue: 0, duration: reducedMotion ? 1 : 450, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
  }, [step, fade, rise, reducedMotion]);

  const info = TUTORIAL_STEPS[step];
  const last = step === TUTORIAL_STEPS.length - 1;
  // Recorte com respiro ao redor do elemento real medido na tela.
  const hole = rect
    ? {
        x: Math.max(6, rect.x - 5),
        y: Math.max(6, rect.y - 5),
        width: Math.min(W - 12, rect.width + 10),
        height: rect.height + 10,
      }
    : null;

  // Posição do cartão como na prévia (embaixo, acima do calendário ou
  // abaixo dos círculos), sempre presa dentro da tela com respiro de 24:
  // o rodapé com Pular/bolinhas/Próximo nunca sai da tela.
  const estCardH = cardH > 0 ? cardH : Math.min(H - 48, 430);
  const clampTop = (top: number) => Math.min(Math.max(top, 24), Math.max(24, H - estCardH - 24));
  const cardTop = !hole
    ? clampTop((H - estCardH) / 2)
    : info.placement === 'top'
      ? clampTop(hole.y - estCardH - 16)
      : info.placement === 'below'
        ? clampTop(hole.y + hole.height + 16)
        : clampTop(H - estCardH - 24);

  return (
    <Animated.View
      accessibilityViewIsModal
      style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 100, elevation: 100, opacity: fade }}>
      {hole ? (
        <>
          {/* quatro véus ao redor do recorte: o elemento real fica aceso */}
          <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: hole.y, backgroundColor: DIM }} />
          <View style={{ position: 'absolute', left: 0, right: 0, top: hole.y + hole.height, bottom: 0, backgroundColor: DIM }} />
          <View style={{ position: 'absolute', left: 0, top: hole.y, width: hole.x, height: hole.height, backgroundColor: DIM }} />
          <View style={{ position: 'absolute', left: hole.x + hole.width, right: 0, top: hole.y, height: hole.height, backgroundColor: DIM }} />
          <View
            pointerEvents="none"
            style={{
              position: 'absolute', left: hole.x, top: hole.y, width: hole.width, height: hole.height,
              borderWidth: 3, borderColor: GOLD, borderRadius: step === 2 ? 44 : 22,
              shadowColor: GOLD, shadowOpacity: 0.65, shadowRadius: 10,
              shadowOffset: { width: 0, height: 0 }, elevation: 8,
            }}
          />
        </>
      ) : (
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: DIM }} />
      )}

      <Animated.View
        onLayout={e => {
          const h = e.nativeEvent.layout.height;
          if (Math.abs(h - cardH) > 1) setCardH(h);
        }}
        style={{
          position: 'absolute', left: 16, right: 16,
          // Passos de baixo ancorados na base, como na prévia; os demais
          // usam o topo calculado já preso dentro da tela.
          ...(hole && info.placement === 'bottom' ? { bottom: 24 } : { top: cardTop }),
          maxHeight: H - 48,
          backgroundColor: dark ? '#10251c' : '#ffffff',
          borderRadius: 24, padding: 20,
          borderWidth: 1, borderColor: dark ? 'rgba(242,183,5,0.45)' : 'rgba(6,61,46,0.12)',
          shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 18,
          shadowOffset: { width: 0, height: 8 }, elevation: 12,
          transform: [{ translateY: rise }],
        }}>
        <Text style={{ color: pal.primary, fontWeight: '800', fontSize: 14 }}>
          {step + 1} de {TUTORIAL_STEPS.length}
        </Text>
        <Text style={{ color: dark ? '#ffffff' : '#0c2b20', fontWeight: '800', fontSize: 25, marginTop: 4 }}>
          {info.title}
        </Text>
        {/* Texto detalhado rola dentro do cartão se a tela for pequena;
            o rodapé abaixo fica fixo, então Pular está sempre visível. */}
        <ScrollView
          style={{ flexShrink: 1, marginTop: 8 }}
          showsVerticalScrollIndicator={false}
          nestedScrollEnabled>
          <Text style={{ color: dark ? '#d7e8de' : '#40534a', fontSize: 16, lineHeight: 23 }}>
            {info.text}
          </Text>
        </ScrollView>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 20 }}>
          <Pressable
            onPress={onSkip} hitSlop={10} accessibilityRole="button" accessibilityLabel="Pular tutorial"
            style={({ pressed }) => ({
              minHeight: 44, justifyContent: 'center', paddingRight: 8,
              opacity: pressed ? 0.65 : 1,
            })}>
            <Text style={{ color: dark ? '#b9cdc2' : '#6b7a72', fontWeight: '700', fontSize: 16 }}>Pular</Text>
          </Pressable>
          <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'center', gap: 7 }}>
            {TUTORIAL_STEPS.map((_, i) => (
              <View key={i} style={{
                width: i === step ? 10 : 8, height: i === step ? 10 : 8, borderRadius: 5,
                backgroundColor: i === step ? GOLD : (dark ? '#49665a' : '#cfd8d2'),
              }} />
            ))}
          </View>
          <Pressable
            onPress={onNext} accessibilityRole="button"
            accessibilityLabel={last ? 'Concluir tutorial' : 'Próximo passo do tutorial'}
            style={({ pressed }) => ({
              backgroundColor: '#1e7d46', borderRadius: 999, minHeight: 44,
              justifyContent: 'center',
              paddingHorizontal: 20, paddingVertical: 11,
              opacity: pressed ? 0.88 : 1,
              transform: [{ scale: pressed ? 0.97 : 1 }],
            })}>
            <Text style={{ color: '#ffffff', fontWeight: '800', fontSize: 16 }}>
              {last ? 'Entendi' : 'Próximo'}
            </Text>
          </Pressable>
        </View>
      </Animated.View>
    </Animated.View>
  );
}
