// Minha Escala — biblioteca base: tipos, temas, feriados, escalas, clima.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import citiesData from './cities.json';

export type ThemeId = 'padrao' | 'natal' | 'ano-novo' | 'carnaval' | 'pascoa' | 'festa-junina' | 'halloween' | 'praia' | 'floresta' | 'espaco' | 'retro' | 'pastel' | 'neon';
export type ThemeChoice = 'auto' | ThemeId;

export interface City { name: string; state: string; country: string; lat: number; lon: number }
export interface UserData {
  themeChoice: ThemeChoice;
  dark: boolean | null;
  scaleId: string;
  scaleStart: string; // ISO yyyy-mm-dd
  extras: string[]; // ISO dates
  hours: { start: string; end: string; pauseType: string; pauseMin: number };
  city: City | null;
  openMonth: string; // yyyy-mm
  notif: { enabled: boolean; time: string };
  background: { mode: 'theme' | 'photo'; photoUri: string | null; veil: number; themeAnimOnPhoto?: boolean; calendarOpacity?: number; glass?: boolean; frame?: 'none' | 'gold' | 'festive' | 'simple' };
  notes?: Record<string, string>; // anotações por dia ISO
  customColors?: { work?: string; off?: string; holiday?: string; extra?: string } | null;
  backupAuto?: boolean;
}
export interface Account {
  id: string; name: string; email: string; salt: string; passHash: string;
  createdAt: string; data: UserData; savedAt?: string;
  photoURL?: string | null; provider?: string; // 'google.com' | 'password' (conta na nuvem)
}

export const defaultData = (): UserData => ({
  themeChoice: 'auto',
  dark: null,
  scaleId: '6x3',
  scaleStart: '2027-01-04',
  extras: [],
  hours: { start: '07:00', end: '19:00', pauseType: 'almoço', pauseMin: 60 },
  city: null,
  openMonth: '2027-01',
  notif: { enabled: false, time: '20:00' },
  background: { mode: 'theme', photoUri: null, veil: 0.55, themeAnimOnPhoto: true, calendarOpacity: 1, glass: false, frame: 'none' },
  notes: {}, customColors: null, backupAuto: true,
});

// ---------- datas ----------
export const pad = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseISO = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const diffDays = (a: Date, b: Date) =>
  Math.round((new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime() -
    new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime()) / 86400000);
export const MONTHS = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
export const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const fmtDateLong = (d: Date) =>
  `${['domingo','segunda-feira','terça-feira','quarta-feira','quinta-feira','sexta-feira','sábado'][d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()]} de ${d.getFullYear()}`;
export const fmtBR = (s: string) => { const d = parseISO(s); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; };

// ---------- escalas ----------
export interface Scale { id: string; label: string; work: number; off: number; desc: string }
export const SCALES: Scale[] = [
  { id: '5x2', label: '5×2', work: 5, off: 2, desc: '5 dias de trabalho, 2 de folga' },
  { id: '6x1', label: '6×1', work: 6, off: 1, desc: '6 dias de trabalho, 1 de folga' },
  { id: '6x2', label: '6×2', work: 6, off: 2, desc: '6 dias de trabalho, 2 de folga' },
  { id: '6x3', label: '6×3', work: 6, off: 3, desc: '6 dias de trabalho, 3 de folga' },
  { id: '4x2', label: '4×2', work: 4, off: 2, desc: '4 dias de trabalho, 2 de folga' },
  { id: '2x2', label: '2×2', work: 2, off: 2, desc: '2 dias de trabalho, 2 de folga' },
  { id: '12x36', label: '12×36', work: 1, off: 1, desc: '12h de trabalho, 36h de descanso (dias alternados)' },
];
export const scaleById = (id: string) => SCALES.find(s => s.id === id) ?? SCALES[3];

