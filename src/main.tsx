import { createRoot } from 'react-dom/client';
import vkBridge from '@vkontakte/vk-bridge';
import { AppConfig } from './AppConfig.tsx';

vkBridge.send('VKWebAppInit');

const APP_VERSION = '2.0.2';
const STORAGE_KEY = 'app_version';
const RELOAD_COUNT_KEY = 'app_reload_count';
const MAX_RELOADS = 3;

// ✅ Правильное получение числа из localStorage
let reloadCount = 0;
const savedCount = localStorage.getItem(RELOAD_COUNT_KEY);
if (savedCount !== null) {
    reloadCount = parseInt(savedCount, 10);
    if (isNaN(reloadCount)) reloadCount = 0; // Защита от NaN
}

const savedVersion = localStorage.getItem(STORAGE_KEY);

if (savedVersion !== APP_VERSION && reloadCount < MAX_RELOADS) {
    // ✅ Сохраняем число как строку
    localStorage.setItem(STORAGE_KEY, APP_VERSION);
    localStorage.setItem(RELOAD_COUNT_KEY, String(reloadCount + 1));
    window.location.reload();
} else if (reloadCount >= MAX_RELOADS) {
    console.error('Слишком много перезагрузок');
    localStorage.removeItem(RELOAD_COUNT_KEY);
}

createRoot(document.getElementById('root')!).render(<AppConfig />);

if (import.meta.env.MODE === 'development') {
  import('./eruda.ts');
}
