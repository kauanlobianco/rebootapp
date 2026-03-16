async function loadNativeAutosyncBridge() {
  const candidates = [
    '/assets/native-autosync.js',
    '/src/entries/native-autosync.ts',
  ];

  let lastError = null;

  for (const path of candidates) {
    try {
      const mod = await import(path);
      if (mod && typeof mod.installNativeAutosyncBridge === 'function') {
        mod.installNativeAutosyncBridge(window);
      }
      return mod;
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError || new Error('Native autosync bridge unavailable.');
}

window.RebootNativeAutosyncReady = loadNativeAutosyncBridge().catch((error) => {
  console.error('[Reboot][backup] failed to load native autosync bridge', error);
  throw error;
});
