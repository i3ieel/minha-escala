import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo, ActivityIndicator, Alert, Animated, Easing, Modal,
  FlatList, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View,
  useColorScheme, useWindowDimensions,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import DateTimePicker from '@react-native-community/datetimepicker';
import Svg, { Circle, Ellipse, G, Line, Path, Polygon, Rect } from 'react-native-svg';
import * as Location from 'expo-location';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import {
  Account, City, DayWeather, MONTHS, Palette, SCALES, STATES, THEMES, ThemeChoice,
  UserData, WEEKDAYS, addDays, autoTheme, citiesOfUf, dayKind, defaultData,
  fetchForecast, fmtBR, fmtDateLong, fmtHours, geocodeCity, hashPassword,
  holidayName, iso, loadAccounts, loadLastDark, loadSession, newSalt, pad,
  parseISO, resolveTheme, reverseCity, saveAccounts, saveLastDark, saveSession,
  scaleById, shiftMinutes, themeById, toMin, weatherLabel,
} from './src/lib';
import { syncReminders } from './src/notifications';

type Screen = 'login' | 'calendar' | 'settings' | 'profile' | 'theme' | 'notif';
type PanelId = 'escala' | 'extras' | 'resumo' | 'horas' | 'clima' | null;

function Panel({ open, pal, children }: { open: boolean; pal: Palette; children: React.ReactNode }) {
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
    if (open && contentH > 0) {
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
        <View style={[styles.panel, { backgroundColor: pal.surface, borderColor: pal.border }]}>
          {children}
        </View>
      </View>
    </Animated.View>
  );
}