/** 'work' | 'off' | 'before' (antes do início da escala) */
export function dayKind(date: Date, data: UserData): 'work' | 'off' | 'before' {
  const start = parseISO(data.scaleStart);
  const diff = diffDays(date, start);
  if (diff < 0) return 'before';
  const sc = scaleById(data.scaleId);
  const pos = diff % (sc.work + sc.off);
  return pos < sc.work ? 'work' : 'off';
}

// ---------- feriados nacionais ----------
export function easter(year: number): Date {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}
const holidayCache = new Map<number, Map<string, string>>();
export function holidaysOfYear(year: number): Map<string, string> {
  const hit = holidayCache.get(year);
  if (hit) return hit;
  const map = new Map<string, string>();
  const fixed: [string, string][] = [
    ['01-01', 'Confraternização Universal'], ['04-21', 'Tiradentes'],
    ['05-01', 'Dia do Trabalho'], ['09-07', 'Independência do Brasil'],
    ['10-12', 'Nossa Senhora Aparecida'], ['11-02', 'Finados'],
    ['11-15', 'Proclamação da República'], ['11-20', 'Consciência Negra'],
    ['12-25', 'Natal'],
  ];
  for (const [md, name] of fixed) map.set(`${year}-${md}`, name);
  const e = easter(year);
  map.set(iso(addDays(e, -48)), 'Carnaval (segunda-feira)');
  map.set(iso(addDays(e, -47)), 'Carnaval (terça-feira)');
  map.set(iso(addDays(e, -2)), 'Sexta-feira Santa');
  map.set(iso(e), 'Páscoa');
  map.set(iso(addDays(e, 60)), 'Corpus Christi');
  holidayCache.set(year, map);
  return map;
}
export const holidayName = (date: Date, uf?: string) => holidayInfo(date, uf)?.name ?? null;

// ---------- feriados estaduais (pela cidade/estado do clima) ----------
export const STATE_HOLIDAYS: Record<string, [string, string][]> = {
  AC: [['01-23','Dia do Evangélico'],['06-15','Aniversário do Acre'],['09-05','Dia da Amazônia'],['11-17','Assinatura do Tratado de Petrópolis']],
  AL: [['06-24','São João'],['06-29','São Pedro'],['09-16','Emancipação Política de Alagoas']],
  AP: [['03-19','São José'],['05-15','Cabralzinho'],['09-13','Criação do Território Federal do Amapá']],
  AM: [['09-05','Elevação do Amazonas à categoria de província'],['12-08','Nossa Senhora da Conceição']],
  BA: [['07-02','Independência da Bahia']],
  CE: [['03-19','São José'],['03-25','Data Magna do Ceará'],['08-15','Nossa Senhora da Assunção']],
  DF: [['11-30','Dia do Evangélico']],
  ES: [['05-23','Colonização do Solo Espírito-Santense']],
  GO: [['07-26','Fundação da Cidade de Goiás']],
  MA: [['07-28','Adesão do Maranhão à Independência'],['12-08','Nossa Senhora da Conceição']],
  MT: [['11-20','Consciência Negra']],
  MS: [['10-11','Criação de Mato Grosso do Sul']],
  MG: [],
  PA: [['08-15','Adesão do Grão-Pará à Independência']],
  PB: [['08-05','Fundação da Paraíba']],
  PR: [['12-19','Emancipação Política do Paraná']],
  PE: [['03-06','Data Magna de Pernambuco'],['06-24','São João']],
  PI: [['10-19','Dia do Piauí']],
  RJ: [['04-23','São Jorge']],
  RN: [['10-03','Mártires de Cunhaú e Uruaçu']],
  RS: [['09-20','Revolução Farroupilha']],
  RO: [['01-04','Criação de Rondônia'],['06-18','Dia do Evangélico']],
  RR: [['10-05','Criação de Roraima']],
  SC: [['08-11','Data Magna de Santa Catarina'],['11-25','Dia de Santa Catarina']],
  SP: [['07-09','Revolução Constitucionalista']],
  SE: [['07-08','Emancipação Política de Sergipe']],
  TO: [['09-08','Nossa Senhora da Natividade'],['10-05','Criação do Tocantins']],
};
export function holidayInfo(date: Date, uf?: string): { name: string; scope: 'nacional' | 'estadual' } | null {
  const nat = holidaysOfYear(date.getFullYear()).get(iso(date));
  if (nat) return { name: nat, scope: 'nacional' };
  if (uf) {
    const md = iso(date).slice(5);
    const hit = (STATE_HOLIDAYS[uf.toUpperCase()] ?? []).find(([d]) => d === md);
    if (hit) return { name: hit[1], scope: 'estadual' };
    // Festa da Penha (ES): segunda-feira depois da oitava da Páscoa.
    if (uf.toUpperCase() === 'ES' && iso(date) === iso(addDays(easter(date.getFullYear()), 8)))
      return { name: 'Nossa Senhora da Penha', scope: 'estadual' };
  }
  return null;
}
/** UF a partir da cidade do clima (nome completo ou sigla). */
export const ufFromCity = (city: City | null | undefined): string => {
  if (!city?.state) return '';
  const st = city.state.trim();
  if (/^[A-Za-z]{2}$/.test(st)) return st.toUpperCase();
  const norm = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return STATES.find(([, name]) => norm(name) === norm(st))?.[0] ?? '';
};

