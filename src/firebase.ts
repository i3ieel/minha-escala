// Minha Escala — login oficial (Firebase Auth + Firestore + Google).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider, User, createUserWithEmailAndPassword, deleteUser,
  getAuth, initializeAuth, onAuthStateChanged, sendPasswordResetEmail,
  signInWithCredential, signInWithEmailAndPassword, signOut, updateProfile,
  // @ts-ignore — exportado na build React Native do Firebase Auth
  getReactNativePersistence,
} from 'firebase/auth';
import { deleteDoc, doc, getDoc, getFirestore, setDoc } from 'firebase/firestore';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { UserData, defaultData, stripLegacyTutorialSeen } from './lib';

const firebaseConfig = {
  apiKey: 'AIzaSyAyDz3VXZYp-XfvHXMTAlwSfUD3PFOmqIc',
  authDomain: 'calendario-de-escala-v1.firebaseapp.com',
  projectId: 'calendario-de-escala-v1',
  storageBucket: 'calendario-de-escala-v1.firebasestorage.app',
  messagingSenderId: '610370187971',
  appId: '1:610370187971:android:95ff0090bf0ae43bd52876',
};
export const GOOGLE_WEB_CLIENT_ID = '610370187971-9gnrfakdtht5017gogvg34aeai9kmtvk.apps.googleusercontent.com';

const app = initializeApp(firebaseConfig);
let auth: ReturnType<typeof getAuth>;
try {
  auth = initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
} catch {
  auth = getAuth(app); // já inicializado (recarregamento)
}
export const firebaseAuth = auth;
export const db = getFirestore(app);

GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID, offlineAccess: false });

export type CloudUser = User;
export const watchAuth = (cb: (u: User | null) => void) => onAuthStateChanged(auth, cb);

export async function signInWithGoogle(): Promise<User> {
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const res = await GoogleSignin.signIn();
  if (res.type === 'cancelled') throw new Error('cancelled');
  const idToken = res.data.idToken;
  if (!idToken) throw new Error('no-id-token');
  const cred = GoogleAuthProvider.credential(idToken);
  const out = await signInWithCredential(auth, cred);
  return out.user;
}

export async function signInEmail(email: string, password: string): Promise<User> {
  return (await signInWithEmailAndPassword(auth, email, password)).user;
}
export async function createEmail(name: string, email: string, password: string): Promise<User> {
  const out = await createUserWithEmailAndPassword(auth, email, password);
  if (name.trim()) { try { await updateProfile(out.user, { displayName: name.trim() }); } catch {} }
  return out.user;
}
export const resetPassword = (email: string) => sendPasswordResetEmail(auth, email);
export async function signOutAll() {
  try { await GoogleSignin.signOut(); } catch {}
  await signOut(auth);
}
export const deleteAuthUser = () => auth.currentUser ? deleteUser(auth.currentUser) : Promise.resolve();

export interface CloudDoc { data: UserData; savedAt: string }
export async function loadCloudData(uid: string): Promise<CloudDoc | null> {
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  const v: any = snap.data();
  return { data: { ...defaultData(), ...stripLegacyTutorialSeen(v.data ?? {}) }, savedAt: v.savedAt ?? '' };
}
export async function saveCloudData(uid: string, data: UserData, profile: { name: string; email: string }) {
  await setDoc(doc(db, 'users', uid), {
    data: stripLegacyTutorialSeen(data), name: profile.name, email: profile.email,
    savedAt: new Date().toISOString(),
  }, { merge: true });
}
export const deleteCloudData = (uid: string) => deleteDoc(doc(db, 'users', uid));

export function friendlyAuthError(e: any): string {
  const code = String(e?.code ?? e?.message ?? '');
  if (code.includes('cancelled') || code.includes('SIGN_IN_CANCELLED')) return 'Login cancelado.';
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found'))
    return 'E-mail ou senha incorretos. Confira e tente de novo.';
  if (code.includes('invalid-email')) return 'Digite um e-mail válido.';
  if (code.includes('email-already-in-use')) return 'Já existe uma conta com esse e-mail. Faça login ou recupere a senha.';
  if (code.includes('weak-password')) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (code.includes('too-many-requests')) return 'Muitas tentativas. Espere um pouco e tente de novo.';
  if (code.includes('network-request-failed') || code.includes('unavailable'))
    return 'Sem conexão com a internet. Confira a rede e tente de novo.';
  if (code.includes('account-exists-with-different-credential'))
    return 'Esse e-mail já tem conta com senha. Entre com e-mail e senha.';
  if (code.includes('DEVELOPER_ERROR') || code.includes('10:'))
    return 'O login com Google ainda precisa da impressão digital do aplicativo cadastrada no Firebase (SHA-1). Avise o Gabriel.';
  if (code.includes('permission-denied'))
    return 'A nuvem recusou o acesso. As regras do banco de dados ainda precisam ser publicadas no Firebase.';
  if (code.includes('requires-recent-login'))
    return 'Por segurança, saia e entre de novo antes de apagar a conta.';
  return 'Não consegui entrar agora. Tente de novo em instantes.';
}
