export function canShareFiles(files) {
  const nav = globalThis.navigator;
  if (!files?.length || !nav?.share || !nav?.canShare) return false;
  try { return Boolean(nav.canShare({ files })); } catch { return false; }
}

export async function shareFiles(files, text) {
  if (!files?.length) throw new Error('Adicione pelo menos uma foto antes de compartilhar.');
  const nav = globalThis.navigator;
  if (!canShareFiles(files)) return { shared: false, fallback: 'download' };
  try {
    await nav.share({ files, title: 'Plano de Chão', text });
    return { shared: true };
  } catch (error) {
    if (error?.name === 'AbortError') return { shared: false, cancelled: true };
    return { shared: false, fallback: 'download', error };
  }
}

export function downloadFile(file) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name || `evidencia-${Date.now()}.jpg`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
