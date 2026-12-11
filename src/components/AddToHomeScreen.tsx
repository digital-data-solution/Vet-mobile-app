/**
 * AddToHomeScreen — puts a page on the phone's home screen like an app (web only).
 *
 * The page passes its own "app card" (web app manifest), so each app opens in
 * the right place: Business Suite → /Business; a pet's record → /pet/<token>.
 * Android/Chrome: an "Install" button (beforeinstallprompt), otherwise the
 * menu steps. iPhone/iPad Safari: Share → "Add to Home Screen" steps (iOS
 * gives no button). Hidden once opened from the home screen, and when closed
 * (remembered on this device).
 */
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTr } from '../i18n/tr';

let deferred: any = null;
const waiters = new Set<() => void>();
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: any) => { e.preventDefault(); deferred = e; waiters.forEach((f) => f()); });
  window.addEventListener('appinstalled', () => { deferred = null; waiters.forEach((f) => f()); });
}

function setTag(selector: string, make: () => HTMLElement, attr: string, value: string) {
  let el = document.head.querySelector(selector) as HTMLElement | null;
  if (!el) { el = make(); document.head.appendChild(el); }
  el.setAttribute(attr, value);
}

/** Point this page's home-screen app at the given app card, name and colour. */
export function useHomeScreenApp(manifestHref: string | null, title: string, themeColor: string) {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined' || !manifestHref) return;
    const link = (rel: string) => () => { const l = document.createElement('link'); l.rel = rel; return l; };
    const meta = (name: string) => () => { const m = document.createElement('meta'); m.setAttribute('name', name); return m; };
    setTag('link[rel="manifest"]', link('manifest'), 'href', manifestHref);
    setTag('link[rel="apple-touch-icon"]', link('apple-touch-icon'), 'href', '/apple-touch-icon.png');
    setTag('meta[name="apple-mobile-web-app-capable"]', meta('apple-mobile-web-app-capable'), 'content', 'yes');
    setTag('meta[name="mobile-web-app-capable"]', meta('mobile-web-app-capable'), 'content', 'yes');
    setTag('meta[name="apple-mobile-web-app-title"]', meta('apple-mobile-web-app-title'), 'content', title);
    setTag('meta[name="theme-color"]', meta('theme-color'), 'content', themeColor);
  }, [manifestHref, title, themeColor]);
}

function platformKind(): 'standalone' | 'ios' | 'android' | 'desktop' {
  const nav: any = navigator;
  if (window.matchMedia?.('(display-mode: standalone)').matches || nav.standalone) return 'standalone';
  const ua = nav.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua) || (ua.includes('Macintosh') && nav.maxTouchPoints > 1)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

export default function AddToHomeScreen({ storageKey, title, text, color = '#4338CA' }: { storageKey: string; title: string; text: string; color?: string }) {
  const tr = useTr();
  const [, bump] = useState(0);
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    try { setHidden(localStorage.getItem(`a2hs:${storageKey}`) === 'closed'); } catch { setHidden(false); }
    const f = () => bump((n) => n + 1); waiters.add(f); return () => { waiters.delete(f); };
  }, [storageKey]);
  if (Platform.OS !== 'web' || typeof window === 'undefined' || hidden) return null;
  const kind = platformKind();
  if (kind === 'standalone' || (kind === 'desktop' && !deferred)) return null;
  const close = () => { try { localStorage.setItem(`a2hs:${storageKey}`, 'closed'); } catch { /* private mode */ } setHidden(true); };
  const install = async () => { const d = deferred; if (!d) return; d.prompt(); const r = await d.userChoice.catch(() => null); deferred = null; if (r?.outcome === 'accepted') close(); else bump((n) => n + 1); };
  return (
    <View style={[st.card, { borderColor: color }]}>
      <Ionicons name="phone-portrait-outline" size={22} color={color} />
      <View style={{ flex: 1 }}>
        <Text style={st.title}>{title}</Text>
        <Text style={st.text}>{text}</Text>
        {deferred ? null : kind === 'ios'
          ? <Text style={st.steps}>{tr('In Safari, tap the Share button (square with an arrow), then "Add to Home Screen".')}</Text>
          : <Text style={st.steps}>{tr('Open the browser menu (⋮), then tap "Add to Home screen" or "Install app".')}</Text>}
        {deferred ? (
          <Pressable style={[st.btn, { backgroundColor: color }]} onPress={install}><Text style={st.btnText}>{tr('Add to home screen')}</Text></Pressable>
        ) : null}
      </View>
      <Pressable onPress={close} hitSlop={10} accessibilityLabel={tr('Close')}><Ionicons name="close" size={20} color="#6B7280" /></Pressable>
    </View>
  );
}

const st = StyleSheet.create({
  card: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', backgroundColor: '#fff', borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 },
  title: { fontWeight: '800', color: '#111827' },
  text: { color: '#374151', fontSize: 13, marginTop: 2 },
  steps: { color: '#6B7280', fontSize: 12, marginTop: 6 },
  btn: { alignSelf: 'flex-start', borderRadius: 8, paddingHorizontal: 14, paddingVertical: 8, marginTop: 8 },
  btnText: { color: '#fff', fontWeight: '800' },
});
