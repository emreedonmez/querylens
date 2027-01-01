import { useSyncExternalStore } from 'react';
import translations from './tr.json';
const key = 'querylens:language';
function initial() {
  if (typeof window === 'undefined') return 'en';
  const lang = new URLSearchParams(location.search).get('lang');
  if (lang === 'tr' || lang === 'en') return lang;
  try {
    return localStorage.getItem(key) === 'tr' ? 'tr' : 'en';
  } catch {
    return 'en';
  }
}
let language = initial();
const listeners = new Set<() => void>();
function subscribe(callback: () => void) {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}
export function useLanguage() {
  return useSyncExternalStore(subscribe, () => language);
}
export function setLanguage(lang: 'en' | 'tr') {
  language = lang;
  try {
    localStorage.setItem(key, lang);
  } catch {
    /* Preferences are optional. */
  }
  const url = new URL(location.href);
  url.searchParams.set('lang', lang);
  history.replaceState(history.state, '', url);
  listeners.forEach((fn) => fn());
}
const dictionary: Record<string, string> = translations;
export function tr(english: string, turkish?: string) {
  if (language === 'en') return english;
  return turkish ?? (Object.hasOwn(dictionary, english) ? dictionary[english] : english);
}

export function progressLabel(text: string) {
  const pos = text.lastIndexOf(': ') + 1;
  const prefix = pos ? text.slice(0, pos + 1) : '';
  const status = text.slice(prefix.length);
  const count = /^Measuring read pair (\d+) of (\d+)$/.exec(status);
  return (
    prefix +
    (count ? tr(status, 'Okuma çifti ölçülüyor ' + count[1] + ' / ' + count[2]) : tr(status))
  );
}
