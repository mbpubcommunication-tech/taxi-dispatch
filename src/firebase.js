import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getDatabase } from 'firebase/database';
import { firebaseConfig } from './firebase-config';

export const DEMO = !!import.meta.env.VITE_DEMO;
const config = import.meta.env.VITE_FAKE || DEMO ? { apiKey: 'test', databaseURL: 'test' } : firebaseConfig;
export const configured = !!(config.apiKey && config.databaseURL);
export const app = configured ? initializeApp(config) : null;
export const auth = app ? getAuth(app) : null;
export const db = app ? getDatabase(app) : null;
