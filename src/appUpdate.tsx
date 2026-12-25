// Atualização dentro do aplicativo: o app consulta a release mais
// recente do GitHub (i3ieel/minha-escala) ao abrir e em segundo plano
// a cada 15 minutos (reserva). Além disso, registra o aparelho no
// servidorzinho de avisos (Cloudflare) para receber notificação
// instantânea via Firebase (FCM) quando uma versão nova é publicada.
// Ao abrir, aparece DIRETO o card da nova versão; Atualizar baixa o
// APK dentro do app com progresso real; Instalar abre o instalador do
// Android e, ao voltar, o app reinicia já atualizado. Só os botões
// dos cards respondem; tocar fora não faz nada.
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated, AppState, BackHandler, Easing, Image, Modal, Platform, Pressable, ScrollView, Text, View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Notifications from 'expo-notifications';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import type { Palette } from './lib';
import appConfig from '../app.json';

const GOLD = '#f2b705';
const GREEN = '#1e7d46';
const DIM = 'rgba(3, 18, 12, 0.55)';
const GITHUB_LATEST_RELEASE_URL =
  'https://api.github.com/repos/i3ieel/minha-escala/releases/latest';
const NOTIFIED_KEY = 'minha-escala:update-notified-version';
const PERMISSION_ASKED_KEY = 'minha-escala:update-notification-permission-asked';
const BACKGROUND_INTERVAL_KEY = 'minha-escala:update-background-interval-minutes';
const BACKGROUND_INTERVAL_MINUTES = 15;
const UPDATE_TASK = 'minha-escala-verificar-atualizacao';
const DISMISSED_KEY = 'minha-escala:update-dismissed-version';
const PUSH_REGISTERED_KEY = 'minha-escala:push-registered';
const PUSH_SERVER_URL = 'https://minha-escala-push.bieelsilva2020.workers.dev';
const CURRENT_VERSION: string = appConfig.expo.version;
const PACKAGE_NAME: string = appConfig.expo.android.package;
// O APK só pode vir dos endereços oficiais do projeto.
const ALLOWED_APK_HOSTS = new Set([
  'github.com',
  
]);

export interface AppUpdateInfo {
  version: string;
  versionCode: number | null;
  releasedAt: string | null; // ISO yyyy-mm-dd, data da release no GitHub
  sizeBytes: number | null; // tamanho real do APK na release
  changes: string[]; // novidades do texto da release
  apkUrl: string;
}

type Stage = 'hidden' | 'notice' | 'info' | 'downloading' | 'install' | 'restarting' | 'error';

const parseVersion = (v: string): number[] | null => {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v.trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
};
const isNewerVersion = (candidate: string, current: string): boolean => {
  const a = parseVersion(candidate);
  const b = parseVersion(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return false;
};

/** Só aceita release oficial completa do GitHub; o resto é ignorado. */
function validateGithubRelease(raw: any): AppUpdateInfo | null {
  if (!raw || raw.draft || raw.prerelease) return null;
  const tag = typeof raw.tag_name === 'string' ? raw.tag_name.trim() : '';
  const version = tag.replace(/^v/i, '');
  if (!parseVersion(version) || !isNewerVersion(version, CURRENT_VERSION)) return null;
  const assets = Array.isArray(raw.assets) ? raw.assets : [];
  const apk = assets.find((a: any) => a?.name === 'Minha-Escala.apk')
    ?? assets.find((a: any) => typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.apk'));
  const apkUrl = typeof apk?.browser_download_url === 'string' ? apk.browser_download_url : '';
  let parsed: URL;
  try { parsed = new URL(apkUrl); } catch { return null; }
  if (parsed.protocol !== 'https:' || !ALLOWED_APK_HOSTS.has(parsed.hostname)) return null;
  if (!parsed.pathname.toLowerCase().endsWith('.apk')) return null;
  const sizeBytes = Number.isInteger(apk?.size) && apk.size > 0 ? apk.size : null;
  const releasedAt = typeof raw.published_at === 'string' ? raw.published_at.slice(0, 10) : null;
  const changes = typeof raw.body === 'string'
    ? raw.body.split(/\r?\n/).filter((l: string) => /^\s*[-*•]/.test(l))
        .map((l: string) => l.replace(/^\s*[-*•]\s*/, '').trim())
        .filter((l: string) => l.length > 2 && !/^[a-z0-9-]+\s*:/i.test(l))
        .slice(0, 12).map((l: string) => l.slice(0, 220))
    : [];
  return { version, versionCode: null, releasedAt, sizeBytes, changes, apkUrl };
}

const fmtMB = (bytes: number): string => {
  const mb = bytes / (1024 * 1024);
  return (mb >= 100 ? mb.toFixed(0) : mb.toFixed(1)).replace('.', ',');
};
const fmtDate = (isoDate: string): string => {
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
};

// Consulta reaproveitada por 30 min (verificação manual força nova).
let cachedCheck: { at: number; update: AppUpdateInfo | null } | null = null;

export async function checkGithubForUpdate(force = false): Promise<AppUpdateInfo | null> {
  if (!force && cachedCheck && Date.now() - cachedCheck.at < 30 * 60 * 1000) {
    return cachedCheck.update;
  }
  let update: AppUpdateInfo | null = null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(GITHUB_LATEST_RELEASE_URL, {
        headers: { accept: 'application/vnd.github+json', 'user-agent': 'Minha-Escala-App' },
        signal: controller.signal,
      });
      if (res.ok) update = validateGithubRelease(await res.json().catch(() => null));
    } finally { clearTimeout(timer); }
  } catch { update = null; }
  cachedCheck = { at: Date.now(), update };
  return update;
}