// ---------- temas ----------
export interface Palette {
  bg: string; surface: string; surfaceAlt: string; text: string; muted: string;
  primary: string; onPrimary: string; work: string; workText: string;
  off: string; offText: string; holidayWork: string; holidayOffBg: string; holiday: string;
  extra: string; extraText: string; before: string; beforeText: string; accent: string; border: string; banner: string; bannerText: string;
}
export interface ThemeDef { id: ThemeId; label: string; greeting: string; attraction: string; light: Palette; dark: Palette }

const base = (p: Partial<Palette>): Palette => ({
  bg: '#f4f7f4', surface: '#ffffff', surfaceAlt: '#eef3ee', text: '#16211a', muted: '#5c6b60',
  primary: '#1e7d46', onPrimary: '#ffffff', work: '#2e9e57', workText: '#ffffff',
  off: '#bfe6c8', offText: '#14532d', holidayWork: '#c62828', holidayOffBg: '#fbe3e3',
  holiday: '#c62828', extra: '#1565c0', extraText: '#ffffff', before: '#e3ded2', beforeText: '#6d6455', accent: '#f2b705',
  border: '#d7e2d8', banner: '#fff8e1', bannerText: '#4e342e', ...p,
});
const darkBase = (p: Partial<Palette>): Palette => base({
  bg: '#0e1511', surface: '#18211b', surfaceAlt: '#1f2b22', text: '#e8f2ea', muted: '#9db3a4',
  off: '#245c36', offText: '#c9f2d4', holidayOffBg: '#3d1d1d', before: '#2b2b2e', beforeText: '#a8a29a', border: '#2a3a2f',
  banner: '#2b2413', bannerText: '#ffe9b0', ...p,
});