function AttractionScene({ themeId }: { themeId: string }) {
  // Ceninha desenhada em SVG (sem emoji), uma atração por festividade.
  if (themeId === 'natal') {
    return (
      <Svg width={118} height={58} viewBox="0 0 118 58">
        {/* rena */}
        <G>
          <Ellipse cx={102} cy={34} rx={11} ry={7} fill="#8d5a33" />
          <Circle cx={112} cy={26} r={5} fill="#a06a3d" />
          <Circle cx={116} cy={27} r={2} fill="#d32f2f" />
          <Path d="M110 22 L106 12 M106 12 L102 15 M106 12 L108 8" stroke="#6d4525" strokeWidth={2} fill="none" strokeLinecap="round" />
          <Path d="M96 40 L92 50 M106 40 L108 50" stroke="#6d4525" strokeWidth={3} strokeLinecap="round" />
          <Rect x={94} y={29} width={5} height={9} rx={2} fill="#c62828" />
          <Circle cx={96.5} cy={38} r={2} fill="#f2b705" />
        </G>
        {/* trenó */}
        <Path d="M14 44 Q16 34 30 33 L62 33 Q70 33 68 40 Q66 46 56 46 L24 46 Q14 46 14 44Z" fill="#c62828" />
        <Path d="M14 44 Q6 44 6 38" stroke="#f2b705" strokeWidth={3} fill="none" strokeLinecap="round" />
        <Path d="M10 52 L72 52 M24 46 L22 52 M58 46 L60 52" stroke="#f2b705" strokeWidth={3} strokeLinecap="round" />
        <Rect x={18} y={36} width={44} height={4} rx={2} fill="#8e1414" />
        {/* saco de presentes */}
        <Ellipse cx={26} cy={28} rx={9} ry={10} fill="#2e7d32" />
        <Rect x={22} y={17} width={8} height={5} rx={2} fill="#1b5e20" />
        {/* Papai Noel */}
        <Ellipse cx={48} cy={29} rx={10} ry={9} fill="#c62828" />
        <Rect x={39} y={31} width={18} height={4} fill="#263238" />
        <Rect x={45} y={31} width={6} height={4} fill="#f2b705" />
        <Circle cx={48} cy={16} r={7} fill="#f6c79b" />
        <Path d="M41 18 Q48 30 55 18 Q52 24 48 24 Q44 24 41 18Z" fill="#ffffff" />
        <Path d="M41 13 Q48 2 58 8 Q50 10 55 13Z" fill="#c62828" />
        <Rect x={40} y={12} width={16} height={4} rx={2} fill="#ffffff" />
        <Circle cx={58} cy={9} r={3} fill="#ffffff" />
        <Path d="M56 28 L72 34" stroke="#c62828" strokeWidth={5} strokeLinecap="round" />
        <Path d="M72 34 L96 31" stroke="#8d6e63" strokeWidth={1.6} />
      </Svg>
    );
  }
  if (themeId === 'ano-novo') {
    return (
      <Svg width={104} height={58} viewBox="0 0 104 58">
        <G transform="rotate(38 52 28)">
          <Path d="M52 2 Q64 16 64 34 L40 34 Q40 16 52 2Z" fill="#eceff1" />
          <Path d="M52 2 Q58 10 60 18 L44 18 Q46 10 52 2Z" fill="#c62828" />
          <Circle cx={52} cy={26} r={5} fill="#4fc3f7" stroke="#90a4ae" strokeWidth={2} />
          <Path d="M40 34 L30 46 L42 44Z" fill="#c62828" />
          <Path d="M64 34 L74 46 L62 44Z" fill="#c62828" />
          <Path d="M46 40 Q52 56 58 40Z" fill="#fb8c00" />
          <Path d="M49 40 Q52 50 55 40Z" fill="#f2b705" />
        </G>
        <Circle cx={16} cy={12} r={2} fill="#f2b705" /><Circle cx={88} cy={10} r={2} fill="#f2b705" />
        <Circle cx={94} cy={24} r={1.6} fill="#fff59d" /><Circle cx={10} cy={30} r={1.6} fill="#fff59d" />
      </Svg>
    );
  }
  if (themeId === 'carnaval') {
    return (
      <Svg width={104} height={58} viewBox="0 0 104 58">
        <Path d="M52 6 L88 34 Q70 26 52 34 Q34 26 16 34Z" fill="#e91e63" />
        <Path d="M52 6 L70 30 Q61 26 52 34 Q43 26 34 30Z" fill="#f2b705" />
        <Path d="M52 6 L88 34 Q79 29 70 30Z" fill="#00acc1" />
        <Path d="M52 6 L16 34 Q25 29 34 30Z" fill="#7b1fa2" />
        <Line x1={52} y1={30} x2={52} y2={52} stroke="#6d4c41" strokeWidth={3} strokeLinecap="round" />
        <Path d="M52 52 Q52 57 46 55" stroke="#6d4c41" strokeWidth={3} fill="none" strokeLinecap="round" />
        <Circle cx={52} cy={5} r={3} fill="#f2b705" />
        <Rect x={14} y={44} width={6} height={3} fill="#00acc1" transform="rotate(24 17 45)" />
        <Rect x={84} y={44} width={6} height={3} fill="#e91e63" transform="rotate(-20 87 45)" />
        <Rect x={76} y={12} width={6} height={3} fill="#f2b705" transform="rotate(30 79 13)" />
      </Svg>
    );
  }
  if (themeId === 'pascoa') {
    return (
      <Svg width={104} height={58} viewBox="0 0 104 58">
        <Ellipse cx={44} cy={38} rx={17} ry={14} fill="#eceff1" />
        <Circle cx={60} cy={26} r={11} fill="#f5f7f8" />
        <Ellipse cx={54} cy={8} rx={4} ry={11} fill="#eceff1" transform="rotate(-10 54 8)" />
        <Ellipse cx={54} cy={9} rx={2} ry={7} fill="#f8bbd0" transform="rotate(-10 54 9)" />
        <Ellipse cx={64} cy={8} rx={4} ry={11} fill="#eceff1" transform="rotate(12 64 8)" />
        <Ellipse cx={64} cy={9} rx={2} ry={7} fill="#f8bbd0" transform="rotate(12 64 9)" />
        <Circle cx={64} cy={24} r={1.8} fill="#263238" />
        <Circle cx={70} cy={29} r={2} fill="#f48fb1" />
        <Ellipse cx={34} cy={52} rx={10} ry={4} fill="#cfd8dc" />
        <Path d="M74 34 Q88 30 90 42 L78 46 Q72 40 74 34Z" fill="#a1887f" />
        <Ellipse cx={83} cy={34} rx={6} ry={8} fill="#f06292" />
        <Path d="M78 34 Q83 30 88 34" stroke="#fff" strokeWidth={2} fill="none" />
      </Svg>
    );
  }
  if (themeId === 'festa-junina') {
    return (
      <Svg width={104} height={58} viewBox="0 0 104 58">
        <Rect x={26} y={16} width={14} height={30} rx={3} fill="#c62828" />
        <Rect x={64} y={16} width={14} height={30} rx={3} fill="#c62828" />
        <Path d="M40 20 L64 14 L64 48 L40 42Z" fill="#fff3e0" />
        <Path d="M46 19 L46 43 M52 17.5 L52 45 M58 16 L58 46.5" stroke="#d7ccc8" strokeWidth={2} />
        {[22, 30, 38].map(y => <Circle key={y} cx={71} cy={y} r={2.2} fill="#263238" />)}
        <Ellipse cx={52} cy={10} rx={26} ry={5} fill="#f2c14e" />
        <Path d="M38 10 Q40 0 52 0 Q64 0 66 10Z" fill="#f7d774" />
        <Rect x={38} y={7} width={28} height={4} fill="#d84315" />
      </Svg>
    );
  }
  if (themeId === 'halloween') {
    return (
      <Svg width={110} height={58} viewBox="0 0 110 58">
        <Circle cx={94} cy={13} r={9} fill="#f2e3a1" />
        <Circle cx={90} cy={10} r={8} fill="rgba(0,0,0,0.18)" />
        <Path d="M12 48 L72 30" stroke="#8d6e63" strokeWidth={4} strokeLinecap="round" />
        <Path d="M12 48 L2 40 M12 48 L0 48 M12 48 L4 56" stroke="#d7a94f" strokeWidth={3} strokeLinecap="round" />
        <Path d="M44 34 Q52 24 62 30 L58 40 Q48 42 44 34Z" fill="#4a148c" />
        <Circle cx={64} cy={24} r={6} fill="#f6c79b" />
        <Polygon points="56,20 72,20 62,4" fill="#311b52" />
        <Ellipse cx={64} cy={20} rx={11} ry={3} fill="#311b52" />
        <Path d="M56 34 L74 29" stroke="#4a148c" strokeWidth={5} strokeLinecap="round" />
        <Ellipse cx={34} cy={40} rx={7} ry={5} fill="#263238" />
        <Circle cx={41} cy={36} r={4} fill="#263238" />
        <Polygon points="38,33 39,29 41,33" fill="#263238" />
        <Polygon points="42,33 44,29 45,34" fill="#263238" />
        <Path d="M28 42 Q20 46 22 52" stroke="#263238" strokeWidth={3} fill="none" strokeLinecap="round" />
      </Svg>
    );
  }
  return null;
}

