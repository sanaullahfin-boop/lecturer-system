// ==========================================================================
// FIREBASE KEYS — the ONLY file in this whole project you should ever edit.
// ==========================================================================
// 1. Go to https://console.firebase.google.com → your project → Project
//    settings (gear icon) → General → scroll to "Your apps" → find your
//    web app → copy the firebaseConfig object shown there.
// 2. Paste your 5 values below, replacing the PASTE_YOUR_... placeholders.
// 3. Save this file. That's it — every other file in this project stays
//    exactly as delivered; you never need to open or edit any other .js
//    file for setup.
// ==========================================================================

const firebaseConfig = {
  apiKey: "AIzaSyA2KohqMP1VWttDlqu2NsMg6zxL3VyzD-E",
  authDomain: "lecturer-system-2d6d9.firebaseapp.com",
  projectId: "lecturer-system-2d6d9",
  messagingSenderId: "972665452193",
  appId: "1:972665452193:web:5f42e164b989633d9c62e0"
};

firebase.initializeApp(firebaseConfig);

// OPTIONAL (v4.3) — extra protection with Firebase App Check.
// Paste your reCAPTCHA v3 "site key" between the quotes (see the upgrade
// sheet). Leave it empty ("") to keep App Check switched off.
const appCheckSiteKey = "";