export const THEMES: ThemeDef[] = [
  { id: 'padrao', label: 'Padrão', greeting: '', attraction: '',
    light: base({}), dark: darkBase({}) },
  { id: 'natal', label: 'Natal', greeting: 'Feliz Natal!', attraction: '🎅🛷',
    light: base({ bg: '#fdf3f0', primary: '#b71c1c', work: '#2e7d32', off: '#b9e2c0', extra: '#c49002', accent: '#c49002', banner: '#fff3d6', bannerText: '#8e1414', border: '#ecd9d2' }),
    dark: darkBase({ bg: '#0d1f16', surface: '#17301f', surfaceAlt: '#1e3d28', primary: '#e05252', work: '#2e9e57', off: '#256b3c', offText: '#b9e4c6', extra: '#e0aa00', accent: '#e0aa00', border: '#2c4a34', banner: '#fff3d6', bannerText: '#8e1414' }) },
  { id: 'ano-novo', label: 'Ano Novo', greeting: 'Feliz Ano Novo!', attraction: '🚀',
    light: base({ bg: '#f2f3fb', primary: '#283593', work: '#3949ab', off: '#bcc6f2', offText: '#1a237e', extra: '#c49002', accent: '#f2b705', border: '#d5d9ef' }),
    dark: darkBase({ bg: '#0b0e22', surface: '#151a38', primary: '#7986cb', work: '#3949ab', off: '#2e3a85', offText: '#c5cae9', extra: '#e0aa00' }) },
  { id: 'carnaval', label: 'Carnaval', greeting: 'Bom Carnaval!', attraction: '☂️',
    light: base({ bg: '#fdf2f8', primary: '#ad1457', work: '#7b1fa2', off: '#e9bdf2', offText: '#4a148c', extra: '#00838f', accent: '#fb8c00', border: '#f2d5e4' }),
    dark: darkBase({ bg: '#1c0f1e', surface: '#2a1730', primary: '#ec407a', work: '#8e24aa', off: '#55246e', offText: '#e1bee7', extra: '#26c6da' }) },
  { id: 'pascoa', label: 'Páscoa', greeting: 'Feliz Páscoa!', attraction: '🐰',
    light: base({ bg: '#fdf6ec', primary: '#8e6cc8', work: '#66bb8a', off: '#c2e8b4', extra: '#d81b60', accent: '#ffb74d', border: '#ecdfc9' }),
    dark: darkBase({ bg: '#17131f', surface: '#221c31', primary: '#b39ddb', work: '#43a047', extra: '#f06292' }) },
  { id: 'festa-junina', label: 'Festa Junina', greeting: 'Boa Festa Junina!', attraction: '🪗',
    light: base({ bg: '#fdf3e3', primary: '#d84315', work: '#558b2f', off: '#dcea9e', offText: '#33691e', extra: '#1565c0', accent: '#f9a825', border: '#efdcbb' }),
    dark: darkBase({ bg: '#1a1208', surface: '#2a1d0e', primary: '#ff7043', work: '#689f38', off: '#4a5c22', offText: '#dcedc8' }) },
  { id: 'halloween', label: 'Halloween', greeting: 'Feliz Halloween!', attraction: '🧹🐈‍⬛',
    light: base({ bg: '#f6f0fa', primary: '#6a1b9a', work: '#ef6c00', off: '#f2cf9e', offText: '#4e2600', extra: '#00838f', accent: '#fb8c00', border: '#e2d5ef' }),
    dark: darkBase({ bg: '#120a1c', surface: '#1e1230', primary: '#ba68c8', work: '#ef6c00', off: '#6b3d14', offText: '#ffccbc', extra: '#26c6da' }) },
  { id: 'praia', label: 'Praia', greeting: 'Bom dia de praia!', attraction: '🏖️',
    light: base({ bg: '#e8f7f7', primary: '#00838f', work: '#00acc1', off: '#ffe0a3', offText: '#6d4c00', extra: '#ef6c00', accent: '#ffb300', border: '#c4e6e6' }),
    dark: darkBase({ bg: '#06222b', surface: '#0b323d', primary: '#26c6da', work: '#0097a7', off: '#6b5518', offText: '#ffe9b0', extra: '#ff9800' }) },
  { id: 'floresta', label: 'Floresta', greeting: 'Respira fundo 🌿', attraction: '🌲',
    light: base({ bg: '#edf5e9', primary: '#33691e', work: '#558b2f', off: '#c5e1a5', offText: '#33691e', extra: '#6d4c41', accent: '#9ccc65', border: '#d3e4c4' }),
    dark: darkBase({ bg: '#0a1a0e', surface: '#122a17', primary: '#7cb342', work: '#558b2f', off: '#2e4a22', offText: '#c5e1a5', extra: '#a1887f' }) },
  { id: 'espaco', label: 'Espaço', greeting: 'Boa viagem 🚀', attraction: '🪐',
    light: base({ bg: '#eef0fa', primary: '#4527a0', work: '#5e35b1', off: '#b39ddb', offText: '#311b92', extra: '#00838f', accent: '#ffd54f', border: '#d5d8f0' }),
    dark: darkBase({ bg: '#05060f', surface: '#10122b', primary: '#9575cd', work: '#5e35b1', off: '#2c2358', offText: '#d1c4e9', extra: '#26c6da' }) },
  { id: 'retro', label: 'Retrô', greeting: 'Bons tempos 📻', attraction: '📼',
    light: base({ bg: '#fbf0dd', primary: '#bf360c', work: '#e65100', off: '#ffcc80', offText: '#5d2c00', extra: '#00695c', accent: '#f9a825', border: '#efdcbb' }),
    dark: darkBase({ bg: '#1d1108', surface: '#2e1c0e', primary: '#ff8a65', work: '#e65100', off: '#6b3d14', offText: '#ffccbc', extra: '#26a69a' }) },
  { id: 'pastel', label: 'Pastel', greeting: 'Dia leve 🌸', attraction: '🧁',
    light: base({ bg: '#fdf4f7', primary: '#c2185b', work: '#7cb8a4', off: '#f8c8dc', offText: '#7a1f45', extra: '#7e9cc4', accent: '#f2b705', border: '#f2dce6' }),
    dark: darkBase({ bg: '#1e1420', surface: '#2c1e30', primary: '#f48fb1', work: '#4f8a76', off: '#5c2e44', offText: '#f8c8dc', extra: '#90caf9' }) },
  { id: 'neon', label: 'Neon', greeting: 'Brilha ✨', attraction: '💜',
    light: base({ bg: '#f2f2fb', primary: '#6200ea', work: '#00bfa5', off: '#b9f6ca', offText: '#004d40', extra: '#ff4081', accent: '#00e5ff', border: '#d8d8f2' }),
    dark: darkBase({ bg: '#070714', surface: '#11112b', primary: '#b388ff', work: '#00bfa5', off: '#123a33', offText: '#a7ffeb', extra: '#ff4081', accent: '#00e5ff' }) },
];
export const themeById = (id: ThemeId) => THEMES.find(t => t.id === id) ?? THEMES[0];

