// Loads .env.local for local script runs, without overriding real env vars
// already set by the shell (local exports) or the platform (Netlify build
// environment), so the same script works unchanged in both places.
import { readFile } from 'node:fs/promises'
import path from 'node:path'

export async function loadEnv() {
  const env = { ...process.env }
  try {
    const text = await readFile(path.join(process.cwd(), '.env.local'), 'utf8')
    for (const line of text.split('\n')) {
      const match = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/)
      if (match && !(match[1] in env)) env[match[1]] = match[2].trim()
    }
  } catch {
    // no .env.local — fine on a platform that sets real env vars instead
  }
  return env
}
