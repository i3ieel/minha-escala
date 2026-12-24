// Tutorial guiado: escurece a tela, destaca EXATAMENTE a parte explicada
// com contorno dourado pulsante + etiqueta "Você está vendo" e cartão
// animado com texto curto e direto. Aparece ao instalar/reinstalar e ao
// sair da conta e conectar de novo (boas-vindas conforme a conta), além
// de poder ser revisto em Configurações > Como usar. Pular sempre visível.
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import type { Palette } from './lib';

export interface TutorialRect { x: number; y: number; width: number; height: number }
export interface TutorialWelcome { name: string; isNew: boolean }
export interface TutorialStepDef { action: string; target: string; title: string; text: string; placement?: 'center' | 'auto' }

export const TUTORIAL_STEPS = [
  { action: 'welcome', target: '', title: 'Boas-vindas', text: 'Vou te mostrar o Minha Escala rapidinho, abrindo cada parte para você ver de verdade. Pode pular quando quiser.', placement: 'center' as const },
  { action: 'calendar', target: 'Calendário principal', title: 'Seu mês de trabalho', text: 'Aqui você vê o mês inteiro: dias de trabalho, folgas e feriados, tudo de uma vez.', placement: 'auto' as const },
  { action: 'panel:escala', target: 'Painel Escala aberto', title: 'Configure sua escala', text: 'Este painel abriu sozinho no tutorial. Aqui você escolhe o formato (5×2, 6×3, 12×36…) e o primeiro dia de trabalho.', placement: 'auto' as const },
  { action: 'colors', target: 'Dias do calendário', title: 'O que cada cor significa', text: 'Verde forte: trabalho. Verde suave: folga. Vermelho: feriado. Selo EXTRA: data que você marcou. Toque num dia para ver os detalhes.', placement: 'auto' as const },
  { action: 'month', target: 'Setas e botão Hoje', title: 'Trocar de mês', text: 'Use as setas ‹ › para ir e voltar nos meses. O botão Hoje traz você de volta ao mês atual.', placement: 'auto' as const },
  { action: 'panel:extras', target: 'Painel Extras aberto', title: 'Datas extras', text: 'Em Extras você marca datas especiais suas. Elas ganham o selo EXTRA, sem revelar se é trabalho ou folga.', placement: 'auto' as const },
  { action: 'panel:resumo', target: 'Painel Resumo aberto', title: 'Resumo do mês e do ano', text: 'Em Resumo você confere quantos dias trabalhou, quantas folgas teve e os feriados trabalhados.', placement: 'auto' as const },
  { action: 'panel:horas', target: 'Painel Horas aberto', title: 'Suas horas', text: 'Em Horas informe entrada, saída e pausa. O app mostra as horas líquidas por dia, semana e mês.', placement: 'auto' as const },
  { action: 'panel:clima', target: 'Painel Clima aberto', title: 'Tempo nas folgas', text: 'Em Clima escolha sua cidade e veja a previsão dos próximos 16 dias, com destaque para suas folgas.', placement: 'auto' as const },
  { action: 'legend', target: 'Legenda e detalhe do dia', title: 'Detalhes do dia', text: 'Aqui ficam a legenda das cores e os detalhes do dia selecionado: escala, feriado, extra e clima.', placement: 'auto' as const },
  { action: 'gear', target: 'Engrenagem de Configurações', title: 'Configurações', text: 'Na engrenagem ficam perfil, tema e fundo, lembretes, atualização do aplicativo e o Como usar. Vou abrir para você ver.', placement: 'auto' as const },
  { action: 'settings:profile', target: 'Card Perfil e conta', title: 'Perfil e conta', text: 'Aqui ficam suas informações, backup dos dados e a opção de sair ou apagar a conta.', placement: 'auto' as const },
  { action: 'settings:theme', target: 'Card Tema e personalização', title: 'Tema e fundo', text: 'Aqui você troca o tema, liga o modo escuro e escolhe fundo do tema ou uma foto da sua galeria.', placement: 'auto' as const },
  { action: 'settings:notif', target: 'Card Lembretes', title: 'Lembretes', text: 'Aqui você liga o aviso na véspera, dizendo se amanhã é trabalho ou folga, no horário que escolher.', placement: 'auto' as const },
  { action: 'settings:update', target: 'Card Atualização do aplicativo', title: 'Atualização do aplicativo', text: 'Aqui você vê sua versão e verifica se saiu uma nova. Quando sair, o app também avisa no card e na barra de notificações.', placement: 'auto' as const },
  { action: 'settings:tutorial', target: 'Card Como usar', title: 'Rever quando quiser', text: 'Neste card você revê este tutorial a qualquer momento. Pronto: sua escala está organizada!', placement: 'auto' as const },
];

const GOLD = '#f2b705';
const DIM = 'rgba(3, 18, 12, 0.74)';