export function autoTheme(today = new Date()): ThemeId {
  const y = today.getFullYear(), m = today.getMonth() + 1, d = today.getDate();
  const e = easter(y);
  const carnaval = addDays(e, -47), pascoa = e;
  const inRange = (a: Date, b: Date) => today >= a && today <= addDays(b, 1);
  if (m === 12 && d <= 25) return 'natal';
  if ((m === 12 && d >= 26) || (m === 1 && d <= 6)) return 'ano-novo';
  if (inRange(addDays(carnaval, -7), addDays(carnaval, 1))) return 'carnaval';
  if (inRange(addDays(pascoa, -7), pascoa)) return 'pascoa';
  if (m === 6 || (m === 7 && d <= 15)) return 'festa-junina';
  if (m === 10 && d >= 24) return 'halloween';
  return 'padrao';
}
export const resolveTheme = (choice: ThemeChoice): ThemeDef =>
  themeById(choice === 'auto' ? autoTheme() : choice);

// ---------- horas ----------
export const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return (h || 0) * 60 + (m || 0); };
export function shiftMinutes(start: string, end: string) {
  let diff = toMin(end) - toMin(start);
  if (diff <= 0) diff += 24 * 60; // turno que vira a noite
  return diff;
}
export const fmtHours = (min: number) => {
  const r = Math.round(min), h = Math.floor(r / 60), m = r % 60;
  if (m === 0) return `${h}h`;
  if (h === 0) return `${m}min`;
  return `${h}h${pad(m)}`;
};

