import { settingsFromRows, type Settings } from '../domain/settings';
import type { Db } from './db';

export async function loadSettings(db: Db): Promise<Settings> {
  return settingsFromRows(await db.query<{ key: string; value: string }>('select key, value from settings'));
}
