import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo, ActivityIndicator, Alert, Animated, Easing, Modal,
  Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View,
  useColorScheme, useWindowDimensions,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Location from 'expo-location';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import {
  Account, City, DayWeather, MONTHS, Palette, SCALES, STATES, THEMES, ThemeChoice,
  UserData, WEEKDAYS, addDays, autoTheme, dayKind, defaultData, fetchCities,
  fetchForecast, fmtBR, fmtDateLong, fmtHours, geocodeCity, hashPassword,
  holidayName, iso, loadAccounts, loadLastDark, loadSession, newSalt, pad,
  parseISO, resolveTheme, reverseCity, saveAccounts, saveLastDark, saveSession,
  scaleById, shiftMinutes, themeById, toMin, weatherLabel,
} from './src/lib';
import { syncReminders } from './src/notifications';

type Screen = 'login' | 'calendar' | 'settings' | 'profile' | 'theme' | 'notif';
type PanelId = 'escala' | 'extras' | 'resumo' | 'horas' | 'clima' | null;

function Panel({ open, pal, children }: { open: boolean; pal: Palette; children: React.ReactNode }) {
  const anim = useRef(new Animated.Value(0)).current;
  const [height, setHeight] = useState(0);
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) setMounted(true);
    Animated.timing(anim, {
      toValue: open ? 1 : 0, duration: 900,
      easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: false,
    }).start(({ finished }) => { if (finished && !open) setMounted(false); });
  }, [open, anim]);
  if (!mounted) return null;
  return (
    <Animated.View style={{
      height: anim.interpolate({ inputRange: [0, 1], outputRange: [0, Math.max(height, 1)] }),
      opacity: anim, overflow: 'hidden',
    }}>
      <View onLayout={e => setHeight(e.nativeEvent.layout.height)}
        style={[styles.panel, { backgroundColor: pal.surface, borderColor: pal.border }]}>
        {children}
      </View>
    </Animated.View>
  );
}

