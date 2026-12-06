/**
 * tr.ts — translate by the English text itself. Screens write tr('Record a Sale');
 * when the app language has a dictionary entry the translation shows, otherwise
 * the English stays. useTr() re-renders the screen when the language changes.
 */
import { useTranslation } from 'react-i18next';
import i18n from './index';
import AR_TEXT from './locales/arText';

const DICTS: Record<string, Record<string, string>> = { ar: AR_TEXT };

export function tr(text: string, vars?: Record<string, string | number>): string {
  const lang = (i18n.language || 'en').split('-')[0];
  let out = DICTS[lang]?.[text] ?? text;
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
  return out;
}

export function useTr() {
  useTranslation(); // subscribe so a language switch re-renders the screen
  return tr;
}
