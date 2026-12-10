/**
 * BusinessUpgradeScreen.tsx
 *
 * Unlocks the Business Suite (unlimited products + sales reps). Same Paystack
 * WebView flow as PracticeUpgradeScreen/BoostListingScreen:
 *   POST /api/v1/business/pay { days } -> authorization_url -> PaystackWebView
 * Status from GET /api/v1/business/status.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { businessFetch } from '../api/client';
import { showAlert } from '../utils/alert';
import { storePaystackCallbacks } from '../utils/paystackCallbackStore';
import { getCurrencySymbol } from '../utils/money';
import { useTr } from '../i18n/tr';

interface Package { days: number; price: number; label: string; }
interface Tier {
  key: string; label: string; blurb?: string;
  maxPatients: number | null; maxProducts: number | null; maxSeats: number | null;
  priceNGN: number | null; priceNGNYear?: number | null;
}
const SELF_SERVE = ['starter', 'clinic', 'hospital'];
const lim = (n: number | null) => (n == null ? 'Unlimited' : n.toLocaleString());
interface Status {
  productCount: number; freeProductLimit: number; atLimit: boolean;
  addonActive: boolean; activeUntil: string | null; daysRemaining: number;
  includedSeats?: number; seatsPaid?: number; staffCount?: number; perSeatPrice?: number;
  planTier?: string; planLabel?: string;
}
interface Props { navigation: any; route?: any; }

export default function BusinessUpgradeScreen({ navigation, route }: Props) {
  const tr = useTr();
  const seatsMode = route?.params?.seats === true;
  const [loading, setLoading]   = useState(true);
  const [paying, setPaying]     = useState<string | null>(null);
  const [tiers, setTiers]       = useState<Tier[]>([]);
  const [packages, setPackages] = useState<Package[]>([]);
  const [benefits, setBenefits] = useState<string[]>([]);
  const [status, setStatus]     = useState<Status | null>(null);
  const [seatQty, setSeatQty]   = useState(1);
  const [buyingSeats, setBuyingSeats] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [priceRes, statusRes] = await Promise.all([
        businessFetch('/api/v1/business/pricing', { method: 'GET' }),
        businessFetch('/api/v1/business/status', { method: 'GET' }),
      ]);
      if (priceRes.ok && priceRes.body?.data) {
        setPackages(priceRes.body.data.packages || []);
        setTiers(priceRes.body.data.tiers || []);
        setBenefits(priceRes.body.data.benefits || []);
      }
      if (statusRes.ok && statusRes.body?.data) setStatus(statusRes.body.data);
    } catch {
      showAlert(tr("Error"), tr("Could not load Business Suite pricing. Please try again."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const onSuccess = useCallback(async (reference: string) => {
    await load();
    showAlert(tr("Unlocked!"), `Payment confirmed (Ref: ${reference}). Your new plan is now active.`);
  }, [load]);

  const openPaystackWebView = useCallback((authorization_url: string, reference: string, amount: number) => {
    const callbackKey = `paystack_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    storePaystackCallbacks(callbackKey, { onSuccess, onCancel: () => {} });
    const params = { authorization_url, reference, amount, callbackKey };
    const parent = navigation.getParent();
    if (typeof parent?.navigate === 'function') parent.navigate('PaystackWebView', params);
    else navigation.navigate('PaystackWebView', params);
  }, [navigation, onSuccess]);

  const buy = async (tier: string, period: 'month' | 'year') => {
    setPaying(`${tier}:${period}`);
    try {
      const res = await businessFetch('/api/v1/business/pay', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tier, period }),
      });
      if (res.ok && res.body?.success) {
        const { authorization_url, reference, amount } = res.body.data;
        setPaying(null);
        openPaystackWebView(authorization_url, reference, amount);
      } else {
        showAlert(tr("Error"), res.body?.message || 'Could not start payment.');
        setPaying(null);
      }
    } catch {
      showAlert(tr("Error"), tr("Please check your connection and try again."));
      setPaying(null);
    }
  };

  const buySeats = async () => {
    setBuyingSeats(true);
    try {
      const res = await businessFetch('/api/v1/business/seats/pay', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ seats: seatQty, days: 30 }),
      });
      if (res.ok && res.body?.success) {
        const { authorization_url, reference, amount } = res.body.data;
        setBuyingSeats(false);
        openPaystackWebView(authorization_url, reference, amount);
      } else {
        showAlert(tr("Error"), res.body?.message || 'Could not start seat payment.');
        setBuyingSeats(false);
      }
    } catch {
      showAlert(tr("Error"), tr("Please check your connection and try again."));
      setBuyingSeats(false);
    }
  };

  const isNaira = getCurrencySymbol() === '₦';

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" color="#4338CA" /></View>;

  // ── Seats purchase mode (from Staff → Add seats) ────────────────────────────
  if (seatsMode) {
    const perSeat  = status?.perSeatPrice ?? 0;
    const included = status?.includedSeats ?? 0;
    const paid     = status?.seatsPaid ?? 0;
    const used     = status?.staffCount ?? 0;
    const estimate = perSeat * seatQty;
    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <Text style={styles.hero}>{tr("Add staff seats")}</Text>
        <Text style={styles.sub}>
          Each staff member with their own login needs a seat. Buy extra seats to grow your team.
        </Text>

        {status && (
          <View style={styles.statusCard}>
            <Text style={styles.statusTitle}>{tr('{a} of {b} seats used', { a: used, b: included + paid })}</Text>
            <Text style={styles.statusText}>
              {included} included{paid > 0 ? ` + ${paid} extra` : ''}. Extra seats are ₦{perSeat.toLocaleString()} each per 30 days.
            </Text>
          </View>
        )}

        <View style={styles.pkgCard}>
          <View style={{ flex: 1 }}>
            <Text style={styles.pkgLabel}>{tr("How many seats?")}</Text>
            <Text style={styles.pkgDays}>₦{perSeat.toLocaleString()} per seat / 30 days</Text>
          </View>
          <View style={styles.stepper}>
            <TouchableOpacity style={styles.stepBtn} onPress={() => setSeatQty((q) => Math.max(1, q - 1))}><Text style={styles.stepBtnText}>−</Text></TouchableOpacity>
            <Text style={styles.stepQty}>{seatQty}</Text>
            <TouchableOpacity style={styles.stepBtn} onPress={() => setSeatQty((q) => Math.min(50, q + 1))}><Text style={styles.stepBtnText}>＋</Text></TouchableOpacity>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.buyBtn, styles.seatBuyBtn, buyingSeats && styles.buyBtnDisabled]}
          disabled={buyingSeats}
          onPress={buySeats}
        >
          {buyingSeats ? <ActivityIndicator color="#fff" /> : <Text style={styles.buyBtnText}>Pay ₦{estimate.toLocaleString()} for {seatQty} seat{seatQty === 1 ? '' : 's'}</Text>}
        </TouchableOpacity>

        <Text style={styles.footNote}>
          Seats are billed separately per 30 days. Final amount is confirmed at checkout.
        </Text>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.hero}>{tr("Business Suite")}</Text>
      <Text style={styles.sub}>
        Track your stock, record every sale, add your sales reps, and see exactly who moved what — your whole shop, in the app.
      </Text>

      {status && (
        <View style={styles.statusCard}>
          <Text style={styles.statusTitle}>
            {status.addonActive ? `${status.planLabel || 'Business Suite'} plan active` : `${status.productCount} of ${status.freeProductLimit} free products used`}
          </Text>
          {status.addonActive ? (
            <Text style={styles.statusText}>{status.daysRemaining} day{status.daysRemaining === 1 ? '' : 's'} remaining. Buy again to extend.</Text>
          ) : status.atLimit ? (
            <Text style={styles.statusText}>{tr("You've reached the free limit — choose a plan below.")}</Text>
          ) : (
            <Text style={styles.statusText}>{status.freeProductLimit - status.productCount} free product slot{status.freeProductLimit - status.productCount === 1 ? '' : 's'} left. Sales reps need an upgrade.</Text>
          )}
        </View>
      )}

      {benefits.length > 0 && (
        <View style={styles.benefits}>
          {benefits.map((b, i) => <Text key={i} style={styles.benefit}>✓  {b}</Text>)}
        </View>
      )}

      {tiers.filter((t) => SELF_SERVE.includes(t.key)).map((t) => {
        const current = status?.addonActive && status?.planTier === t.key;
        const monthly = t.priceNGN ?? 0;
        const yearly = t.priceNGNYear ?? monthly * 12;
        const saving = monthly * 12 - yearly;
        return (
          <View key={t.key} style={[styles.tierCard, current && styles.tierCardCurrent]}>
            <Text style={styles.pkgLabel}>{t.label}{current ? '  · your plan' : ''}</Text>
            {!!t.blurb && <Text style={styles.pkgDays}>{t.blurb}</Text>}
            <Text style={styles.tierLimits}>
              {lim(t.maxPatients)} patients · {lim(t.maxProducts)} products · {lim(t.maxSeats)} staff logins
            </Text>
            {isNaira ? (
              <View style={styles.tierBtns}>
                <TouchableOpacity style={[styles.buyBtn, styles.tierBtn, paying === `${t.key}:month` && styles.buyBtnDisabled]}
                  disabled={paying !== null} onPress={() => buy(t.key, 'month')}>
                  {paying === `${t.key}:month` ? <ActivityIndicator color="#fff" /> : <Text style={styles.buyBtnText}>₦{monthly.toLocaleString()} / month</Text>}
                </TouchableOpacity>
                <TouchableOpacity style={[styles.buyBtn, styles.tierBtn, styles.yearBtn, paying === `${t.key}:year` && styles.buyBtnDisabled]}
                  disabled={paying !== null} onPress={() => buy(t.key, 'year')}>
                  {paying === `${t.key}:year` ? <ActivityIndicator color="#fff" /> : (
                    <Text style={styles.buyBtnText}>₦{yearly.toLocaleString()} / year{saving > 0 ? `
save ₦${saving.toLocaleString()}` : ''}</Text>
                  )}
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        );
      })}

      <View style={styles.tierCard}>
        <Text style={styles.pkgLabel}>{tr("Enterprise")}</Text>
        <Text style={styles.pkgDays}>{tr("Chains and clinics with branches: unlimited patients, products and staff.")}</Text>
        <Text style={styles.tierLimits}>{tr("Price by agreement. Message Xpress Vet on WhatsApp.")}</Text>
      </View>

      {!isNaira && (
        <Text style={styles.footNote}>
          Prices for your country are agreed directly with our team. Please message Xpress Vet on WhatsApp and we will set up your plan.
        </Text>
      )}

      <Text style={styles.footNote}>
        One-off payment, separate from your subscription. Time stacks if you buy again before it runs out.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F9FAFB' },
  content:   { padding: 20, paddingBottom: 40 },
  center:    { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F9FAFB' },
  hero: { fontSize: 24, fontWeight: '900', color: '#111827', marginBottom: 6 },
  sub:  { fontSize: 14, color: '#6B7280', lineHeight: 21, marginBottom: 20 },
  statusCard:  { backgroundColor: '#EEF2FF', borderRadius: 14, padding: 16, marginBottom: 20, borderWidth: 1, borderColor: '#C7D2FE' },
  statusTitle: { fontSize: 16, fontWeight: '800', color: '#3730A3', marginBottom: 4 },
  statusText:  { fontSize: 13, color: '#4338CA' },
  benefits: { marginBottom: 20 },
  benefit:  { fontSize: 14, color: '#374151', marginBottom: 8, fontWeight: '600' },
  pkgCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 14, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#E5E7EB' },
  pkgLabel: { fontSize: 16, fontWeight: '800', color: '#111827' },
  pkgDays:  { fontSize: 13, color: '#6B7280', marginTop: 2 },
  buyBtn:         { backgroundColor: '#4338CA', paddingHorizontal: 20, paddingVertical: 12, borderRadius: 10, minWidth: 96, alignItems: 'center' },
  buyBtnDisabled: { opacity: 0.6 },
  buyBtnText:     { color: '#fff', fontWeight: '900', fontSize: 15 },
  seatBuyBtn:     { paddingVertical: 15, borderRadius: 12, marginTop: 4 },
  stepper:        { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepBtn:        { width: 40, height: 40, borderRadius: 10, backgroundColor: '#EEF2FF', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#C7D2FE' },
  stepBtnText:    { color: '#4338CA', fontSize: 22, fontWeight: '900', marginTop: -2 },
  stepQty:        { fontSize: 20, fontWeight: '900', color: '#111827', minWidth: 28, textAlign: 'center' },
  tierCard: { backgroundColor: '#fff', borderRadius: 14, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#E5E7EB' },
  tierCardCurrent: { borderColor: '#4338CA', borderWidth: 2 },
  tierLimits: { fontSize: 13, color: '#374151', marginTop: 6, fontWeight: '600' },
  tierBtns: { flexDirection: 'row', gap: 10, marginTop: 12, flexWrap: 'wrap' },
  tierBtn: { flex: 1, minWidth: 140 },
  yearBtn: { backgroundColor: '#0F766E' },
  footNote: { fontSize: 12, color: '#9CA3AF', marginTop: 12, lineHeight: 18, textAlign: 'center' },
});
