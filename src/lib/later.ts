import 'server-only';
import { after } from 'next/server';

// Runs a task after the response, so its timing tells the visitor nothing. Failures are logged.
export function later(name: string, task: () => Promise<unknown>): void {
  after(async () => {
    try {
      await task();
    } catch (error) {
      console.error(`${name} failed:`, error);
    }
  });
}
