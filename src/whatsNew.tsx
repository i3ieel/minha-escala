// Card "O que mudou" pós-atualização + tutorial das novidades.
//
// Como o app sabe das novidades (regra combinada com o Gabriel): a cada
// versão lançada no GitHub, o texto da release registra as seções
//   ## Adições
//   - ...
//   ## Melhorias
//   - ...
//   ## Tutorial das novidades
//   - opacidade: texto do passo (chave opcional antes dos dois-pontos)
// Depois de atualizar, o app lê esse registro da própria versão e monta
// o card e o tutorial à parte SÓ das funções adicionadas. Versão só de
// correções mostra só Melhorias e não inventa tutorial. Se a leitura
// falhar (sem internet/release ainda não publicada), usa as notas
// embutidas da versão atual, quando existirem.
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Palette } from './lib';
import type { TutorialStepDef } from './tutorial';
import { CURRENT_APP_VERSION } from './appUpdate';

const GOLD = '#f2b705';
const GREEN = '#1e7d46';
const LAST_SEEN_KEY = 'minha-escala:last-seen-version';

export interface WhatsNewInfo {
  version: string;
  additions: string[];
  improvements: string[];
  tutorial: { key: string; text: string }[];
}

// Notas embutidas da versão atual (fallback offline / antes da release).
const BUNDLED: Record<string, WhatsNewInfo> = {
  '1.2.1': {
    version: '1.2.1',
    additions: [
      'Opacidade do calendário: deixe o cartão do mês mais transparente para enxergar a foto ou o fundo do tema, sem perder a leitura.',
      'Animações do tema sobre a foto: escolha se a neve e os efeitos do tema continuam aparecendo sobre sua foto de fundo.',
      'Card "O que mudou": depois de atualizar, o app mostra as adições e melhorias da versão, com tutorial das funções novas.',
    ],
    improvements: [
      'Tutorial mais suave: botão Pular livre, enquadramento melhor de cada parte e sem piscar nas Configurações.',
      'Trocar o fundo para uma foto não faz mais o topo do aplicativo saltar.',
      'Tutorial sem saltos: cada passo já entra enquadrado, com transição suave.',
      'Opacidade com prévia real do calendário sobre a foto/fundo enquanto desliza, sem travar.',
      'Atualização ao abrir o app: card direto com Atualizar/Mais tarde, download dentro do app, card para instalar e aviso na barra de notificações.',
    ],
    tutorial: [
      { key: 'opacidade', text: 'Este controle novo ajusta a opacidade do calendário: deslize para ver mais a foto/fundo ou mais leitura. Os números nunca somem.' },
      { key: 'animacoes-foto', text: 'Aqui você escolhe se as animações do tema (neve, faíscas…) continuam sobre a sua foto de fundo ou se fica só a foto limpa.' },
    ],
  },
};

const cleanLine = (l: string) => l.replace(/^[-*•\s]+/, '').trim();

/** Lê as seções Adições / Melhorias / Tutorial das novidades do texto
 *  da release no GitHub. Sem seções, devolve null (nada inventado). */
export function parseReleaseNotes(body: string, version: string): WhatsNewInfo | null {
  const sections: Record<string, string[]> = {};
  let current: string | null = null;
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trim();
    const heading = /^#{1,4}\s*(.+)$/.exec(line);
    if (heading) {
      const name = heading[1].toLowerCase();
      current = name.includes('adiç') || name.includes('novidade') && !name.includes('tutorial')
        ? 'additions'
        : name.includes('melhoria') || name.includes('correç')
          ? 'improvements'
          : name.includes('tutorial')
            ? 'tutorial'
            : null;
      continue;
    }
    if (current && /^[-*•]/.test(line)) {
      const text = cleanLine(line);
      if (text.length > 2) (sections[current] ??= []).push(text.slice(0, 300));
    }
  }
  const additions = sections.additions ?? [];
  const improvements = sections.improvements ?? [];
  const tutorial = (sections.tutorial ?? []).map(t => {
    const m = /^([a-z0-9-]+)\s*:\s*(.+)$/i.exec(t);
    return m ? { key: m[1].toLowerCase(), text: m[2] } : { key: '', text: t };
  });
  if (!additions.length && !improvements.length) return null;
  return { version, additions, improvements, tutorial };
}

