// What the client needs to know about the session and which optional services are configured.
export type StudioEnv = {
  user: { id: string; email: string; name: string | null; plan: string } | null;
  features: { db: boolean; blob: boolean; transcription: boolean; stockClips: boolean };
  // Signed in with DB + Blob: batches are saved to the account; otherwise kept on this device.
  canSave: boolean;
};
