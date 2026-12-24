// Atualização dentro do aplicativo (fluxo aprovado na prévia
// atualizacao-fluxo-v2): quando uma versão nova é lançada na J3 Store,
// aparece um card pequeno animado avisando; SÓ o botão Visualizar abre
// o card de informações (com o aviso de que não atualizar pode causar
// mau funcionamento); Atualizar agora baixa o APK de verdade, com a
// barrinha seguindo os bytes reais do download (nada de dado falso);
// ao terminar, um card pergunta se quer instalar e o Android pede a
// confirmação final (na primeira vez, também a permissão de instalar
// aplicativos). Depois dispensa aquela versão: ela não volta a avisar,
// só uma versão ainda mais nova avisa de novo. Tocar em qualquer outro
// lugar dos cards não abre nada — só os botões respondem.
//
// Contrato com a loja (o aplicativo só lê; publicar continua manual):
//   GET https://j3store.bieelsilva2020.workers.dev/api/app-update?app=minha-escala
//   → { "version": "1.2.0", "versionCode": 3, "releasedAt": "2027-01-15",
//       "sizeBytes": 77779464, "changes": ["...", "..."],
//       "apkUrl": "https://github.com/i3ieel/minha-escala/releases/download/v1.2.0/Minha-Escala.apk" }
// Sem lançamento novo, a loja responde 404 ou {} e nada aparece.
// Qualquer resposta fora desse formato é ignorada em silêncio.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated, Easing, Image, Modal, Platform, Pressable, ScrollView, Text, View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import type { Palette } from './lib';
import appConfig from '../app.json';

const GOLD = '#f2b705';
const GREEN = '#1e7d46';
const DIM = 'rgba(3, 18, 12, 0.55)';
const STORE_UPDATE_URL =
  'https://j3store.bieelsilva2020.workers.dev/api/app-update?app=minha-escala';
const DISMISSED_KEY = 'minha-escala:update-dismissed-version';
const CURRENT_VERSION: string = appConfig.expo.version;
const CURRENT_CODE: number = appConfig.expo.android.versionCode;
const PACKAGE_NAME: string = appConfig.expo.android.package;
// O APK só pode vir dos endereços oficiais do projeto.
const ALLOWED_APK_HOSTS = new Set([
  'github.com',
  'j3store.bieelsilva2020.workers.dev',
  'minha-escala.bieelsilva2020.workers.dev',
]);

export interface AppUpdateInfo {
  version: string;
  versionCode: number | null;
  releasedAt: string | null; // ISO yyyy-mm-dd, como lançado na loja
  sizeBytes: number | null; // tamanho real registrado na loja
  changes: string[]; // novidades reais registradas na loja
  apkUrl: string;
}

type Stage = 'hidden' | 'notice' | 'info' | 'downloading' | 'install' | 'error';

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

