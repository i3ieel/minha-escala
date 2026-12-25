import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo, ActivityIndicator, Alert, Animated, BackHandler, Easing, Keyboard, KeyboardAvoidingView, Modal, Platform,
  AppState, Dimensions, FlatList, Image, ImageBackground, Pressable, ScrollView, Share, StyleSheet, Switch, Text, TextInput, View,
  useColorScheme, useWindowDimensions,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';

// Splash nativa fica até o primeiro conteúdo (cache local) estar na tela —
// nada de spinner vermelho esperando rede. Some assim que `ready` liga.
SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ duration: 200, fade: true });
import DateTimePicker from '@react-native-community/datetimepicker';
import * as Location from 'expo-location';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import * as IntentLauncher from 'expo-intent-launcher';
import { captureRef } from 'react-native-view-shot';
import {
  Account, City, DayWeather, MONTHS, Palette, SCALES, STATES, THEMES, ThemeChoice,
  UserData, WEEKDAYS, addDays, autoTheme, citiesOfUf, dayKind, defaultData,
  fetchForecast, fmtBR, fmtDateLong, fmtHours, geocodeCity,
  holidayInfo, holidayName, iso, loadCachedForecast, loadStartup, pad, ufFromCity,
  parseISO, resolveTheme, reverseCity, saveAccounts, saveCachedForecast, saveLastDark, saveSession,
  saveTutorialSeenThisInstall, stripLegacyTutorialSeen,
  scaleById, shiftMinutes, themeById, toMin, weatherLabel,
} from './src/lib';
import { syncReminders } from './src/notifications';
import {
  createEmail, deleteAuthUser, deleteCloudData, friendlyAuthError, loadCloudData,
  resetPassword, saveCloudData, signInEmail, signInWithGoogle, signOutAll, watchAuth,
} from './src/firebase';
import { AnimatedBackground, LetterGreeting, ThemeParticlesOverlay } from './src/scenery';
import { TUTORIAL_STEPS, TutorialErrorBoundary, TutorialOverlay, TutorialRect, TutorialStepDef, TutorialWelcome } from './src/tutorial';
import { WhatsNewCard, WhatsNewInfo, loadWhatsNew, markWhatsNewSeen, newsTutorialSteps } from './src/whatsNew';
import { AppUpdateFlow, UpdateSettingsItem, checkGithubForUpdate, notifyUpdateAvailable, prepareUpdateNotifications, registerUpdateBackgroundCheck } from './src/appUpdate';
import Svg, { Path } from 'react-native-svg';

type Screen = 'login' | 'calendar' | 'settings' | 'profile' | 'theme' | 'notif';
type PanelId = 'escala' | 'extras' | 'resumo' | 'horas' | 'clima' | null;

/** Transição padrão do app (todas as telas/menus/cards futuros):
 *  fade + deslize suave + leve escala, sem salto. */
function FadeSlide({ children, delay = 0, fromX = 0, style, instant = false, duration = 520, startOpacity = 0 }: any) {
  const a = useRef(new Animated.Value(instant ? 1 : startOpacity)).current;
  useEffect(() => {
    if (instant) { a.setValue(1); return; }
    const anim = Animated.timing(a, { toValue: 1, duration, delay,
      easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: true });
    anim.start(); return () => anim.stop();
  }, [a, delay, instant, duration]);
  return <Animated.View style={[style, { opacity: a, transform: [
    { translateX: a.interpolate({ inputRange: [0, 1], outputRange: [fromX, 0] }) },
    { translateY: a.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) },
    { scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.985, 1] }) },
  ] }]}>{children}</Animated.View>;
}