const parseVer = (v: string) => {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v.trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
};
const isOlder = (a: string, b: string) => {
  const x = parseVer(a); const y = parseVer(b);
  if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i];
  return false;
};

/** Decide se mostra o card: só após atualizar de uma versão anterior
 *  (instalação nova não mostra; quem chama informa se já existia). */
export async function loadWhatsNew(hadExistingInstall: boolean): Promise<WhatsNewInfo | null> {
  try {
    const lastSeen = await AsyncStorage.getItem(LAST_SEEN_KEY);
    if (lastSeen === CURRENT_APP_VERSION) return null;
    if (!lastSeen && !hadExistingInstall) {
      await AsyncStorage.setItem(LAST_SEEN_KEY, CURRENT_APP_VERSION).catch(() => {});
      return null;
    }
    if (lastSeen && !isOlder(lastSeen, CURRENT_APP_VERSION)) {
      await AsyncStorage.setItem(LAST_SEEN_KEY, CURRENT_APP_VERSION).catch(() => {});
      return null;
    }
    // Registro oficial: texto da release desta versão no GitHub.
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const res = await fetch(
          `https://api.github.com/repos/i3ieel/minha-escala/releases/tags/v${CURRENT_APP_VERSION}`,
          { headers: { accept: 'application/vnd.github+json', 'user-agent': 'Minha-Escala-App' }, signal: controller.signal },
        );
        if (res.ok) {
          const raw = await res.json().catch(() => null);
          const parsed = raw && typeof raw.body === 'string'
            ? parseReleaseNotes(raw.body, CURRENT_APP_VERSION) : null;
          if (parsed) return parsed;
        }
      } finally { clearTimeout(timer); }
    } catch {}
    return BUNDLED[CURRENT_APP_VERSION] ?? null;
  } catch { return null; }
}

export const markWhatsNewSeen = () =>
  AsyncStorage.setItem(LAST_SEEN_KEY, CURRENT_APP_VERSION).catch(() => {});

// Chaves conhecidas do tutorial das novidades -> onde destacar no app.
const KEY_ACTIONS: Record<string, { action: string; target: string; title: string }> = {
  opacidade: { action: 'theme:opacity', target: 'Opacidade do calendário', title: 'Nova função: opacidade' },
  'animacoes-foto': { action: 'theme:anim', target: 'Animações do tema sobre a foto', title: 'Nova função: animações na foto' },
  fundo: { action: 'theme:background', target: 'Fundo do aplicativo', title: 'Nova função: fundo' },
  foto: { action: 'theme:background', target: 'Fundo do aplicativo', title: 'Nova função: foto de fundo' },
  atualizacao: { action: 'settings:update', target: 'Card Atualização do aplicativo', title: 'Nova função: atualização' },
  tutorial: { action: 'settings:tutorial', target: 'Card Como usar', title: 'Nova função: tutorial' },
};

export function newsTutorialSteps(info: WhatsNewInfo): TutorialStepDef[] {
  if (!info.tutorial.length) return [];
  const steps: TutorialStepDef[] = [{
    action: 'welcome', target: '', title: 'Novidades desta versão 🎉',
    text: 'Vou te mostrar rapidinho só as funções que foram adicionadas nesta atualização. Pode pular quando quiser.',
    placement: 'center',
  }];
  for (const item of info.tutorial) {
    const known = KEY_ACTIONS[item.key];
    steps.push(known
      ? { action: known.action, target: known.target, title: known.title, text: item.text, placement: 'auto' }
      : { action: 'welcome', target: '', title: 'Função nova', text: item.text, placement: 'center' });
  }
  return steps;
}

