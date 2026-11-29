import { File, Paths } from 'expo-file-system';

export function photoUri(filename: string) {
  return new File(Paths.document, filename).uri;
}

export async function copyProfilePhoto(uri: string) {
  const source = new File(uri);
  const extension = /^\.[a-z\d]{1,8}$/i.test(source.extension) ? source.extension : '.jpg';
  const filename = `chronos-avatar-${Date.now()}-${Math.random().toString(36).slice(2)}${extension}`;
  await source.copy(new File(Paths.document, filename));
  return filename;
}

export function discardProfilePhoto(filename?: string) {
  if (!filename) return;
  try {
    const file = new File(Paths.document, filename);
    if (file.exists) file.delete();
  } catch {
    // A stale file does not prevent saving the new profile.
  }
}
