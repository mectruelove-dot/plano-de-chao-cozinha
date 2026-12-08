export function canShareFiles(files) {
  return Boolean(files?.length && navigator.share && navigator.canShare && navigator.canShare({ files }));
}

export async function shareFiles(files, text) {
  if (!files?.length) throw new Error('Adicione pelo menos uma foto antes de compartilhar.');
  if (!canShareFiles(files)) return { shared: false, fallback: 'download' };
  try {
    await navigator.share({ files, title: 'Evidências da rota', text });
    return { shared: true };
  } catch (error) {
    if (error?.name === 'AbortError') return { shared: false, cancelled: true };
    return { shared: false, fallback: 'download', error };
  }
}

export function downloadFiles(files) {
  for (const file of files) {
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name || `evidencia-${Date.now()}.jpg`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
}