function PulledBanner({ greeting, themeId, pal }: { greeting: string; themeId: string; pal: Palette }) {
  const { width } = useWindowDimensions();
  const ROW_W = 352;
  const centerX = Math.max((width - 32 - ROW_W) / 2, 0);
  const x = useRef(new Animated.Value(-ROW_W - 24)).current;
  const bob = useRef(new Animated.Value(0)).current;
  const [reduced, setReduced] = useState(false);
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then(setReduced); }, []);
  useEffect(() => {
    if (!greeting) return;
    if (reduced) { x.setValue(centerX); bob.setValue(0); return; }
    let alive = true;
    const bobLoop = Animated.loop(Animated.sequence([
      Animated.timing(bob, { toValue: -2.5, duration: 850, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(bob, { toValue: 0, duration: 850, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    bobLoop.start();
    const loop = () => {
      if (!alive) return;
      x.setValue(-ROW_W - 24);
      Animated.sequence([
        Animated.timing(x, { toValue: centerX, duration: 2600, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.delay(3000),
        Animated.timing(x, { toValue: width, duration: 2200, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
        Animated.delay(900),
      ]).start(({ finished }) => { if (finished && alive) loop(); });
    };
    loop();
    return () => { alive = false; x.stopAnimation(); bobLoop.stop(); };
  }, [greeting, reduced, width, centerX, x, bob]);
  if (!greeting) return null;
  return (
    <View style={styles.bannerWrap} pointerEvents="none">
      <Animated.View style={[styles.bannerRow, { width: ROW_W, transform: [{ translateX: x }, { translateY: bob }] }]}>
        <View style={[styles.bannerFabric, { backgroundColor: pal.banner, borderColor: pal.accent }]}>
          <View style={[styles.bannerStitch, { borderColor: pal.accent }]}>
            <Text numberOfLines={1} style={[styles.bannerText, { color: pal.bannerText }]}>{greeting}</Text>
          </View>
        </View>
        <Svg width={34} height={44} viewBox="0 0 34 44" style={{ marginHorizontal: -2 }}>
          <Line x1={0} y1={8} x2={34} y2={20} stroke={pal.muted} strokeWidth={1.8} />
          <Line x1={0} y1={36} x2={34} y2={24} stroke={pal.muted} strokeWidth={1.8} />
        </Svg>
        <AttractionScene themeId={themeId} />
      </Animated.View>
    </View>
  );
}

const Btn = ({ label, onPress, pal, ghost, danger }: any) => (
  <Pressable onPress={onPress} style={[styles.btn, ghost
    ? { backgroundColor: pal.surfaceAlt, borderWidth: 1, borderColor: pal.border }
    : { backgroundColor: danger ? '#c62828' : pal.primary }]}>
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
const ufOfCity = (city: City | null): string => {
  if (!city?.state) return '';
  const st = city.state.trim();
  if (/^[A-Za-z]{2}$/.test(st)) return st.toUpperCase();
  const norm = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return STATES.find(([, name]) => norm(name) === norm(st))?.[0] ?? '';
};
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

/* ---------- app ---------- */

export default function App() {
  const systemDark = useColorScheme() === 'dark';
  const [ready, setReady] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [account, setAccount] = useState<Account | null>(null);
  const [screen, setScreen] = useState<Screen>('login');
  const [panel, setPanel] = useState<PanelId>(null);
  const [legendOpen, setLegendOpen] = useState(false);
  const [loginDark, setLoginDark] = useState(false);
  const [forecast, setForecast] = useState<DayWeather[]>([]);
  const [wxError, setWxError] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const monthAnim = useRef(new Animated.Value(0)).current;
  const scaleFade = useRef(new Animated.Value(1)).current;
  const prevScale = useRef<string | null>(null);
  const halo = useRef(new Animated.Value(0)).current;

  const data: UserData = account
    ? { ...account.data, hours: { ...account.data.hours, pauseType: effectivePauseType(account.data.hours.pauseType) } }
    : defaultData();
  const theme = resolveTheme(data.themeChoice);
  const dark = account ? (data.dark ?? systemDark) : loginDark;
  const pal = dark ? theme.dark : theme.light;

  useEffect(() => {
    (async () => {
      const [list, sessionId, lastDark] = await Promise.all([loadAccounts(), loadSession(), loadLastDark()]);
      setAccounts(list);
      setLoginDark(lastDark);
      const found = list.find(a => a.id === sessionId);
      if (found) { setAccount(found); setScreen('calendar'); }
      setReady(true);
    })();
  }, []);

  const persist = useCallback(async (acc: Account) => {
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
    return stamped;
  }, []);

  const update = useCallback((patch: Partial<UserData>) => {
    if (!account) return;
    const next = { ...account, data: { ...account.data, ...patch } };
    persist(next);
    if (patch.notif || patch.scaleId || patch.scaleStart || patch.hours) syncReminders(next.data);
  }, [account, persist]);

  // clima
  useEffect(() => {
    if (!account?.data.city) { setForecast([]); return; }
    let alive = true;
    fetchForecast(account.data.city)
      .then(f => { if (alive) { setForecast(f); setWxError(''); } })
      .catch(() => { if (alive) setWxError('Não consegui buscar a previsão agora. Confira a internet e tente de novo.'); });
    return () => { alive = false; };
  }, [account?.data.city]);

  useEffect(() => {
    if (prevScale.current && prevScale.current !== data.scaleId) {
      scaleFade.setValue(0.25);
      Animated.timing(scaleFade, { toValue: 1, duration: 450, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    }
    prevScale.current = data.scaleId;
  }, [data.scaleId, scaleFade]);

  const wxByDate = useMemo(() => new Map(forecast.map(f => [f.date, f])), [forecast]);

  const [viewY, viewM] = useMemo(() => {
    const [y, m] = (data.openMonth || '2027-01').split('-').map(Number);
    return [y, m - 1];
  }, [data.openMonth]);

  const goMonth = (delta: number) => {
    const d = new Date(viewY, viewM + delta, 1);
    monthAnim.setValue(delta > 0 ? 40 : -40);
    Animated.timing(monthAnim, { toValue: 0, duration: 500, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    update({ openMonth: `${d.getFullYear()}-${pad(d.getMonth() + 1)}` });
  };
  const goToday = () => {
    const now = new Date();
    update({ openMonth: `${now.getFullYear()}-${pad(now.getMonth() + 1)}` });
    setSelected(iso(now));
  };

  const cells = useMemo(() => {
    const first = new Date(viewY, viewM, 1);
    const start = addDays(first, -first.getDay()); // domingo
    return Array.from({ length: 42 }, (_, i) => addDays(start, i));
  }, [viewY, viewM]);

  const monthStats = useMemo(() => {
    let work = 0, off = 0, holidayWorked = 0, extras = 0;
    const daysInMonth = new Date(viewY, viewM + 1, 0).getDate();
    for (let d = 1; d <= daysInMonth; d++) {
      const date = new Date(viewY, viewM, d);
      const kind = dayKind(date, data);
      if (kind === 'work') { work++; if (holidayName(date)) holidayWorked++; }
      if (kind === 'off') off++;
      if (data.extras.includes(iso(date))) extras++;
    }
    return { work, off, holidayWorked, extras };
  }, [viewY, viewM, data]);

  const selectDay = (dateIso: string) => {
    setSelected(dateIso);
    halo.setValue(0);
    Animated.timing(halo, { toValue: 1, duration: 500, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  };

  if (!ready) {
    return (
      <View style={[styles.center, { backgroundColor: pal.bg }]}>
        <ActivityIndicator size="large" color={pal.primary} />
        <StatusBar style={dark ? 'light' : 'dark'} />
      </View>
    );
  }

  const shell = (children: React.ReactNode) => (
    <View style={{ flex: 1, backgroundColor: pal.bg }}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      {children}
    </View>
  );

  if (!account || screen === 'login') {
    return shell(
      <LoginScreen pal={pal} accounts={accounts}
        onDone={async (acc: Account, isNew: boolean) => {
          await persist(acc);
          await saveSession(acc.id);
          setScreen('calendar');
          if (isNew) syncReminders(acc.data);
        }} />,
    );
  }

  if (screen === 'settings' || screen === 'profile' || screen === 'theme' || screen === 'notif') {
    return shell(
      <SettingsScreens
        screen={screen} setScreen={setScreen} pal={pal} dark={dark}
        account={account} data={data} update={update}
        onLogout={async () => { await saveSession(null); setAccount(null); setScreen('login'); setPanel(null); }}
        onDelete={async () => {
          const next = accounts.filter(a => a.id !== account.id);
          setAccounts(next); await saveAccounts(next);
          await saveSession(null); setAccount(null); setScreen('login');
        }}
        onImport={async (imported: UserData) => { await persist({ ...account, data: { ...defaultData(), ...imported } }); }}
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
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: pal.text }]}>Minha Escala</Text>
          <Text style={{ color: pal.muted, fontSize: 13 }}>
            Escala {sc.label} · desde {fmtBR(data.scaleStart)}
          </Text>
        </View>
        <Pressable onPress={() => setScreen('settings')} hitSlop={10}
          style={[styles.gear, { backgroundColor: pal.surface, borderColor: pal.border }]}>
          <Text style={{ fontSize: 20 }}>⚙️</Text>
        </Pressable>
      </View>

      <PulledBanner greeting={theme.greeting} themeId={theme.id} pal={pal} />

      <View style={styles.circlesRow}>
        {circles.map(c => {
          const active = panel === c.id;
          return (
            <Pressable key={c.id} onPress={() => setPanel(active ? null : c.id)}
              style={[styles.circle, {
                backgroundColor: active ? pal.primary : pal.surface,
                borderColor: active ? pal.primary : pal.border,
              }]}>
              <Text style={{ fontSize: 19 }}>{c.icon}</Text>
              <Text style={{ color: active ? '#fff' : pal.text, fontWeight: '700', fontSize: 11 }}>{c.label}</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65}
                style={[styles.circleSub, { color: active ? '#e6f2e9' : pal.muted }]}>{c.sub}</Text>
              {!!c.sub2 && (
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
                  style={[styles.circleSub, { color: active ? '#e6f2e9' : pal.muted, fontWeight: '800' }]}>{c.sub2}</Text>
              )}
            </Pressable>
          );
        })}
      </View>

      <Panel open={panel !== null} pal={pal}>
        {panel === 'escala' && <EscalaPanel pal={pal} data={data} update={update} />}
        {panel === 'extras' && <ExtrasPanel pal={pal} data={data} update={update} selected={selected} />}
        {panel === 'resumo' && <ResumoPanel pal={pal} data={data} viewY={viewY} viewM={viewM} stats={monthStats} />}
        {panel === 'horas' && <HorasPanel pal={pal} data={data} update={update} stats={monthStats} viewY={viewY} viewM={viewM} />}
        {panel === 'clima' && <ClimaPanel pal={pal} data={data} update={update} forecast={forecast} wxError={wxError} />}
      </Panel>

      <View style={styles.monthHeader}>
        <Pressable onPress={() => goMonth(-1)} hitSlop={12} style={styles.arrow}>
          <Text style={{ color: pal.primary, fontSize: 26, fontWeight: '700' }}>‹</Text>
        </Pressable>
        <View style={{ alignItems: 'center' }}>
          <Text style={[styles.monthTitle, { color: pal.text }]}>
            {MONTHS[viewM][0].toUpperCase() + MONTHS[viewM].slice(1)} de {viewY}
          </Text>
          <Pressable onPress={goToday}><Text style={{ color: pal.primary, fontWeight: '700', fontSize: 13 }}>Hoje</Text></Pressable>
        </View>
        <Pressable onPress={() => goMonth(1)} hitSlop={12} style={styles.arrow}>
          <Text style={{ color: pal.primary, fontSize: 26, fontWeight: '700' }}>›</Text>
        </Pressable>
      </View>

      <Pressable onPress={() => setLegendOpen(v => !v)}
        style={[styles.legendBar, { backgroundColor: pal.surface, borderColor: pal.border }]}>
        <Text style={{ color: pal.text, fontWeight: '600' }}>Legenda e clima</Text>
        <Text style={{ color: pal.primary, fontWeight: '700' }}>{legendOpen ? 'Ocultar' : 'Ver'}</Text>
      </Pressable>
      <Panel open={legendOpen} pal={pal}>
        <Legend pal={pal} data={data} forecast={forecast} />
      </Panel>

      <Animated.View style={{ opacity: scaleFade, transform: [{ translateX: monthAnim }] }}>
        <View style={styles.weekRow}>
          {WEEKDAYS.map(d => (
            <Text key={d} style={[styles.weekday, { color: pal.muted }]}>{d}</Text>
          ))}
        </View>
        <View style={styles.grid}>
          {cells.map(date => {
            const dateIso = iso(date);
            const inMonth = date.getMonth() === viewM;
            const kind = dayKind(date, data);
            const holiday = holidayName(date);
            const isExtra = data.extras.includes(dateIso);
            const wx = wxByDate.get(dateIso);
            const isSel = selected === dateIso;
            const isToday = dateIso === iso(new Date());
            let bg = pal.surfaceAlt, fg = pal.muted;
            if (kind === 'work') { bg = pal.work; fg = pal.workText; }
            if (kind === 'off') { bg = pal.off; fg = pal.offText; }
            if (holiday && kind === 'work') { bg = pal.holidayWork; fg = '#fff'; }
            if (holiday && kind === 'off') { bg = pal.holidayOffBg; fg = pal.holiday; }
            if (isExtra && !holiday) { bg = pal.extra; fg = pal.extraText; }
            return (
              <Pressable key={dateIso} onPress={() => selectDay(dateIso)}
                style={[styles.cell, {
                  backgroundColor: bg,
                  opacity: inMonth ? 1 : 0.32,
                  borderWidth: holiday && kind === 'off' ? 2 : 0,
                  borderColor: pal.holiday,
                  borderStyle: holiday && kind === 'off' ? 'dashed' : 'solid',
                }]}>
                {isSel && (
                  <Animated.View pointerEvents="none" style={[styles.halo, {
                    opacity: halo.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 0.85, 0.35] }),
                    transform: [{ scale: halo.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1.25] }) }],
                  }]} />
                )}
                {isSel && <View pointerEvents="none" style={[styles.selRing, { borderColor: pal.text }]} />}
                {isSel && <View pointerEvents="none" style={styles.selRingInner} />}
                <Text style={{ color: fg, fontWeight: '800', fontSize: 15 }}>{date.getDate()}</Text>
                {isToday && <View style={[styles.todayDot, { backgroundColor: fg }]} />}
                {isExtra && (
                  <View style={styles.extraBadge}><Text style={styles.extraBadgeText}>EXTRA</Text></View>
                )}
                {wx && inMonth ? (
                  <Text style={{ color: fg, fontSize: 9 }}>{weatherLabel(wx.code)[0]} {wx.tmax}°</Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </Animated.View>

      {selected && (
        <DayDetail pal={pal} data={data} dateIso={selected} wx={wxByDate.get(selected)} />
      )}
      <Text style={{ color: pal.muted, textAlign: 'center', marginTop: 16, fontSize: 12 }}>
        {account.savedAt ? `Dados salvos às ${pad(new Date(account.savedAt).getHours())}:${pad(new Date(account.savedAt).getMinutes())}` : ''}
      </Text>
    </ScrollView>,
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
      {selected && !data.extras.includes(selected) && (
        <View style={{ marginTop: 8 }}>
          <Btn ghost label={`Marcar ${fmtBR(selected)} como data extra`} pal={pal} onPress={() => add(selected)} />
        </View>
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
        if (kind === 'work') { work++; if (holidayName(date)) holidayWorked++; }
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
function Legend({ pal, data, forecast }: any) {
  const Item = ({ color, label, dashed }: any) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
      <View style={{
        width: 20, height: 20, borderRadius: 6, backgroundColor: color,
        borderWidth: dashed ? 2 : 0, borderColor: pal.holiday, borderStyle: 'dashed',
      }} />
      <Text style={{ color: pal.text }}>{label}</Text>
    </View>
  );
  const last = forecast[forecast.length - 1];
  return (
    <View>
      <Item color={pal.work} label="Trabalho" />
      <Item color={pal.off} label="Folga" />
      <Item color={pal.holidayWork} label="Feriado em dia de trabalho" />
      <Item color={pal.holidayOffBg} label="Feriado na folga" dashed />
      <Item color={pal.extra} label="Data extra" />
      <Item color={pal.surfaceAlt} label="Antes do início da escala" />
      <Text style={{ color: pal.muted, marginTop: 8, fontSize: 13 }}>
        {data.city
          ? last
            ? `🌤️ Previsão do tempo em ${data.city.name} até ${fmtBR(last.date)}. Meses distantes ficam sem clima até a data se aproximar.`
            : `Buscando a previsão de ${data.city.name}…`
          : '🌤️ Escolha uma cidade na aba Clima para ver a previsão nos dias do calendário.'}
      </Text>
    </View>
  );
}

function DayDetail({ pal, data, dateIso, wx }: any) {
  const date = parseISO(dateIso);
  const kind = dayKind(date, data);
  const holiday = holidayName(date);
  const isExtra = data.extras.includes(dateIso);
  const sc = scaleById(data.scaleId);
  return (
    <View style={[styles.panel, { backgroundColor: pal.surface, borderColor: pal.border, marginTop: 14 }]}>
      <Text style={[styles.panelTitle, { color: pal.text, textTransform: 'capitalize' }]}>{fmtDateLong(date)}</Text>
      <Topic title="Escala" color={pal.primary} pal={pal}>
        <Text style={{ color: pal.text }}>
          {kind === 'before'
            ? `Antes do início da escala. A escala ${sc.label} começa em ${fmtBR(data.scaleStart)}, então este dia não entra na contagem.`
            : kind === 'work' ? `Dia de trabalho na escala ${sc.label}.` : `Dia de folga na escala ${sc.label}. 🎉`}
        </Text>
      </Topic>
      {holiday && (
        <Topic title="Feriado" color={pal.holiday} pal={pal}>
          <Text style={{ color: pal.text }}>{holiday} (feriado nacional)</Text>
        </Topic>
      )}
      {isExtra && (
        <Topic title="Data extra" color={pal.extra} pal={pal}>
          <Text style={{ color: pal.text }}>Você marcou este dia como data extra.</Text>
        </Topic>
      )}
      <Topic title={data.city ? `Clima em ${data.city.name}` : 'Clima'} color="#0277bd" pal={pal}>
        <Text style={{ color: pal.text }}>
          {!data.city
            ? 'Nenhuma cidade escolhida ainda. Escolha na aba Clima para ver a previsão.'
            : wx
              ? `${weatherLabel(wx.code)[0]} ${weatherLabel(wx.code)[1]}, máxima de ${wx.tmax}°C e mínima de ${wx.tmin}°C, chance de chuva de ${wx.rain}%.`
              : 'Ainda sem previsão para este dia. A previsão cobre os próximos 16 dias e aparece quando a data se aproximar.'}
        </Text>
      </Topic>
    </View>
  );
}

/* ---------- login ---------- */

function LoginScreen({ pal, accounts, onDone }: any) {
  const [mode, setMode] = useState<'login' | 'create'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const theme = resolveTheme('auto');

  const submit = async () => {
    const mail = email.trim().toLowerCase();
    if (!mail.includes('@')) { setError('Digite um e-mail válido.'); return; }
    if (password.length < 4) { setError('A senha precisa ter pelo menos 4 caracteres.'); return; }
    if (mode === 'create') {
      if (!name.trim()) { setError('Digite seu nome.'); return; }
      if (accounts.some((a: Account) => a.email === mail)) {
        setError('Já existe uma conta com esse e-mail neste aparelho. Faça login.'); return;
      }
      const salt = newSalt();
      const acc: Account = {
        id: newSalt(), name: name.trim(), email: mail, salt,
        passHash: await hashPassword(password, salt),
        createdAt: new Date().toISOString(), data: defaultData(),
      };
      onDone(acc, true);
    } else {
      const acc = accounts.find((a: Account) => a.email === mail);
      if (!acc) { setError('Conta não encontrada neste aparelho. Crie uma conta.'); return; }
      const hash = await hashPassword(password, acc.salt);
      if (hash !== acc.passHash) { setError('Senha incorreta. Tente de novo.'); return; }
      onDone({ ...acc, data: { ...defaultData(), ...acc.data } }, false);
    }
  };

  return (
    <ScrollView contentContainerStyle={[styles.page, { flexGrow: 1, justifyContent: 'center' }]}>
      <Text style={{ fontSize: 52, textAlign: 'center' }}>🗓️</Text>
      <Text style={[styles.title, { color: pal.text, textAlign: 'center', fontSize: 30 }]}>Minha Escala</Text>
      <Text style={{ color: pal.muted, textAlign: 'center', marginBottom: 8 }}>
        Seu calendário de escala de trabalho, salvo neste aparelho.
      </Text>
      <PulledBanner greeting={theme.greeting} themeId={theme.id} pal={pal} />
      <View style={[styles.panel, { backgroundColor: pal.surface, borderColor: pal.border }]}>
        <Text style={[styles.panelTitle, { color: pal.text }]}>
          {mode === 'login' ? 'Entrar' : 'Criar conta'}
        </Text>
        {mode === 'create' && (
          <Field label="Nome" pal={pal} value={name} onChangeText={setName} placeholder="Seu nome" />
        )}
        <Field label="E-mail" pal={pal} value={email} onChangeText={setEmail}
          keyboardType="email-address" autoCapitalize="none" placeholder="voce@email.com" />
        <Field label="Senha" pal={pal} value={password} onChangeText={setPassword}
          secureTextEntry={!show} placeholder="Sua senha" />
        <Pressable onPress={() => setShow(v => !v)} hitSlop={8} style={{ marginBottom: 12 }}>
          <Text style={{ color: pal.primary, fontWeight: '700' }}>{show ? 'Ocultar senha' : 'Mostrar senha'}</Text>
        </Pressable>
        {!!error && <Text style={{ color: '#c62828', marginBottom: 12 }}>{error}</Text>}
        <Btn label={mode === 'login' ? 'Entrar' : 'Criar conta e entrar'} pal={pal} onPress={submit} />
        <Pressable onPress={() => { setMode(mode === 'login' ? 'create' : 'login'); setError(''); }}
          hitSlop={8} style={{ marginTop: 16 }}>
          <Text style={{ color: pal.primary, fontWeight: '700', textAlign: 'center' }}>
            {mode === 'login' ? 'Ainda não tenho conta · Criar conta' : 'Já tenho conta · Entrar'}
          </Text>
        </Pressable>
      </View>
      <Text style={{ color: pal.muted, textAlign: 'center', fontSize: 12, marginTop: 14 }}>
        A conta e os dados ficam salvos neste aparelho. Use Exportar backup em
        Configurações para levar seus dados para outro celular.
      </Text>
    </ScrollView>
  );
}

/* ---------- configurações ---------- */

function SettingsScreens({ screen, setScreen, pal, dark, account, data, update, onLogout, onDelete, onImport }: any) {
  const Header = ({ title, backTo, backLabel }: any) => (
    <View style={{ marginBottom: 16 }}>
      <Pressable onPress={() => setScreen(backTo)} hitSlop={10}>
        <Text style={{ color: pal.primary, fontWeight: '700', fontSize: 15 }}>‹ {backLabel}</Text>
      </Pressable>
      <Text style={[styles.title, { color: pal.text, marginTop: 8 }]}>{title}</Text>
    </View>
  );
  const MenuItem = ({ icon, title, sub, to }: any) => (
    <Pressable onPress={() => setScreen(to)}
      style={[styles.menuItem, { backgroundColor: pal.surface, borderColor: pal.border }]}>
      <Text style={{ fontSize: 22 }}>{icon}</Text>
      <View style={{ flex: 1 }}>
        <Text style={{ color: pal.text, fontWeight: '700', fontSize: 16 }}>{title}</Text>
        <Text style={{ color: pal.muted, fontSize: 13 }}>{sub}</Text>
      </View>
      <Text style={{ color: pal.muted, fontSize: 22 }}>›</Text>
    </Pressable>
  );

  if (screen === 'settings') {
    const themeLabel = data.themeChoice === 'auto'
      ? `Automático · ${resolveTheme('auto').label} agora`
      : themeById(data.themeChoice).label;
    return (
      <ScrollView contentContainerStyle={styles.page}>
        <Header title="Configurações" backTo="calendar" backLabel="Voltar ao calendário" />
        <MenuItem icon="👤" title="Perfil e conta" sub="Informações pessoais, backup e conta" to="profile" />
        <MenuItem icon="🎨" title="Tema e personalização"
          sub={`${themeLabel}${dark ? ' · modo escuro' : ''}`} to="theme" />
        <MenuItem icon="🔔" title="Lembretes"
          sub={data.notif.enabled ? `Ligado · véspera às ${data.notif.time}` : 'Desligado'} to="notif" />
      </ScrollView>
    );
  }

  if (screen === 'theme') {
    return (
      <ScrollView contentContainerStyle={styles.page}>
        <Header title="Tema e personalização" backTo="settings" backLabel="Voltar para Configurações" />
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
        <Text style={[styles.label, { color: pal.muted, marginTop: 16 }]}>Tema do calendário</Text>
        <Pressable onPress={() => update({ themeChoice: 'auto' as ThemeChoice })}
          style={[styles.menuItem, { backgroundColor: pal.surface, borderColor: data.themeChoice === 'auto' ? pal.primary : pal.border, borderWidth: data.themeChoice === 'auto' ? 2 : 1 }]}>
          <Text style={{ fontSize: 22 }}>✨</Text>
          <View style={{ flex: 1 }}>
            <Text style={{ color: pal.text, fontWeight: '700' }}>Automático</Text>
            <Text style={{ color: pal.muted, fontSize: 13 }}>
              Muda sozinho conforme a época · agora: {resolveTheme('auto').label}
            </Text>
          </View>
          {data.themeChoice === 'auto' && <Text style={{ color: pal.primary, fontWeight: '800' }}>✓</Text>}
        </Pressable>
        {THEMES.map(t => (
          <Pressable key={t.id} onPress={() => update({ themeChoice: t.id as ThemeChoice })}
            style={[styles.menuItem, { backgroundColor: pal.surface, borderColor: data.themeChoice === t.id ? pal.primary : pal.border, borderWidth: data.themeChoice === t.id ? 2 : 1 }]}>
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
        ))}
      </ScrollView>
    );
  }

  if (screen === 'notif') {
    return (
      <ScrollView contentContainerStyle={styles.page}>
        <Header title="Lembretes" backTo="settings" backLabel="Voltar para Configurações" />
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
    <ScrollView contentContainerStyle={styles.page}>
      <Header title="Perfil e conta" backTo="settings" backLabel="Voltar para Configurações" />
      <View style={[styles.panel, { backgroundColor: pal.surface, borderColor: pal.border, alignItems: 'center' }]}>
        <View style={[styles.avatar, { backgroundColor: pal.primary }]}>
          <Text style={{ color: '#fff', fontSize: 30, fontWeight: '800' }}>
            {(account.name || '?')[0].toUpperCase()}
          </Text>
        </View>
        <Text style={{ color: pal.text, fontWeight: '800', fontSize: 20, marginTop: 10 }}>{account.name}</Text>
        <Text style={{ color: pal.muted }}>{account.email}</Text>
        <Text style={{ color: pal.muted, fontSize: 13, marginTop: 6 }}>
          Conta criada em {created.getDate()} de {MONTHS[created.getMonth()]} de {created.getFullYear()}
        </Text>
        {!!account.savedAt && (
          <Text style={{ color: pal.muted, fontSize: 13 }}>
            Dados salvos às {pad(new Date(account.savedAt).getHours())}:{pad(new Date(account.savedAt).getMinutes())}
          </Text>
        )}
      </View>
      <View style={[styles.panel, { backgroundColor: pal.surface, borderColor: pal.border, marginTop: 14 }]}>
        <Text style={[styles.panelTitle, { color: pal.text }]}>Backup</Text>
        <Text style={{ color: pal.muted, marginBottom: 12 }}>
          Exporte um arquivo com tema, escala, datas extras, horários e cidade do clima
          para restaurar em outro aparelho.
        </Text>
        <View style={{ gap: 8 }}>
          <Btn label="Exportar backup" pal={pal} onPress={exportBackup} />
          <Btn ghost label="Importar backup" pal={pal} onPress={importBackup} />
        </View>
      </View>
      <View style={{ gap: 8, marginTop: 14 }}>
        <Btn ghost label="Sair" pal={pal} onPress={onLogout} />
        <Btn danger label="Apagar minha conta" pal={pal} onPress={() =>
          Alert.alert('Apagar conta?', 'Sua conta e todos os dados salvos neste aparelho serão apagados. Isso não tem volta.',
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
  bannerWrap: { height: 66, justifyContent: 'center', overflow: 'hidden', marginVertical: 2 },
  bannerRow: { position: 'absolute', left: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  attraction: { fontSize: 26 },
  bannerFabric: {
    borderWidth: 1.5, borderRadius: 10, padding: 3, transform: [{ rotate: '-1deg' }],
    shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 3,
  },
  bannerStitch: { borderWidth: 1.2, borderStyle: 'dashed', borderRadius: 7, paddingHorizontal: 14, paddingVertical: 6 },
  bannerText: { fontSize: 18, fontWeight: '800' },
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
  monthHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
  monthTitle: { fontSize: 21, fontWeight: '800' },
  arrow: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  legendBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, marginVertical: 10,
  },
  weekRow: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', fontWeight: '700', fontSize: 12, paddingVertical: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: {
    width: '13.7%', aspectRatio: 0.85, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center', marginBottom: 5, marginHorizontal: '0.29%',
    borderWidth: 2, borderColor: 'transparent',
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
  extraBadge: { backgroundColor: 'rgba(0,0,0,0.35)', borderRadius: 4, paddingHorizontal: 3 },
  extraBadgeText: { color: '#fff', fontSize: 7, fontWeight: '800' },
  menuItem: {
    flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1,
    borderRadius: 16, padding: 16, marginBottom: 10,
  },
  avatar: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center' },
});