export const CURRENT_APP_VERSION = CURRENT_VERSION;

// Notificação aparece também com o app aberto (banner + barra do Android).
try {
  Notifications.addNotificationReceivedListener(n => {
    const d = n.request.content.data;
    if (d?.type === 'app-update' && typeof d?.version === 'string') {
      AsyncStorage.setItem(NOTIFIED_KEY, d.version).catch(() => {});
    }
  });
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: false,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
} catch {}

/** Registra o aparelho no servidor de avisos instantâneos (Cloudflare),
 *  para a notificação de nova versão chegar via Firebase (FCM) na hora
 *  da publicação, mesmo com o app fechado há dias. Silencioso se falhar:
 *  a verificação de 15 minutos continua como reserva. */
export async function registerForInstantUpdatePush() {
  try {
    if (Platform.OS !== 'android') return;
    const perm = await Notifications.getPermissionsAsync();
    if (perm.status !== 'granted') return;
    const projectId = (appConfig.expo as any)?.extra?.eas?.projectId;
    if (!projectId) return;
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    if (!token) return;
    const saved = await AsyncStorage.getItem(PUSH_REGISTERED_KEY).catch(() => null);
    const [savedToken, savedAt] = (saved ?? '').split('|');
    if (savedToken === token && Date.now() - Number(savedAt || 0) < 7 * 24 * 3600 * 1000) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(`${PUSH_SERVER_URL}/register`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, version: CURRENT_VERSION, platform: 'android' }),
        signal: controller.signal,
      });
      if (res.ok) {
        await AsyncStorage.setItem(PUSH_REGISTERED_KEY, `${token}|${Date.now()}`).catch(() => {});
      }
    } finally { clearTimeout(timer); }
  } catch {}
}

/** Prepara canal + permissão UMA vez, já na abertura, para a notificação
 *  de nova versão poder aparecer mesmo com o app fechado/em segundo plano. */
export async function prepareUpdateNotifications() {
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('atualizacoes', {
        name: 'Atualizações do aplicativo',
        importance: Notifications.AndroidImportance.MAX,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
        vibrationPattern: [0, 250],
      });
    }
    const perm = await Notifications.getPermissionsAsync();
    if (perm.status !== 'granted' && perm.canAskAgain !== false) {
      await AsyncStorage.setItem(PERMISSION_ASKED_KEY, '1').catch(() => {});
      await Notifications.requestPermissionsAsync();
    }
    registerForInstantUpdatePush();
  } catch {}
}

// Aviso na barra de notificações, uma vez por versão.
export async function notifyUpdateAvailable(update: AppUpdateInfo, askPermission: boolean) {
  try {
    const notified = await AsyncStorage.getItem(NOTIFIED_KEY).catch(() => null);
    if (notified === update.version) return;
    // O aviso instantâneo (push) já pode estar na barra: não duplicar.
    try {
      const presented = await Notifications.getPresentedNotificationsAsync();
      if (presented.some(n => n.request.content.data?.type === 'app-update'
        && n.request.content.data?.version === update.version)) {
        await AsyncStorage.setItem(NOTIFIED_KEY, update.version).catch(() => {});
        return;
      }
    } catch {}
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('atualizacoes', {
        name: 'Atualizações do aplicativo',
        importance: Notifications.AndroidImportance.MAX,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
        vibrationPattern: [0, 250],
      });
    }
    let status = (await Notifications.getPermissionsAsync()).status;
    if (status !== 'granted' && askPermission) {
      status = (await Notifications.requestPermissionsAsync()).status;
    }
    if (status !== 'granted') return;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Nova versão do Minha Escala disponível',
        body: `Versão ${update.version} — toque para ver e atualizar dentro do aplicativo.`,
        data: { type: 'app-update', version: update.version },
        priority: Notifications.AndroidNotificationPriority.MAX,
        color: GREEN,
      },
      identifier: `minha-escala-update-${update.version}`,
      trigger: Platform.OS === 'android'
        ? ({ channelId: 'atualizacoes' } as any)
        : null,
    });
    await AsyncStorage.setItem(NOTIFIED_KEY, update.version).catch(() => {});
  } catch {}
}

