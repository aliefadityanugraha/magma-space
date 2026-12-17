/**
 * Layanan Firebase Authentication (Email/Password & Google Sign-In)
 * untuk fitur Evakuasi & Koordinasi Darurat (sesuai API_SPEC.md).
 *
 * Token ID Firebase yang dihasilkan dipakai pada header:
 *   Authorization: Bearer <FIREBASE_ID_TOKEN>
 */

import { getApp, getApps, initializeApp } from 'firebase/app'
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL || '',
}

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId,
)

let authInstance = null
let googleProviderInstance = null

function getFirebaseAuth() {
  if (!isFirebaseConfigured) {
    throw new Error(
      'Konfigurasi Firebase belum diisi di file .env (VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID).',
    )
  }
  if (!authInstance) {
    const app = getApps().length ? getApp() : initializeApp(firebaseConfig)
    authInstance = getAuth(app)
  }
  return authInstance
}

function getGoogleProvider() {
  if (!googleProviderInstance) {
    googleProviderInstance = new GoogleAuthProvider()
    googleProviderInstance.setCustomParameters({ prompt: 'select_account' })
  }
  return googleProviderInstance
}

/**
 * Menerjemahkan kode error Firebase Auth menjadi pesan ramah Bahasa Indonesia.
 */
export function mapFirebaseAuthError(err) {
  const code = String(err?.code || '')
  switch (code) {
    case 'auth/email-already-in-use':
      return 'Email ini sudah terdaftar. Silakan masuk menggunakan akun tersebut.'
    case 'auth/invalid-email':
      return 'Format alamat email tidak valid.'
    case 'auth/weak-password':
      return 'Kata sandi terlalu lemah. Gunakan minimal 6 karakter.'
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'Email atau kata sandi salah. Periksa kembali dan coba lagi.'
    case 'auth/too-many-requests':
      return 'Terlalu banyak percobaan login. Tunggu beberapa saat sebelum mencoba lagi.'
    case 'auth/popup-closed-by-user':
      return 'Jendela login Google ditutup sebelum selesai.'
    case 'auth/popup-blocked':
      return 'Pop-up login Google diblokir browser. Izinkan pop-up untuk situs ini.'
    case 'auth/network-request-failed':
      return 'Gagal terhubung ke server autentikasi. Periksa koneksi internet Anda.'
    default:
      return err?.message || 'Gagal memproses autentikasi. Silakan coba lagi.'
  }
}

/**
 * Daftar akun baru menggunakan Email, Password, dan Username (displayName).
 */
export async function registerWithEmail({ email, password, displayName }) {
  const auth = getFirebaseAuth()
  const cleanName = String(displayName || '')
    .trim()
    .slice(0, 60)
  const credential = await createUserWithEmailAndPassword(auth, String(email).trim(), password)
  if (cleanName) {
    await updateProfile(credential.user, { displayName: cleanName })
  }
  const idToken = await credential.user.getIdToken(true)
  return {
    user: {
      uid: credential.user.uid,
      email: credential.user.email || '',
      displayName: cleanName || credential.user.displayName || 'Warga Siaga',
      photoURL: credential.user.photoURL || '',
      provider: 'password',
    },
    idToken,
  }
}

/**
 * Masuk menggunakan Email dan Password.
 */
export async function loginWithEmail({ email, password }) {
  const auth = getFirebaseAuth()
  const credential = await signInWithEmailAndPassword(auth, String(email).trim(), password)
  const idToken = await credential.user.getIdToken(true)
  return {
    user: {
      uid: credential.user.uid,
      email: credential.user.email || '',
      displayName:
        credential.user.displayName || credential.user.email?.split('@')[0] || 'Warga Siaga',
      photoURL: credential.user.photoURL || '',
      provider: 'password',
    },
    idToken,
  }
}

/**
 * Masuk atau daftar menggunakan akun Google (GoogleAuthProvider).
 */
export async function loginWithGoogle() {
  const auth = getFirebaseAuth()
  const credential = await signInWithPopup(auth, getGoogleProvider())
  const idToken = await credential.user.getIdToken(true)
  return {
    user: {
      uid: credential.user.uid,
      email: credential.user.email || '',
      displayName:
        credential.user.displayName || credential.user.email?.split('@')[0] || 'Warga Siaga',
      photoURL: credential.user.photoURL || '',
      provider: 'google',
    },
    idToken,
  }
}

/**
 * Keluar dari sesi Firebase Auth.
 */
export async function logoutFirebase() {
  if (!isFirebaseConfigured) return
  const auth = getFirebaseAuth()
  await signOut(auth)
}

/**
 * Mengambil Firebase ID Token terbaru untuk dikirim pada header Authorization: Bearer.
 */
export async function getFreshIdToken(forceRefresh = false) {
  if (!isFirebaseConfigured) return null
  const auth = getFirebaseAuth()
  const user = auth.currentUser
  if (!user) return null
  return user.getIdToken(forceRefresh)
}

/**
 * Berlangganan perubahan status login Firebase Auth.
 */
export function subscribeAuthState(callback) {
  if (!isFirebaseConfigured) {
    callback(null)
    return () => {}
  }
  const auth = getFirebaseAuth()
  return onAuthStateChanged(auth, (fbUser) => {
    if (!fbUser) {
      callback(null)
      return
    }
    callback({
      uid: fbUser.uid,
      email: fbUser.email || '',
      displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Warga Siaga',
      photoURL: fbUser.photoURL || '',
      provider: fbUser.providerData?.[0]?.providerId === 'google.com' ? 'google' : 'password',
    })
  })
}