/** Cor hex com transparência (opacidade do calendário sem apagar o texto). */
const withAlpha = (hex: string, alpha: number) => {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.min(1, Math.max(0, alpha))})`;
};

function Panel({ open, pal, children, instant = false, glass = false }: { open: boolean; pal: Palette; children: React.ReactNode; instant?: boolean; glass?: boolean }) {
  // Mede o conteúdo fora do fluxo (absolute) para a altura real nunca ficar
  // presa em 0 pelo recorte do contêiner — era o bug que impedia abrir.
  const heightAnim = useRef(new Animated.Value(0)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const [contentH, setContentH] = useState(0);
  const [mounted, setMounted] = useState(open);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
    } else if (mounted && instant) {
      heightAnim.setValue(0); opacityAnim.setValue(0); setMounted(false);
    } else if (mounted) {
      Animated.parallel([
        Animated.timing(heightAnim, { toValue: 0, duration: 650, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: false }),
        Animated.timing(opacityAnim, { toValue: 0, duration: 450, useNativeDriver: false }),
      ]).start(({ finished }) => { if (finished) setMounted(false); });
    }
    wasOpen.current = open;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (open && contentH > 0 && instant) {
      heightAnim.setValue(contentH); opacityAnim.setValue(1);
    } else if (open && contentH > 0) {
      Animated.parallel([
        Animated.timing(heightAnim, {
          toValue: contentH, duration: 900,
          easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: false,
        }),
        Animated.timing(opacityAnim, { toValue: 1, duration: 700, useNativeDriver: false }),
      ]).start();
    }
  }, [open, contentH, heightAnim, opacityAnim]);

  if (!mounted) return null;
  return (
    <Animated.View
      pointerEvents={open ? 'auto' : 'none'}
      style={{ height: heightAnim, opacity: opacityAnim, overflow: 'hidden' }}>
      <View
        onLayout={e => {
          const h = Math.ceil(e.nativeEvent.layout.height);
          if (h > 0 && Math.abs(h - contentH) > 1) setContentH(h);
        }}
        style={{ position: 'absolute', left: 0, right: 0, top: 0 }}>
        <View style={[styles.panel, { backgroundColor: glass ? withAlpha(pal.surface, 0.55) : pal.surface, borderColor: glass ? 'rgba(255,255,255,0.45)' : pal.border }]}>
          {children}
        </View>
      </View>
    </Animated.View>
  );
}

const Btn = ({ label, onPress, pal, ghost, danger }: any) => (
  <Pressable onPress={onPress} style={({ pressed }: any) => [styles.btn, ghost
    ? { backgroundColor: pal.surfaceAlt, borderWidth: 1, borderColor: pal.border }
    : { backgroundColor: danger ? '#c62828' : pal.primary },
    { opacity: pressed ? 0.86 : 1, transform: [{ scale: pressed ? 0.975 : 1 }] }]}>
    <Text style={{ color: ghost ? pal.text : '#fff', fontWeight: '700', textAlign: 'center' }}>{label}</Text>
  </Pressable>
);

const Field = ({ label, pal, ...props }: any) => (
  <View style={{ marginBottom: 12 }}>
    <Text style={[styles.label, { color: pal.muted }]}>{label}</Text>
    <TextInput {...props} placeholderTextColor={pal.muted}
      style={[styles.input, { backgroundColor: pal.surfaceAlt, color: pal.text, borderColor: pal.border }]} />
  </View>
);

const Topic = ({ title, color, pal, children }: any) => (
  <View style={[styles.topic, { backgroundColor: pal.surfaceAlt, borderLeftColor: color }]}>
    <Text style={[styles.topicTitle, { color }]}>{title}</Text>
    {children}
  </View>
);


const PAUSE_TYPES = ['almoço', 'janta', 'ceia'];
const effectivePauseType = (t: string) => (PAUSE_TYPES.includes(t) ? t : 'almoço');
const ufOfCity = (city: City | null): string => ufFromCity(city);
const timeToDate = (hhmm: string) => {
  const d = new Date(); const [h, m] = hhmm.split(':').map(Number);
  d.setHours(h || 0, m || 0, 0, 0); return d;
};
const dateToTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Campo que abre o seletor nativo (mini calendário / mini relógio) ao tocar. */
const PickerField = ({ label, value, icon, pal, onPress }: any) => (
  <View style={{ marginBottom: 12 }}>
    <Text style={[styles.label, { color: pal.muted }]}>{label}</Text>
    <Pressable onPress={onPress} accessibilityRole="button"
      style={[styles.input, styles.pickerField, { backgroundColor: pal.surfaceAlt, borderColor: pal.border }]}>
      <Text style={{ color: pal.text, fontSize: 16, fontWeight: '600' }}>{value}</Text>
      <Text style={{ fontSize: 18 }}>{icon}</Text>
    </Pressable>
  </View>
);

/** Chip com destaque animado suave (0,45s, sem salto) ao selecionar. */
function AnimatedChip({ label, active, pal, onPress, capitalize }: any) {
  const a = useRef(new Animated.Value(active ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(a, { toValue: active ? 1 : 0, duration: 450, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [active, a]);
  return (
    <Pressable onPress={onPress}>
      <Animated.View style={[styles.chip, {
        backgroundColor: a.interpolate({ inputRange: [0, 1], outputRange: [pal.surfaceAlt, pal.primary] }),
        borderColor: a.interpolate({ inputRange: [0, 1], outputRange: [pal.border, pal.primary] }),
        transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [1, 1.07] }) }],
      }]}>
        <Animated.Text style={{
          color: a.interpolate({ inputRange: [0, 1], outputRange: [pal.text, '#ffffff'] }),
          fontWeight: '800', textTransform: capitalize ? 'capitalize' : 'none',
        }}>{label}</Animated.Text>
      </Animated.View>
    </Pressable>
  );
}


/** Clareia uma cor hex misturando com branco (anel luminoso do círculo). */
const lighten = (hex: string, amt: number) => {
  const n = parseInt(hex.replace('#', ''), 16);
  const mix = (c: number) => Math.round(c + (255 - c) * amt);
  return `rgb(${mix(n >> 16)},${mix((n >> 8) & 255)},${mix(n & 255)})`;
};

/**
 * Círculo Escala/Extras/Resumo/Horas/Clima. O do painel aberto acende:
 * fundo na cor do círculo + anel luminoso claro com halo suave ao redor
 * (prévia circles-glow.png aprovada). Só fade de opacidade/cor — sem
 * pular, sem piscar; os ícones ficam estáticos.
 */
function CircleButton({ c, active, pal, dark, onPress }: any) {
  const a = useRef(new Animated.Value(active ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(a, {
      toValue: active ? 1 : 0, duration: 450,
      easing: Easing.out(Easing.cubic), useNativeDriver: false,
    }).start();
  }, [active, a]);
  const color: string = {
    escala: pal.work,
    extras: pal.extra,
    resumo: pal.primary,
    horas: dark ? '#8e44ad' : '#7b1fa2',
    clima: dark ? '#0288d1' : '#0277bd',
  }[c.id as string] ?? pal.primary;
  const ring = lighten(color, 0.45);
  return (
    <Pressable onPress={onPress} style={{ flex: 1, zIndex: active ? 2 : 1 }}
      accessibilityRole="button" accessibilityState={{ selected: active }}
      accessibilityLabel={`${c.label}${active ? ', painel aberto' : ''}`}>
      {/* halo suave em duas camadas + anel luminoso, só opacidade anima */}
      <Animated.View pointerEvents="none" style={{
        position: 'absolute', top: -7, left: -7, right: -7, bottom: -7,
        borderRadius: 999, borderWidth: 7, borderColor: ring, opacity: Animated.multiply(a, 0.16),
      }} />
      <Animated.View pointerEvents="none" style={{
        position: 'absolute', top: -4, left: -4, right: -4, bottom: -4,
        borderRadius: 999, borderWidth: 4, borderColor: ring, opacity: Animated.multiply(a, 0.3),
      }} />
      <Animated.View style={[styles.circle, {
        backgroundColor: a.interpolate({ inputRange: [0, 1], outputRange: [pal.surface, color] }),
        borderColor: a.interpolate({ inputRange: [0, 1], outputRange: [pal.border, ring] }),
        borderWidth: a.interpolate({ inputRange: [0, 1], outputRange: [1, 2.5] }),
        shadowColor: color,
        shadowOpacity: Animated.multiply(a, dark ? 0.85 : 0.55),
        shadowRadius: 10, shadowOffset: { width: 0, height: 0 },
        elevation: active ? 6 : 0,
      }]}>
        <Text style={{ fontSize: 19 }}>{c.icon}</Text>
        <Animated.Text style={{
          color: a.interpolate({ inputRange: [0, 1], outputRange: [pal.text, '#ffffff'] }),
          fontWeight: '700', fontSize: 11,
        }}>{c.label}</Animated.Text>
        <Animated.Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65}
          style={[styles.circleSub, {
            color: a.interpolate({ inputRange: [0, 1], outputRange: [pal.muted, '#ffffff'] }),
          }]}>{c.sub}</Animated.Text>
        {!!c.sub2 && (
          <Animated.Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
            style={[styles.circleSub, {
              color: a.interpolate({ inputRange: [0, 1], outputRange: [pal.muted, '#ffffff'] }),
              fontWeight: '800',
            }]}>{c.sub2}</Animated.Text>
        )}
      </Animated.View>
    </Pressable>
  );
}

/* ---------- transição de mês ----------
   Sem folha/virada: deslize direcional suave + fade + leve escala,
   na mesma linguagem das demais animações do aplicativo. */
const monthCells = (y: number, m: number) => {
  const first = new Date(y, m, 1);
  const start = addDays(first, -first.getDay()); // domingo
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
};
const monthTitleOf = (y: number, m: number) =>
  `${MONTHS[m][0].toUpperCase() + MONTHS[m].slice(1)} de ${y}`;

function CellContent({ date, inMonth, pal, data, wx, isSel, halo }: any) {
  const dateIso = iso(date);
  const kind = dayKind(date, data);
  const holiday = holidayName(date, ufFromCity(data.city));
  const hasNote = !!(data.notes && data.notes[dateIso]);
  const isExtra = data.extras.includes(dateIso);
  const isToday = dateIso === iso(new Date());
  let bg = pal.before, fg = pal.beforeText;
  if (kind === 'work') { bg = pal.work; fg = pal.workText; }
  if (kind === 'off') { bg = pal.off; fg = pal.offText; }
  if (holiday && kind === 'work') { bg = pal.holidayWork; fg = '#fff'; }
  if (holiday && kind !== 'work') { bg = pal.holidayOffBg; fg = pal.holiday; }
  if (isExtra && !holiday) { bg = pal.extra; fg = pal.extraText; }
  return (
    <View style={[styles.cellInner, {
      backgroundColor: bg,
      opacity: inMonth ? 1 : 0.32,
      borderWidth: holiday && kind !== 'work' ? 2 : kind === 'before' && !isExtra ? 1.5 : 0,
      borderColor: holiday && kind !== 'work' ? pal.holiday : pal.beforeText,
      borderStyle: (holiday && kind !== 'work') || kind === 'before' ? 'dashed' : 'solid',
    }]}>
      {isSel && halo && (
        <Animated.View pointerEvents="none" style={[styles.halo, {
          opacity: halo.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 0.85, 0.35] }),
          transform: [{ scale: halo.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1.25] }) }],
        }]} />
      )}
      {isSel && <View pointerEvents="none" style={[styles.selRing, { borderColor: pal.text }]} />}
      {isSel && <View pointerEvents="none" style={styles.selRingInner} />}
      <Text style={{ color: fg, fontWeight: '800', fontSize: 15 }}>{date.getDate()}</Text>
      {isToday && <View style={[styles.todayDot, { backgroundColor: fg }]} />}
      {hasNote && <View style={[styles.noteDot, { backgroundColor: pal.accent }]} />}
      {isExtra && (
        <View style={styles.extraBadge}><Text style={styles.extraBadgeText}>EXTRA</Text></View>
      )}
      {wx && inMonth ? (
        <Text style={{ color: fg, fontSize: 9 }}>{weatherLabel(wx.code)[0]} {wx.tmax}°</Text>
      ) : null}
    </View>
  );
}

/** Página de um mês: título + dias da semana + grade de 42 células. */
function MonthPage({ y, m, pal, data, wxByDate, selected, halo, onSelectDay }: any) {
  const cells = useMemo(() => monthCells(y, m), [y, m]);
  return (
    <View>
      <View style={styles.pageTitleRow}>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}
          style={[styles.monthTitle, { color: pal.text }]}>{monthTitleOf(y, m)}</Text>
      </View>
      <View style={styles.weekRow}>
        {WEEKDAYS.map(d => (
          <Text key={d} style={[styles.weekday, { color: pal.muted }]}>{d}</Text>
        ))}
      </View>
      {[0, 1, 2, 3, 4, 5].map(row => (
        <View key={row} style={[styles.gridRow, row < 5 && { marginBottom: 5 }]}>
          {cells.slice(row * 7, row * 7 + 7).map(date => {
            const dateIso = iso(date);
            const content = (
              <CellContent date={date} inMonth={date.getMonth() === m} pal={pal} data={data}
                wx={wxByDate.get(dateIso)} isSel={selected === dateIso}
                halo={selected === dateIso ? halo : null} />
            );
            return onSelectDay ? (
              <Pressable key={dateIso} onPress={() => onSelectDay(dateIso)} style={styles.cellWrap}>
                {content}
              </Pressable>
            ) : (
              <View key={dateIso} style={styles.cellWrap}>{content}</View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/* ---------- compartilhar / exportar ---------- */
function monthShareLines(data: UserData, y: number, m: number): string[] {
  const sc = scaleById(data.scaleId);
  const uf = ufFromCity(data.city);
  const lines = [`Minha Escala — ${monthTitleOf(y, m)}`, `Escala ${sc.label} desde ${fmtBR(data.scaleStart)}`, ''];
  const dim = new Date(y, m + 1, 0).getDate();
  for (let d = 1; d <= dim; d++) {
    const date = new Date(y, m, d);
    const kind = dayKind(date, data);
    const hol = holidayInfo(date, uf);
    const extra = data.extras.includes(iso(date));
    const note = data.notes?.[iso(date)];
    lines.push(`${pad(d)}/${pad(m + 1)} ${WEEKDAYS[date.getDay()]} — ${kind === 'work' ? 'Trabalho' : kind === 'off' ? 'Folga' : 'Antes da escala'}` +
      `${hol ? ` · Feriado: ${hol.name}` : ''}${extra ? ' · Data extra' : ''}${note ? ` · ${note}` : ''}`);
  }
  return lines;
}
/** PDF simples de uma página (texto), gerado no aparelho, sem biblioteca. */
function buildPdfBase64(lines: string[]): string {
  const plain = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const content = ['BT /F1 13 Tf 40 800 Td 15 TL',
    ...lines.slice(0, 48).map((l, i) => `${i === 0 ? '' : 'T* '}(${plain(l)}) Tj`),
    'ET'].join('\n');
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => { offsets.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` +
    offsets.map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('') +
    `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  // latin1 -> base64
  const bytes = Uint8Array.from(pdf, c => c.charCodeAt(0) & 255);
  let bin = '';
  bytes.forEach(b => { bin += String.fromCharCode(b); });
  return btoa(bin);
}

/* ---------- app ---------- */

export default function App() {
  const systemDark = useColorScheme() === 'dark';
  const [ready, setReady] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [account, setAccount] = useState<Account | null>(null);
  const [screen, setScreenState] = useState<Screen>('login');
  const screenHistory = useRef<Screen[]>([]);
  const [navDir, setNavDir] = useState(1);
  const navigate = useCallback((next: Screen) => {
    setScreenState(cur => {
      if (cur === next) return cur;
      screenHistory.current = [...screenHistory.current.slice(-19), cur];
      return next;
    });
    setNavDir(1);
  }, []);
  const resetScreen = useCallback((next: Screen) => {
    screenHistory.current = []; setNavDir(1); setScreenState(next);
  }, []);
  const goBackScreen = useCallback(() => {
    const prev = screenHistory.current[screenHistory.current.length - 1];
    if (!prev) return false;
    screenHistory.current = screenHistory.current.slice(0, -1);
    setNavDir(-1); setScreenState(prev); return true;
  }, []);
  const [panel, setPanel] = useState<PanelId>(null);
  const [loginDark, setLoginDark] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<'idle' | 'saving' | 'saved' | 'offline' | 'denied'>('idle');
  const [syncing, setSyncing] = useState(false); // sincronização de fundo (indicador discreto)
  const cloudTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const accountRef = useRef<Account | null>(null);
  const editVersion = useRef(0); // sobe a cada edição local: nuvem atrasada não apaga edição nova
  const authResolved = useRef(false);
  const [forecast, setForecast] = useState<DayWeather[]>([]);
  const [wxError, setWxError] = useState('');
  const [selected, setSelected] = useState<string>(() => iso(new Date()));
  const todayRef = useRef(iso(new Date()));
  const monthAnim = useRef(new Animated.Value(0)).current;
  const monthFade = useRef(new Animated.Value(1)).current;
  const monthScale = useRef(new Animated.Value(1)).current;
  const [monthMoving, setMonthMoving] = useState<null | { dir: number; toY: number; toM: number }>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const pendingRef = useRef<null | { y: number; m: number; selectToday: boolean }>(null);
  const midTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scaleFade = useRef(new Animated.Value(1)).current;
  const prevScale = useRef<string | null>(null);
  const halo = useRef(new Animated.Value(1)).current;
  // Tutorial guiado (prévia aprovada): passo atual, recorte medido do
  // elemento real e referências dos alvos de cada passo.
  const [tutorialStep, setTutorialStep] = useState<number | null>(null);
  const [tutorialActive, setTutorialActive] = useState(false);
  const [tutorialRect, setTutorialRect] = useState<TutorialRect | null>(null);
  const [tutorialTransitioning, setTutorialTransitioning] = useState(false);
  const tutorialToken = useRef(0);
  const tutorialAutoShown = useRef(false);
  // "Já visto" do tutorial é SÓ desta instalação (AsyncStorage local):
  // null = ainda lendo o aparelho; false = primeira instalação ou
  // reinstalação (mostrar, com Pular); true = já visto nesta instalação
  // ou atualização de uma instalação que já existia (não mostrar).
  // A nuvem/conta nunca suprime: apagar e instalar de novo mostra outra vez.
  const [tutorialSeenThisInstall, setTutorialSeenThisInstall] = useState<boolean | null>(null);
  const [tutorialWelcome, setTutorialWelcome] = useState<TutorialWelcome | null>(null);
  const pendingTutorial = useRef<{ uid: string; name: string; knownLocal: boolean } | null>(null);
  const wasLoggedOut = useRef(false);
  const freshInstall = useRef(false);
  const scrollRef = useRef<any>(null);
  const calendarCardRef = useRef<any>(null);
  const circlesRowRef = useRef<any>(null);
  const gearRef = useRef<any>(null);
  const shareRef = useRef<any>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const monthControlsRef = useRef<any>(null);
  const legendDetailRef = useRef<any>(null);
  const circleRefs = useRef<Record<string, any>>({});
  const panelRef = useRef<any>(null);
  const settingsRefs = useRef<Record<string, any>>({});
  const themeRefs = useRef<Record<string, any>>({});
  const settingsScrollRef = useRef<any>(null);
  const scrollYRef = useRef(0);
  const settingsScrollYRef = useRef(0);
  const [tutorialSteps, setTutorialSteps] = useState<TutorialStepDef[]>(TUTORIAL_STEPS);
  const [whatsNew, setWhatsNew] = useState<WhatsNewInfo | null>(null);
  const whatsNewChecked = useRef(false);
  const hadExistingInstallRef = useRef(false);

  const data: UserData = account
    ? { ...account.data, hours: { ...account.data.hours, pauseType: effectivePauseType(account.data.hours.pauseType) } }
    : defaultData();
  const theme = resolveTheme(data.themeChoice);
  const dark = account ? (data.dark ?? systemDark) : loginDark;
  const basePal = dark ? theme.dark : theme.light;
  const cc = data.customColors ?? {};
  const pal: Palette = { ...basePal,
    work: cc.work ?? basePal.work,
    off: cc.off ?? basePal.off,
    holidayWork: cc.holiday ?? basePal.holidayWork,
    holiday: cc.holiday ?? basePal.holiday,
    extra: cc.extra ?? basePal.extra };

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReducedMotion).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducedMotion);
    return () => sub.remove();
  }, []);

  // Abertura rápida (login oficial com sessão lembrada):
  // 1) cache local (contas/sessão) e restauração do Firebase Auth começam
  //    em paralelo; com sessão lembrada o calendário aparece na hora, a
  //    partir do cache, sem esperar rede;
  // 2) Firestore e clima sincronizam em segundo plano e atualizam a tela
  //    quando chegam (indicador discreto "Sincronizando…");
  // 3) sem cache/sessão, espera só o Auth resolver e mostra o login;
  // 4) se a sessão lembrada tiver expirado/sido revogada, o Auth avisa
  //    (usuário nulo) e voltamos para o login limpando a sessão local.
  useEffect(() => {
    let alive = true;
    const localPromise = loadStartup();
    let local: Awaited<typeof localPromise> | null = null;

    const showAccount = (acc: Account) => {
      accountRef.current = acc;
      setAccount(acc);
      setAccounts(prev => {
        const base = prev.length ? prev : (local?.accounts ?? []);
        const next = base.some(a => a.id === acc.id)
          ? base.map(a => (a.id === acc.id ? acc : a)) : [...base, acc];
        saveAccounts(next);
        return next;
      });
      saveSession(acc.id);
      todayRef.current = iso(new Date()); setSelected(todayRef.current);
      resetScreen('calendar');
      setReady(true);
    };

    // 1) cache local primeiro: sessão lembrada abre o calendário já.
    localPromise.then(start => {
      if (!alive) return;
      local = start;
      // Regra do tutorial, decidida só pelo aparelho, antes de qualquer
      // login/sincronização criar cache novo:
      // - já visto nesta instalação: não mostra (atualização preserva);
      // - instalação que já existia sem a marca (atualizou para a versão
      //   com tutorial): grava a marca em silêncio e não mostra;
      // - nada guardado (primeira instalação ou reinstalação): mostra
      //   ao entrar, mesmo que a conta/nuvem já conheça o tutorial.
      hadExistingInstallRef.current = !!start.hadExistingInstall;
      if (start.tutorialSeenThisInstall || start.hadExistingInstall) {
        if (!start.tutorialSeenThisInstall) saveTutorialSeenThisInstall();
        setTutorialSeenThisInstall(true);
      } else {
        freshInstall.current = true;
        setTutorialSeenThisInstall(false);
      }
      setAccounts(start.accounts);
      setLoginDark(start.lastDark);
      const cached = start.sessionId
        ? start.accounts.find(a => a.id === start.sessionId) : undefined;
      if (cached && !authResolved.current && !accountRef.current) {
        setSyncing(true);
        showAccount({ ...cached, data: { ...defaultData(), ...cached.data } });
        syncReminders(cached.data);
      }
    });

    // 2) Auth em paralelo (não espera o cache): confirma a sessão e
    //    dispara a sincronização da nuvem em segundo plano.
    const unsub = watchAuth(async user => {
      if (!alive) return;
      authResolved.current = true;
      if (!user) {
        wasLoggedOut.current = true;
        // sem sessão (ou expirada/revogada): login, sem calendário
        accountRef.current = null;
        setAccount(null); setSyncing(false);
        resetScreen('login'); setReady(true);
        saveSession(null);
        return;
      }
      const start = local ?? await localPromise;
      if (!alive) return;
      local = start;
      const cached = start.accounts.find(a => a.id === user.uid);
      const legacy = start.accounts.find(a => a.email === (user.email ?? '').toLowerCase())
        ?? start.accounts.find(a => a.id === start.sessionId);
      const immediate: Account = {
        id: user.uid,
        name: user.displayName ?? cached?.name ?? legacy?.name ?? (user.email ?? '').split('@')[0],
        email: user.email ?? '',
        salt: '', passHash: '',
        createdAt: user.metadata.creationTime ?? cached?.createdAt ?? new Date().toISOString(),
        data: { ...defaultData(), ...(cached?.data ?? legacy?.data ?? {}) },
        savedAt: cached?.savedAt ?? new Date().toISOString(),
        photoURL: user.photoURL,
        provider: user.providerData[0]?.providerId ?? 'password',
      };
      const knownLocal = !!(cached || legacy);
      if (freshInstall.current || wasLoggedOut.current) {
        pendingTutorial.current = { uid: user.uid, name: immediate.name, knownLocal };
      }
      wasLoggedOut.current = false;
      const alreadyShowing = accountRef.current?.id === user.uid;
      if (!alreadyShowing) { showAccount(immediate); syncReminders(immediate.data); }
      else {
        // já estávamos mostrando o cache: só atualiza perfil/foto
        const cur = accountRef.current!;
        const merged = { ...cur, name: immediate.name, email: immediate.email,
          photoURL: immediate.photoURL, provider: immediate.provider };
        accountRef.current = merged; setAccount(merged);
      }

      // 3) nuvem em segundo plano: nunca bloqueia a abertura.
      setSyncing(true);
      const editsAtStart = editVersion.current;
      try {
        const cloud = await loadCloudData(user.uid);
        if (!alive || accountRef.current?.id !== user.uid) return;
        if (pendingTutorial.current?.uid === user.uid) {
          setTutorialWelcome({ name: pendingTutorial.current.name,
            isNew: !pendingTutorial.current.knownLocal && !cloud });
        }
        if (cloud) {
          if (editVersion.current === editsAtStart) {
            const cur = accountRef.current!;
            const merged: Account = { ...cur, data: { ...defaultData(), ...cloud.data },
              savedAt: new Date().toISOString() };
            accountRef.current = merged; setAccount(merged);
            setAccounts(prev => {
              const next = prev.some(a => a.id === merged.id)
                ? prev.map(a => (a.id === merged.id ? merged : a)) : [...prev, merged];
              saveAccounts(next);
              return next;
            });
            syncReminders(merged.data);
          } else {
            // editou enquanto sincronizava: a edição local vence e sobe.
            const cur = accountRef.current!;
            await saveCloudData(cur.id, cur.data, { name: cur.name, email: cur.email });
          }
          if (alive && accountRef.current?.id === user.uid) {
            setCloudStatus('saved');
          }
        } else {
          // primeira vez na nuvem: migra cache/conta local antiga atrás
          const cur = accountRef.current!;
          await saveCloudData(cur.id, cur.data, { name: cur.name, email: cur.email });
          if (alive && accountRef.current?.id === user.uid) {
            setCloudStatus('saved');
          }
        }
      } catch (e: any) {
        if (pendingTutorial.current?.uid === user.uid) {
          setTutorialWelcome({ name: pendingTutorial.current.name,
            isNew: !pendingTutorial.current.knownLocal });
        }
        if (alive && accountRef.current?.id === user.uid) {
          setCloudStatus(String(e?.code ?? '').includes('permission-denied') ? 'denied' : 'offline');
        }
      } finally {
        if (alive && accountRef.current?.id === user.uid) setSyncing(false);
      }
    });

    // Rede de segurança: se o Auth travar sem cache, mostra o login em
    // vez de spinner infinito (com cache o calendário já está na tela).
    const fallback = setTimeout(() => {
      if (alive && !authResolved.current && !accountRef.current) {
        resetScreen('login'); setReady(true);
      }
    }, 5000);

    return () => { alive = false; clearTimeout(fallback); unsub(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Já no primeiro uso: registra a verificação em segundo plano e pede
  // a permissão de notificação, para avisar de versão nova na barra
  // mesmo se a pessoa passar muito tempo sem abrir o aplicativo.
  useEffect(() => {
    registerUpdateBackgroundCheck();
    prepareUpdateNotifications();
  }, []);

  // Splash nativa some no primeiro conteúdo pronto (cache ou login).
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  const persist = useCallback(async (acc: Account) => {
    editVersion.current += 1;
    const stamped = { ...acc, savedAt: new Date().toISOString() };
    setAccount(stamped);
    setAccounts(prev => {
      const next = prev.some(a => a.id === stamped.id)
        ? prev.map(a => (a.id === stamped.id ? stamped : a))
        : [...prev, stamped];
      saveAccounts(next);
      return next;
    });
    if (stamped.data.dark != null) saveLastDark(stamped.data.dark);
    accountRef.current = stamped;
    // salva na nuvem (junta edições seguidas numa gravação só);
    // com o backup automático desligado, fica só neste aparelho.
    if (cloudTimer.current) clearTimeout(cloudTimer.current);
    if (stamped.data.backupAuto === false) { setCloudStatus('offline'); return stamped; }
    setCloudStatus('saving');
    cloudTimer.current = setTimeout(async () => {
      const cur = accountRef.current;
      if (!cur) return;
      try {
        await saveCloudData(cur.id, cur.data, { name: cur.name, email: cur.email });
        setCloudStatus('saved');
      } catch (e: any) {
        setCloudStatus(String(e?.code ?? '').includes('permission-denied') ? 'denied' : 'offline');
      }
    }, 900);
    return stamped;
  }, []);

  const update = useCallback((patch: Partial<UserData>) => {
    if (!account) return;
    const next = { ...account, data: { ...account.data, ...patch } };
    persist(next);
    if (patch.notif || patch.scaleId || patch.scaleStart || patch.hours) syncReminders(next.data);
  }, [account, persist]);

  const tutorialTargetRef = useCallback((step: number) => {
    const action = tutorialSteps[step]?.action ?? 'welcome';
    if (action === 'calendar' || action === 'colors') return calendarCardRef.current;
    if (action.startsWith('panel:')) return panelRef.current;
    if (action === 'month') return monthControlsRef.current;
    if (action === 'legend') return legendDetailRef.current;
    if (action === 'gear') return gearRef.current;
    if (action === 'share') return shareRef.current;
    if (action.startsWith('settings:')) return settingsRefs.current[action.split(':')[1]];
    if (action.startsWith('theme:')) return themeRefs.current[action.split(':')[1]];
    return null;
  }, [tutorialSteps]);

  // Transição do tutorial sem salto: a troca de tela/painel/rolagem
  // acontece atrás do escurecimento (sem recorte), de forma instantânea;
  // só quando o alvo já está medido e enquadrado é que passo + recorte
  // trocam juntos. Nada de recorte antigo sobre tela nova, nem card
  // pulando atrás de medições atrasadas.
  const prepareTutorialStep = useCallback(async (step: number, stepsOverride?: TutorialStepDef[]) => {
    const steps = stepsOverride ?? tutorialSteps;
    const action = steps[step]?.action ?? 'welcome';
    const token = ++tutorialToken.current;
    const alive = () => tutorialToken.current === token;
    const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
    const targetFor = () => {
      if (action === 'calendar' || action === 'colors') return calendarCardRef.current;
      if (action.startsWith('panel:')) return panelRef.current;
      if (action === 'month') return monthControlsRef.current;
      if (action === 'legend') return legendDetailRef.current;
      if (action === 'gear') return gearRef.current;
      if (action === 'share') return shareRef.current;
    if (action === 'share') return shareRef.current;
      if (action.startsWith('settings:')) return settingsRefs.current[action.split(':')[1]];
      if (action.startsWith('theme:')) return themeRefs.current[action.split(':')[1]];
      return null;
    };
    const measure = () => new Promise<TutorialRect | null>(resolve => {
      let done = false;
      const finish = (r: TutorialRect | null) => { if (!done) { done = true; resolve(r); } };
      const timer = setTimeout(() => finish(null), 300);
      try {
        const target = targetFor();
        if (!target?.measureInWindow) { clearTimeout(timer); finish(null); return; }
        target.measureInWindow((x: number, y: number, width: number, height: number) => {
          clearTimeout(timer);
          finish([x, y, width, height].every(Number.isFinite) && width > 0 && height > 0
            ? { x, y, width, height } : null);
        });
      } catch { clearTimeout(timer); finish(null); }
    });

    setTutorialActive(true);
    if (!steps[step]?.target) {
      setTutorialTransitioning(false);
      setTutorialRect(null);
      setTutorialStep(step);
      setPanel(null);
      setScreenState('calendar');
      return;
    }

    setTutorialTransitioning(true);
    if (action.startsWith('settings:')) {
      setPanel(null);
      setScreenState('settings');
    } else if (action.startsWith('theme:')) {
      setPanel(null);
      setScreenState('theme');
    } else {
      setScreenState('calendar');
      if (action.startsWith('panel:')) setPanel(action.split(':')[1] as PanelId);
      else if (action !== 'gear') setPanel(null);
    }

    // Espera curta e fixa só para montar/medir (animações da tela ficam
    // instantâneas durante o tutorial); tenta de novo se ainda não montou.
    let rect: TutorialRect | null = null;
    for (let i = 0; i < 14 && alive(); i++) {
      await wait(i === 0 ? 190 : 55);
      rect = await measure();
      if (rect) break;
    }
    if (!alive()) return;

    if (rect) {
      const inSettings = action.startsWith('settings:') || action.startsWith('theme:');
      const scroller = inSettings ? settingsScrollRef.current : scrollRef.current;
      const scrollY = inSettings ? settingsScrollYRef.current : scrollYRef.current;
      const winH = Dimensions.get('window').height;
      // Enquadra: alvo abaixo do topo e com espaço para o card embaixo
      // (ou acima, quando o alvo é alto). Rolagem instantânea, atrás do
      // escurecimento — o usuário não vê a tela se mexendo.
      const desiredTop = rect.height > winH * 0.52 ? 86 : Math.max(96, Math.min(150, (winH - rect.height) / 3));
      if (scroller && (rect.y < 82 || rect.y + rect.height > winH - 318)) {
        try { scroller.scrollTo({ y: Math.max(0, scrollY + rect.y - desiredTop), animated: false }); } catch {}
        await wait(90);
        if (!alive()) return;
        rect = (await measure()) ?? rect;
      }
    }
    if (!alive()) return;
    setTutorialRect(rect);
    setTutorialStep(step);
    setTutorialTransitioning(false);
  }, [tutorialSteps]);

  const openTutorial = useCallback((steps: TutorialStepDef[] = TUTORIAL_STEPS) => {
    try {
      screenHistory.current = [];
      setTutorialSteps(steps);
      setTutorialActive(true);
      setTutorialTransitioning(true);
      setTutorialRect(null);
      setTutorialStep(0);
      prepareTutorialStep(0, steps);
    } catch { setTutorialActive(false); setTutorialStep(null); setTutorialTransitioning(false); }
  }, [prepareTutorialStep]);

  const closeTutorial = useCallback(() => {
    tutorialToken.current += 1;
    pendingTutorial.current = null; freshInstall.current = false;
    setTutorialTransitioning(false);
    setTutorialActive(false);
    setTutorialStep(null);
    setTutorialRect(null);
    setPanel(null);
    resetScreen('calendar');
    setTutorialSeenThisInstall(true);
    saveTutorialSeenThisInstall();
  }, [resetScreen]);

  const nextTutorialStep = useCallback(() => {
    if (tutorialStep === null || tutorialTransitioning) return;
    if (tutorialStep >= tutorialSteps.length - 1) { closeTutorial(); return; }
    prepareTutorialStep(tutorialStep + 1);
  }, [tutorialStep, tutorialTransitioning, tutorialSteps, closeTutorial, prepareTutorialStep]);

  // Automático: instalação/reinstalação OU sair e conectar de novo.
  // Espera a classificação novo/retornando (nuvem) para a boas-vindas.
  useEffect(() => {
    if (!account || screen !== 'calendar' || tutorialStep !== null) return;
    if (!pendingTutorial.current || pendingTutorial.current.uid !== account.id) return;
    if (!tutorialWelcome) return;
    const t = setTimeout(() => openTutorial(), 650);
    return () => clearTimeout(t);
  }, [account, screen, tutorialStep, tutorialWelcome, openTutorial]);

  // Card "O que mudou": após atualizar, lê o registro da versão no
  // GitHub; espera tutorial/login assentarem para não disputar a tela.
  useEffect(() => {
    if (!account || screen !== 'calendar' || tutorialStep !== null || whatsNew) return;
    if (pendingTutorial.current || whatsNewChecked.current) return;
    if (tutorialSeenThisInstall === null) return;
    whatsNewChecked.current = true;
    const t = setTimeout(async () => {
      try {
        // Ordem certa: primeiro o aviso de versão nova (com notificação);
        // o "O que mudou" só aparece depois de instalar aquela versão.
        registerUpdateBackgroundCheck();
        await prepareUpdateNotifications();
        const newer = await checkGithubForUpdate(true);
        if (newer) { await notifyUpdateAvailable(newer, true); return; }
        const info = await loadWhatsNew(hadExistingInstallRef.current);
        if (info) setWhatsNew(info);
      } catch {}
    }, 900);
    return () => clearTimeout(t);
  }, [account, screen, tutorialStep, whatsNew, tutorialSeenThisInstall]);

  // Voltar do Android/gesto: fecha tutorial/painel, depois volta à página
  // anterior do histórico (qualquer tela atual ou futura via navigate);
  // só sem página anterior o sistema fecha o aplicativo.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (tutorialStep !== null) { closeTutorial(); return true; }
      if (panel !== null) { setPanel(null); return true; }
      return goBackScreen();
    });
    return () => sub.remove();
  }, [tutorialStep, panel, closeTutorial, goBackScreen]);

  // clima: cache aparece na hora, previsão nova busca em paralelo atrás
  useEffect(() => {
    if (!account?.data.city) { setForecast([]); return; }
    const city = account.data.city;
    let alive = true;
    let fresh = false;
    loadCachedForecast(city).then(days => {
      if (alive && !fresh && days.length) setForecast(days);
    });
    fetchForecast(city)
      .then(f => {
        fresh = true;
        if (alive) { setForecast(f); setWxError(''); }
        saveCachedForecast(city, f);
      })
      .catch(() => { if (alive) setWxError('Não consegui buscar a previsão agora. Confira a internet e tente de novo.'); });
    return () => { alive = false; };
  }, [account?.data.city]);

  useEffect(() => {
    if (prevScale.current && prevScale.current !== data.scaleId) {
      scaleFade.setValue(0.92);
      Animated.timing(scaleFade, { toValue: 1, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    }
    prevScale.current = data.scaleId;
  }, [data.scaleId, scaleFade]);

  // Hoje sempre selecionado: na abertura e quando o dia vira com o app
  // aberto ou voltando do segundo plano, a seleção passa para o novo hoje.
  useEffect(() => {
    const checkDay = () => {
      const nowIso = iso(new Date());
      if (nowIso !== todayRef.current) {
        todayRef.current = nowIso;
        setSelected(nowIso);
        const now = new Date();
        update({ openMonth: `${now.getFullYear()}-${pad(now.getMonth() + 1)}` });
      }
    };
    checkDay();
    const timer = setInterval(checkDay, 30000);
    const sub = AppState.addEventListener('change', st => { if (st === 'active') checkDay(); });
    return () => { clearInterval(timer); sub.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account?.id]);

  const wxByDate = useMemo(() => new Map(forecast.map(f => [f.date, f])), [forecast]);

  const [viewY, viewM] = useMemo(() => {
    const [y, m] = (data.openMonth || '2027-01').split('-').map(Number);
    return [y, m - 1];
  }, [data.openMonth]);

  const pulseHalo = () => {
    halo.setValue(0);
    Animated.timing(halo, { toValue: 1, duration: 500, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  };

  const startMonthTransition = (toY: number, toM: number, selectToday: boolean, fromY: number, fromM: number) => {
    const dir = (toY * 12 + toM) > (fromY * 12 + fromM) ? 1 : -1;
    setMonthMoving({ dir, toY, toM });
    update({ openMonth: `${toY}-${pad(toM + 1)}` });
    if (selectToday) { setSelected(iso(new Date())); pulseHalo(); }
    monthAnim.stopAnimation(); monthFade.stopAnimation(); monthScale.stopAnimation();
    monthAnim.setValue(reducedMotion ? 0 : 46 * dir);
    monthFade.setValue(reducedMotion ? 1 : 0.15);
    monthScale.setValue(reducedMotion ? 1 : 0.985);
    Animated.parallel([
      Animated.timing(monthAnim, { toValue: 0, duration: reducedMotion ? 1 : 560, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: true }),
      Animated.timing(monthFade, { toValue: 1, duration: reducedMotion ? 1 : 480, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(monthScale, { toValue: 1, duration: reducedMotion ? 1 : 560, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: true }),
    ]).start(({ finished }) => {
      if (!finished) return;
      setMonthMoving(null);
      const pend = pendingRef.current; pendingRef.current = null;
      if (pend && (pend.y !== toY || pend.m !== toM)) startMonthTransition(pend.y, pend.m, pend.selectToday, toY, toM);
      else if (pend?.selectToday) { setSelected(iso(new Date())); pulseHalo(); }
    });
  };
  const goMonth = (delta: number) => {
    const intended = pendingRef.current ?? (monthMoving ? { y: monthMoving.toY, m: monthMoving.toM } : { y: viewY, m: viewM });
    const d = new Date(intended.y, intended.m + delta, 1);
    const target = { y: d.getFullYear(), m: d.getMonth() };
    if (monthMoving) {
      const curIdx = monthMoving.toY * 12 + monthMoving.toM;
      if (Math.abs(target.y * 12 + target.m - curIdx) <= 1)
        pendingRef.current = { ...target, selectToday: pendingRef.current?.selectToday ?? false };
    } else startMonthTransition(target.y, target.m, false, viewY, viewM);
  };
  const goToday = () => {
    const now = new Date(); const ty = now.getFullYear(), tm = now.getMonth();
    if (monthMoving) { pendingRef.current = { y: ty, m: tm, selectToday: true }; return; }
    if (ty === viewY && tm === viewM) { setSelected(iso(now)); pulseHalo(); return; }
    startMonthTransition(ty, tm, true, viewY, viewM);
  };

  const monthStats = useMemo(() => {
    let work = 0, off = 0, holidayWorked = 0, extras = 0;
    const daysInMonth = new Date(viewY, viewM + 1, 0).getDate();
    for (let d = 1; d <= daysInMonth; d++) {
      const date = new Date(viewY, viewM, d);
      const kind = dayKind(date, data);
      if (kind === 'work') { work++; if (holidayName(date, ufFromCity(data.city))) holidayWorked++; }
      if (kind === 'off') off++;
      if (data.extras.includes(iso(date))) extras++;
    }
    return { work, off, holidayWorked, extras };
  }, [viewY, viewM, data]);

  const selectDay = (dateIso: string) => {
    setSelected(dateIso);
    pulseHalo();
  };

  if (!ready) {
    return (
      <View style={[styles.center, { backgroundColor: pal.bg }]}>
        <ActivityIndicator size="large" color={pal.primary} />
        <StatusBar style={dark ? 'light' : 'dark'} />
      </View>
    );
  }

  const bgPhoto = data.background?.mode === 'photo' ? data.background.photoUri : null;
  const bgVeil = Math.min(0.85, Math.max(0.25, data.background?.veil ?? 0.55));
  const themeAnimOnPhoto = data.background?.themeAnimOnPhoto !== false;
  const calendarOpacity = bgPhoto ? Math.min(1, Math.max(0.55, data.background?.calendarOpacity ?? 1)) : 1;
  const glassOn = data.background?.glass === true;
  const frameKind = bgPhoto ? (data.background?.frame ?? 'none') : 'none';
  const shell = (children: React.ReactNode) => (
    <View style={{ flex: 1, backgroundColor: pal.bg }}>
      {bgPhoto ? (<>
        <ImageBackground key={bgPhoto} source={{ uri: bgPhoto }} resizeMode="cover"
          style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0,
          backgroundColor: pal.bg, opacity: bgVeil }} />
        {themeAnimOnPhoto && <ThemeParticlesOverlay themeId={theme.id} />}
      </>) : <AnimatedBackground themeId={theme.id} dark={dark} />}
      <StatusBar style={dark ? 'light' : 'dark'} />
      <FadeSlide key={screen} instant={tutorialActive}
        duration={navDir < 0 ? 190 : 420} startOpacity={navDir < 0 ? 0.72 : 0}
        fromX={navDir * (navDir < 0 ? 14 : 34)} style={{ flex: 1 }}>{children}</FadeSlide>
      {tutorialActive && tutorialStep !== null && (
        <TutorialErrorBoundary onClose={closeTutorial}>
          <TutorialOverlay step={tutorialStep} rect={tutorialRect} pal={pal} dark={dark}
            reducedMotion={reducedMotion} welcome={tutorialWelcome} steps={tutorialSteps} transitioning={tutorialTransitioning}
            onNext={nextTutorialStep} onSkip={closeTutorial} />
        </TutorialErrorBoundary>
      )}
      {whatsNew && tutorialStep === null && (
        <WhatsNewCard info={whatsNew} pal={pal} dark={dark} reducedMotion={reducedMotion}
          onClose={() => { markWhatsNewSeen(); setWhatsNew(null); }}
          onTutorial={() => {
            const steps = newsTutorialSteps(whatsNew);
            markWhatsNewSeen(); setWhatsNew(null);
            if (steps.length) openTutorial(steps);
          }} />
      )}
      {frameKind !== 'none' && (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0,
          borderWidth: frameKind === 'simple' ? 6 : 10,
          borderColor: frameKind === 'gold' ? '#c49002' : frameKind === 'festive' ? pal.accent : 'rgba(255,255,255,0.85)' }} />
      )}
      {frameKind === 'festive' && (
        <View pointerEvents="none" style={{ position: 'absolute', left: 10, right: 10, top: 10, bottom: 10,
          borderWidth: 3, borderColor: pal.primary }} />
      )}
      <AppUpdateFlow pal={pal} dark={dark} reducedMotion={reducedMotion}
        enabled={!!account && !tutorialActive && !pendingTutorial.current}
        onUpdateFound={() => setWhatsNew(null)} />
    </View>
  );

  if (!account || screen === 'login') {
    return shell(<LoginScreen pal={pal} />);
  }

  if (screen === 'settings' || screen === 'profile' || screen === 'theme' || screen === 'notif') {
    return shell(
      <SettingsScreens
        screen={screen} navigate={navigate} goBack={goBackScreen} pal={pal} dark={dark}
        account={account} data={data} update={update} cloudStatus={cloudStatus}
        onLogout={async () => { setPanel(null); wasLoggedOut.current = true; await saveSession(null); await signOutAll(); }}
        onDelete={async () => {
          try {
            await deleteCloudData(account.id).catch(() => {});
            await deleteAuthUser();
          } catch (e) {
            Alert.alert('Não consegui apagar', friendlyAuthError(e));
            return;
          }
          const next = accounts.filter(a => a.id !== account.id);
          setAccounts(next); await saveAccounts(next);
          await saveSession(null);
        }}
        onImport={async (imported: UserData) => {
          // Backup não mexe no tutorial: o "já visto" é só do aparelho.
          await persist({ ...account, data: {
            ...defaultData(), ...stripLegacyTutorialSeen(imported),
          } });
        }}
        onTutorial={() => openTutorial()} settingsRefs={settingsRefs} themeRefs={themeRefs}
        settingsScrollRef={settingsScrollRef} tutorialActive={tutorialActive} onSettingsScroll={(y: number) => { settingsScrollYRef.current = y; }}
      />,
    );
  }

  /* ----- calendário ----- */
  const sc = scaleById(data.scaleId);
  const gross = shiftMinutes(data.hours.start, data.hours.end);
  const net = Math.max(gross - data.hours.pauseMin, 0);
  const circles: { id: Exclude<PanelId, null>; icon: string; label: string; sub: string; sub2?: string }[] = [
    { id: 'escala', icon: '🗓️', label: 'Escala', sub: sc.label },
    { id: 'extras', icon: '⭐', label: 'Extras', sub: `${data.extras.length}` },
    { id: 'resumo', icon: '📊', label: 'Resumo', sub: `${monthStats.work} trab.` },
    { id: 'horas', icon: '🕐', label: 'Horas', sub: fmtHours(net) },
    { id: 'clima', icon: '🌤️', label: 'Clima',
      sub: data.city ? data.city.name : 'Escolher',
      sub2: data.city ? (ufOfCity(data.city) || undefined) : undefined },
  ];

  return shell(
    <>
    <ScrollView ref={scrollRef} scrollEnabled={!tutorialActive} onScroll={e => { scrollYRef.current = e.nativeEvent.contentOffset.y; }} scrollEventThrottle={16} contentContainerStyle={styles.page}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: pal.text }]}>Minha Escala</Text>
          <Text style={{ color: pal.muted, fontSize: 13 }}>
            Escala {sc.label} · desde {fmtBR(data.scaleStart)}
            {syncing ? '  ·  ☁️ Sincronizando…' : ''}
          </Text>
        </View>
        <View ref={shareRef} collapsable={false} style={{ marginRight: 8 }}>
          <Pressable onPress={() => setShareOpen(true)} hitSlop={10}
            accessibilityRole="button" accessibilityLabel="Compartilhar e exportar"
            style={[styles.gear, { backgroundColor: pal.surface, borderColor: pal.border }]}>
            <Text style={{ fontSize: 19 }}>📤</Text>
          </Pressable>
        </View>
        <View ref={gearRef} collapsable={false}>
          <Pressable onPress={() => navigate('settings')} hitSlop={10}
            accessibilityRole="button" accessibilityLabel="Configurações"
            style={[styles.gear, { backgroundColor: pal.surface, borderColor: pal.border }]}>
            <Text style={{ fontSize: 20 }}>⚙️</Text>
          </Pressable>
        </View>
      </View>

      <LetterGreeting greeting={theme.greeting} pal={pal} />

      <View ref={circlesRowRef} collapsable={false} style={styles.circlesRow}>
        {circles.map(c => (
          <View key={c.id} ref={r => { circleRefs.current[c.id] = r; }}
            collapsable={false} style={{ flex: 1 }}>
            <CircleButton c={c} active={panel === c.id} pal={pal} dark={dark}
              onPress={() => setPanel(panel === c.id ? null : c.id)} />
          </View>
        ))}
      </View>

      <View ref={panelRef} collapsable={false}>
      <Panel open={panel !== null} pal={pal} instant={tutorialActive} glass={glassOn}>
        <FadeSlide key={panel ?? 'none'} instant={tutorialActive}>
        {panel === 'escala' && <EscalaPanel pal={pal} data={data} update={update} />}
        {panel === 'extras' && <ExtrasPanel pal={pal} data={data} update={update} selected={selected} />}
        {panel === 'resumo' && <ResumoPanel pal={pal} data={data} viewY={viewY} viewM={viewM} stats={monthStats} />}
        {panel === 'horas' && <HorasPanel pal={pal} data={data} update={update} stats={monthStats} viewY={viewY} viewM={viewM} />}
        {panel === 'clima' && <ClimaPanel pal={pal} data={data} update={update} forecast={forecast} wxError={wxError} />}
        </FadeSlide>
      </Panel>
      </View>

      <View ref={calendarCardRef} collapsable={false}>
      <Animated.View
        style={[styles.pageCard, {
          backgroundColor: withAlpha(pal.surface, glassOn ? Math.min(calendarOpacity, 0.55) : calendarOpacity), borderColor: glassOn ? 'rgba(255,255,255,0.45)' : pal.border,
          opacity: Animated.multiply(scaleFade, monthFade),
          transform: [{ translateX: monthAnim }, { scale: monthScale }],
        }]}>
        <View>
          <MonthPage y={viewY} m={viewM}
            pal={pal} data={data} wxByDate={wxByDate} selected={selected}
            halo={halo} onSelectDay={selectDay} />
        </View>
        {/* controles por cima da página: setas e botão Hoje */}
        <View ref={monthControlsRef} collapsable={false} style={styles.pageControls} pointerEvents="box-none">
          <Pressable onPress={() => goMonth(-1)} hitSlop={8} accessibilityRole="button"
            accessibilityLabel="Mês anterior"
            style={({ pressed }) => [styles.arrowBtn, {
              backgroundColor: pal.surfaceAlt, borderColor: pal.border, opacity: pressed ? 0.7 : 1,
            }]}>
            <Text style={{ color: pal.primary, fontSize: 24, fontWeight: '700', lineHeight: 26 }}>‹</Text>
          </Pressable>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Pressable onPress={goToday} hitSlop={6} accessibilityRole="button"
              accessibilityLabel="Ir para hoje"
              style={({ pressed }) => [styles.hojeBtn, {
                backgroundColor: '#1e7d46', borderColor: '#f2b705',
                shadowColor: '#1e7d46',
                opacity: pressed ? 0.88 : 1,
                transform: [{ scale: pressed ? 0.96 : 1 }, { translateY: pressed ? 1 : 0 }],
                elevation: pressed ? 1 : 4,
              }]}>
              <Text style={{ fontSize: 13 }}>📅</Text>
              <Text style={{ color: '#ffffff', fontWeight: '800', fontSize: 14 }}>Hoje</Text>
            </Pressable>
            <Pressable onPress={() => goMonth(1)} hitSlop={8} accessibilityRole="button"
              accessibilityLabel="Próximo mês"
              style={({ pressed }) => [styles.arrowBtn, {
                backgroundColor: pal.surfaceAlt, borderColor: pal.border, opacity: pressed ? 0.7 : 1,
              }]}>
              <Text style={{ color: pal.primary, fontSize: 24, fontWeight: '700', lineHeight: 26 }}>›</Text>
            </Pressable>
          </View>
        </View>
      </Animated.View>
      </View>

      <View ref={legendDetailRef} collapsable={false} style={styles.legendDetailRow}>
        <Legend pal={pal} data={data} forecast={forecast} glass={glassOn} />
        <DayDetail key={selected} pal={pal} data={data} update={update} dateIso={selected} wx={wxByDate.get(selected)} glass={glassOn} />
      </View>
      <Text style={{ color: pal.muted, textAlign: 'center', marginTop: 16, fontSize: 12 }}>
        {account.savedAt ? `Dados salvos às ${pad(new Date(account.savedAt).getHours())}:${pad(new Date(account.savedAt).getMinutes())}` : ''}
      </Text>
    </ScrollView>
    <Modal visible={shareOpen} transparent animationType="fade" onRequestClose={() => setShareOpen(false)}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' }}
        onPress={() => setShareOpen(false)}>
        <Pressable onPress={() => {}} style={{ backgroundColor: pal.surface, borderTopLeftRadius: 24,
          borderTopRightRadius: 24, padding: 20, paddingBottom: 34 }}>
          <FadeSlide>
          <Text style={[styles.panelTitle, { color: pal.text }]}>📤 Compartilhar e exportar</Text>
          <Text style={{ color: pal.muted, marginBottom: 14 }}>
            {monthTitleOf(viewY, viewM)} · escala {sc.label}
          </Text>
          <View style={{ gap: 8 }}>
            <Btn label="🖼️ Compartilhar imagem do mês" pal={pal} onPress={async () => {
              try {
                const uri = await captureRef(calendarCardRef, { format: 'png', quality: 1 });
                setShareOpen(false);
                if (await Sharing.isAvailableAsync())
                  await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Minha Escala' });
              } catch { Alert.alert('Não consegui gerar a imagem', 'Tente de novo.'); }
            }} />
            <Btn ghost label="📄 Exportar PDF do mês" pal={pal} onPress={async () => {
              try {
                const uri = `${FileSystem.documentDirectory}minha-escala-${viewY}-${pad(viewM + 1)}.pdf`;
                await FileSystem.writeAsStringAsync(uri, buildPdfBase64(monthShareLines(data, viewY, viewM)),
                  { encoding: FileSystem.EncodingType.Base64 });
                setShareOpen(false);
                if (await Sharing.isAvailableAsync())
                  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Minha Escala' });
              } catch { Alert.alert('Não consegui gerar o PDF', 'Tente de novo.'); }
            }} />
            <Btn ghost label="💬 Compartilhar em texto" pal={pal} onPress={async () => {
              setShareOpen(false);
              try { await Share.share({ message: monthShareLines(data, viewY, viewM).join('\n') }); } catch {}
            }} />
            <Btn ghost label="Fechar" pal={pal} onPress={() => setShareOpen(false)} />
          </View>
          </FadeSlide>
        </Pressable>
      </Pressable>
    </Modal>
    </>,
  );
}

/* ---------- painéis ---------- */

function EscalaPanel({ pal, data, update }: any) {
  const [showPicker, setShowPicker] = useState(false);
  return (
    <View>
      <Text style={[styles.panelTitle, { color: pal.text }]}>Sua escala</Text>
      <View style={styles.chipRow}>
        {SCALES.map(s => (
          <AnimatedChip key={s.id} label={s.label} pal={pal}
            active={data.scaleId === s.id} onPress={() => update({ scaleId: s.id })} />
        ))}
      </View>
      <Text style={{ color: pal.muted, marginBottom: 12 }}>{scaleById(data.scaleId).desc}.</Text>
      <PickerField label="Primeiro dia de trabalho da escala" pal={pal} icon="🗓️"
        value={fmtBR(data.scaleStart)} onPress={() => setShowPicker(true)} />
      {showPicker && (
        <DateTimePicker value={parseISO(data.scaleStart)} mode="date" display="default" locale="pt-BR"
          onChange={(event: any, date?: Date) => {
            setShowPicker(false);
            if (event.type === 'set' && date) update({ scaleStart: iso(date) });
          }} />
      )}
    </View>
  );
}

function ExtrasPanel({ pal, data, update, selected }: any) {
  const [showPicker, setShowPicker] = useState(false);
  const add = (dateIso: string) => {
    if (!data.extras.includes(dateIso)) update({ extras: [...data.extras, dateIso].sort() });
  };
  return (
    <View>
      <Text style={[styles.panelTitle, { color: pal.text }]}>Minhas datas extras</Text>
      <Text style={{ color: pal.muted, marginBottom: 12 }}>
        Data extra é um dia com algo diferente para você. Ela não é feriado e a marcação é igual em qualquer dia.
      </Text>
      <Btn label="🗓️ Adicionar nova data" pal={pal} onPress={() => setShowPicker(true)} />
      {showPicker && (
        <DateTimePicker value={selected ? parseISO(selected) : new Date()} mode="date"
          display="default" locale="pt-BR"
          onChange={(event: any, date?: Date) => {
            setShowPicker(false);
            if (event.type === 'set' && date) add(iso(date));
          }} />
      )}
      {data.extras.length === 0
        ? <Text style={{ color: pal.muted, marginTop: 14 }}>Nenhuma data extra ainda.</Text>
        : data.extras.map((d: string) => (
          <View key={d} style={[styles.listRow, { borderColor: pal.border }]}>
            <Text style={{ color: pal.text, fontWeight: '700' }}>⭐ {fmtBR(d)}</Text>
            <Pressable onPress={() => update({ extras: data.extras.filter((x: string) => x !== d) })} hitSlop={8}>
              <Text style={{ color: '#c62828', fontWeight: '700' }}>Remover</Text>
            </Pressable>
          </View>
        ))}
    </View>
  );
}

function ResumoPanel({ pal, data, viewY, viewM, stats }: any) {
  const yearStats = useMemo(() => {
    let work = 0, off = 0, holidayWorked = 0;
    for (let m = 0; m < 12; m++) {
      const dim = new Date(viewY, m + 1, 0).getDate();
      for (let d = 1; d <= dim; d++) {
        const date = new Date(viewY, m, d);
        const kind = dayKind(date, data);
        if (kind === 'work') { work++; if (holidayName(date, ufFromCity(data.city))) holidayWorked++; }
        if (kind === 'off') off++;
      }
    }
    return { work, off, holidayWorked };
  }, [viewY, data]);
  const Row = ({ k, v }: any) => (
    <View style={styles.statRow}>
      <Text style={{ color: pal.muted }}>{k}</Text>
      <Text style={{ color: pal.text, fontWeight: '800' }}>{v}</Text>
    </View>
  );
  return (
    <View>
      <Text style={[styles.panelTitle, { color: pal.text }]}>
        Resumo de {MONTHS[viewM]} de {viewY}
      </Text>
      <Row k="Dias de trabalho" v={stats.work} />
      <Row k="Dias de folga" v={stats.off} />
      <Row k="Feriados trabalhados" v={stats.holidayWorked} />
      <Row k="Datas extras" v={stats.extras} />
      <Text style={[styles.panelTitle, { color: pal.text, marginTop: 16 }]}>Ano de {viewY}</Text>
      <Row k="Dias de trabalho" v={yearStats.work} />
      <Row k="Dias de folga" v={yearStats.off} />
      <Row k="Feriados trabalhados" v={yearStats.holidayWorked} />
    </View>
  );
}

function HorasPanel({ pal, data, update, stats, viewY, viewM }: any) {
  const h = data.hours;
  const pauseType = effectivePauseType(h.pauseType);
  const [picker, setPicker] = useState<'start' | 'end' | 'pause' | null>(null);
  // Migra valores antigos (intervalo/sem pausa) para almoço, sem perder a duração.
  useEffect(() => {
    if (h.pauseType !== pauseType) update({ hours: { ...h, pauseType } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [h.pauseType]);
  const set = (patch: any) => update({ hours: { ...h, pauseType, ...patch } });
  const gross = shiftMinutes(h.start, h.end);
  const pause = h.pauseMin;
  const net = Math.max(gross - pause, 0);
  const sc = scaleById(data.scaleId);
  const daysPerWeek = (sc.work / (sc.work + sc.off)) * 7;
  const pauseDate = () => { const d = new Date(); d.setHours(Math.floor(pause / 60), pause % 60, 0, 0); return d; };
  return (
    <View>
      <Text style={[styles.panelTitle, { color: pal.text }]}>Horas trabalhadas</Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <PickerField label="Entrada" pal={pal} icon="🕐" value={h.start} onPress={() => setPicker('start')} />
        </View>
        <View style={{ flex: 1 }}>
          <PickerField label="Saída" pal={pal} icon="🕐" value={h.end} onPress={() => setPicker('end')} />
        </View>
      </View>
      <Text style={[styles.label, { color: pal.muted }]}>Pausa</Text>
      <View style={styles.chipRow}>
        {PAUSE_TYPES.map(p => (
          <AnimatedChip key={p} label={p} pal={pal} capitalize
            active={pauseType === p} onPress={() => set({ pauseType: p })} />
        ))}
      </View>
      <PickerField label={`Tempo de ${pauseType}`} pal={pal} icon="⏱️"
        value={fmtHours(pause)} onPress={() => setPicker('pause')} />
      {picker && (
        <DateTimePicker
          value={picker === 'pause' ? pauseDate() : timeToDate(picker === 'start' ? h.start : h.end)}
          mode="time" display="default" locale="pt-BR" is24Hour
          onChange={(event: any, date?: Date) => {
            const which = picker; setPicker(null);
            if (event.type !== 'set' || !date) return;
            if (which === 'pause') set({ pauseMin: date.getHours() * 60 + date.getMinutes() });
            else set({ [which]: dateToTime(date) });
          }} />
      )}
      {pause >= gross && (
        <Text style={{ color: '#c62828', marginBottom: 10 }}>
          Atenção: a pausa está maior ou igual à jornada, então o tempo líquido ficou zerado.
        </Text>
      )}
      <Topic title="Por dia" color={pal.primary} pal={pal}>
        <Text style={{ color: pal.text }}>
          Jornada de {fmtHours(gross)} ({h.start} às {h.end})
          {pause > 0 ? ` − ${fmtHours(pause)} de ${pauseType}` : ''} = <Text style={{ fontWeight: '800' }}>{fmtHours(net)} líquidas</Text>
        </Text>
      </Topic>
      <Topic title="Por semana" color={pal.primary} pal={pal}>
        <Text style={{ color: pal.text }}>
          Na escala {sc.label} são em média {daysPerWeek.toFixed(2).replace('.', ',')} dias de trabalho por semana:
          {' '}<Text style={{ fontWeight: '800' }}>{fmtHours(net * daysPerWeek)} líquidas</Text>
          {pause > 0 ? ` e ${fmtHours(pause * daysPerWeek)} de pausa` : ''}.
        </Text>
      </Topic>
      <Topic title="Por mês" color={pal.primary} pal={pal}>
        <Text style={{ color: pal.text }}>
          Em {MONTHS[viewM]} de {viewY} são {stats.work} dias de trabalho:
          {' '}<Text style={{ fontWeight: '800' }}>{fmtHours(net * stats.work)} líquidas</Text>
          {pause > 0 ? ` e ${fmtHours(pause * stats.work)} de pausa` : ''}.
        </Text>
      </Topic>
    </View>
  );
}

const ClimaPanel = React.memo(function ClimaPanel({ pal, data, update, forecast, wxError }: any) {
  const [uf, setUf] = useState(() => ufOfCity(data.city));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  // A lista de cidades é pesada (centenas de cards): ela só monta um instante
  // depois que o painel começa a abrir, com o espaço já reservado, para a
  // abertura não travar nem dar salto. Depois disso, trocar de estado é
  // instantâneo porque as cidades já estão dentro do aplicativo.
  const [listReady, setListReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setListReady(true), 380);
    return () => clearTimeout(t);
  }, []);

  const cities = useMemo(() => (uf ? citiesOfUf(uf) : []), [uf]);

  const pickState = useCallback((code: string) => {
    setUf(code); setMsg('');
  }, []);
  const pickCity = useCallback(async (name: string) => {
    const stateName = STATES.find(st => st[0] === uf)?.[1] ?? '';
    setBusy(true); setMsg('');
    try {
      const city = await geocodeCity(name, stateName);
      if (city) update({ city });
      else setMsg('Não encontrei essa cidade. Tente outra da lista.');
    } catch { setMsg('Não consegui buscar essa cidade agora. Confira a internet.'); }
    setBusy(false);
  }, [uf, update]);
  const useLocation = async () => {
    setBusy(true); setMsg('');
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') { setMsg('Permissão de localização negada.'); setBusy(false); return; }
      const pos = await Location.getCurrentPositionAsync({});
      const city = await reverseCity(pos.coords.latitude, pos.coords.longitude);
      update({ city });
      const cityUf = ufOfCity(city);
      if (cityUf) setUf(cityUf);
    } catch { setMsg('Não consegui pegar sua localização agora.'); }
    setBusy(false);
  };
  const activeCity = data.city && ufOfCity(data.city) === uf ? data.city.name : '';
  const renderCity = useCallback(({ item: name }: { item: string }) => {
    const active = name === activeCity;
    return (
      <Pressable onPress={() => pickCity(name)}
        style={[styles.chip, styles.cityChip, {
          backgroundColor: active ? pal.primary : pal.surfaceAlt,
          borderColor: active ? pal.primary : pal.border,
        }]}>
        <Text style={{ color: active ? '#fff' : pal.text, fontWeight: '700' }}>{name}</Text>
      </Pressable>
    );
  }, [activeCity, pal, pickCity]);

  return (
    <View>
      <Text style={[styles.panelTitle, { color: pal.text }]}>Clima nas folgas</Text>
      {data.city
        ? <Text style={{ color: pal.muted, marginBottom: 10 }}>
            Cidade atual: {data.city.name}{ufOfCity(data.city) ? ` · ${ufOfCity(data.city)}` : data.city.state ? `, ${data.city.state}` : ''} — {data.city.country}
          </Text>
        : <Text style={{ color: pal.muted, marginBottom: 10 }}>Nenhuma cidade escolhida ainda.</Text>}

      <Text style={[styles.label, { color: pal.muted }]}>1 · Estado</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {STATES.map(([code]) => (
            <Pressable key={code} onPress={() => pickState(code)}
              style={[styles.chip, { backgroundColor: uf === code ? pal.primary : pal.surfaceAlt, borderColor: pal.border }]}>
              <Text style={{ color: uf === code ? '#fff' : pal.text, fontWeight: '800' }}>{code}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>

      <Text style={[styles.label, { color: pal.muted }]}>
        2 · Cidade{uf ? ` · ${cities.length} cidades de ${uf}, deslize para o lado` : ''}
      </Text>
      <View style={{ height: 56, marginBottom: 10, justifyContent: 'center' }}>
        {!uf
          ? <Text style={{ color: pal.muted }}>Escolha o estado acima para ver as cidades.</Text>
          : !listReady
            ? <Text style={{ color: pal.muted }}>Cidades de {uf}…</Text>
            : (
              <FlatList
                key={uf}
                horizontal showsHorizontalScrollIndicator={false}
                data={cities} keyExtractor={name => name}
                renderItem={renderCity}
                extraData={activeCity}
                initialNumToRender={8}
                maxToRenderPerBatch={8}
                windowSize={2}
                updateCellsBatchingPeriod={50}
                removeClippedSubviews
                contentContainerStyle={{ gap: 8, paddingVertical: 2, alignItems: 'center' }} />
            )}
      </View>
      {busy && <ActivityIndicator color={pal.primary} style={{ marginVertical: 8 }} />}
      {!!msg && <Text style={{ color: '#c62828', marginVertical: 8 }}>{msg}</Text>}
      {!!wxError && <Text style={{ color: '#c62828', marginVertical: 8 }}>{wxError}</Text>}

      <View style={{ gap: 8, marginTop: 6 }}>
        <Btn ghost label="📍 Usar minha localização" pal={pal} onPress={useLocation} />
        {data.city && (
          <Btn ghost label="Limpar cidade salva" pal={pal} onPress={() => update({ city: null })} />
        )}
      </View>
      <Text style={{ color: pal.muted, fontSize: 12, marginTop: 10 }}>
        A cidade escolhida fica salva na sua conta, para não precisar escolher de novo.
        As cidades já vêm dentro do aplicativo (lista oficial do IBGE), então aparecem
        na hora ao trocar de estado. Previsão: Open-Meteo, gratuita e sem chave, próximos 16 dias.
      </Text>

      {forecast.length > 0 && (
        <View style={{ marginTop: 14 }}>
          <Text style={[styles.label, { color: pal.muted }]}>Próximas folgas com previsão</Text>
          {forecast.filter((f: DayWeather) => dayKind(parseISO(f.date), data) === 'off').map((f: DayWeather) => (
            <View key={f.date} style={[styles.listRow, { borderColor: pal.border, backgroundColor: pal.off }]}>
              <Text style={{ color: pal.offText, fontWeight: '700' }}>{fmtBR(f.date)}</Text>
              <Text style={{ color: pal.offText }}>
                {weatherLabel(f.code)[0]} {weatherLabel(f.code)[1]} · {f.tmax}°/{f.tmin}° · chuva {f.rain}%
              </Text>
            </View>
          ))}
          {forecast.every((f: DayWeather) => dayKind(parseISO(f.date), data) !== 'off') && (
            <Text style={{ color: pal.muted }}>Nenhuma folga nos próximos 16 dias.</Text>
          )}
        </View>
      )}
    </View>
  );
});
function Legend({ pal, data, forecast, glass }: any) {
  const Item = ({ color, label, dashed, border }: any) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 7 }}>
      <View style={{
        width: 16, height: 16, borderRadius: 5, backgroundColor: color, flexShrink: 0,
        borderWidth: dashed ? 1.6 : 0, borderColor: border ?? pal.holiday, borderStyle: 'dashed',
      }} />
      <Text style={{ color: pal.text, fontSize: 11.5, lineHeight: 14, flex: 1 }}>{label}</Text>
    </View>
  );
  const last = forecast[forecast.length - 1];
  return (
    <View style={[styles.panel, styles.legendCard, { backgroundColor: glass ? withAlpha(pal.surface, 0.55) : pal.surface, borderColor: glass ? 'rgba(255,255,255,0.45)' : pal.border }]}>
      <Text style={[styles.panelTitle, { color: pal.text, fontSize: 15, marginBottom: 10 }]}>Legenda</Text>
      <Item color={pal.work} label="Trabalho" />
      <Item color={pal.off} label="Folga" />
      <Item color={pal.holidayWork} label="Feriado em dia de trabalho" />
      <Item color={pal.holidayOffBg} label="Feriado na folga" dashed />
      <Item color={pal.extra} label="Data extra" />
      <Item color={pal.before} label="Antes do início da escala" dashed border={pal.beforeText} />
      <Text style={{ color: pal.muted, marginTop: 4, fontSize: 11, lineHeight: 15 }}>
        {data.city
          ? last
            ? `🌤️ Previsão em ${data.city.name} até ${fmtBR(last.date)}.`
            : `Buscando a previsão de ${data.city.name}…`
          : '🌤️ Escolha uma cidade na aba Clima para ver a previsão nos dias.'}
      </Text>
    </View>
  );
}

function DayDetail({ pal, data, update, dateIso, wx, glass }: any) {
  const date = parseISO(dateIso);
  const kind = dayKind(date, data);
  const uf = ufFromCity(data.city);
  const holiday = holidayInfo(date, uf);
  const isExtra = data.extras.includes(dateIso);
  const sc = scaleById(data.scaleId);
  const note: string = data.notes?.[dateIso] ?? '';
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note);
  const saveNote = () => {
    const notes = { ...(data.notes ?? {}) };
    if (draft.trim()) notes[dateIso] = draft.trim(); else delete notes[dateIso];
    update({ notes });
    setEditing(false);
  };
  const deleteNote = () => {
    const notes = { ...(data.notes ?? {}) };
    delete notes[dateIso];
    update({ notes });
    setDraft(''); setEditing(false);
  };
  const closeEditor = useCallback(() => {
    setDraft(note);
    setEditing(false);
  }, [note]);

  // Fechar o teclado também fecha a escrita, mas só quando não há nada
  // escrito. Com texto no rascunho, o editor continua aberto para a
  // pessoa revisar, salvar ou cancelar sem perder o que escreveu.
  useEffect(() => {
    if (!editing) return;
    const sub = Keyboard.addListener('keyboardDidHide', () => {
      if (!draft.trim()) closeEditor();
    });
    return () => sub.remove();
  }, [editing, draft, closeEditor]);
  return (<>
    <View style={[styles.panel, styles.detailCard, { backgroundColor: glass ? withAlpha(pal.surface, 0.55) : pal.surface, borderColor: glass ? 'rgba(255,255,255,0.45)' : pal.border }]}>
      <Text style={[styles.panelTitle, { color: pal.text, textTransform: 'capitalize', fontSize: 15, lineHeight: 20 }]}>{fmtDateLong(date)}</Text>
      <Topic title="Escala" color={pal.primary} pal={pal}>
        <Text style={{ color: pal.text, fontSize: 14.5, lineHeight: 20, flexShrink: 1 }}>
          {kind === 'before'
            ? `Antes do início da escala. A escala ${sc.label} começa em ${fmtBR(data.scaleStart)}, então este dia não entra na contagem.`
            : kind === 'work' ? `Dia de trabalho na escala ${sc.label}.` : `Dia de folga na escala ${sc.label}. 🎉`}
        </Text>
      </Topic>
      {holiday && (
        <Topic title="Feriado" color={pal.holiday} pal={pal}>
          <Text style={{ color: pal.text, fontSize: 14.5, lineHeight: 20, flexShrink: 1 }}>
            {holiday.name} ({holiday.scope === 'estadual' ? `feriado estadual${uf ? ` · ${uf}` : ''}` : 'feriado nacional'})
          </Text>
        </Topic>
      )}
      {isExtra && (
        <Topic title="Data extra" color={pal.extra} pal={pal}>
          <Text style={{ color: pal.text, fontSize: 14.5, lineHeight: 20, flexShrink: 1 }}>Você marcou este dia como data extra.</Text>
        </Topic>
      )}
      <Topic title="Anotação" color={pal.accent} pal={pal}>
        {note ? (<>
          <Text style={{ color: pal.text, fontSize: 14.5, lineHeight: 20, flexShrink: 1 }}>{note}</Text>
          <View style={{ flexDirection: 'row', gap: 14, marginTop: 8 }}>
            <Pressable onPress={() => { setDraft(note); setEditing(true); }} hitSlop={8}>
              <Text style={{ color: pal.primary, fontWeight: '800' }}>Editar</Text>
            </Pressable>
            <Pressable onPress={deleteNote} hitSlop={8}>
              <Text style={{ color: '#c62828', fontWeight: '800' }}>Apagar</Text>
            </Pressable>
          </View>
        </>) : (
          <Pressable onPress={() => { setDraft(''); setEditing(true); }} hitSlop={8}>
            <Text style={{ color: pal.primary, fontWeight: '800' }}>＋ Adicionar anotação</Text>
          </Pressable>
        )}
      </Topic>
      <Topic title={data.city ? `Clima em ${data.city.name}` : 'Clima'} color="#0277bd" pal={pal}>
        <Text style={{ color: pal.text, fontSize: 14.5, lineHeight: 20, flexShrink: 1 }}>
          {!data.city
            ? 'Nenhuma cidade escolhida ainda. Escolha na aba Clima para ver a previsão.'
            : wx
              ? `${weatherLabel(wx.code)[0]} ${weatherLabel(wx.code)[1]}, máxima de ${wx.tmax}°C e mínima de ${wx.tmin}°C, chance de chuva de ${wx.rain}%.`
              : 'Ainda sem previsão para este dia. A previsão cobre os próximos 16 dias e aparece quando a data se aproximar.'}
        </Text>
      </Topic>
    </View>

    {/* Editor em folha larga, dimensionado acima do teclado: as frases
        têm a largura toda da tela para se ajustar e o texto escrito,
        junto dos botões, continua visível enquanto a pessoa digita. */}
    <Modal visible={editing} transparent animationType="slide" onRequestClose={closeEditor}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.55)' }}>
        <View style={{
          backgroundColor: pal.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24,
          paddingHorizontal: 20, paddingTop: 18, paddingBottom: 22, maxHeight: '88%',
        }}>
          <FadeSlide duration={320}>
            <Text style={[styles.panelTitle, { color: pal.text, marginBottom: 4 }]}>✍️ Anotação do dia</Text>
            <Text style={{ color: pal.muted, fontSize: 13.5, lineHeight: 19, marginBottom: 14, textTransform: 'capitalize' }}>
              {fmtDateLong(date)}
            </Text>
            <TextInput value={draft} onChangeText={setDraft} multiline autoFocus
              placeholder="Escreva sua anotação…" placeholderTextColor={pal.muted}
              textAlignVertical="top" scrollEnabled
              style={[styles.input, {
                backgroundColor: pal.surfaceAlt, color: pal.text, borderColor: pal.border,
                width: '100%', minHeight: 112, maxHeight: 190,
                paddingHorizontal: 14, paddingVertical: 13,
                fontSize: 16, lineHeight: 22,
              }]} />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <View style={{ flex: 1 }}><Btn label="Salvar" pal={pal} onPress={saveNote} /></View>
              <View style={{ flex: 1 }}><Btn ghost label="Cancelar" pal={pal} onPress={closeEditor} /></View>
            </View>
          </FadeSlide>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  </>);
}

/* ---------- login ---------- */

function GoogleG() {
  // "G" colorido oficial, desenhado em SVG
  return (
    <Svg width={22} height={22} viewBox="0 0 48 48">
      <Path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.7-.4-3.9z" />
      <Path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <Path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <Path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.7-.4-3.9z" />
    </Svg>
  );
}

function LoginScreen({ pal }: any) {
  const [mode, setMode] = useState<'login' | 'create' | 'forgot'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const theme = resolveTheme('auto');

  const run = async (fn: () => Promise<any>) => {
    setError(''); setInfo(''); setBusy(true);
    try { await fn(); }
    catch (e) { setError(friendlyAuthError(e)); }
    finally { setBusy(false); }
  };
  const google = () => run(() => signInWithGoogle());
  const submit = () => {
    const mail = email.trim().toLowerCase();
    if (!mail.includes('@')) { setError('Digite um e-mail válido.'); return; }
    if (mode === 'forgot') {
      run(async () => {
        await resetPassword(mail);
        setInfo('E-mail enviado! Confira sua caixa de entrada para redefinir a senha.');
      });
      return;
    }
    if (password.length < 6) { setError('A senha precisa ter pelo menos 6 caracteres.'); return; }
    if (mode === 'create') {
      if (!name.trim()) { setError('Digite seu nome.'); return; }
      run(() => createEmail(name, mail, password));
    } else {
      run(() => signInEmail(mail, password));
    }
  };

  return (
    <ScrollView contentContainerStyle={[styles.page, { flexGrow: 1, justifyContent: 'center' }]}>
      <Text style={{ fontSize: 52, textAlign: 'center' }}>🗓️</Text>
      <Text style={[styles.title, { color: pal.text, textAlign: 'center', fontSize: 30 }]}>Minha Escala</Text>
      <Text style={{ color: pal.muted, textAlign: 'center', marginBottom: 8 }}>
        Seu calendário de escala de trabalho, salvo na sua conta.
      </Text>
      <LetterGreeting greeting={theme.greeting} pal={pal} />
      <FadeSlide key={mode} style={[styles.panel, { backgroundColor: pal.surface, borderColor: pal.border }]}>
        <Text style={[styles.panelTitle, { color: pal.text }]}>
          {mode === 'login' ? 'Entrar' : mode === 'create' ? 'Criar conta' : 'Recuperar senha'}
        </Text>
        {mode !== 'forgot' && (
          <>
            <Pressable onPress={google} disabled={busy}
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12,
                backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#dadce0',
                borderRadius: 999, paddingVertical: 13, opacity: busy ? 0.6 : 1 }}>
              <GoogleG />
              <Text style={{ color: '#1f1f1f', fontWeight: '700', fontSize: 16 }}>Continuar com Google</Text>
            </Pressable>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 16 }}>
              <View style={{ flex: 1, height: 1, backgroundColor: pal.border }} />
              <Text style={{ color: pal.muted }}>ou</Text>
              <View style={{ flex: 1, height: 1, backgroundColor: pal.border }} />
            </View>
          </>
        )}
        {mode === 'create' && (
          <Field label="Nome" pal={pal} value={name} onChangeText={setName} placeholder="Seu nome" />
        )}
        <Field label="E-mail" pal={pal} value={email} onChangeText={setEmail}
          keyboardType="email-address" autoCapitalize="none" placeholder="voce@email.com" />
        {mode !== 'forgot' && (
          <>
            <Field label="Senha" pal={pal} value={password} onChangeText={setPassword}
              secureTextEntry={!show} placeholder="Sua senha" />
            <Pressable onPress={() => setShow(v => !v)} hitSlop={8} style={{ marginBottom: 12 }}>
              <Text style={{ color: pal.primary, fontWeight: '700' }}>{show ? 'Ocultar senha' : 'Mostrar senha'}</Text>
            </Pressable>
          </>
        )}
        {!!error && <Text style={{ color: '#c62828', marginBottom: 12 }}>{error}</Text>}
        {!!info && <Text style={{ color: '#1e7d46', marginBottom: 12, fontWeight: '700' }}>{info}</Text>}
        <Btn label={busy ? 'Entrando…' : mode === 'login' ? 'Entrar' : mode === 'create' ? 'Criar conta e entrar' : 'Enviar link de recuperação'}
          pal={pal} onPress={busy ? () => {} : submit} />
        {mode === 'login' && (
          <Pressable onPress={() => { setMode('forgot'); setError(''); setInfo(''); }} hitSlop={8} style={{ marginTop: 16 }}>
            <Text style={{ color: pal.primary, fontWeight: '700', textAlign: 'center' }}>Esqueci minha senha</Text>
          </Pressable>
        )}
        <Pressable onPress={() => { setMode(mode === 'login' ? 'create' : 'login'); setError(''); setInfo(''); }}
          hitSlop={8} style={{ marginTop: 14 }}>
          <Text style={{ color: pal.primary, fontWeight: '700', textAlign: 'center' }}>
            {mode === 'login' ? 'Ainda não tem conta? Criar conta' : 'Já tenho conta · Entrar'}
          </Text>
        </Pressable>
      </FadeSlide>
      <Text style={{ color: pal.muted, textAlign: 'center', fontSize: 12, marginTop: 14 }}>
        Seus dados ficam salvos na sua conta: escala, horários, tema e clima
        acompanham você em qualquer celular.
      </Text>
    </ScrollView>
  );
}

/* ---------- configurações ---------- */

/** Opacidade por botões prontos (60/75/90/100%), com prévia REAL:
 *  tocar muda a prévia na hora e salva a escolha. A prévia é um mini
 *  calendário sobre a foto/fundo de verdade. */
const OpacityPreviewCells = React.memo(function OpacityPreviewCells({ pal, data, py, pm }: any) {
  const first = new Date(py, pm - 1, 1);
  const startOffset = first.getDay();
  const cells = Array.from({ length: 42 }, (_, i) => new Date(py, pm - 1, i - startOffset + 1));
  return (<>
    <View style={{ flexDirection: 'row', marginTop: 8 }}>
      {WEEKDAYS.map(d => (
        <Text key={d} style={{ flex: 1, textAlign: 'center', color: pal.muted, fontSize: 11, fontWeight: '700' }}>{d}</Text>
      ))}
    </View>
    {Array.from({ length: 6 }, (_, r) => (
      <View key={r} style={{ flexDirection: 'row', gap: 4, marginTop: 4 }}>
        {cells.slice(r * 7, r * 7 + 7).map((date, c) => {
          const kind = dayKind(date, data);
          const hol = !!holidayName(date, ufFromCity(data.city));
          const inMonth = date.getMonth() === pm - 1;
          const bg = hol && kind === 'work' ? pal.holidayWork
            : kind === 'work' ? pal.work : kind === 'off' ? pal.off : pal.before;
          const fg = kind === 'work' || hol ? pal.workText : pal.offText;
          return (
            <View key={c} style={{ flex: 1, aspectRatio: 1.15, borderRadius: 7,
              backgroundColor: bg, opacity: inMonth ? 1 : 0.35,
              alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: fg, fontWeight: '800', fontSize: 12 }}>{date.getDate()}</Text>
            </View>
          );
        })}
      </View>
    ))}
  </>);
});

const OPACITY_PRESETS = [0.6, 0.75, 0.9, 1];

/** Botão pronto de opacidade, na mesma linguagem dos círculos da
 *  página inicial: selecionado acende na cor do tema com anel
 *  luminoso e halo suave (só fade de 450ms, sem pular); não
 *  selecionado fica na superfície do tema. */
function OpacityPresetButton({ value, active, pal, dark, onPress }: any) {
  const a = useRef(new Animated.Value(active ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(a, {
      toValue: active ? 1 : 0, duration: 450,
      easing: Easing.out(Easing.cubic), useNativeDriver: false,
    }).start();
  }, [active, a]);
  const ring = lighten(pal.accent, 0.35);
  return (
    <Pressable onPress={onPress} style={{ flex: 1, zIndex: active ? 2 : 1 }}
      accessibilityRole="button" accessibilityState={{ selected: active }}
      accessibilityLabel={`Opacidade ${Math.round(value * 100)} por cento${active ? ', selecionada' : ''}`}>
      <Animated.View pointerEvents="none" style={{
        position: 'absolute', top: -7, left: -7, right: -7, bottom: -7,
        borderRadius: 999, borderWidth: 7, borderColor: ring, opacity: Animated.multiply(a, 0.16),
      }} />
      <Animated.View pointerEvents="none" style={{
        position: 'absolute', top: -4, left: -4, right: -4, bottom: -4,
        borderRadius: 999, borderWidth: 4, borderColor: ring, opacity: Animated.multiply(a, 0.3),
      }} />
      <Animated.View style={{
        aspectRatio: 1, borderRadius: 999, alignItems: 'center', justifyContent: 'center',
        backgroundColor: a.interpolate({ inputRange: [0, 1], outputRange: [pal.surface, pal.primary] }),
        borderColor: a.interpolate({ inputRange: [0, 1], outputRange: [pal.border, ring] }),
        borderWidth: a.interpolate({ inputRange: [0, 1], outputRange: [1, 2.5] }),
        shadowColor: pal.primary,
        shadowOpacity: Animated.multiply(a, dark ? 0.85 : 0.55),
        shadowRadius: 10, shadowOffset: { width: 0, height: 0 },
        elevation: active ? 6 : 0,
        transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] }) }],
      }}>
        <Animated.Text style={{
          color: a.interpolate({ inputRange: [0, 1], outputRange: [pal.text, pal.onPrimary] }),
          fontWeight: '800', fontSize: 16,
        }}>{Math.round(value * 100)}%</Animated.Text>
        <Animated.Text style={{
          color: a.interpolate({ inputRange: [0, 1], outputRange: [pal.muted, pal.onPrimary] }),
          fontSize: 10, fontWeight: '700', marginTop: 1,
        }}>{value <= 0.6 ? 'Mais foto' : value >= 1 ? 'Mais leitura' : 'Equilíbrio'}</Animated.Text>
      </Animated.View>
    </Pressable>
  );
}

function OpacityControl({ pal, dark, data, update }: any) {
  const saved = Math.min(1, Math.max(0.55, data.background?.calendarOpacity ?? 1));
  const [draft, setDraft] = useState(saved);
  useEffect(() => { setDraft(saved); }, [saved]);
  const choose = (v: number) => {
    setDraft(v);
    if (v !== saved) update({ background: { ...data.background, calendarOpacity: v } });
  };
  const photo = data.background?.mode === 'photo' ? data.background.photoUri : null;
  const veil = Math.min(0.85, Math.max(0.25, data.background?.veil ?? 0.55));
  const [py, pm] = (data.openMonth || '2027-01').split('-').map(Number);
  const photoSource = useMemo(() => (photo ? { uri: photo } : null), [photo]);
  const preview = (
    <View style={{ flex: 1, padding: 12, justifyContent: 'center' }}>
      <View style={{ borderRadius: 16, padding: 12, borderWidth: 1, borderColor: pal.border,
        backgroundColor: withAlpha(pal.surface, draft) }}>
        <Text style={{ color: pal.text, fontWeight: '800', textAlign: 'center', fontSize: 16 }}>
          {MONTHS[pm - 1]} de {py}
        </Text>
        <OpacityPreviewCells pal={pal} data={data} py={py} pm={pm} />
      </View>
    </View>
  );
  return (
    <View>
      <Text style={{ color: pal.text, fontWeight: '700', fontSize: 16 }}>🗓️ Opacidade do calendário</Text>
      <Text style={{ color: pal.muted, marginTop: 2 }}>
        {Math.round(draft * 100)}% · toque em um botão e veja na prévia como fica sobre {photo ? 'sua foto' : 'o fundo do tema'}
      </Text>
      <View style={{ height: 252, borderRadius: 16, overflow: 'hidden', marginTop: 12,
        borderWidth: 1, borderColor: pal.border, backgroundColor: pal.bg }}>
        {photo ? (
          <ImageBackground source={photoSource as any} resizeMode="cover" style={{ flex: 1 }}>
            <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0,
              backgroundColor: pal.bg, opacity: veil }} />
            {preview}
          </ImageBackground>
        ) : preview}
      </View>
      <View style={{ flexDirection: 'row', gap: 14, marginTop: 18, paddingHorizontal: 4 }}>
        {OPACITY_PRESETS.map(v => (
          <OpacityPresetButton key={v} value={v} pal={pal} dark={dark}
            active={Math.abs(draft - v) < 0.001} onPress={() => choose(v)} />
        ))}
      </View>
    </View>
  );
}

  function SettingsHeader({ title, backLabel, pal, goBack, tutorialActive }: any) { return (
    <FadeSlide instant={tutorialActive} style={{ marginBottom: 16 }}>
      <Pressable onPress={() => goBack()} hitSlop={10}
        style={({ pressed }: any) => ({ opacity: pressed ? 0.65 : 1, transform: [{ translateX: pressed ? -3 : 0 }] })}>
        <Text style={{ color: pal.primary, fontWeight: '700', fontSize: 15 }}>‹ {backLabel}</Text>
      </Pressable>
      <Text style={[styles.title, { color: pal.text, marginTop: 8 }]}>{title}</Text>
    </FadeSlide>
  );
}
  function SettingsMenuItem({ icon, title, sub, to, onPress, delay = 0, refKey, pal, navigate, settingsRefs, tutorialActive }: any) { return (
    <View ref={r => { if (refKey && settingsRefs) settingsRefs.current[refKey] = r; }} collapsable={false}>
    <FadeSlide delay={delay} instant={tutorialActive}>
    <Pressable onPress={() => (onPress ? onPress() : navigate(to))}
      style={({ pressed }: any) => [styles.menuItem, { backgroundColor: pal.surface, borderColor: pal.border,
        opacity: pressed ? 0.88 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
      <Text style={{ fontSize: 22 }}>{icon}</Text>
      <View style={{ flex: 1 }}>
        <Text style={{ color: pal.text, fontWeight: '700', fontSize: 16 }}>{title}</Text>
        <Text style={{ color: pal.muted, fontSize: 13 }}>{sub}</Text>
      </View>
      <Text style={{ color: pal.muted, fontSize: 22 }}>›</Text>
    </Pressable>
    </FadeSlide>
    </View>
  );
}

function SettingsScreens({ screen, navigate, goBack, pal, dark, account, data, update, cloudStatus, onLogout, onDelete, onImport, onTutorial, settingsRefs, themeRefs, settingsScrollRef, onSettingsScroll, tutorialActive }: any) {
  if (screen === 'settings') {
    const themeLabel = data.themeChoice === 'auto'
      ? `Automático · ${resolveTheme('auto').label} agora`
      : themeById(data.themeChoice).label;
    return (
      <ScrollView ref={settingsScrollRef} onScroll={e => onSettingsScroll?.(e.nativeEvent.contentOffset.y)} scrollEventThrottle={16} contentContainerStyle={styles.page}>
        <SettingsHeader pal={pal} goBack={goBack} tutorialActive={tutorialActive} title="Configurações" backTo="calendar" backLabel="Voltar ao calendário" />
        <SettingsMenuItem pal={pal} navigate={navigate} settingsRefs={settingsRefs} tutorialActive={tutorialActive} icon="👤" title="Perfil e conta" sub="Informações pessoais, backup e conta" to="profile" refKey="profile" />
        <SettingsMenuItem pal={pal} navigate={navigate} settingsRefs={settingsRefs} tutorialActive={tutorialActive} icon="🎨" title="Tema e personalização"
          sub={`${themeLabel}${dark ? ' · modo escuro' : ''}${data.background?.mode === 'photo' ? ' · minha foto' : ''}`} to="theme" refKey="theme" />
        <SettingsMenuItem pal={pal} navigate={navigate} settingsRefs={settingsRefs} tutorialActive={tutorialActive} icon="🔔" title="Lembretes"
          sub={data.notif.enabled ? `Ligado · véspera às ${data.notif.time}` : 'Desligado'} to="notif" refKey="notif" />
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'stretch' }}>
          <View ref={r => { if (settingsRefs) settingsRefs.current.update = r; }} collapsable={false} style={{ flex: 1 }}>
            <FadeSlide instant={tutorialActive} style={{ flex: 1 }}><UpdateSettingsItem compact pal={pal} dark={dark} /></FadeSlide>
          </View>
          <View ref={r => { if (settingsRefs) settingsRefs.current.tutorial = r; }} collapsable={false} style={{ flex: 1 }}>
            <FadeSlide instant={tutorialActive} style={{ flex: 1 }}>
              <Pressable onPress={onTutorial} accessibilityRole="button" accessibilityLabel="Como usar"
                style={({ pressed }: any) => [{ flex: 1, backgroundColor: pal.surface, borderColor: pal.border, borderWidth: 1,
                  borderRadius: 18, padding: 14, opacity: pressed ? 0.88 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
                <Text style={{ fontSize: 22 }}>🎓</Text>
                <Text style={{ color: pal.text, fontWeight: '700', fontSize: 15, marginTop: 6 }}>Como usar</Text>
                <Text style={{ color: pal.muted, fontSize: 12.5, marginTop: 2 }}>Rever o tutorial guiado</Text>
                <Text style={{ color: pal.primary, fontWeight: '800', fontSize: 13, marginTop: 10 }}>Abrir ›</Text>
              </Pressable>
            </FadeSlide>
          </View>
        </View>
      </ScrollView>
    );
  }

  if (screen === 'theme') {
    return (
      <ScrollView ref={settingsScrollRef} onScroll={e => onSettingsScroll?.(e.nativeEvent.contentOffset.y)} scrollEventThrottle={16} contentContainerStyle={styles.page}>
        <SettingsHeader pal={pal} goBack={goBack} tutorialActive={tutorialActive} title="Tema e personalização" backTo="settings" backLabel="Voltar para Configurações" />
        <View style={[styles.panel, { backgroundColor: pal.surface, borderColor: pal.border }]}>
          <View style={styles.statRow}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: pal.text, fontWeight: '700', fontSize: 16 }}>
                {dark ? '🌙 Modo escuro' : '☀️ Modo escuro'}
              </Text>
              <Text style={{ color: pal.muted }}>{dark ? 'Ligado' : 'Desligado'}</Text>
            </View>
            <Switch value={dark} onValueChange={v => update({ dark: v })}
              trackColor={{ true: pal.primary }} />
          </View>
        </View>
        <Text style={[styles.label, { color: pal.muted, marginTop: 16 }]}>Fundo do aplicativo</Text>
        <View ref={r => { if (themeRefs) themeRefs.current.background = r; }} collapsable={false}
          style={[styles.panel, { backgroundColor: pal.surface, borderColor: pal.border }]}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><Btn ghost={data.background?.mode === 'photo'} label="Fundo do tema" pal={pal}
              onPress={() => update({ background: { ...data.background, mode: 'theme' } })} /></View>
            <View style={{ flex: 1 }}><Btn ghost={data.background?.mode !== 'photo'} label="Minha foto" pal={pal}
              onPress={async () => {
                if (data.background?.photoUri) {
                  update({ background: { ...data.background, mode: 'photo' } });
                  return;
                }
                const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
                if (!perm.granted) { Alert.alert('Permissão necessária', 'Permita o acesso às fotos para escolher o fundo.'); return; }
                const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
                if (picked.canceled || !picked.assets?.[0]) return;
                const dest = `${FileSystem.documentDirectory}minha-escala-fundo.jpg`;
                await FileSystem.copyAsync({ from: picked.assets[0].uri, to: dest });
                update({ background: { ...data.background, mode: 'photo', photoUri: dest } });
              }} /></View>
          </View>
          {data.background?.mode === 'photo' && data.background.photoUri ? (<>
            <Image source={{ uri: data.background.photoUri }} resizeMode="cover"
              style={{ height: 140, borderRadius: 14, marginTop: 12,
                borderWidth: (data.background.frame ?? 'none') === 'none' ? 0 : 6,
                borderColor: data.background.frame === 'gold' ? '#c49002'
                  : data.background.frame === 'festive' ? pal.accent : 'rgba(255,255,255,0.9)' }} />
            <Text style={{ color: pal.muted, marginTop: 12 }}>Véu sobre a foto (leitura): {Math.round((data.background.veil ?? 0.55) * 100)}%</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              {[0.35, 0.55, 0.75].map(v => (
                <View key={v} style={{ flex: 1 }}><Btn ghost={Math.abs((data.background.veil ?? 0.55) - v) > 0.01}
                  label={`${Math.round(v * 100)}%`} pal={pal}
                  onPress={() => update({ background: { ...data.background, veil: v } })} /></View>
              ))}
            </View>
            <View style={{ marginTop: 8 }}><Btn ghost label="Trocar foto da galeria" pal={pal}
              onPress={async () => {
                const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
                if (!perm.granted) { Alert.alert('Permissão necessária', 'Permita o acesso às fotos para escolher o fundo.'); return; }
                const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
                if (picked.canceled || !picked.assets?.[0]) return;
                const dest = `${FileSystem.documentDirectory}minha-escala-fundo-${Date.now()}.jpg`;
                await FileSystem.copyAsync({ from: picked.assets[0].uri, to: dest });
                update({ background: { ...data.background, mode: 'photo', photoUri: dest } });
              }} /></View>
            <View ref={r => { if (themeRefs) themeRefs.current.frame = r; }} collapsable={false}>
              <Text style={{ color: pal.muted, marginTop: 14 }}>🖼️ Moldura da foto</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                {([['none','Sem'],['gold','Dourada'],['festive','Festiva'],['simple','Simples']] as const).map(([v, label]) => (
                  <AnimatedChip key={v} label={label} pal={pal}
                    active={(data.background.frame ?? 'none') === v}
                    onPress={() => update({ background: { ...data.background, frame: v } })} />
                ))}
              </View>
            </View>
          </>) : (
            <Text style={{ color: pal.muted, marginTop: 10 }}>
              O tema continua valendo nas cores; a foto, se escolhida, fica salva neste aparelho.
            </Text>
          )}
        </View>
        <View ref={r => { if (themeRefs) themeRefs.current.anim = r; }} collapsable={false}
          style={[styles.panel, { backgroundColor: pal.surface, borderColor: pal.border, marginTop: 12 }]}>
          <View style={styles.statRow}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: pal.text, fontWeight: '700', fontSize: 16 }}>❄️ Animações do tema sobre a foto</Text>
              <Text style={{ color: pal.muted }}>
                {data.background?.themeAnimOnPhoto !== false
                  ? 'Ligado · neve e efeitos do tema aparecem sobre sua foto'
                  : 'Desligado · só a foto limpa, sem efeitos'}
              </Text>
            </View>
            <Switch value={data.background?.themeAnimOnPhoto !== false}
              onValueChange={v => update({ background: { ...data.background, themeAnimOnPhoto: v } })}
              trackColor={{ true: pal.primary }} />
          </View>
        </View>
        <View ref={r => { if (themeRefs) themeRefs.current.glass = r; }} collapsable={false}
          style={[styles.panel, { backgroundColor: pal.surface, borderColor: pal.border, marginTop: 12 }]}>
          <View style={styles.statRow}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: pal.text, fontWeight: '700', fontSize: 16 }}>🪟 Efeito de vidro</Text>
              <Text style={{ color: pal.muted }}>
                {data.background?.glass
                  ? 'Ligado · calendário e cards transparentes sobre o fundo'
                  : 'Desligado · cards sólidos, como antes'}
              </Text>
            </View>
            <Switch value={data.background?.glass === true}
              onValueChange={v => update({ background: { ...data.background, glass: v } })}
              trackColor={{ true: pal.primary }} />
          </View>
        </View>
        <View ref={r => { if (themeRefs) themeRefs.current.colors = r; }} collapsable={false}
          style={[styles.panel, { backgroundColor: pal.surface, borderColor: pal.border, marginTop: 12 }]}>
          <Text style={{ color: pal.text, fontWeight: '700', fontSize: 16 }}>🎨 Cores próprias</Text>
          <Text style={{ color: pal.muted, marginTop: 2, marginBottom: 6 }}>
            Escolha as cores do calendário; o tema continua valendo no resto.
          </Text>
          {([['work','Trabalho',pal.work],['off','Folga',pal.off],['holiday','Feriado',pal.holiday],['extra','Data extra',pal.extra]] as const).map(([key, label, current]) => (
            <View key={key} style={{ marginTop: 10 }}>
              <Text style={[styles.label, { color: pal.muted }]}>{label}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {['#2e9e57','#1e7d46','#1565c0','#0277bd','#7b1fa2','#c2185b','#c62828','#e65100','#f2b705','#00838f','#5d4037','#455a64'].map(c => (
                  <Pressable key={c} accessibilityRole="button" accessibilityLabel={`${label} ${c}`}
                    onPress={() => update({ customColors: { ...(data.customColors ?? {}), [key]: c } })}
                    style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c,
                      borderWidth: current === c ? 3 : 1,
                      borderColor: current === c ? pal.accent : pal.border,
                      alignItems: 'center', justifyContent: 'center' }}>
                    {current === c && <Text style={{ color: '#fff', fontWeight: '900' }}>✓</Text>}
                  </Pressable>
                ))}
              </View>
            </View>
          ))}
          {!!data.customColors && (
            <View style={{ marginTop: 14 }}>
              <Btn ghost label="Voltar às cores do tema" pal={pal}
                onPress={() => update({ customColors: null })} />
            </View>
          )}
        </View>
        {data.background?.mode === 'photo' && (
        <View ref={r => { if (themeRefs) themeRefs.current.opacity = r; }} collapsable={false}
          style={[styles.panel, { backgroundColor: pal.surface, borderColor: pal.border, marginTop: 12 }]}>
          <OpacityControl pal={pal} dark={dark} data={data} update={update} />
        </View>
        )}
        <View ref={r => { if (themeRefs) themeRefs.current.themes = r; }} collapsable={false}>
          <Text style={[styles.label, { color: pal.muted, marginTop: 16 }]}>Tema do calendário</Text>
        </View>
        <FadeSlide instant={tutorialActive}><Pressable onPress={() => update({ themeChoice: 'auto' as ThemeChoice })}
          style={({ pressed }: any) => [styles.menuItem, { opacity: pressed ? 0.88 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }, { backgroundColor: pal.surface, borderColor: data.themeChoice === 'auto' ? pal.primary : pal.border, borderWidth: data.themeChoice === 'auto' ? 2 : 1 }]}>
          <Text style={{ fontSize: 22 }}>✨</Text>
          <View style={{ flex: 1 }}>
            <Text style={{ color: pal.text, fontWeight: '700' }}>Automático</Text>
            <Text style={{ color: pal.muted, fontSize: 13 }}>
              Muda sozinho conforme a época · agora: {resolveTheme('auto').label}
            </Text>
          </View>
          {data.themeChoice === 'auto' && <Text style={{ color: pal.primary, fontWeight: '800' }}>✓</Text>}
        </Pressable></FadeSlide>
        {THEMES.map((t, ti) => (
          <FadeSlide key={t.id} instant={tutorialActive}>
          <Pressable onPress={() => update({ themeChoice: t.id as ThemeChoice })}
            style={({ pressed }: any) => [styles.menuItem, { opacity: pressed ? 0.88 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }, { backgroundColor: pal.surface, borderColor: data.themeChoice === t.id ? pal.primary : pal.border, borderWidth: data.themeChoice === t.id ? 2 : 1 }]}>
            <Text style={{ fontSize: 22 }}>{t.attraction || '🟢'}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: pal.text, fontWeight: '700' }}>{t.label}</Text>
              {!!t.greeting && <Text style={{ color: pal.muted, fontSize: 13 }}>{t.greeting}</Text>}
            </View>
            <View style={{ flexDirection: 'row', gap: 4 }}>
              {[t.light.primary, t.light.work, t.light.accent].map((c, i) => (
                <View key={i} style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: c }} />
              ))}
            </View>
            {data.themeChoice === t.id && <Text style={{ color: pal.primary, fontWeight: '800' }}>✓</Text>}
          </Pressable>
          </FadeSlide>
        ))}
      </ScrollView>
    );
  }

  if (screen === 'notif') {
    return (
      <ScrollView ref={settingsScrollRef} onScroll={e => onSettingsScroll?.(e.nativeEvent.contentOffset.y)} scrollEventThrottle={16} contentContainerStyle={styles.page}>
        <SettingsHeader pal={pal} goBack={goBack} tutorialActive={tutorialActive} title="Lembretes" backTo="settings" backLabel="Voltar para Configurações" />
        <View style={[styles.panel, { backgroundColor: pal.surface, borderColor: pal.border }]}>
          <View style={styles.statRow}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: pal.text, fontWeight: '700', fontSize: 16 }}>Avisar na véspera</Text>
              <Text style={{ color: pal.muted }}>
                {data.notif.enabled ? 'Ligado' : 'Desligado'} · notificação dizendo se amanhã é trabalho ou folga
              </Text>
            </View>
            <Switch value={data.notif.enabled}
              onValueChange={async v => {
                const next = { ...data, notif: { ...data.notif, enabled: v } };
                update({ notif: next.notif });
                const ok = await syncReminders(next);
                if (v && !ok) Alert.alert('Permissão necessária', 'Permita as notificações do Minha Escala nas configurações do Android para receber os lembretes.');
              }}
              trackColor={{ true: pal.primary }} />
          </View>
          <View style={{ marginTop: 14 }}>
            <Field label="Horário do aviso (hh:mm)" pal={pal} value={data.notif.time} maxLength={5}
              keyboardType="numeric"
              onChangeText={(t: string) => update({ notif: { ...data.notif, time: t } })} />
          </View>
        </View>
      </ScrollView>
    );
  }

  // perfil e conta
  const exportBackup = async () => {
    try {
      const payload = JSON.stringify({ app: 'minha-escala', version: 1, exportedAt: new Date().toISOString(), data }, null, 2);
      const uri = `${FileSystem.documentDirectory}minha-escala-backup.json`;
      await FileSystem.writeAsStringAsync(uri, payload);
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/json' });
      else Alert.alert('Backup criado', uri);
    } catch { Alert.alert('Não consegui exportar', 'Tente de novo.'); }
  };
  const importBackup = async () => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({ type: 'application/json' });
      if (picked.canceled || !picked.assets?.[0]) return;
      const raw = await FileSystem.readAsStringAsync(picked.assets[0].uri);
      const parsed = JSON.parse(raw);
      const imported = parsed.data ?? parsed;
      if (!imported || typeof imported !== 'object' || !('scaleId' in imported)) {
        Alert.alert('Arquivo inválido', 'Esse arquivo não parece um backup do Minha Escala.'); return;
      }
      await onImport(imported);
      Alert.alert('Backup importado', 'Seus dados foram restaurados nesta conta.');
    } catch { Alert.alert('Não consegui importar', 'Confira o arquivo e tente de novo.'); }
  };
  const created = new Date(account.createdAt);
  return (
    <ScrollView ref={settingsScrollRef} onScroll={e => onSettingsScroll?.(e.nativeEvent.contentOffset.y)} scrollEventThrottle={16} contentContainerStyle={styles.page}>
      <SettingsHeader pal={pal} goBack={goBack} tutorialActive={tutorialActive} title="Perfil e conta" backTo="settings" backLabel="Voltar para Configurações" />
      <View style={[styles.panel, { backgroundColor: pal.surface, borderColor: pal.border, alignItems: 'center' }]}>
        {account.photoURL ? (
          <Image source={{ uri: account.photoURL }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, { backgroundColor: pal.primary }]}>
            <Text style={{ color: '#fff', fontSize: 30, fontWeight: '800' }}>
              {(account.name || '?')[0].toUpperCase()}
            </Text>
          </View>
        )}
        <Text style={{ color: pal.text, fontWeight: '800', fontSize: 20, marginTop: 10 }}>{account.name}</Text>
        <Text style={{ color: pal.muted }}>{account.email}</Text>
        <Text style={{ color: pal.muted, fontSize: 13, marginTop: 6 }}>
          Conta criada em {created.getDate()} de {MONTHS[created.getMonth()]} de {created.getFullYear()}
        </Text>
        <Text style={{ color: pal.muted, fontSize: 13, marginTop: 4 }}>
          {account.provider === 'google.com' ? 'Conta Google' : 'Conta com e-mail e senha'}
        </Text>
        <Text style={{ fontSize: 13, marginTop: 6, fontWeight: '700',
          color: cloudStatus === 'denied' ? '#c62828' : cloudStatus === 'offline' ? '#ef6c00' : '#1e7d46' }}>
          {cloudStatus === 'saving' ? '☁️ Salvando na nuvem…'
            : cloudStatus === 'denied' ? '⚠️ Nuvem aguardando as regras do banco no Firebase. Seus dados estão salvos neste aparelho.'
            : cloudStatus === 'offline' ? '☁️ Sem internet agora. Salvo neste aparelho, sincroniza quando voltar.'
            : '☁️ Dados salvos na nuvem — escala, horários e clima sincronizados'}
        </Text>
      </View>
      <View style={[styles.panel, { backgroundColor: pal.surface, borderColor: pal.border, marginTop: 14 }]}>
        <Text style={[styles.panelTitle, { color: pal.text }]}>Backup</Text>
        <View style={styles.statRow}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: pal.text, fontWeight: '700', fontSize: 16 }}>☁️ Backup automático</Text>
            <Text style={{ color: pal.muted }}>
              {data.backupAuto !== false
                ? `Ligado · suas alterações salvam sozinhas na conta${account.savedAt ? ` · último às ${pad(new Date(account.savedAt).getHours())}:${pad(new Date(account.savedAt).getMinutes())}` : ''}`
                : 'Desligado · alterações ficam só neste aparelho'}
            </Text>
          </View>
          <Switch value={data.backupAuto !== false}
            onValueChange={v => update({ backupAuto: v })}
            trackColor={{ true: pal.primary }} />
        </View>
        <Text style={{ color: pal.muted, marginVertical: 12 }}>
          Exporte um arquivo com tema, escala, datas extras, anotações, horários e cidade do clima
          para restaurar em outro aparelho, ou restaure direto da nuvem.
        </Text>
        <View style={{ gap: 8 }}>
          <Btn label="Restaurar da nuvem" pal={pal} onPress={async () => {
            try {
              const cloud = await loadCloudData(account.id);
              if (!cloud) { Alert.alert('Sem backup na nuvem', 'Ainda não há dados salvos na sua conta.'); return; }
              await onImport(cloud.data);
              Alert.alert('Backup restaurado', 'Seus dados da nuvem foram restaurados nesta conta.');
            } catch { Alert.alert('Não consegui restaurar', 'Confira a internet e tente de novo.'); }
          }} />
          <Btn ghost label="Exportar backup" pal={pal} onPress={exportBackup} />
          <Btn ghost label="Importar backup" pal={pal} onPress={importBackup} />
        </View>
      </View>
      <View style={{ gap: 8, marginTop: 14 }}>
        <Btn ghost label="Sair" pal={pal} onPress={onLogout} />
        <Btn danger label="Apagar minha conta" pal={pal} onPress={() =>
          Alert.alert('Apagar conta?', 'Sua conta e todos os dados salvos na nuvem e neste aparelho serão apagados. Isso não tem volta.',
            [{ text: 'Cancelar', style: 'cancel' }, { text: 'Apagar', style: 'destructive', onPress: onDelete }])} />
      </View>
    </ScrollView>
  );
}

/* ---------- estilos ---------- */

const styles = StyleSheet.create({
  page: { padding: 16, paddingTop: 52, paddingBottom: 40 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 26, fontWeight: '800' },
  headerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  gear: { width: 44, height: 44, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  bannerFabric: {
    borderWidth: 1.5, borderRadius: 10, padding: 3, transform: [{ rotate: '-1deg' }],
    shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 3,
  },
  circlesRow: { flexDirection: 'row', gap: 8, marginVertical: 10 },
  circle: {
    flex: 1, height: 80, borderRadius: 999, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5,
    overflow: 'hidden',
  },
  circleSub: { fontSize: 9, lineHeight: 11, textAlign: 'center', width: '100%', paddingHorizontal: 1 },
  panel: { borderWidth: 1, borderRadius: 18, padding: 16, marginBottom: 12 },
  panelTitle: { fontSize: 18, fontWeight: '800', marginBottom: 12 },
  label: { fontSize: 13, fontWeight: '700', marginBottom: 6 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, fontSize: 16 },
  btn: { borderRadius: 14, paddingVertical: 13, paddingHorizontal: 16 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  cityChip: { borderRadius: 16, paddingHorizontal: 16, paddingVertical: 10 },
  pickerField: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  listRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 8, gap: 8,
  },
  statRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 5 },
  topic: { borderLeftWidth: 4, borderRadius: 12, padding: 12, marginBottom: 10 },
  topicTitle: { fontWeight: '800', marginBottom: 4 },
  monthTitle: { fontSize: 20, fontWeight: '800', textAlign: 'center' },
  pageCard: {
    borderWidth: 1, borderRadius: 20, paddingHorizontal: 8, paddingTop: 4,
    paddingBottom: 8, marginTop: 6, overflow: 'hidden',
  },
  pageTitleRow: {
    height: 46, alignItems: 'center', justifyContent: 'center',
    paddingLeft: 52, paddingRight: 140,
  },
  pageControls: {
    position: 'absolute', top: 7, left: 6, right: 6, height: 40,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', zIndex: 30, elevation: 30,
  },
  arrowBtn: {
    width: 40, height: 40, borderRadius: 20, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center',
  },
  hojeBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    borderWidth: 2, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 8, minWidth: 92, justifyContent: 'center',
    shadowOpacity: 0.35, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 4,
  },
  foldShadow: {
    position: 'absolute', top: 0, bottom: 0, left: 0, width: 70,
  },
  legendDetailRow: { flexDirection: 'row', gap: 10, alignItems: 'stretch', marginTop: 14 },
  legendCard: { width: '37%', marginBottom: 0, padding: 12 },
  detailCard: { flex: 1, marginBottom: 0, padding: 12 },
  weekRow: { flexDirection: 'row', height: 28, alignItems: 'center' },
  weekday: { flex: 1, textAlign: 'center', fontWeight: '700', fontSize: 12 },
  gridRow: { flexDirection: 'row' },
  cellWrap: { flex: 1, paddingHorizontal: 2 },
  cellInner: {
    aspectRatio: 0.85, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center',
  },
  halo: {
    position: 'absolute', width: '92%', height: '92%', borderRadius: 14,
    borderWidth: 4, borderColor: '#f2b705',
  },
  selRing: {
    position: 'absolute', width: '100%', height: '100%', borderRadius: 12, borderWidth: 2.5,
  },
  selRingInner: {
    position: 'absolute', top: 3, left: 3, right: 3, bottom: 3, borderRadius: 9,
    borderWidth: 2, borderColor: '#f2b705',
  },
  todayDot: { width: 5, height: 5, borderRadius: 3, marginTop: 1 },
  noteDot: { position: 'absolute', top: 4, right: 4, width: 7, height: 7, borderRadius: 4,
    borderWidth: 1, borderColor: 'rgba(0,0,0,0.35)' },
  extraBadge: { backgroundColor: 'rgba(0,0,0,0.35)', borderRadius: 4, paddingHorizontal: 3 },
  extraBadgeText: { color: '#fff', fontSize: 7, fontWeight: '800' },
  menuItem: {
    flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1,
    borderRadius: 16, padding: 16, marginBottom: 10,
  },
  avatar: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center' },
});