function PulledBanner({ greeting, attraction, pal }: { greeting: string; attraction: string; pal: Palette }) {
  const { width } = useWindowDimensions();
  const x = useRef(new Animated.Value(-width)).current;
  const [reduced, setReduced] = useState(false);
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then(setReduced); }, []);
  useEffect(() => {
    if (!greeting || reduced) { x.setValue(0); return; }
    let alive = true;
    const loop = () => {
      if (!alive) return;
      x.setValue(-width * 0.85);
      Animated.sequence([
        Animated.timing(x, { toValue: 0, duration: 2600, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.delay(3000),
        Animated.timing(x, { toValue: width * 0.95, duration: 2200, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
        Animated.delay(900),
      ]).start(({ finished }) => { if (finished) loop(); });
    };
    loop();
    return () => { alive = false; x.stopAnimation(); };
  }, [greeting, reduced, width, x]);
  if (!greeting) return null;
  return (
    <View style={styles.bannerWrap} pointerEvents="none">
      <Animated.View style={[styles.bannerRow, { transform: [{ translateX: x }] }]}>
        <Text style={styles.attraction}>{attraction}</Text>
        <Text style={{ color: pal.muted, fontSize: 13 }}>〰〰</Text>
        <View style={[styles.bannerFabric, { backgroundColor: pal.banner, borderColor: pal.accent }]}>
          <Text style={[styles.bannerText, { color: pal.bannerText }]}>{greeting}</Text>
        </View>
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
  const halo = useRef(new Animated.Value(0)).current;

  const data: UserData = account?.data ?? defaultData();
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
  const net = Math.max(gross - (data.hours.pauseType === 'sem pausa' ? 0 : data.hours.pauseMin), 0);
  const circles: { id: Exclude<PanelId, null>; icon: string; label: string; sub: string }[] = [
    { id: 'escala', icon: '🗓️', label: 'Escala', sub: sc.label },
    { id: 'extras', icon: '⭐', label: 'Extras', sub: `${data.extras.length}` },
    { id: 'resumo', icon: '📊', label: 'Resumo', sub: `${monthStats.work} trab.` },
    { id: 'horas', icon: '🕐', label: 'Horas', sub: fmtHours(net) },
    { id: 'clima', icon: '🌤️', label: 'Clima', sub: data.city ? data.city.name : 'Escolher' },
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

      <PulledBanner greeting={theme.greeting} attraction={theme.attraction} pal={pal} />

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
              <Text numberOfLines={1} style={{ color: active ? '#e6f2e9' : pal.muted, fontSize: 9 }}>{c.sub}</Text>
            </Pressable>
          );
        })}
      </View>

      <Panel open={panel === 'escala'} pal={pal}>
        <EscalaPanel pal={pal} data={data} update={update} />
      </Panel>
      <Panel open={panel === 'extras'} pal={pal}>
        <ExtrasPanel pal={pal} data={data} update={update} selected={selected} />
      </Panel>
      <Panel open={panel === 'resumo'} pal={pal}>
        <ResumoPanel pal={pal} data={data} viewY={viewY} viewM={viewM} stats={monthStats} />
      </Panel>
      <Panel open={panel === 'horas'} pal={pal}>
        <HorasPanel pal={pal} data={data} update={update} stats={monthStats} viewY={viewY} viewM={viewM} />
      </Panel>
      <Panel open={panel === 'clima'} pal={pal}>
        <ClimaPanel pal={pal} data={data} update={update} forecast={forecast} wxError={wxError} />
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

      <Animated.View style={{ transform: [{ translateX: monthAnim }] }}>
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
                  borderWidth: holiday && kind === 'off' ? 2 : isToday ? 2 : 0,
                  borderColor: holiday && kind === 'off' ? pal.holiday : pal.accent,
                  borderStyle: holiday && kind === 'off' ? 'dashed' : 'solid',
                }]}>
                {isSel && (
                  <Animated.View pointerEvents="none" style={[styles.halo, {
                    opacity: halo.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 0.85, 0.35] }),
                    transform: [{ scale: halo.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1.25] }) }],
                  }]} />
                )}
                {isSel && <View pointerEvents="none" style={styles.selRing} />}
                <Text style={{ color: fg, fontWeight: '800', fontSize: 15 }}>{date.getDate()}</Text>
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
  const [startText, setStartText] = useState(fmtBR(data.scaleStart));
  useEffect(() => setStartText(fmtBR(data.scaleStart)), [data.scaleStart]);
  const applyStart = () => {
    const m = startText.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!m) { Alert.alert('Data inválida', 'Use o formato dd/mm/aaaa.'); return; }
    const d = new Date(+m[3], +m[2] - 1, +m[1]);
    if (d.getDate() !== +m[1]) { Alert.alert('Data inválida', 'Confira o dia e o mês.'); return; }
    update({ scaleStart: iso(d) });
  };
  return (
    <View>
      <Text style={[styles.panelTitle, { color: pal.text }]}>Sua escala</Text>
      <View style={styles.chipRow}>
        {SCALES.map(s => {
          const active = data.scaleId === s.id;
          return (
            <Pressable key={s.id} onPress={() => update({ scaleId: s.id })}
              style={[styles.chip, { backgroundColor: active ? pal.primary : pal.surfaceAlt, borderColor: pal.border }]}>
              <Text style={{ color: active ? '#fff' : pal.text, fontWeight: '800' }}>{s.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={{ color: pal.muted, marginBottom: 12 }}>{scaleById(data.scaleId).desc}.</Text>
      <Field label="Primeiro dia de trabalho da escala (dd/mm/aaaa)" pal={pal}
        value={startText} onChangeText={setStartText} keyboardType="numeric" maxLength={10} />
      <Btn label="Aplicar data de início" pal={pal} onPress={applyStart} />
    </View>
  );
}

function ExtrasPanel({ pal, data, update, selected }: any) {
  const [text, setText] = useState('');
  const add = (dateIso: string) => {
    if (!data.extras.includes(dateIso)) update({ extras: [...data.extras, dateIso].sort() });
  };
  const addFromText = () => {
    const m = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!m) { Alert.alert('Data inválida', 'Use o formato dd/mm/aaaa.'); return; }
    add(`${m[3]}-${m[2]}-${m[1]}`); setText('');
  };
  return (
    <View>
      <Text style={[styles.panelTitle, { color: pal.text }]}>Minhas datas extras</Text>
      <Text style={{ color: pal.muted, marginBottom: 12 }}>
        Data extra é um dia com algo diferente para você. Ela não é feriado e a marcação é igual em qualquer dia.
      </Text>
      <Field label="Adicionar data (dd/mm/aaaa)" pal={pal} value={text}
        onChangeText={setText} keyboardType="numeric" maxLength={10} placeholder="Ex.: 15/03/2027" />
      <Btn label="Adicionar data" pal={pal} onPress={addFromText} />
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

const PAUSES = ['almoço', 'janta', 'ceia', 'intervalo', 'sem pausa'];
function HorasPanel({ pal, data, update, stats, viewY, viewM }: any) {
  const h = data.hours;
  const set = (patch: any) => update({ hours: { ...h, ...patch } });
  const gross = shiftMinutes(h.start, h.end);
  const pause = h.pauseType === 'sem pausa' ? 0 : h.pauseMin;
  const net = Math.max(gross - pause, 0);
  const sc = scaleById(data.scaleId);
  const daysPerWeek = (sc.work / (sc.work + sc.off)) * 7;
  return (
    <View>
      <Text style={[styles.panelTitle, { color: pal.text }]}>Horas trabalhadas</Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Field label="Entrada (hh:mm)" pal={pal} value={h.start} maxLength={5}
            onChangeText={(t: string) => set({ start: t })} keyboardType="numeric" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Saída (hh:mm)" pal={pal} value={h.end} maxLength={5}
            onChangeText={(t: string) => set({ end: t })} keyboardType="numeric" />
        </View>
      </View>
      <Text style={[styles.label, { color: pal.muted }]}>Pausa</Text>
      <View style={styles.chipRow}>
        {PAUSES.map(p => {
          const active = h.pauseType === p;
          return (
            <Pressable key={p} onPress={() => set({ pauseType: p })}
              style={[styles.chip, { backgroundColor: active ? pal.primary : pal.surfaceAlt, borderColor: pal.border }]}>
              <Text style={{ color: active ? '#fff' : pal.text, fontWeight: '700', textTransform: 'capitalize' }}>{p}</Text>
            </Pressable>
          );
        })}
      </View>
      {h.pauseType !== 'sem pausa' && (
        <View style={styles.chipRow}>
          {[30, 60, 90, 120].map(min => {
            const active = h.pauseMin === min;
            return (
              <Pressable key={min} onPress={() => set({ pauseMin: min })}
                style={[styles.chip, { backgroundColor: active ? pal.primary : pal.surfaceAlt, borderColor: pal.border }]}>
                <Text style={{ color: active ? '#fff' : pal.text, fontWeight: '700' }}>{fmtHours(min)}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
      {pause >= gross && (
        <Text style={{ color: '#c62828', marginBottom: 10 }}>
          Atenção: a pausa está maior ou igual à jornada, então o tempo líquido ficou zerado.
        </Text>
      )}
      <Topic title="Por dia" color={pal.primary} pal={pal}>
        <Text style={{ color: pal.text }}>
          Jornada de {fmtHours(gross)} ({h.start} às {h.end})
          {pause > 0 ? ` − ${fmtHours(pause)} de ${h.pauseType}` : ''} = <Text style={{ fontWeight: '800' }}>{fmtHours(net)} líquidas</Text>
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

function ClimaPanel({ pal, data, update, forecast, wxError }: any) {
  const [uf, setUf] = useState('');
  const [cities, setCities] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const pickState = async (code: string) => {
    setUf(code); setCities([]); setQuery(''); setBusy(true); setMsg('');
    try { setCities(await fetchCities(code)); }
    catch { setMsg('Não consegui carregar as cidades desse estado. Confira a internet.'); }
    setBusy(false);
  };
  const pickCity = async (name: string) => {
    const stateName = STATES.find(s => s[0] === uf)?.[1] ?? '';
    setBusy(true); setMsg('');
    const city = await geocodeCity(name, stateName);
    setBusy(false);
    if (city) { update({ city }); setQuery(''); }
    else setMsg('Não encontrei essa cidade. Tente outra da lista.');
  };
  const useLocation = async () => {
    setBusy(true); setMsg('');
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') { setMsg('Permissão de localização negada.'); setBusy(false); return; }
      const pos = await Location.getCurrentPositionAsync({});
      const city = await reverseCity(pos.coords.latitude, pos.coords.longitude);
      update({ city });
    } catch { setMsg('Não consegui pegar sua localização agora.'); }
    setBusy(false);
  };
  const filtered = query
    ? cities.filter(c => c.toLowerCase().includes(query.toLowerCase())).slice(0, 30)
    : [];

  return (
    <View>
      <Text style={[styles.panelTitle, { color: pal.text }]}>Clima nas folgas</Text>
      {data.city
        ? <Text style={{ color: pal.muted, marginBottom: 10 }}>
            Cidade atual: {data.city.name}{data.city.state ? `, ${data.city.state}` : ''} — {data.city.country}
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

      <Field label="2 · Cidade" pal={pal} value={query} onChangeText={setQuery}
        editable={!!uf} placeholder={uf ? 'Digite o nome da sua cidade' : 'Escolha o estado primeiro'} />
      {busy && <ActivityIndicator color={pal.primary} style={{ marginVertical: 8 }} />}
      {filtered.map(name => (
        <Pressable key={name} onPress={() => pickCity(name)}
          style={[styles.listRow, { borderColor: pal.border }]}>
          <Text style={{ color: pal.text }}>{name}</Text>
          <Text style={{ color: pal.primary, fontWeight: '700' }}>Escolher</Text>
        </Pressable>
      ))}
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
        Estados e cidades: IBGE. Previsão: Open-Meteo, gratuita e sem chave, próximos 16 dias.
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
}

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
      <PulledBanner greeting={theme.greeting} attraction={theme.attraction} pal={pal} />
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
  bannerWrap: { height: 46, justifyContent: 'center', overflow: 'hidden', marginVertical: 4 },
  bannerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  attraction: { fontSize: 26 },
  bannerFabric: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 10, paddingHorizontal: 16, paddingVertical: 6 },
  bannerText: { fontSize: 18, fontWeight: '800' },
  circlesRow: { flexDirection: 'row', gap: 8, marginVertical: 10 },
  circle: {
    flex: 1, aspectRatio: 0.92, borderRadius: 999, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2,
  },
  panel: { borderWidth: 1, borderRadius: 18, padding: 16, marginBottom: 12 },
  panelTitle: { fontSize: 18, fontWeight: '800', marginBottom: 12 },
  label: { fontSize: 13, fontWeight: '700', marginBottom: 6 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, fontSize: 16 },
  btn: { borderRadius: 14, paddingVertical: 13, paddingHorizontal: 16 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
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
    width: '14.2857%', aspectRatio: 0.82, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center', marginBottom: 4,
    borderWidth: 2, borderColor: 'transparent',
  },
  halo: {
    position: 'absolute', width: '92%', height: '92%', borderRadius: 14,
    borderWidth: 4, borderColor: '#f2b705',
  },
  selRing: {
    position: 'absolute', width: '100%', height: '100%', borderRadius: 12,
    borderWidth: 2.5, borderColor: '#f2b705',
  },
  extraBadge: { backgroundColor: 'rgba(0,0,0,0.35)', borderRadius: 4, paddingHorizontal: 3 },
  extraBadgeText: { color: '#fff', fontSize: 7, fontWeight: '800' },
  menuItem: {
    flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1,
    borderRadius: 16, padding: 16, marginBottom: 10,
  },
  avatar: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center' },
});
