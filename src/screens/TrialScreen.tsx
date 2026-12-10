/**
 * TrialScreen — opens a no-password Business Suite trial from a link
 * (xpressvetmarketplace.com/trial/<code>). No email, no password: the code
 * is exchanged for a session on a private demo business, then the navigator
 * switches into the Business Suite automatically.
 */
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { apiFetch } from '../api/client';
import { setStaffSession } from '../utils/businessSession';
import { useTr } from '../i18n/tr';

export default function TrialScreen({ route }: any) {
  const tr = useTr();
  const code = String(route?.params?.code || '');
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      setError(null);
      try {
        const res = await apiFetch('/api/v1/business/trial/start', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }),
        });
        if (!alive) return;
        if (res.ok && res.body?.data?.token) {
          await setStaffSession({ staffToken: res.body.data.token, staff: res.body.data.staff });
          // On the web, move the address bar off /trial so the Business Suite loads cleanly.
          if (typeof window !== 'undefined' && window.location?.pathname?.startsWith('/trial')) window.location.replace('/Business');
        } else {
          setError(res.body?.message || 'This trial link could not be opened.');
        }
      } catch {
        if (alive) setError('No internet connection. Please check it and try again.');
      }
    })();
    return () => { alive = false; };
  }, [code, tries]);

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>{tr("Xpress Vet · Business Suite")}</Text>
      {error ? (
        <>
          <Text style={styles.err}>{error}</Text>
          <TouchableOpacity style={styles.btn} onPress={() => setTries((n) => n + 1)}><Text style={styles.btnText}>{tr("Try again")}</Text></TouchableOpacity>
        </>
      ) : (
        <>
          <ActivityIndicator size="large" color="#4338CA" />
          <Text style={styles.sub}>{tr("Opening your free trial…")}</Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#F9FAFB' },
  title: { fontSize: 20, fontWeight: '800', color: '#111827', marginBottom: 20 },
  sub: { marginTop: 12, color: '#4B5563' },
  err: { color: '#B91C1C', textAlign: 'center', marginBottom: 16, fontSize: 15 },
  btn: { backgroundColor: '#4338CA', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 10 },
  btnText: { color: '#fff', fontWeight: '700' },
});
