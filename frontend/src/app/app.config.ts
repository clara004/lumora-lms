import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { initializeApp, provideFirebaseApp } from '@angular/fire/app';
import { connectAuthEmulator, getAuth, provideAuth } from '@angular/fire/auth';
import { connectFirestoreEmulator, getFirestore, provideFirestore } from '@angular/fire/firestore';
import { connectFunctionsEmulator, getFunctions, provideFunctions } from '@angular/fire/functions';

import { routes } from './app.routes';
import { environment } from '../environments/environment';

let authEmulatorConnected = false;
let firestoreEmulatorConnected = false;
let functionsEmulatorConnected = false;

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideFirebaseApp(() => initializeApp(environment.firebase)),
    provideAuth(() => {
      const auth = getAuth();
      if (environment.useEmulators && typeof window !== 'undefined' && !authEmulatorConnected) {
        connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
        authEmulatorConnected = true;
      }
      return auth;
    }),
    provideFirestore(() => {
      const firestore = getFirestore();
      if (environment.useEmulators && typeof window !== 'undefined' && !firestoreEmulatorConnected) {
        connectFirestoreEmulator(firestore, '127.0.0.1', 8080);
        firestoreEmulatorConnected = true;
      }
      return firestore;
    }),
    provideFunctions(() => {
      const functions = getFunctions(undefined, 'africa-south1');
      if (environment.useEmulators && typeof window !== 'undefined' && !functionsEmulatorConnected) {
        connectFunctionsEmulator(functions, '127.0.0.1', 5001);
        functionsEmulatorConnected = true;
      }
      return functions;
    }),
  ],
};