// Verificação em segundo plano (o Android decide o momento exato).
try {
  TaskManager.defineTask(UPDATE_TASK, async () => {
    try {
      const found = await checkGithubForUpdate(true);
      if (found) await notifyUpdateAvailable(found, false);
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
} catch {}
export async function registerUpdateBackgroundCheck() {
  try {
    const status = await BackgroundTask.getStatusAsync();
    if (status !== BackgroundTask.BackgroundTaskStatus.Available) return;
    // 15 min é o menor intervalo periódico que o Android aceita. Se uma
    // versão antiga registrou 60 min, troca uma única vez (desregistrar a
    // cada abertura reiniciaria a contagem e atrasaria o aviso).
    const registered = await TaskManager.isTaskRegisteredAsync(UPDATE_TASK).catch(() => false);
    const savedInterval = await AsyncStorage.getItem(BACKGROUND_INTERVAL_KEY).catch(() => null);
    if (registered && savedInterval !== String(BACKGROUND_INTERVAL_MINUTES)) {
      await BackgroundTask.unregisterTaskAsync(UPDATE_TASK).catch(() => {});
    }
    if (!registered || savedInterval !== String(BACKGROUND_INTERVAL_MINUTES)) {
      await BackgroundTask.registerTaskAsync(UPDATE_TASK, {
        minimumInterval: BACKGROUND_INTERVAL_MINUTES,
      });
      await AsyncStorage.setItem(BACKGROUND_INTERVAL_KEY, String(BACKGROUND_INTERVAL_MINUTES)).catch(() => {});
    }
  } catch {}
}

/** Abre o ajuste certo para a pessoa liberar os avisos de atualização. */
export async function openUpdateNotificationSettings() {
  try {
    const perm = await Notifications.getPermissionsAsync();
    if (perm.status !== 'granted' && perm.canAskAgain !== false) {
      const asked = await Notifications.requestPermissionsAsync();
      if (asked.status === 'granted') return true;
    }
    if (Platform.OS === 'android') {
      await IntentLauncher.startActivityAsync('android.settings.APP_NOTIFICATION_SETTINGS', {
        extra: { 'android.provider.extra.APP_PACKAGE': PACKAGE_NAME },
      });
    }
  } catch {
    try {
      await IntentLauncher.startActivityAsync('android.settings.APPLICATION_DETAILS_SETTINGS', {
        data: `package:${PACKAGE_NAME}`,
      });
    } catch {}
  }
  return false;
}

/** Pede ao Android para não segurar o Minha Escala na economia de
 *  bateria — é isso que costuma atrasar/impedir o aviso em segundo
 *  plano. A confirmação é sempre da pessoa, na tela do Android. */
export async function requestBackgroundBatteryExemption() {
  try {
    await IntentLauncher.startActivityAsync(
      'android.settings.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
      { data: `package:${PACKAGE_NAME}` },
    );
  } catch {
    try {
      await IntentLauncher.startActivityAsync('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS');
    } catch {
      try {
        await IntentLauncher.startActivityAsync('android.settings.APPLICATION_DETAILS_SETTINGS', {
          data: `package:${PACKAGE_NAME}`,
        });
      } catch {}
    }
  }
}

// Ponte Configurações -> fluxo de cards (item visível da versão).
let openUpdateListener: (() => void) | null = null;
export function requestUpdateFlowOpen() { openUpdateListener?.(); }

export function UpdateSettingsItem({ pal, dark, compact = false }: { pal: Palette; dark: boolean; compact?: boolean }) {
  const [status, setStatus] = useState<'checking' | 'latest' | 'available' | 'offline'>('checking');
  const [found, setFound] = useState<AppUpdateInfo | null>(null);
  const [notificationsOn, setNotificationsOn] = useState<boolean | null>(null);
  const check = useCallback(async (force: boolean) => {
    setStatus('checking');
    const u = await checkGithubForUpdate(force);
    setFound(u);
    setStatus(u ? 'available' : 'latest');
    if (u) notifyUpdateAvailable(u, true);
  }, []);
  useEffect(() => { check(false); }, [check]);
  useEffect(() => {
    let alive = true;
    const refreshPermission = () => {
      Notifications.getPermissionsAsync()
        .then(p => { if (alive) setNotificationsOn(p.status === 'granted'); })
        .catch(() => {});
    };
    refreshPermission();
    const sub = AppState.addEventListener('change', st => {
      if (st === 'active') refreshPermission();
    });
    return () => { alive = false; sub.remove(); };
  }, []);
  const permissionWarning = notificationsOn === false ? (
    <View style={{ marginTop: 10, borderRadius: 12, padding: 10,
      backgroundColor: dark ? 'rgba(242,183,5,0.14)' : '#fff4cf',
      borderWidth: 1, borderColor: GOLD }}>
      <Text style={{ color: pal.text, fontWeight: '800', fontSize: 13 }}>
        ⚠️ Notificações desligadas
      </Text>
      <Text style={{ color: pal.muted, fontSize: 12.5, marginTop: 3 }}>
        Sem essa permissão, o aviso de nova versão não aparece na barra do celular.
      </Text>
      <View style={{ marginTop: 8 }}>
        <UpdateButton label="Ativar notificações" primary pal={pal} dark={dark}
          onPress={async () => {
            const granted = await openUpdateNotificationSettings();
            if (granted) setNotificationsOn(true);
          }} />
      </View>
    </View>
  ) : null;
  const batteryButton = (
    <View style={{ marginTop: 8 }}>
      <UpdateButton label="🔋 Permitir segundo plano" pal={pal} dark={dark}
        onPress={requestBackgroundBatteryExemption} />
      <Text style={{ color: pal.muted, fontSize: 11.5, marginTop: 5, textAlign: 'center' }}>
        Evita a economia de bateria segurar o aviso de atualização.
      </Text>
    </View>
  );
  if (compact) {
    return (
      <View style={{ flex: 1, backgroundColor: pal.surface, borderColor: pal.border, borderWidth: 1,
        borderRadius: 18, padding: 14 }}>
        <Text style={{ fontSize: 22 }}>⬆️</Text>
        <Text style={{ color: pal.text, fontWeight: '700', fontSize: 15, marginTop: 6 }}>Atualização</Text>
        <Text style={{ color: pal.muted, fontSize: 12.5, marginTop: 2 }}>
          {status === 'checking' ? `Versão ${CURRENT_VERSION} · verificando…`
            : status === 'available' && found ? `Nova versão ${found.version} disponível`
            : `Versão ${CURRENT_VERSION} · mais recente`}
        </Text>
        <View style={{ marginTop: 10 }}>
          {status === 'available'
            ? <UpdateButton label="Visualizar" primary pal={pal} dark={dark} onPress={requestUpdateFlowOpen} />
            : <UpdateButton label="Verificar" pal={pal} dark={dark} onPress={() => check(true)} />}
        </View>
        {permissionWarning}
        {batteryButton}
      </View>
    );
  }
  return (
    <View style={{ backgroundColor: pal.surface, borderColor: pal.border, borderWidth: 1,
      borderRadius: 18, padding: 16, marginBottom: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Text style={{ fontSize: 22 }}>⬆️</Text>
        <View style={{ flex: 1, flexShrink: 1 }}>
          <Text style={{ color: pal.text, fontWeight: '700', fontSize: 16 }}>Atualização do aplicativo</Text>
          <Text style={{ color: pal.muted, fontSize: 13, marginTop: 2 }}>
            {status === 'checking' ? `Versão ${CURRENT_VERSION} · verificando no GitHub…`
              : status === 'available' && found ? `Versão ${CURRENT_VERSION} · nova versão ${found.version} disponível`
              : `Versão ${CURRENT_VERSION} · você está na versão mais recente. Quando sair uma nova, o app avisa ao abrir e na barra de notificações.`}
          </Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
        <UpdateButton label="Verificar agora" pal={pal} dark={dark} onPress={() => check(true)} />
        {status === 'available' && (
          <UpdateButton label="Visualizar" primary pal={pal} dark={dark} onPress={requestUpdateFlowOpen} />
        )}
      </View>
      {permissionWarning}
      {batteryButton}
    </View>
  );
}

function UpdateButton({ label, onPress, primary, pal, dark, disabled }: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  pal: Palette;
  dark: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        flex: primary ? 1.35 : 1,
        minHeight: 52,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 14,
        paddingVertical: 12,
        backgroundColor: primary ? GREEN : (dark ? pal.surfaceAlt : '#e7f0e9'),
        opacity: disabled ? 0.55 : pressed ? 0.88 : 1,
        transform: [{ scale: pressed && !disabled ? 0.97 : 1 }],
      })}>
      <Text
        style={{
          color: primary ? '#ffffff' : (dark ? pal.text : '#0c2b20'),
          fontWeight: '800',
          fontSize: 16,
          textAlign: 'center',
          flexShrink: 1,
        }}>
        {label}
      </Text>
    </Pressable>
  );
}

export function AppUpdateFlow({ pal, dark, reducedMotion, enabled, onUpdateFound }: {
  pal: Palette;
  dark: boolean;
  reducedMotion: boolean;
  enabled: boolean; // espera o tutorial terminar para não disputar a tela
  onUpdateFound?: () => void;
}) {
  const [stage, setStage] = useState<Stage>('hidden');
  const [update, setUpdate] = useState<AppUpdateInfo | null>(null);
  const [progress, setProgress] = useState<{ written: number; total: number | null }>({
    written: 0,
    total: null,
  });
  const [errorMsg, setErrorMsg] = useState('');
  const [installError, setInstallError] = useState('');
  const [installing, setInstalling] = useState(false);

  const checkedRef = useRef(false);
  const aliveRef = useRef(true);
  const downloadRef = useRef<FileSystem.DownloadResumable | null>(null);
  const cancelledRef = useRef(false);
  const downloadedUriRef = useRef<string | null>(null);
  const awaitingInstallReturnRef = useRef(false);
  const sawBackgroundRef = useRef(false);
  const lastShownBytesRef = useRef(-1);

  // Animação suave de entrada de cada card (fade + subida leve).
  const fade = useRef(new Animated.Value(0)).current;
  const rise = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (stage === 'hidden') return;
    fade.setValue(0);
    rise.setValue(reducedMotion ? 0 : 16);
    Animated.parallel([
      Animated.timing(fade, {
        toValue: 1, duration: reducedMotion ? 1 : 380,
        easing: Easing.out(Easing.cubic), useNativeDriver: true,
      }),
      Animated.timing(rise, {
        toValue: 0, duration: reducedMotion ? 1 : 480,
        easing: Easing.out(Easing.cubic), useNativeDriver: true,
      }),
    ]).start();
  }, [stage, fade, rise, reducedMotion]);

  // Pulso discreto do contorno dourado do card pequeno de aviso.
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (stage !== 'notice' || reducedMotion) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [stage, reducedMotion, pulse]);

  // A barrinha desliza suavemente até a fração REAL já baixada —
  // a animação só suaviza entre valores reais, nunca inventa avanço.
  const barAnim = useRef(new Animated.Value(0)).current;
  const fraction =
    progress.total && progress.total > 0
      ? Math.min(1, progress.written / progress.total)
      : null;
  useEffect(() => {
    if (fraction === null) return;
    Animated.timing(barAnim, {
      toValue: fraction, duration: reducedMotion ? 1 : 300,
      easing: Easing.out(Easing.quad), useNativeDriver: false,
    }).start();
  }, [fraction, barAnim, reducedMotion]);

  // Sem tamanho total conhecido, a barra é indeterminada (vai e volta)
  // e mostramos só os MB reais já baixados — sem porcentagem falsa.
  const indeterminate = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (stage !== 'downloading' || fraction !== null || reducedMotion) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(indeterminate, {
          toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: false,
        }),
        Animated.timing(indeterminate, {
          toValue: 0, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: false,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [stage, fraction, reducedMotion, indeterminate]);

  // Selo de concluído entra com leve expansão.
  const checkPop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (stage !== 'install') return;
    checkPop.setValue(reducedMotion ? 1 : 0);
    Animated.timing(checkPop, {
      toValue: 1, duration: reducedMotion ? 1 : 450,
      easing: Easing.out(Easing.back(1.6)), useNativeDriver: true,
    }).start();
  }, [stage, checkPop, reducedMotion]);

  // Ao abrir (e ao voltar ao app depois de um tempo): consulta o GitHub
  // na hora e, havendo versão maior publicada, mostra DIRETO o card
  // "versão disponível" com Atualizar / Mais tarde — igual ao app do
  // vídeo. Também avisa na barra de notificações. Versão dispensada
  // no Mais tarde não volta; uma ainda mais nova, sim.
  const checkingRef = useRef(false);
  const lastCheckRef = useRef(0);
  const stageRef = useRef<Stage>('hidden');
  useEffect(() => { stageRef.current = stage; }, [stage]);
  const runOpeningCheck = useCallback(async () => {
    if (checkingRef.current || Platform.OS !== 'android') return;
    if (stageRef.current !== 'hidden') return;
    checkingRef.current = true;
    lastCheckRef.current = Date.now();
    try {
      registerUpdateBackgroundCheck();
      await prepareUpdateNotifications();
      const found = await checkGithubForUpdate(true);
      if (!aliveRef.current || !found) return;
      onUpdateFound?.();
      await notifyUpdateAvailable(found, true);
      const dismissed = await AsyncStorage.getItem(DISMISSED_KEY).catch(() => null);
      if (!aliveRef.current || dismissed === found.version) return;
      if (stageRef.current !== 'hidden') return;
      setUpdate(found);
      setStage('info');
    } finally {
      checkingRef.current = false;
    }
  }, [onUpdateFound]);
  useEffect(() => {
    aliveRef.current = true;
    if (!enabled) return;
    if (Date.now() - lastCheckRef.current < 60 * 1000 && checkedRef.current) return;
    checkedRef.current = true;
    const timer = setTimeout(runOpeningCheck, 700);
    return () => clearTimeout(timer);
  }, [enabled, runOpeningCheck]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', st => {
      if (st === 'active' && enabled && Date.now() - lastCheckRef.current > 5 * 60 * 1000) {
        runOpeningCheck();
      }
    });
    return () => sub.remove();
  }, [enabled, runOpeningCheck]);

  useEffect(() => () => { aliveRef.current = false; }, []);

  // Toque na notificação ou botão Visualizar das Configurações abre o card.
  useEffect(() => {
    const open = async () => {
      const found = await checkGithubForUpdate(true);
      if (!aliveRef.current || !found) return;
      setUpdate(found);
      setStage('info');
    };
    openUpdateListener = open;
    const sub = Notifications.addNotificationResponseReceivedListener(resp => {
      if (resp.notification.request.content.data?.type === 'app-update') open();
    });
    Notifications.getLastNotificationResponseAsync().then(resp => {
      if (resp?.notification.request.content.data?.type === 'app-update') open();
    }).catch(() => {});
    return () => { sub.remove(); if (openUpdateListener === open) openUpdateListener = null; };
  }, []);

  // Reinício depois de atualizar (pedido do Gabriel): ao voltar da
  // tela do instalador do Android, o aplicativo fecha e abre de novo
  // sozinho, já na versão nova, e abre mostrando o "O que mudou".
  // Se o Android já tiver encerrado o processo durante a instalação,
  // a abertura seguinte mostra o card do mesmo jeito.
  const restartApp = useCallback(async () => {
    try {
      await IntentLauncher.startActivityAsync('android.intent.action.MAIN', {
        category: 'android.intent.category.LAUNCHER',
        packageName: PACKAGE_NAME,
        flags: 268435456 | 32768 | 67108864, // NEW_TASK | CLEAR_TASK | CLEAR_TOP
      });
    } catch {}
    setTimeout(() => { try { BackHandler.exitApp(); } catch {} }, 400);
  }, []);
  useEffect(() => {
    const sub = AppState.addEventListener('change', st => {
      if (!awaitingInstallReturnRef.current) return;
      if (st === 'background' || st === 'inactive') { sawBackgroundRef.current = true; return; }
      if (st === 'active' && sawBackgroundRef.current) {
        awaitingInstallReturnRef.current = false;
        sawBackgroundRef.current = false;
        setStage('restarting');
        setTimeout(restartApp, 1100);
      }
    });
    return () => sub.remove();
  }, [restartApp]);

  const dismissVersion = useCallback(async () => {
    if (update) {
      await AsyncStorage.setItem(DISMISSED_KEY, update.version).catch(() => {});
    }
    if (downloadedUriRef.current) {
      FileSystem.deleteAsync(downloadedUriRef.current, { idempotent: true }).catch(() => {});
      downloadedUriRef.current = null;
    }
    setStage('hidden');
  }, [update]);

  const startDownload = useCallback(async () => {
    if (!update || !FileSystem.cacheDirectory) return;
    cancelledRef.current = false;
    lastShownBytesRef.current = -1;
    setErrorMsg('');
    setProgress({ written: 0, total: update.sizeBytes });
    barAnim.setValue(0);
    setStage('downloading');
    const fileUri = `${FileSystem.cacheDirectory}Minha-Escala-${update.version}.apk`;
    try {
      await FileSystem.deleteAsync(fileUri, { idempotent: true }).catch(() => {});
      const task = FileSystem.createDownloadResumable(
        update.apkUrl,
        fileUri,
        {},
        ({ totalBytesWritten, totalBytesExpectedToWrite }) => {
          if (!aliveRef.current || cancelledRef.current) return;
          // Atualiza a tela a cada ~64 KB reais escritos (e no fim).
          const total =
            totalBytesExpectedToWrite > 0 ? totalBytesExpectedToWrite : update.sizeBytes;
          if (
            totalBytesWritten - lastShownBytesRef.current >= 64 * 1024 ||
            (total !== null && totalBytesWritten >= total)
          ) {
            lastShownBytesRef.current = totalBytesWritten;
            setProgress({ written: totalBytesWritten, total });
          }
        },
      );
      downloadRef.current = task;
      const result = await task.downloadAsync();
      downloadRef.current = null;
      if (cancelledRef.current || !aliveRef.current) return;
      if (!result) throw new Error('cancelled');
      if (result.status !== 200) throw new Error(`http-${result.status}`);
      const info = await FileSystem.getInfoAsync(fileUri);
      const size = info.exists && 'size' in info ? info.size : 0;
      if (!size || size < 1024 * 1024) throw new Error('incomplete');
      if (update.sizeBytes && size !== update.sizeBytes) throw new Error('incomplete');
      downloadedUriRef.current = fileUri;
      setProgress({ written: size, total: size });
      setInstallError('');
      setStage('install');
    } catch (e: any) {
      downloadRef.current = null;
      await FileSystem.deleteAsync(fileUri, { idempotent: true }).catch(() => {});
      if (cancelledRef.current || !aliveRef.current) return;
      setErrorMsg(
        'O download não terminou. Confira a internet e tente de novo — ' +
        'sua conta e seus dados continuam como estão.',
      );
      setStage('error');
    }
  }, [update, barAnim]);

  const cancelDownload = useCallback(async () => {
    cancelledRef.current = true;
    try {
      await downloadRef.current?.cancelAsync();
    } catch {
      // já tinha terminado ou falhado: segue para o card de informações
    }
    downloadRef.current = null;
    setStage('info');
  }, []);

  const startInstall = useCallback(async () => {
    const fileUri = downloadedUriRef.current;
    if (!fileUri || installing) return;
    setInstalling(true);
    setInstallError('');
    try {
      const contentUri = await FileSystem.getContentUriAsync(fileUri);
      awaitingInstallReturnRef.current = true;
      sawBackgroundRef.current = false;
      // Instalador do Android: ele pede a confirmação final e, na
      // primeira vez, a permissão para o Minha Escala instalar
      // aplicativos. Instala por cima, mantendo conta e dados.
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
        data: contentUri,
        type: 'application/vnd.android.package-archive',
        flags: 1 | 268435456, // GRANT_READ_URI_PERMISSION | ACTIVITY_NEW_TASK
      });
      // Ao voltar da tela do Android, o efeito acima reinicia o
      // aplicativo (fecha e abre de novo) para aplicar a atualização.
    } catch {
      awaitingInstallReturnRef.current = false;
      if (aliveRef.current) {
        setInstallError(
          'O Android não abriu o instalador. Na primeira vez ele pede ' +
          'permissão para o Minha Escala instalar aplicativos — abra a ' +
          'permissão abaixo, permita e toque em Instalar agora de novo.',
        );
      }
    } finally {
      if (aliveRef.current) setInstalling(false);
    }
  }, [installing]);

  const openInstallPermission = useCallback(async () => {
    try {
      await IntentLauncher.startActivityAsync(
        IntentLauncher.ActivityAction.MANAGE_UNKNOWN_APP_SOURCES,
        { data: `package:${PACKAGE_NAME}` },
      );
    } catch {
      // alguns aparelhos não têm essa tela direta; o aviso já orienta
    }
  }, []);

  if (!update || stage === 'hidden') return null;

  const cardBg = dark ? '#10251c' : '#ffffff';
  const titleColor = dark ? '#ffffff' : '#0c2b20';
  const bodyColor = dark ? '#d7e8de' : '#40534a';
  const mutedColor = dark ? '#9db3a4' : '#6b7a72';
  const cardBase = {
    backgroundColor: cardBg,
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: dark ? 'rgba(242,183,5,0.45)' : 'rgba(6,61,46,0.12)',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  } as const;
  const icon = (
    <Image
      source={require('../assets/icon.png')}
      style={{ width: 48, height: 48, borderRadius: 12 }}
      accessibilityIgnoresInvertColors
    />
  );

  // 1) Card pequeno de aviso: só o botão Visualizar abre o próximo.
  if (stage === 'notice') {
    return (
      <Animated.View
        style={{
          position: 'absolute', left: 16, right: 16, bottom: 18,
          zIndex: 90, elevation: 90, opacity: fade,
          transform: [{ translateY: rise }],
        }}>
        <Animated.View
          style={{
            ...cardBase,
            borderWidth: 2,
            borderColor: GOLD,
            shadowColor: GOLD,
            shadowOpacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.25, 0.6] }),
            transform: [
              { scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.012] }) },
            ],
          }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            {icon}
            <View style={{ flex: 1, flexShrink: 1 }}>
              <Text style={{ color: titleColor, fontWeight: '800', fontSize: 20, lineHeight: 25 }}>
                Nova atualização disponível
              </Text>
              <Text style={{ color: mutedColor, fontSize: 15, marginTop: 3 }}>
                Versão {update.version}
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 14 }}>
            <View style={{ minWidth: 150 }}>
              <UpdateButton
                label="Visualizar" primary pal={pal} dark={dark}
                onPress={() => setStage('info')}
              />
            </View>
          </View>
        </Animated.View>
      </Animated.View>
    );
  }

  const percent =
    fraction !== null ? Math.min(100, Math.floor(fraction * 100)) : null;

  // 2–4) Cards em modal: tocar fora ou no card não faz nada; só os
  // botões respondem (regra do Gabriel). Voltar do Android também não
  // fecha — a escolha é sempre por um botão.
  return (
    <Modal transparent visible animationType="none" onRequestClose={() => {}}>
      <View
        style={{
          flex: 1, backgroundColor: DIM, justifyContent: 'center',
          paddingHorizontal: 16, paddingVertical: 24,
        }}>
        <Animated.View
          accessibilityViewIsModal
          style={{
            ...cardBase,
            width: '100%', maxWidth: 500, alignSelf: 'center', maxHeight: '78%', padding: 18,
            opacity: fade, transform: [{ translateY: rise }],
          }}>
          {stage === 'info' && (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                {icon}
                <Text
                  style={{
                    flex: 1, flexShrink: 1, color: titleColor,
                    fontWeight: '800', fontSize: 22, lineHeight: 27,
                  }}>
                  Versão {update.version} disponível
                </Text>
              </View>
              <Text style={{ color: mutedColor, fontSize: 15, marginTop: 12 }}>
                Versão {update.version}
                {update.sizeBytes ? `  ·  ${fmtMB(update.sizeBytes)} MB` : ''}
                {update.releasedAt ? `  ·  ${fmtDate(update.releasedAt)}` : ''}
              </Text>
              <View
                style={{
                  height: 1, marginVertical: 14,
                  backgroundColor: dark ? 'rgba(255,255,255,0.14)' : 'rgba(6,61,46,0.14)',
                }}
              />
              <ScrollView style={{ flexShrink: 1 }} showsVerticalScrollIndicator nestedScrollEnabled>
                {update.changes.length > 0 ? (
                  update.changes.map((change, i) => (
                    <View
                      key={i}
                      style={{ flexDirection: 'row', gap: 9, marginBottom: 9 }}>
                      <Text style={{ color: GREEN, fontWeight: '800', fontSize: 16, lineHeight: 22 }}>
                        ✓
                      </Text>
                      <Text
                        style={{
                          flex: 1, flexShrink: 1, color: bodyColor,
                          fontSize: 15, lineHeight: 21,
                        }}>
                        {change}
                      </Text>
                    </View>
                  ))
                ) : (
                  <Text style={{ color: bodyColor, fontSize: 16, lineHeight: 22 }}>
                    O GitHub não informou a lista de mudanças desta versão.
                  </Text>
                )}
                <View
                  style={{
                    marginTop: 8, borderRadius: 16, padding: 14,
                    backgroundColor: dark ? 'rgba(242,183,5,0.14)' : '#fff3cd',
                    borderWidth: 1, borderColor: GOLD,
                  }}>
                  <Text style={{ color: titleColor, fontWeight: '800', fontSize: 16 }}>
                    ⚠ Importante
                  </Text>
                  <Text style={{ color: bodyColor, fontSize: 15, lineHeight: 21, marginTop: 3 }}>
                    Não atualizar pode causar mau funcionamento do aplicativo.
                  </Text>
                </View>
                <Text style={{ color: mutedColor, fontSize: 14, lineHeight: 20, marginTop: 12 }}>
                  Sua conta e seus dados serão mantidos.
                </Text>
              </ScrollView>
              <View style={{ flexDirection: 'row', gap: 12, marginTop: 18 }}>
                <UpdateButton
                  label="Atualizar" primary pal={pal} dark={dark}
                  onPress={startDownload}
                />
                <UpdateButton
                  label="Mais tarde" pal={pal} dark={dark} onPress={dismissVersion}
                />
              </View>
            </>
          )}

          {stage === 'downloading' && (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                {icon}
                <View style={{ flex: 1, flexShrink: 1 }}>
                  <Text style={{ color: titleColor, fontWeight: '800', fontSize: 20, lineHeight: 25 }}>
                    Baixando atualização
                  </Text>
                  <Text style={{ color: mutedColor, fontSize: 15, marginTop: 3 }}>
                    {progress.total
                      ? `${fmtMB(progress.written)} de ${fmtMB(progress.total)} MB`
                      : `${fmtMB(progress.written)} MB baixados`}
                  </Text>
                </View>
                {percent !== null && (
                  <Text style={{ color: GREEN, fontWeight: '800', fontSize: 24 }}>
                    {percent}%
                  </Text>
                )}
              </View>
              <View
                accessibilityRole="progressbar"
                accessibilityLabel="Progresso do download da atualização"
                accessibilityValue={
                  percent !== null
                    ? { min: 0, max: 100, now: percent }
                    : undefined
                }
                style={{
                  height: 16, borderRadius: 999, marginTop: 20, overflow: 'hidden',
                  backgroundColor: dark ? 'rgba(255,255,255,0.14)' : '#e3ede5',
                }}>
                {fraction !== null ? (
                  <Animated.View
                    style={{
                      height: '100%', borderRadius: 999, backgroundColor: GREEN,
                      width: barAnim.interpolate({
                        inputRange: [0, 1], outputRange: ['0%', '100%'],
                      }),
                    }}
                  />
                ) : (
                  <Animated.View
                    style={{
                      height: '100%', width: '38%', borderRadius: 999,
                      backgroundColor: GREEN,
                      transform: [
                        {
                          translateX: indeterminate.interpolate({
                            inputRange: [0, 1], outputRange: [-60, 320],
                          }),
                        },
                      ],
                    }}
                  />
                )}
              </View>
              <Text style={{ color: mutedColor, fontSize: 14, lineHeight: 20, marginTop: 14 }}>
                Não feche o aplicativo durante o download.
              </Text>
              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 14 }}>
                <View style={{ minWidth: 130 }}>
                  <UpdateButton
                    label="Cancelar" pal={pal} dark={dark} onPress={cancelDownload}
                  />
                </View>
              </View>
            </>
          )}

          {stage === 'install' && (
            <>
              <Animated.View
                style={{
                  alignSelf: 'center', width: 76, height: 76, borderRadius: 38,
                  backgroundColor: GREEN, borderWidth: 3, borderColor: GOLD,
                  alignItems: 'center', justifyContent: 'center',
                  transform: [{ scale: checkPop }],
                }}>
                <Text style={{ color: '#ffffff', fontWeight: '800', fontSize: 38, lineHeight: 42 }}>
                  ✓
                </Text>
              </Animated.View>
              <Text
                style={{
                  color: titleColor, fontWeight: '800', fontSize: 25, lineHeight: 30,
                  textAlign: 'center', marginTop: 16,
                }}>
                Download concluído
              </Text>
              <Text
                style={{
                  color: bodyColor, fontSize: 16, lineHeight: 23,
                  textAlign: 'center', marginTop: 8,
                }}>
                A nova versão {update.version} está pronta. Deseja instalar agora?
              </Text>
              <Text
                style={{
                  color: GREEN, fontWeight: '700', fontSize: 15,
                  textAlign: 'center', marginTop: 8,
                }}>
                Conta e dados serão mantidos.
              </Text>
              <Text
                style={{
                  color: mutedColor, fontSize: 14, lineHeight: 20,
                  textAlign: 'center', marginTop: 10,
                }}>
                O Android vai pedir a confirmação final. Depois de instalar,
                o aplicativo fecha e abre de novo sozinho, já atualizado.
                Na primeira vez, o Android também pode pedir permissão para
                o Minha Escala instalar aplicativos.
              </Text>
              {installError ? (
                <>
                  <Text
                    style={{
                      color: '#c62828', fontSize: 14, lineHeight: 20,
                      textAlign: 'center', marginTop: 12,
                    }}>
                    {installError}
                  </Text>
                  <Pressable
                    onPress={openInstallPermission}
                    accessibilityRole="button"
                    accessibilityLabel="Abrir permissão de instalação"
                    style={({ pressed }) => ({
                      alignSelf: 'center', minHeight: 44, justifyContent: 'center',
                      paddingHorizontal: 10, opacity: pressed ? 0.65 : 1,
                    })}>
                    <Text style={{ color: GREEN, fontWeight: '800', fontSize: 15 }}>
                      Abrir permissão de instalação
                    </Text>
                  </Pressable>
                </>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 12, marginTop: 18 }}>
                <UpdateButton
                  label={installing ? 'Abrindo…' : 'Instalar agora'}
                  primary pal={pal} dark={dark} disabled={installing}
                  onPress={startInstall}
                />
                <UpdateButton
                  label="Mais tarde" pal={pal} dark={dark} disabled={installing}
                  onPress={dismissVersion}
                />
              </View>
            </>
          )}

          {stage === 'restarting' && (
            <>
              <Animated.View
                style={{
                  alignSelf: 'center', width: 76, height: 76, borderRadius: 38,
                  backgroundColor: GREEN, borderWidth: 3, borderColor: GOLD,
                  alignItems: 'center', justifyContent: 'center',
                  transform: [{ scale: checkPop }],
                }}>
                <Text style={{ color: '#ffffff', fontWeight: '800', fontSize: 38, lineHeight: 42 }}>
                  ✓
                </Text>
              </Animated.View>
              <Text
                style={{
                  color: titleColor, fontWeight: '800', fontSize: 25, lineHeight: 30,
                  textAlign: 'center', marginTop: 16,
                }}>
                Atualizando…
              </Text>
              <Text
                style={{
                  color: bodyColor, fontSize: 16, lineHeight: 23,
                  textAlign: 'center', marginTop: 8,
                }}>
                O aplicativo vai fechar e abrir de novo, já na versão {update.version}.
              </Text>
            </>
          )}

          {stage === 'error' && (
            <>
              <Text style={{ color: titleColor, fontWeight: '800', fontSize: 23, lineHeight: 28 }}>
                Não consegui baixar
              </Text>
              <Text style={{ color: bodyColor, fontSize: 16, lineHeight: 23, marginTop: 10 }}>
                {errorMsg}
              </Text>
              <View style={{ flexDirection: 'row', gap: 12, marginTop: 18 }}>
                <UpdateButton
                  label="Tentar novamente" primary pal={pal} dark={dark}
                  onPress={startDownload}
                />
                <UpdateButton
                  label="Mais tarde" pal={pal} dark={dark} onPress={dismissVersion}
                />
              </View>
            </>
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}