// ---------- contas / armazenamento ----------
const K_ACCOUNTS = 'minha-escala:accounts';
const K_SESSION = 'minha-escala:session';
const K_DARK = 'minha-escala:last-dark';
// Tutorial guiado: o "já visto" mora SÓ neste aparelho/instalação.
// Atualizar o app preserva o AsyncStorage (não reexibe); apagar e
// instalar de novo apaga o armazenamento (mostra de novo, com Pular).
// Nunca vai para a conta/nuvem, para a nuvem não suprimir a reinstalação.
const K_TUTORIAL_SEEN_INSTALL = 'minha-escala:tutorial-seen-this-install';
export const saveTutorialSeenThisInstall = () =>
  AsyncStorage.setItem(K_TUTORIAL_SEEN_INSTALL, '1').catch(() => {});
/** Remove o campo antigo tutorialSeen (regra anterior, por conta) de
 *  dados vindos da nuvem/backup/cache, para ele nunca suprimir o tutorial. */
export function stripLegacyTutorialSeen<T extends object>(data: T): T {
  if (!data || !('tutorialSeen' in data)) return data;
  const { tutorialSeen: _legacy, ...rest } = data as T & { tutorialSeen?: unknown };
  return rest as T;
}

export async function loadAccounts(): Promise<Account[]> {
  try { const raw = await AsyncStorage.getItem(K_ACCOUNTS); return raw ? JSON.parse(raw) : []; }
  catch { return []; }
}
export async function saveAccounts(list: Account[]) {
  await AsyncStorage.setItem(K_ACCOUNTS, JSON.stringify(list));
}
export const loadSession = () => AsyncStorage.getItem(K_SESSION);
export const saveSession = (id: string | null) =>
  id ? AsyncStorage.setItem(K_SESSION, id) : AsyncStorage.removeItem(K_SESSION);
export const loadLastDark = async () => (await AsyncStorage.getItem(K_DARK)) === '1';
export const saveLastDark = (v: boolean) => AsyncStorage.setItem(K_DARK, v ? '1' : '0');

/** Abertura rápida: contas, sessão lembrada e modo escuro numa leitura só. */
export async function loadStartup(): Promise<{
  accounts: Account[]; sessionId: string | null; lastDark: boolean;
  tutorialSeenThisInstall: boolean; hadExistingInstall: boolean;
}> {
  try {
    const pairs = await AsyncStorage.multiGet([K_ACCOUNTS, K_SESSION, K_DARK, K_TUTORIAL_SEEN_INSTALL]);
    const map = new Map(pairs);
    const raw = map.get(K_ACCOUNTS);
    const accounts: Account[] = raw ? JSON.parse(raw) : [];
    const sessionId = map.get(K_SESSION) ?? null;
    return {
      accounts: accounts.map(a => ({ ...a, data: stripLegacyTutorialSeen(a.data ?? {}) as UserData })),
      sessionId,
      lastDark: map.get(K_DARK) === '1',
      tutorialSeenThisInstall: map.get(K_TUTORIAL_SEEN_INSTALL) === '1',
      // Já havia conta/sessão guardada neste aparelho = instalação que já
      // existia (ex.: atualização para a versão com tutorial): não mostrar.
      // Sem nada guardado = primeira instalação ou reinstalação: mostrar.
      hadExistingInstall: accounts.length > 0 || !!sessionId,
    };
  } catch {
    return { accounts: [], sessionId: null, lastDark: false, tutorialSeenThisInstall: false, hadExistingInstall: false };
  }
}

