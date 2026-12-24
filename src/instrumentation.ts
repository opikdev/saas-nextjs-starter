export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { exitIfEnvInvalid } = await import('./lib/check-env');
    exitIfEnvInvalid();
  }
}
