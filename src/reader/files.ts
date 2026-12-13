/** Reads a local file (file:// URI in app-private storage) as base64 using only React Native built-ins. */
export async function readFileBase64(uri: string): Promise<string> {
  const res = await fetch(uri);
  const blob = await res.blob();
  const dataUrl: string = await new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.onerror = () => reject(fr.error ?? new Error('Could not read the file'));
    fr.readAsDataURL(blob);
  });
  const i = dataUrl.indexOf(',');
  if (i < 0) throw new Error('Unexpected file data');
  return dataUrl.slice(i + 1);
}
