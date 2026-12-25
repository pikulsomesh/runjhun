// Loaded only when someone turns sync on. One record per person, which holds the same text as the saved file.
import { deleteDoc, doc, getAuth, getFirestore, GoogleAuthProvider, initializeApp, runTransaction, serverTimestamp, signInWithPopup, signOut } from './vendor/firebase.js'
import { empty, merge, read } from './core.js'
import { firebaseConfig } from './config.js'

const app = initializeApp(firebaseConfig)
const auth = getAuth(app), db = getFirestore(app)
await auth.authStateReady()

export const who = () => auth.currentUser?.email ?? ''
export const signIn = () => signInWithPopup(auth, new GoogleAuthProvider())
export const leave = () => signOut(auth)
const record = () => doc(db, 'progress', auth.currentUser.uid)

/** Takes the newest of each item from both sides, and returns it. `mine` is asked for late, so that nothing done meanwhile is lost. */
export const syncNow = (mine) =>
  runTransaction(db, async (transaction) => {
    const saved = await transaction.get(record())
    const theirs = saved.exists() ? read(saved.data().data) : empty()
    const both = merge(theirs, mine())
    if (JSON.stringify(both) !== JSON.stringify(theirs)) transaction.set(record(), { data: JSON.stringify(both), updatedAt: serverTimestamp() })
    return both
  })

export const eraseCloud = () => deleteDoc(record())
