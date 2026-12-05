import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * A JSON document on disk, loaded once and kept in memory. Writes are serialized and atomic
 * (write temp file, then rename) so a crash never leaves a half-written file.
 */
export class JsonFile<T> {
  private value: T | null = null;
  private writing: Promise<void> = Promise.resolve();

  constructor(
    private file: string,
    private fallback: () => T,
  ) {}

  async read(): Promise<T> {
    if (this.value === null) {
      try {
        this.value = JSON.parse(await readFile(this.file, 'utf8')) as T;
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
        this.value = this.fallback();
      }
    }
    return this.value;
  }

  async write(value: T): Promise<void> {
    this.value = value;
    this.writing = this.writing.then(async () => {
      await mkdir(path.dirname(this.file), { recursive: true });
      const tmp = `${this.file}.tmp`;
      await writeFile(tmp, JSON.stringify(this.value, null, 2), { mode: 0o600 });
      await rename(tmp, this.file);
    });
    return this.writing;
  }
}