/** Só aceita lançamento completo e coerente; o resto é ignorado. */
function validateUpdate(raw: any): AppUpdateInfo | null {
  const u = raw && typeof raw === 'object' ? (raw.update ?? raw) : null;
  if (!u || typeof u !== 'object') return null;
  const version = typeof u.version === 'string' ? u.version.trim() : '';
  if (!parseVersion(version) || !isNewerVersion(version, CURRENT_VERSION)) return null;
  const versionCode =
    Number.isInteger(u.versionCode) && u.versionCode > 0 ? u.versionCode : null;
  if (versionCode !== null && versionCode <= CURRENT_CODE) return null;
  const apkUrl = typeof u.apkUrl === 'string' ? u.apkUrl.trim() : '';
  let parsed: URL;
  try {
    parsed = new URL(apkUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' || !ALLOWED_APK_HOSTS.has(parsed.hostname)) return null;
  if (!parsed.pathname.toLowerCase().endsWith('.apk')) return null;
  const sizeBytes =
    Number.isInteger(u.sizeBytes) && u.sizeBytes > 0 ? u.sizeBytes : null;
  const releasedAt =
    typeof u.releasedAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(u.releasedAt)
      ? u.releasedAt
      : null;
  const changes = Array.isArray(u.changes)
    ? u.changes
        .filter((c: any) => typeof c === 'string' && c.trim().length > 0)
        .map((c: string) => c.trim().slice(0, 160))
        .slice(0, 8)
    : [];
  return { version, versionCode, releasedAt, sizeBytes, changes, apkUrl };
}

const fmtMB = (bytes: number): string => {
  const mb = bytes / (1024 * 1024);
  return (mb >= 100 ? mb.toFixed(0) : mb.toFixed(1)).replace('.', ',');
};
const fmtDate = (isoDate: string): string => {
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
};

// Consulta reaproveitada por 30 min: voltar das Configurações não
// refaz a pergunta à loja nem faz o card piscar.
let cachedCheck: { at: number; update: AppUpdateInfo | null } | null = null;

async function checkStoreForUpdate(): Promise<AppUpdateInfo | null> {
  if (cachedCheck && Date.now() - cachedCheck.at < 30 * 60 * 1000) {
    return cachedCheck.update;
  }
  let update: AppUpdateInfo | null = null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(STORE_UPDATE_URL, {
        headers: { accept: 'application/json' },
        signal: controller.signal,
      });
      if (res.ok) update = validateUpdate(await res.json().catch(() => null));
    } finally {
      clearTimeout(timer);
    }
  } catch {
    update = null; // sem internet ou loja fora do ar: silêncio, sem card
  }
  cachedCheck = { at: Date.now(), update };
  return update;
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

export function AppUpdateFlow({ pal, dark, reducedMotion, enabled }: {
  pal: Palette;
  dark: boolean;
  reducedMotion: boolean;
  enabled: boolean; // espera o tutorial terminar para não disputar a tela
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

  // Consulta à loja uma vez por abertura (depois do tutorial, com
  // respiro para o calendário assentar). Versão dispensada no
  // "Depois" não avisa de novo; uma mais nova, sim.
  useEffect(() => {
    aliveRef.current = true;
    if (!enabled || checkedRef.current || Platform.OS !== 'android') return;
    checkedRef.current = true;
    const timer = setTimeout(async () => {
      const found = await checkStoreForUpdate();
      if (!aliveRef.current || !found) return;
      const dismissed = await AsyncStorage.getItem(DISMISSED_KEY).catch(() => null);
      if (!aliveRef.current || dismissed === found.version) return;
      setUpdate(found);
      setStage('notice');
    }, 2500);
    return () => clearTimeout(timer);
  }, [enabled]);

  useEffect(() => () => { aliveRef.current = false; }, []);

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
      // Instalador do Android: ele pede a confirmação final e, na
      // primeira vez, a permissão para o Minha Escala instalar
      // aplicativos. Instala por cima, mantendo conta e dados.
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
        data: contentUri,
        type: 'application/vnd.android.package-archive',
        flags: 1 | 268435456, // GRANT_READ_URI_PERMISSION | ACTIVITY_NEW_TASK
      });
      // Voltou sem instalar (cancelou na tela do Android): o card
      // continua aqui para tentar de novo ou tocar em Depois.
    } catch {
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
      style={{ width: 56, height: 56, borderRadius: 14 }}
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
            width: '100%', maxWidth: 520, alignSelf: 'center', maxHeight: '100%',
            opacity: fade, transform: [{ translateY: rise }],
          }}>
          {stage === 'info' && (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                {icon}
                <Text
                  style={{
                    flex: 1, flexShrink: 1, color: titleColor,
                    fontWeight: '800', fontSize: 24, lineHeight: 29,
                  }}>
                  Atualizar o Minha Escala?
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
              <ScrollView style={{ flexShrink: 1 }} showsVerticalScrollIndicator={false}>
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
                          fontSize: 16, lineHeight: 22,
                        }}>
                        {change}
                      </Text>
                    </View>
                  ))
                ) : (
                  <Text style={{ color: bodyColor, fontSize: 16, lineHeight: 22 }}>
                    A loja não informou a lista de mudanças desta versão.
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
                  label="Atualizar agora" primary pal={pal} dark={dark}
                  onPress={startDownload}
                />
                <UpdateButton
                  label="Depois" pal={pal} dark={dark} onPress={dismissVersion}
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
                O Android vai pedir a confirmação final. Na primeira vez, ele
                também pode pedir permissão para o Minha Escala instalar
                aplicativos.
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
                  label="Depois" pal={pal} dark={dark} disabled={installing}
                  onPress={dismissVersion}
                />
              </View>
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
                  label="Depois" pal={pal} dark={dark} onPress={dismissVersion}
                />
              </View>
            </>
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}
