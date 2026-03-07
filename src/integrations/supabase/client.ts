import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

// Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyCPrb-nfH5A341EcdUTImh7b-Wu1e-obRs",
  authDomain: "zentrapay-danial-acc.firebaseapp.com",
  projectId: "zentrapay-danial-acc",
  storageBucket: "zentrapay-danial-acc.firebasestorage.app",
  messagingSenderId: "660568747551",
  appId: "1:660568747551:web:16329d6520bd30c46f6f2a"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Export Firebase services
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);