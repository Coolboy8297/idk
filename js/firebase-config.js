/*
 * VEYAORA Arcade Firebase web app configuration.
 * Firebase web config is public by design; protect data with Realtime Database
 * Security Rules. Never place service-account credentials in this file.
 */
window.VEYAORA_FIREBASE_CONFIG = {
  apiKey: "AIzaSyDWCVNU6ES2HY6zvxC0glQcExJmYUBN0vA",
  authDomain: "veyaora.firebaseapp.com",
  databaseURL: "https://veyaora-default-rtdb.firebaseio.com",
  projectId: "veyaora",
  storageBucket: "veyaora.firebasestorage.app",
  messagingSenderId: "618476510700",
  appId: "1:618476510700:web:9c1a88a2a25e66c46ef4c9",
  measurementId: "G-2WZN4CKGZ0"
};

// Set this to the deployed VEYΛORA TURN-credentials Worker URL.
// The Worker keeps TURN API secrets server-side and returns expiring ICE credentials.
window.VEYAORA_TURN_CREDENTIALS_URL = "";