export function TutorialOverlay({ step, rect, pal, dark, reducedMotion, welcome, onNext, onSkip, steps = TUTORIAL_STEPS, transitioning = false }: {
  step: number; rect: TutorialRect | null; pal: Palette; dark: boolean;
  reducedMotion: boolean; welcome?: TutorialWelcome | null; transitioning?: boolean;
  onNext: () => void; onSkip: () => void; steps?: TutorialStepDef[];
}) {
  const { width: W, height: H } = useWindowDimensions();
  const fade = useRef(new Animated.Value(0)).current;
  const rise = useRef(new Animated.Value(reducedMotion ? 0 : 26)).current;
  const scale = useRef(new Animated.Value(reducedMotion ? 1 : 0.96)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const [cardH, setCardH] = useState(0);
  const cardTopAnim = useRef(new Animated.Value(-1)).current;
  const holeX = useRef(new Animated.Value(0)).current;
  const holeY = useRef(new Animated.Value(0)).current;
  const holeW = useRef(new Animated.Value(0)).current;
  const holeH = useRef(new Animated.Value(0)).current;
  const holeReady = useRef(false);

  const firstStep = useRef(true);
  useEffect(() => {
    // Transição suave entre tópicos: o escurecimento NÃO pisca (só entra
    // na abertura); o cartão faz um crossfade curto com subida leve.
    const opening = firstStep.current; firstStep.current = false;
    fade.setValue(opening ? 0 : 1);
    rise.setValue(reducedMotion ? 0 : (opening ? 22 : 5));
    scale.setValue(reducedMotion ? 1 : (opening ? 0.97 : 0.997));
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: reducedMotion ? 1 : (opening ? 340 : 170), easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(rise, { toValue: 0, duration: reducedMotion ? 1 : (opening ? 420 : 240), easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: true }),
      Animated.timing(scale, { toValue: 1, duration: reducedMotion ? 1 : (opening ? 420 : 240), easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: true }),
    ]).start();
  }, [step, fade, rise, scale, reducedMotion]);

  useEffect(() => {
    if (reducedMotion) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 650, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: 650, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
    ]));
    loop.start(); return () => loop.stop();
  }, [pulse, reducedMotion]);

  const info = steps[Math.min(step, steps.length - 1)];
  const last = step === steps.length - 1;
  const firstName = (welcome?.name || '').trim().split(' ')[0];
  const title = step === 0 && welcome
    ? (welcome.isNew ? `Bem-vindo${firstName ? `, ${firstName}` : ''}! 🎉` : `Que bom te ver de novo${firstName ? `, ${firstName}` : ''}! 👋`)
    : info.title;
  const text = step === 0 && welcome
    ? (welcome.isNew
        ? 'Sua conta foi criada e já está tudo salvo nela. Vou te mostrar rapidinho como o Minha Escala funciona — pode pular quando quiser.'
        : 'Sua conta foi conectada de novo e seus dados continuam salvos. Vou recapitular rapidinho como o Minha Escala funciona — pode pular quando quiser.')
    : info.text;

  const hole = rect && info.target ? {
    x: Math.max(4, rect.x - 6), y: Math.max(4, rect.y - 6),
    width: Math.min(W - 8, rect.width + 12), height: rect.height + 12,
  } : null;
  const estCardH = cardH > 0 ? cardH : 300;
  const clampTop = (top: number) => Math.min(Math.max(top, 20), Math.max(20, H - estCardH - 20));
  const cardTop = !hole ? clampTop((H - estCardH) / 2)
    : hole.y + hole.height / 2 > H / 2 ? clampTop(Math.max(20, hole.y - estCardH - 18))
    : clampTop(Math.min(H - estCardH - 20, hole.y + hole.height + 18));
  const labelTop = hole ? (hole.y > 56 ? hole.y - 40 : hole.y + hole.height + 10) : 24;
  useEffect(() => {
    // Card desliza até a nova posição em vez de saltar quando o alvo muda.
    if ((cardTopAnim as any).__getValue?.() < 0) { cardTopAnim.setValue(cardTop); return; }
    Animated.timing(cardTopAnim, { toValue: cardTop, duration: reducedMotion ? 1 : 280,
      easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: false }).start();
  }, [cardTop, cardTopAnim, reducedMotion]);
  useEffect(() => {
    if (!hole) { holeReady.current = false; return; }
    if (!holeReady.current || reducedMotion) {
      holeX.setValue(hole.x); holeY.setValue(hole.y);
      holeW.setValue(hole.width); holeH.setValue(hole.height);
      holeReady.current = true; return;
    }
    Animated.parallel([
      Animated.timing(holeX, { toValue: hole.x, duration: 280, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: false }),
      Animated.timing(holeY, { toValue: hole.y, duration: 280, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: false }),
      Animated.timing(holeW, { toValue: hole.width, duration: 280, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: false }),
      Animated.timing(holeH, { toValue: hole.height, duration: 280, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: false }),
    ]).start();
  }, [hole?.x, hole?.y, hole?.width, hole?.height, reducedMotion]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Animated.View accessibilityViewIsModal
      style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 100, elevation: 100, opacity: fade }}>
      {hole && !transitioning ? (<>
        <Animated.View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: holeY, backgroundColor: DIM }} />
        <Animated.View style={{ position: 'absolute', left: 0, right: 0, top: Animated.add(holeY, holeH), bottom: 0, backgroundColor: DIM }} />
        <Animated.View style={{ position: 'absolute', left: 0, top: holeY, width: holeX, height: holeH, backgroundColor: DIM }} />
        <Animated.View style={{ position: 'absolute', left: Animated.add(holeX, holeW), right: 0, top: holeY, height: holeH, backgroundColor: DIM }} />
        <Animated.View pointerEvents="none" style={{
          position: 'absolute', left: Animated.subtract(holeX, 5), top: Animated.subtract(holeY, 5), width: Animated.add(holeW, 10), height: Animated.add(holeH, 10),
          borderWidth: 3, borderColor: GOLD, borderRadius: 26,
          opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.25, 0.75] }),
          transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.008] }) }],
        }} />
        <Animated.View pointerEvents="none" style={{
          position: 'absolute', left: holeX, top: holeY, width: holeW, height: holeH,
          borderWidth: 3.5, borderColor: GOLD, borderRadius: 22,
          shadowColor: GOLD, shadowOpacity: 0.8, shadowRadius: 12, shadowOffset: { width: 0, height: 0 }, elevation: 9,
        }} />
        <Animated.View pointerEvents="none" style={{
          position: 'absolute', top: labelTop, alignSelf: 'center', left: 16, right: 16, alignItems: 'center',
          transform: [{ translateY: pulse.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) }],
        }}>
          <View style={{ backgroundColor: GOLD, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7, elevation: 10 }}>
            <Text style={{ color: '#17301f', fontWeight: '900', fontSize: 14 }}>👉 Você está vendo: {info.target}</Text>
          </View>
        </Animated.View>
      </>) : <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: DIM }} />}

      <Animated.View onLayout={e => { const h = e.nativeEvent.layout.height; if (Math.abs(h - cardH) > 1) setCardH(h); }}
        style={{
          position: 'absolute', left: 16, right: 16, top: cardTopAnim, maxHeight: H - 40,
          backgroundColor: dark ? '#10251c' : '#ffffff', borderRadius: 24, padding: 20,
          borderWidth: 1.5, borderColor: 'rgba(242,183,5,0.65)',
          shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 12,
          transform: [{ translateY: rise }, { scale }],
        }}>
        <Text style={{ color: pal.primary, fontWeight: '900', fontSize: 13, letterSpacing: 0.4 }}>
          PASSO {step + 1} DE {steps.length}{info.target ? ` · ${info.target.toUpperCase()}` : ''}
        </Text>
        <Text style={{ color: dark ? '#ffffff' : '#0c2b20', fontWeight: '900', fontSize: 25, marginTop: 5 }}>{title}</Text>
        <ScrollView style={{ flexShrink: 1, marginTop: 8 }} showsVerticalScrollIndicator={false} nestedScrollEnabled>
          <Text style={{ color: dark ? '#d7e8de' : '#40534a', fontSize: 17, lineHeight: 24 }}>{text}</Text>
        </ScrollView>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 18 }}>
          <Pressable onPress={onSkip} hitSlop={10} accessibilityRole="button" accessibilityLabel="Pular tutorial"
            style={({ pressed }) => ({ minHeight: 46, minWidth: 74, justifyContent: 'center', alignItems: 'center',
              paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5,
              borderColor: dark ? '#49665a' : '#c3d2c7', backgroundColor: dark ? '#1a3527' : '#eef3ee',
              opacity: pressed ? 0.7 : 1, transform: [{ scale: pressed ? 0.96 : 1 }] })}>
            <Text style={{ color: dark ? '#e6f2ea' : '#40534a', fontWeight: '900', fontSize: 16 }}>Pular</Text>
          </Pressable>
          <View style={{ flex: 1, marginHorizontal: 14, height: 7, borderRadius: 4, overflow: 'hidden',
            backgroundColor: dark ? '#49665a' : '#cfd8d2' }}>
            <View style={{ width: `${((step + 1) / steps.length) * 100}%`, height: '100%',
              borderRadius: 4, backgroundColor: GOLD }} />
          </View>
          <Pressable onPress={onNext} accessibilityRole="button"
            accessibilityLabel={last ? 'Concluir tutorial' : 'Próximo passo do tutorial'}
            style={({ pressed }) => ({ backgroundColor: '#1e7d46', borderRadius: 999, minHeight: 46, justifyContent: 'center',
              paddingHorizontal: 20, paddingVertical: 11, opacity: pressed ? 0.88 : 1, transform: [{ scale: pressed ? 0.96 : 1 }] })}>
            <Text style={{ color: '#ffffff', fontWeight: '900', fontSize: 16 }}>{last ? 'Entendi ✓' : 'Próximo ›'}</Text>
          </Pressable>
        </View>
      </Animated.View>
    </Animated.View>
  );
}
