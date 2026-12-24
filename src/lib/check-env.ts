import { getEnv } from './env';

export function exitIfEnvInvalid() {
  try {
    getEnv();
  } catch (error) {
    // Next.js would log this and keep running, unable to answer any request.
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
