// Firebase web configuration for the admin area.
// These values are NOT secrets: they only identify the Firebase project.
// Access to data is enforced server-side by Firestore security rules (see admin/firestore.rules)
// and only accounts listed in the "admins" collection can read or write.
//
// Fill in from Firebase console > Project settings > Your apps > Web app (SDK config).
export const firebaseConfig = {
  apiKey: 'AIzaSyBNrdlj7x8BGSOTiUYgR-TRVa73-qmZzRw',
  projectId: 'framelab-admin',
};

// Optional: restrict the login form to this email (convenience only, the real check is in the rules).
export const adminEmailHint = 'info@framelabweb.it';

// Agendly (separate Firebase project) for the "Collega Agendly" feature.
// Public web identifiers, the same ones shipped in the Agendly app itself.
export const agendlyConfig = {
  apiKey: 'AIzaSyDoUT_ml3eqkE5cREnvTXtxuTJKqSAbFkw',
  projectId: 'agendly-372bf',
};