export function WhatsNewCard({ info, pal, dark, reducedMotion, onClose, onTutorial }: {
  info: WhatsNewInfo; pal: Palette; dark: boolean; reducedMotion: boolean;
  onClose: () => void; onTutorial: () => void;
}) {
  const fade = useRef(new Animated.Value(0)).current;
  const rise = useRef(new Animated.Value(reducedMotion ? 0 : 26)).current;
  const scale = useRef(new Animated.Value(reducedMotion ? 1 : 0.97)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: reducedMotion ? 1 : 360, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(rise, { toValue: 0, duration: reducedMotion ? 1 : 480, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: true }),
      Animated.timing(scale, { toValue: 1, duration: reducedMotion ? 1 : 480, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: true }),
    ]).start();
  }, [fade, rise, scale, reducedMotion]);

  const titleColor = dark ? '#ffffff' : '#0c2b20';
  const bodyColor = dark ? '#d7e8de' : '#40534a';
  const section = (label: string, items: string[], icon: string) => items.length ? (
    <View style={{ marginTop: 14 }}>
      <Text style={{ color: pal.primary, fontWeight: '900', fontSize: 15, letterSpacing: 0.4 }}>
        {icon} {label.toUpperCase()}
      </Text>
      {items.map((t, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 9, marginTop: 9 }}>
          <Text style={{ color: GREEN, fontWeight: '900', fontSize: 16, lineHeight: 22 }}>✓</Text>
          <Text style={{ flex: 1, flexShrink: 1, color: bodyColor, fontSize: 16, lineHeight: 22 }}>{t}</Text>
        </View>
      ))}
    </View>
  ) : null;

  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose}>
      <Animated.View style={{ flex: 1, backgroundColor: 'rgba(3, 18, 12, 0.62)',
        justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 28, opacity: fade }}>
        <Animated.View accessibilityViewIsModal style={{
          width: '100%', maxWidth: 520, alignSelf: 'center', maxHeight: '100%',
          backgroundColor: dark ? '#10251c' : '#ffffff', borderRadius: 24, padding: 20,
          borderWidth: 1.5, borderColor: 'rgba(242,183,5,0.65)',
          shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 18,
          shadowOffset: { width: 0, height: 8 }, elevation: 12,
          transform: [{ translateY: rise }, { scale }],
        }}>
          <Text style={{ color: pal.primary, fontWeight: '900', fontSize: 13, letterSpacing: 0.4 }}>
            ATUALIZAÇÃO CONCLUÍDA · VERSÃO {info.version}
          </Text>
          <Text style={{ color: titleColor, fontWeight: '900', fontSize: 26, marginTop: 5 }}>
            O que mudou 🎉
          </Text>
          <ScrollView style={{ flexShrink: 1 }} showsVerticalScrollIndicator={false} nestedScrollEnabled>
            {section('Adições', info.additions, '✨')}
            {section('Melhorias', info.improvements, '🛠️')}
            {!info.additions.length && !info.improvements.length && (
              <Text style={{ color: bodyColor, fontSize: 16, lineHeight: 22, marginTop: 12 }}>
                Esta versão trouxe correções e ajustes internos.
              </Text>
            )}
          </ScrollView>
          <View style={{ flexDirection: 'row', gap: 12, marginTop: 18 }}>
            {info.tutorial.length > 0 && (
              <Pressable onPress={onTutorial} accessibilityRole="button"
                accessibilityLabel="Ver tutorial das novidades"
                style={({ pressed }) => ({ flex: 1.4, minHeight: 52, borderRadius: 16,
                  alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12,
                  backgroundColor: GREEN, opacity: pressed ? 0.88 : 1,
                  transform: [{ scale: pressed ? 0.97 : 1 }] })}>
                <Text style={{ color: '#ffffff', fontWeight: '900', fontSize: 16, textAlign: 'center' }}>
                  Ver tutorial das novidades
                </Text>
              </Pressable>
            )}
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Entendi"
              style={({ pressed }) => ({ flex: 1, minHeight: 52, borderRadius: 16,
                alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12,
                backgroundColor: info.tutorial.length ? (dark ? pal.surfaceAlt : '#e7f0e9') : GREEN,
                opacity: pressed ? 0.88 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
              <Text style={{ color: info.tutorial.length ? (dark ? pal.text : '#0c2b20') : '#ffffff',
                fontWeight: '900', fontSize: 16 }}>Entendi</Text>
            </Pressable>
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}