export async function hashPassword(password: string, salt: string) {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${password}`);
}
export const newSalt = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

// ---------- clima (Open-Meteo + cidades IBGE locais) ----------
export interface DayWeather { date: string; code: number; tmax: number; tmin: number; rain: number }
export const weatherLabel = (code: number): [string, string] => {
  if (code === 0) return ['☀️', 'céu limpo'];
  if (code <= 2) return ['🌤️', 'parcialmente nublado'];
  if (code === 3) return ['☁️', 'nublado'];
  if (code === 45 || code === 48) return ['🌫️', 'neblina'];
  if (code >= 51 && code <= 57) return ['🌦️', 'garoa'];
  if (code >= 61 && code <= 67) return ['🌧️', 'chuva'];
  if (code >= 71 && code <= 77) return ['❄️', 'neve'];
  if (code >= 80 && code <= 82) return ['🌦️', 'pancadas de chuva'];
  if (code >= 95) return ['⛈️', 'tempestade'];
  return ['🌡️', 'tempo variável'];
};
export async function fetchForecast(city: City): Promise<DayWeather[]> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
    `&forecast_days=16&timezone=auto`;
  const r = await fetch(url);
  if (!r.ok) throw new Error('forecast');
  const j = await r.json();
  return j.daily.time.map((date: string, i: number) => ({
    date, code: j.daily.weather_code[i],
    tmax: Math.round(j.daily.temperature_2m_max[i]),
    tmin: Math.round(j.daily.temperature_2m_min[i]),
    rain: j.daily.precipitation_probability_max?.[i] ?? 0,
  }));
}
// Previsão em cache: na abertura o calendário já mostra o clima da última
// busca enquanto a previsão nova chega em segundo plano.
const K_FORECAST = 'minha-escala:forecast';
const forecastKey = (city: City) => `${city.lat.toFixed(3)},${city.lon.toFixed(3)}`;
export async function loadCachedForecast(city: City): Promise<DayWeather[]> {
  try {
    const raw = await AsyncStorage.getItem(K_FORECAST);
    if (!raw) return [];
    const v = JSON.parse(raw);
    if (v.key !== forecastKey(city) || !Array.isArray(v.days)) return [];
    return v.days;
  } catch { return []; }
}
export async function saveCachedForecast(city: City, days: DayWeather[]) {
  try {
    await AsyncStorage.setItem(K_FORECAST, JSON.stringify({ key: forecastKey(city), days, at: Date.now() }));
  } catch {}
}

export const STATES: [string, string][] = [
  ['AC','Acre'],['AL','Alagoas'],['AP','Amapá'],['AM','Amazonas'],['BA','Bahia'],
  ['CE','Ceará'],['DF','Distrito Federal'],['ES','Espírito Santo'],['GO','Goiás'],
  ['MA','Maranhão'],['MT','Mato Grosso'],['MS','Mato Grosso do Sul'],['MG','Minas Gerais'],
  ['PA','Pará'],['PB','Paraíba'],['PR','Paraná'],['PE','Pernambuco'],['PI','Piauí'],
  ['RJ','Rio de Janeiro'],['RN','Rio Grande do Norte'],['RS','Rio Grande do Sul'],
  ['RO','Rondônia'],['RR','Roraima'],['SC','Santa Catarina'],['SP','São Paulo'],
  ['SE','Sergipe'],['TO','Tocantins'],
];
// Municípios do IBGE embutidos no aplicativo (src/cities.json, gerado da API
// oficial do IBGE): trocar de estado mostra as cidades na hora, sem rede,
// sem espera e funcionando offline. Só a previsão usa internet.
export const CITIES_BY_UF = citiesData as Record<string, string[]>;
export const citiesOfUf = (uf: string): string[] => CITIES_BY_UF[uf] ?? [];
export async function geocodeCity(name: string, stateName: string): Promise<City | null> {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=10&language=pt&format=json`;
  const r = await fetch(url);
  if (!r.ok) return null;
  const j = await r.json();
  const results: any[] = j.results ?? [];
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const hit = results.find(x => norm(x.admin1 ?? '') === norm(stateName)) ?? results[0];
  if (!hit) return null;
  return { name: hit.name, state: hit.admin1 ?? stateName, country: hit.country ?? 'Brasil', lat: hit.latitude, lon: hit.longitude };
}
export async function reverseCity(lat: number, lon: number): Promise<City> {
  try {
    const r = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=pt`);
    const j = await r.json();
    return { name: j.city || j.locality || 'Minha localização', state: j.principalSubdivision || '', country: j.countryName || 'Brasil', lat, lon };
  } catch {
    return { name: 'Minha localização', state: '', country: 'Brasil', lat, lon };
  }
}
