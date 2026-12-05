import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ActivityIndicator,
  ScrollView,
  Platform,
  Share,
  TextInput,
  TouchableOpacity,
  Linking,
} from 'react-native';
import { showAlert } from '../utils/alert';
import { getCurrentUser } from '../api/supabase';
import { apiFetch } from '../api/client';
import { useAuth } from '../navigation';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import ProfileImageUploader from '../components/ProfileImageUploader';
import LanguagePicker from '../components/LanguagePicker';
import { clearOfflineCacheForCurrentActor } from '../utils/offlineCache';

type Props = {
  navigation: NativeStackNavigationProp<any>;
};

const ROLE_LABELS: Record<string, string> = {
  vet:                'Veterinarian',
  kennel_owner:       'Kennel Owner',
  shop_owner:         'Shop Owner',
  pet_owner:          'Pet Owner',
  user:               'Pet Owner',
  groomer:            'Groomer',
  trainer:            'Pet Trainer',
  pet_sitter:         'Pet Sitter',
  pet_transport:      'Pet Transport',
  cremation_service:  'Cremation Service',
  agro_vet_supplier:  'Agro-Vet Supplier',
  insurance_provider: 'Insurance Provider',
  pet_pharmacy:       'Pet Pharmacy',
  rescue_center:      'Rescue Center',
  pet_hotel:          'Pet Hotel',
  farm:               'Farm',
};

interface SubscriptionInfo {
  plan:          string;
  status:        string;
  amount:        number;
  expiresAt:     string;
  daysRemaining: number;
  isActive:      boolean;
  accountType:   'user' | 'professional';
}

// ─────────────────────────────────────────────────────────────────────────────
// HELPER
// ─────────────────────────────────────────────────────────────────────────────
function goToSubscription(navigation: any) {
  try {
    const parent = navigation.getParent();
    if (parent) {
      parent.navigate('SubscriptionScreen');
    } else {
      navigation.navigate('SubscriptionScreen');
    }
  } catch {
    navigation.navigate('SubscriptionScreen');
  }
}

function goToBoost(navigation: any) {
  try {
    const parent = navigation.getParent();
    if (parent) {
      parent.navigate('BoostListing');
    } else {
      navigation.navigate('BoostListing');
    }
  } catch {
    navigation.navigate('BoostListing');
  }
}

function goToPracticeRecords(navigation: any) {
  try {
    const parent = navigation.getParent();
    if (parent) {
      parent.navigate('PracticeRecords');
    } else {
      navigation.navigate('PracticeRecords');
    }
  } catch {
    navigation.navigate('PracticeRecords');
  }
}

function goToBusiness(navigation: any) {
  try {
    const parent = navigation.getParent();
    if (parent) {
      parent.navigate('Business');
    } else {
      navigation.navigate('Business');
    }
  } catch {
    navigation.navigate('Business');
  }
}

function goToWallet(navigation: any) {
  try {
    const parent = navigation.getParent();
    if (parent) {
      parent.navigate('Wallet');
    } else {
      navigation.navigate('Wallet');
    }
  } catch {
    navigation.navigate('Wallet');
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Professional stats mini-card
// ─────────────────────────────────────────────────────────────────────────────
function ProfStats() {
  const [stats, setStats] = useState<{
    profileViews: number;
    contactTaps: { total: number; phone: number; whatsapp: number; email: number };
    rating: number;
    reviewCount: number;
  } | null>(null);

  useEffect(() => {
    apiFetch('/api/v1/professionals/me/stats', { method: 'GET' })
      .then(res => { if (res.ok && res.body?.success) setStats(res.body.data); })
      .catch(() => {});
  }, []);

  if (!stats) return null;

  const items = [
    { label: 'Profile Views', value: stats.profileViews, icon: '👁' },
    { label: 'Contact Taps', value: stats.contactTaps.total, icon: '📞' },
    { label: 'Avg Rating',   value: stats.rating > 0 ? stats.rating.toFixed(1) : '—', icon: '⭐' },
    { label: 'Reviews',      value: stats.reviewCount, icon: '💬' },
  ];

  return (
    <View style={styles.statsCard}>
      <Text style={styles.statsTitle}>Your Listing Performance</Text>
      <View style={styles.statsGrid}>
        {items.map(({ label, value, icon }) => (
          <View key={label} style={styles.statItem}>
            <Text style={styles.statIcon}>{icon}</Text>
            <Text style={styles.statValue}>{value}</Text>
            <Text style={styles.statLabel}>{label}</Text>
          </View>
        ))}
      </View>
      {stats.contactTaps.total > 0 && (
        <View style={styles.tapBreakdown}>
          <Text style={styles.tapBreakdownText}>
            📲 {stats.contactTaps.phone} calls · 💬 {stats.contactTaps.whatsapp} WhatsApp · ✉️ {stats.contactTaps.email} email
          </Text>
        </View>
      )}
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT
// ─────────────────────────────────────────────────────────────────────────────
export default function ProfileScreen({ navigation }: Props) {
  const { signOut, isAuthenticated } = useAuth();
  const [user,                 setUser]                 = useState<any>(null);
  const [loading,              setLoading]              = useState(true);
  const [loggingOut,           setLoggingOut]           = useState(false);
  const [subscription,         setSubscription]         = useState<SubscriptionInfo | null>(null);
  const [subLoading,           setSubLoading]           = useState(false);
  const [referralCode,         setReferralCode]         = useState<string | null>(null);
  const [referralLink,         setReferralLink]         = useState('');
  const [referralRewards,      setReferralRewards]      = useState(0);
  const [shareMessage,         setShareMessage]         = useState('');
  const [referralLoading,      setReferralLoading]      = useState(false);
  const [editMode,             setEditMode]             = useState(false);
  const [editName,             setEditName]             = useState('');
  const [editPhone,            setEditPhone]            = useState('');
  const [editBio,              setEditBio]              = useState('');
  const [saving,               setSaving]               = useState(false);

  const fetchUser = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await getCurrentUser();
      if (data?.user) {
        try {
          const res = await apiFetch('/api/auth/me', { method: 'GET' });
          if (res.ok && res.body?.user) {
            setUser({
              ...data.user,
              ...res.body.user,
              user_metadata: data.user.user_metadata || {},
            });
          } else {
            setUser({ ...data.user, user_metadata: data.user.user_metadata || {} });
          }
        } catch {
          setUser({ ...data.user, user_metadata: data.user.user_metadata || {} });
        }
      } else {
        setUser(null);
      }
    } catch (error) {
      console.error('Error fetching user:', error);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchSubscription = useCallback(async () => {
    setSubLoading(true);
    try {
      const res = await apiFetch('/api/subscriptions/me', { method: 'GET' });
      setSubscription(res.ok && res.body?.data ? res.body.data : null);
    } catch {
      setSubscription(null);
    } finally {
      setSubLoading(false);
    }
  }, []);

  const fetchReferralInfo = useCallback(async () => {
    setReferralLoading(true);
    try {
      const res = await apiFetch('/api/auth/referral-info', { method: 'GET' });
      if (res.ok && res.body?.data) {
        setReferralCode(res.body.data.referralCode ?? null);
        setReferralLink(res.body.data.referralLink ?? '');
        setReferralRewards(res.body.data.referralRewardsEarned ?? 0);
        setShareMessage(res.body.data.shareMessage ?? '');
      }
    } catch {
      // silent — referral info is non-critical
    } finally {
      setReferralLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUser();
    fetchSubscription();
    fetchReferralInfo();
  }, [fetchUser, fetchSubscription, fetchReferralInfo]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      if (!isAuthenticated) return;
      fetchUser();
      fetchSubscription();
      fetchReferralInfo();
    });
    return unsubscribe;
  }, [navigation, fetchUser, fetchSubscription, fetchReferralInfo, isAuthenticated]);

  const handleImageUploadSuccess = useCallback((newUrl: string) => {
    setUser((prev: any) => prev ? { ...prev, profileImage: newUrl } : prev);
  }, []);

  const openEditMode = useCallback(() => {
    setEditName(getUserDisplayName() === 'Anonymous User' ? '' : getUserDisplayName());
    setEditPhone(user?.phone ?? user?.user_metadata?.phone ?? '');
    setEditBio(user?.bio ?? '');
    setEditMode(true);
  }, [user]);

  const saveProfile = useCallback(async () => {
    setSaving(true);
    try {
      const body: Record<string, string> = {};
      const currentName = getUserDisplayName() === 'Anonymous User' ? '' : getUserDisplayName();
      if (editName.trim() && editName.trim() !== currentName) body.name = editName.trim();
      if (editPhone.trim() !== (user?.phone ?? user?.user_metadata?.phone ?? '')) body.phone = editPhone.trim();
      if (editBio.trim() !== (user?.bio ?? '')) body.bio = editBio.trim();
      if (Object.keys(body).length === 0) { setEditMode(false); return; }
      const res = await apiFetch('/api/auth/update-profile', { method: 'PUT', body: JSON.stringify(body) });
      if (res.ok) {
        setUser((prev: any) => prev ? { ...prev, ...body } : prev);
        setEditMode(false);
        showAlert('Saved!', 'Your profile has been updated.');
      } else {
        showAlert('Error', res.body?.message || 'Failed to save profile.');
      }
    } catch {
      showAlert('Error', 'Network error. Please try again.');
    } finally {
      setSaving(false);
    }
  }, [editName, editPhone, editBio, user]);

  const handleCopyLink = useCallback(async () => {
    const toCopy = referralLink || referralCode || '';
    if (!toCopy) return;
    try {
      if (Platform.OS === 'web') {
        await (navigator as any).clipboard.writeText(toCopy);
        showAlert('Link copied!', 'Send it to anyone — they land straight on the sign-up page with your code pre-filled.');
      } else {
        await Share.share({
          message: toCopy,
          title: 'My Xpress Vet referral link',
        });
      }
    } catch {
      showAlert('Your Link', toCopy);
    }
  }, [referralLink, referralCode]);

  const handleShare = useCallback(async () => {
    if (!shareMessage) return;
    try {
      if (Platform.OS === 'web' && typeof (navigator as any).share === 'function' && referralLink) {
        // Use the native Web Share API when available — gives a proper share card with URL
        await (navigator as any).share({
          title: 'Join me on Xpress Vet 🐾',
          text: `Use my referral code ${referralCode} to sign up`,
          url: referralLink,
        });
      } else if (Platform.OS === 'web') {
        // Fallback: copy to clipboard
        try {
          await (navigator as any).clipboard.writeText(shareMessage);
          showAlert('Copied!', 'Paste and send this to anyone to invite them.');
        } catch {
          showAlert('Invite Text', shareMessage);
        }
      } else {
        await Share.share({
          message: shareMessage,
          title: 'Join Xpress Vet',
          url: referralLink || undefined,
        } as any);
      }
    } catch {
      /* user dismissed the share sheet — no action needed */
    }
  }, [shareMessage, referralLink, referralCode]);

  // ─── Logout ────────────────────────────────────────────────────────────────
  const handleLogout = () => {
    const doLogout = async () => {
      setLoggingOut(true);
      try {
        // Clear this account's cached offline data BEFORE the session goes
        // away — clearing relies on still knowing who's signed in.
        await clearOfflineCacheForCurrentActor();
        await AsyncStorage.removeItem('access_token');
        await signOut();
        navigation.reset({ index: 0, routes: [{ name: 'Auth' }] });
      } catch {
        showAlert('Error', 'Failed to log out. Please try again.');
      } finally {
        setLoggingOut(false);
      }
    };

    if (Platform.OS === 'web') {
      // eslint-disable-next-line no-alert
      if ((window as any).confirm('Are you sure you want to log out?')) doLogout();
    } else {
      showAlert('Log Out', 'Are you sure you want to log out?', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Log Out', style: 'destructive', onPress: doLogout },
      ]);
    }
  };

  // ─── Cancel subscription ───────────────────────────────────────────────────
  const handleCancelSubscription = () => {
    const doCancel = async () => {
      try {
        const res = await apiFetch('/api/subscriptions/cancel', { method: 'DELETE' });
        if (res.ok) {
          showAlert('Subscription Cancelled', res.body?.message || 'Your subscription has been cancelled.');
          fetchSubscription();
        } else {
          showAlert('Error', res.body?.message || 'Failed to cancel subscription.');
        }
      } catch {
        showAlert('Error', 'Failed to cancel subscription. Please try again.');
      }
    };

    if (Platform.OS === 'web') {
      if ((window as any).confirm('Cancel your subscription? You will retain access until the end of your billing period.')) {
        doCancel();
      }
    } else {
      showAlert(
        'Cancel Subscription',
        'Are you sure you want to cancel? You will retain access until the end of your billing period.',
        [
          { text: 'Keep Subscription', style: 'cancel' },
          { text: 'Cancel', style: 'destructive', onPress: doCancel },
        ],
      );
    }
  };

  // ─── Display helpers ───────────────────────────────────────────────────────
  const getUserDisplayName = () => {
    if (!user) return 'Anonymous User';
    const name =
      user.full_name ??
      user.name ??
      user.user_metadata?.full_name ??
      user.user_metadata?.name ??
      user.email?.split('@')[0] ??
      user.phone;
    return name?.trim() || 'Anonymous User';
  };

  const getUserPhone = () => user?.phone ?? user?.user_metadata?.phone ?? 'Not provided';
  const getUserEmail = () => user?.email ?? user?.user_metadata?.email ?? 'Not provided';

  const PROF_ROLES = new Set([
    'vet', 'kennel_owner',
    'groomer', 'trainer', 'pet_sitter',
    'pet_transport', 'cremation_service', 'agro_vet_supplier', 'insurance_provider',
    'pet_pharmacy', 'rescue_center', 'pet_hotel', 'farm',
  ]);
  const isProfessional = PROF_ROLES.has(user?.role ?? '');
  const isShopOwner    = user?.role === 'shop_owner';
  const isVet          = user?.role === 'vet';
  const roleLabel      = ROLE_LABELS[user?.role] ?? 'User';

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#E8610A" />
        <Text style={styles.loadingText}>Loading profile...</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.container}
      showsVerticalScrollIndicator={false}
    >
      {/* ── Avatar & name ───────────────────────────────────────────────── */}
      <View style={styles.avatarSection}>
        <ProfileImageUploader
          currentImageUrl={user?.profileImage ?? user?.user_metadata?.profileImage ?? null}
          onUploadSuccess={handleImageUploadSuccess}
        />

        {(user?.role === 'pet_owner' || user?.role === 'user') && (
          <Text style={styles.uploadHint}>
            Tap the photo to change your profile picture.
          </Text>
        )}
        {(isShopOwner || isVet || user?.role === 'kennel_owner') && (
          <Text style={styles.uploadHint}>
            This picture is also your logo on receipts, invoices, statements and case summaries, unless you upload a different logo in Business Suite → Receipt Settings.
          </Text>
        )}

        <Text style={styles.userName}>{getUserDisplayName()}</Text>
        <View style={styles.roleBadge}>
          <Text style={styles.roleBadgeText}>{roleLabel}</Text>
        </View>
      </View>

      {/* ── Profile completion bar ──────────────────────────────────────── */}
      {(() => {
        const checks = [
          getUserDisplayName() !== 'Anonymous User',
          !!(user?.profileImage || user?.user_metadata?.profileImage),
          !!(user?.phone || user?.user_metadata?.phone),
          !!(user?.email && user?.isVerified),
          !!(subscription?.isActive),
        ];
        const score = checks.filter(Boolean).length;
        const pct = Math.round((score / checks.length) * 100);
        if (pct === 100) return null;
        const labels = ['Set your name', 'Add a profile photo', 'Add your phone number', 'Verify your email', 'Get a subscription'];
        const missing = labels.filter((_, i) => !checks[i]);
        return (
          <View style={styles.completionCard}>
            <View style={styles.completionHeader}>
              <Text style={styles.completionTitle}>Profile {pct}% complete</Text>
              <Text style={styles.completionPct}>{score}/{checks.length}</Text>
            </View>
            <View style={styles.completionBarBg}>
              <View style={[styles.completionBarFill, { width: `${pct}%` as any }]} />
            </View>
            {missing.slice(0, 2).map((item) => (
              <Text key={item} style={styles.completionTip}>• {item}</Text>
            ))}
          </View>
        );
      })()}

      {/* ── Subscription card ───────────────────────────────────────────── */}
      {subLoading ? (
        <View style={styles.infoCard}>
          <ActivityIndicator size="small" color="#E8610A" />
        </View>
      ) : subscription ? (
        <View style={[
          styles.subscriptionCard,
          subscription.isActive ? styles.subscriptionCardActive : styles.subscriptionCardInactive,
        ]}>
          <View style={styles.subscriptionHeader}>
            <View>
              <Text style={styles.subscriptionLabel}>SUBSCRIPTION</Text>
              <Text style={styles.subscriptionPlan}>
                {(subscription.plan ?? 'Free').replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}
              </Text>
              <Text style={styles.subscriptionAmount}>
                ₦{(subscription.amount ?? 0).toLocaleString()}/month
              </Text>
            </View>
            <View style={[
              styles.statusBadge,
              subscription.isActive ? styles.statusBadgeActive : styles.statusBadgeInactive,
            ]}>
              <Text style={[
                styles.statusText,
                subscription.isActive ? styles.statusTextActive : styles.statusTextInactive,
              ]}>
                {(subscription.status ?? 'inactive').toUpperCase()}
              </Text>
            </View>
          </View>

          {subscription.isActive ? (
            <View style={styles.subscriptionDetails}>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Expires in:</Text>
                <Text style={styles.detailValue}>{subscription.daysRemaining} days</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Renewal date:</Text>
                <Text style={styles.detailValue}>
                  {subscription.expiresAt
                    ? new Date(subscription.expiresAt).toLocaleDateString('en-NG', {
                        day: 'numeric', month: 'long', year: 'numeric',
                      })
                    : 'N/A'}
                </Text>
              </View>
            </View>
          ) : (
            <Text style={styles.expiredText}>
              {subscription.expiresAt
                ? `Expired on ${new Date(subscription.expiresAt).toLocaleDateString('en-NG')}`
                : 'No active subscription'}
            </Text>
          )}

          {subscription.isActive && (
            <Pressable
              style={({ pressed }) => [styles.cancelButton, pressed && { opacity: 0.7 }]}
              onPress={handleCancelSubscription}
            >
              <Text style={styles.cancelButtonText}>Cancel Subscription</Text>
            </Pressable>
          )}
        </View>
      ) : (
        <View style={styles.noSubscriptionCard}>
          <Text style={styles.noSubEmoji}>⭐</Text>
          <Text style={styles.noSubTitle}>No Active Subscription</Text>
          <Text style={styles.noSubText}>
            Subscribe to unlock all features and unlimited access
          </Text>
          <Pressable
            style={({ pressed }) => [styles.subscribeNowButton, pressed && { opacity: 0.7 }]}
            onPress={() => goToSubscription(navigation)}
          >
            <Text style={styles.subscribeNowText}>View Plans</Text>
          </Pressable>
        </View>
      )}

      {/* ── Wallet CTA (everyone) ───────────────────────────────────────── */}
      {user && (
        <Pressable style={styles.walletCard} onPress={() => goToWallet(navigation)}>
          <View style={{ flex: 1 }}>
            <Text style={styles.walletTitle}>💰 My Wallet</Text>
            <Text style={styles.walletText}>
              Add money, pay providers securely with escrow, and withdraw your earnings.
            </Text>
          </View>
          <Text style={styles.walletArrow}>›</Text>
        </Pressable>
      )}

      {/* ── Practice Records CTA (vets only) ───────────────────────────── */}
      {isVet && (
        <Pressable style={styles.practiceCard} onPress={() => goToPracticeRecords(navigation)}>
          <View style={{ flex: 1 }}>
            <Text style={styles.practiceTitle}>🩺 Practice Records</Text>
            <Text style={styles.practiceText}>
              Clients, patients, treatment history and vaccination reminders — your practice, in the app.
            </Text>
          </View>
          <Text style={styles.practiceArrow}>›</Text>
        </Pressable>
      )}

      {/* ── Business Suite CTA (shops, vets, kennels) ───────────────────── */}
      {(isShopOwner || isVet || user?.role === 'kennel_owner') && (
        <Pressable style={styles.businessCard} onPress={() => goToBusiness(navigation)}>
          <View style={{ flex: 1 }}>
            <Text style={styles.businessTitle}>🏪 Business Suite</Text>
            <Text style={styles.businessText}>
              Track stock, record sales, add your reps and see who moved every unit — your shop, in the app.
            </Text>
          </View>
          <Text style={styles.businessArrow}>›</Text>
        </Pressable>
      )}

      {/* ── Professional stats card ─────────────────────────────────────── */}
      {isProfessional && <ProfStats />}

      {/* ── Boost listing CTA (professionals + shop owners) ─────────────── */}
      {(isProfessional || isShopOwner) && (
        <Pressable style={styles.boostCard} onPress={() => goToBoost(navigation)}>
          <View style={{ flex: 1 }}>
            <Text style={styles.boostTitle}>🚀 Boost Your Listing</Text>
            <Text style={styles.boostText}>
              Jump to the top of search results and get a Featured badge — from ₦1,500.
            </Text>
          </View>
          <Text style={styles.boostArrow}>›</Text>
        </Pressable>
      )}

      {/* ── Account info ────────────────────────────────────────────────── */}
      {user && (
        <View style={styles.infoCard}>
          <View style={styles.infoCardHeader}>
            <Text style={[styles.cardTitle, { marginBottom: 0 }]}>Account Information</Text>
            {!editMode && (
              <TouchableOpacity style={styles.editProfileBtn} onPress={openEditMode} activeOpacity={0.8}>
                <Text style={styles.editProfileBtnText}>✏️ Edit</Text>
              </TouchableOpacity>
            )}
          </View>

          {editMode ? (
            <>
              <Text style={styles.editFieldLabel}>Full Name</Text>
              <TextInput
                style={styles.editFieldInput}
                value={editName}
                onChangeText={setEditName}
                placeholder="Your full name"
                placeholderTextColor="#9CA3AF"
                autoCapitalize="words"
              />
              <Text style={styles.editFieldLabel}>Phone Number</Text>
              <TextInput
                style={styles.editFieldInput}
                value={editPhone}
                onChangeText={setEditPhone}
                placeholder="e.g. 08012345678"
                placeholderTextColor="#9CA3AF"
                keyboardType="phone-pad"
              />
              <Text style={styles.editFieldLabel}>Bio <Text style={styles.editFieldHint}>(optional, max 500 chars)</Text></Text>
              <TextInput
                style={[styles.editFieldInput, styles.editFieldTextArea]}
                value={editBio}
                onChangeText={setEditBio}
                placeholder="Tell pet owners a bit about yourself..."
                placeholderTextColor="#9CA3AF"
                multiline
                numberOfLines={3}
                maxLength={500}
              />
              <View style={styles.editActionsRow}>
                <TouchableOpacity style={styles.editCancelBtn} onPress={() => setEditMode(false)} activeOpacity={0.8}>
                  <Text style={styles.editCancelBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.editSaveBtn} onPress={saveProfile} activeOpacity={0.85} disabled={saving}>
                  {saving ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.editSaveBtnText}>Save Changes</Text>}
                </TouchableOpacity>
              </View>
            </>
          ) : (
            <>
              <InfoRow icon="👤" label="Name"    value={getUserDisplayName()} />
              <InfoRow icon="📞" label="Phone"   value={getUserPhone()} />
              <InfoRow icon="✉️" label="Email"   value={getUserEmail()} />
              {user?.bio ? <InfoRow icon="📝" label="Bio" value={user.bio} /> : null}
              <InfoRow icon="🏷️" label="Role"   value={roleLabel} />
              <InfoRow icon="🆔" label="User ID" value={`${(user.id ?? user._id ?? '').slice(0, 16)}…`} />
            </>
          )}
        </View>
      )}

      {/* ── Referrals ───────────────────────────────────────────────────── */}
      {user && (
        <View style={styles.referralCard}>
          <Text style={styles.cardTitle}>Refer &amp; Earn</Text>
          <Text style={styles.referralDescription}>
            Share your code — you earn a free month every time a friend subscribes.
          </Text>
          {referralLoading ? (
            <ActivityIndicator size="small" color="#E8610A" style={{ marginVertical: 12 }} />
          ) : referralCode ? (
            <>
              <View style={styles.referralCodeBox}>
                <Text style={styles.referralCodeLabel}>YOUR CODE</Text>
                <Text selectable style={styles.referralCodeText}>{referralCode}</Text>
              </View>
              {referralLink ? (
                <View style={styles.referralLinkBox}>
                  <Text style={styles.referralLinkLabel}>REFERRAL LINK</Text>
                  <Text selectable numberOfLines={1} style={styles.referralLinkText}>{referralLink}</Text>
                  <Text style={styles.referralLinkHint}>
                    Anyone who opens this link goes straight to sign-up with your code pre-filled
                  </Text>
                </View>
              ) : null}
              <Text style={styles.referralRewardsText}>
                🎁 Rewards earned: {referralRewards} month{referralRewards !== 1 ? 's' : ''}
              </Text>
              <View style={styles.referralBtnRow}>
                <Pressable
                  style={({ pressed }) => [styles.copyButton, { flex: 1 }, pressed && { opacity: 0.8 }]}
                  onPress={handleCopyLink}
                >
                  <Text style={styles.copyButtonText}>Copy Link</Text>
                </Pressable>
                <Pressable
                  style={({ pressed }) => [styles.shareButton, { flex: 1 }, pressed && { opacity: 0.8 }]}
                  onPress={handleShare}
                >
                  <Text style={styles.shareButtonText}>Share Invite</Text>
                </Pressable>
              </View>
            </>
          ) : null}
        </View>
      )}

      {/* ── Quick links ─────────────────────────────────────────────────── */}
      <View style={styles.quickLinksCard}>
        <Text style={styles.cardTitle}>Quick Links</Text>
        <TouchableOpacity style={styles.quickLinkRow} onPress={() => navigation.getParent()?.navigate('Favorites') ?? navigation.navigate('Favorites')} activeOpacity={0.8}>
          <Text style={styles.quickLinkIcon}>❤️</Text>
          <Text style={styles.quickLinkText}>My Saved Favourites</Text>
          <Text style={styles.quickLinkArrow}>›</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.quickLinkRow} onPress={() => navigation.navigate('Professionals')} activeOpacity={0.8}>
          <Text style={styles.quickLinkIcon}>👨‍⚕️</Text>
          <Text style={styles.quickLinkText}>Browse Professionals</Text>
          <Text style={styles.quickLinkArrow}>›</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.quickLinkRow} onPress={() => navigation.getParent()?.navigate('Support') ?? navigation.navigate('Support')} activeOpacity={0.8}>
          <Text style={styles.quickLinkIcon}>💬</Text>
          <Text style={styles.quickLinkText}>Contact Support</Text>
          <Text style={styles.quickLinkArrow}>›</Text>
        </TouchableOpacity>
      </View>

      {/* ── Professional tools ──────────────────────────────────────────── */}
      {isProfessional && (
        <View style={styles.actionsCard}>
          <Text style={styles.cardTitle}>Professional Tools</Text>
          <MenuButton
            emoji="✏️"
            label="Edit Business Info"
            onPress={() => navigation.navigate('ProfessionalOnboarding')}
          />
          <MenuButton
            emoji="⭐"
            label="Manage Subscription"
            onPress={() => goToSubscription(navigation)}
            tint="#F59E0B"
          />
          {isVet && (
            <MenuButton
              emoji="✅"
              label="Verification Status"
              onPress={() => navigation.navigate('VetVerification')}
              tint="#10B981"
            />
          )}
        </View>
      )}

      {/* ── Shop tools ──────────────────────────────────────────────────── */}
      {isShopOwner && (
        <View style={styles.actionsCard}>
          <Text style={styles.cardTitle}>Shop Tools</Text>
          <MenuButton
            emoji="✏️"
            label="Edit Shop Info"
            onPress={() => navigation.navigate('ShopOnboarding')}
          />
          <MenuButton
            emoji="⭐"
            label="Manage Subscription"
            onPress={() => goToSubscription(navigation)}
            tint="#F59E0B"
          />
        </View>
      )}

      {/* ── Register a business ─────────────────────────────────────────── */}
      <View style={styles.actionsCard}>
        <Text style={styles.cardTitle}>Register a Business</Text>
        <MenuButton
          emoji="👨‍⚕️"
          label="Register as Veterinarian"
          onPress={() => navigation.navigate('ProfessionalOnboarding', { role: 'vet' })}
          tint="#2563EB"
        />
        <MenuButton
          emoji="🐕"
          label="Register Your Kennel"
          onPress={() => navigation.navigate('KennelOnboarding')}
          tint="#10B981"
        />
        <MenuButton
          emoji="🛒"
          label="Register Your Pet Shop"
          onPress={() => navigation.navigate('ShopOnboarding')}
          tint="#F97316"
        />
        <MenuButton
          emoji="✂️"
          label="Register as Groomer"
          onPress={() => navigation.navigate('ProfessionalOnboarding', { role: 'groomer' })}
          tint="#DB2777"
        />
        <MenuButton
          emoji="🎓"
          label="Register as Pet Trainer"
          onPress={() => navigation.navigate('ProfessionalOnboarding', { role: 'trainer' })}
          tint="#059669"
        />
        <MenuButton
          emoji="🏠"
          label="Register as Pet Sitter"
          onPress={() => navigation.navigate('ProfessionalOnboarding', { role: 'pet_sitter' })}
          tint="#D97706"
        />
        <MenuButton
          emoji="🚐"
          label="Register Pet Transport"
          onPress={() => navigation.navigate('ProfessionalOnboarding', { role: 'pet_transport' })}
          tint="#0891B2"
        />
        <MenuButton
          emoji="🕊️"
          label="Register Cremation Service"
          onPress={() => navigation.navigate('ProfessionalOnboarding', { role: 'cremation_service' })}
          tint="#64748B"
        />
        <MenuButton
          emoji="🌾"
          label="Register Agro-Vet Store"
          onPress={() => navigation.navigate('ProfessionalOnboarding', { role: 'agro_vet_supplier' })}
          tint="#65A30D"
        />
        <MenuButton
          emoji="🛡️"
          label="Register Insurance Provider"
          onPress={() => navigation.navigate('ProfessionalOnboarding', { role: 'insurance_provider' })}
          tint="#7C3AED"
        />
        <MenuButton
          emoji="💊"
          label="Register Pet Pharmacy"
          onPress={() => navigation.navigate('ProfessionalOnboarding', { role: 'pet_pharmacy' })}
          tint="#0891B2"
        />
        <MenuButton
          emoji="🐾"
          label="Register Rescue Center"
          onPress={() => navigation.navigate('ProfessionalOnboarding', { role: 'rescue_center' })}
          tint="#EA580C"
        />
        <MenuButton
          emoji="🏨"
          label="Register Pet Hotel"
          onPress={() => navigation.navigate('ProfessionalOnboarding', { role: 'pet_hotel' })}
          tint="#0D9488"
        />
        <MenuButton
          emoji="🐐"
          label="Register Your Farm"
          onPress={() => navigation.navigate('ProfessionalOnboarding', { role: 'farm' })}
          tint="#92400E"
        />
      </View>

      {/* ── Stay updated ────────────────────────────────────────────────── */}
      <View style={styles.actionsCard}>
        <Text style={styles.cardTitle}>Stay Updated</Text>
        <MenuButton
          emoji="📢"
          label="Join our Telegram Channel"
          onPress={() => Linking.openURL('https://t.me/XpressVetListings')}
          tint="#229ED9"
        />
      </View>

      {/* ── Language ────────────────────────────────────────────────────── */}
      <View style={styles.actionsCard}>
        <LanguagePicker />
      </View>

      {/* ── Legal & Support ─────────────────────────────────────────────── */}
      <View style={styles.actionsCard}>
        <Text style={styles.cardTitle}>Legal &amp; Support</Text>
        <MenuButton
          emoji="🔒"
          label="Privacy Policy"
          onPress={() => navigation.navigate('PrivacyPolicy')}
          tint="#6B7280"
        />
        <MenuButton
          emoji="📋"
          label="Terms &amp; Conditions"
          onPress={() => navigation.navigate('Terms')}
          tint="#6B7280"
        />
        <MenuButton
          emoji="❓"
          label="Support / Help"
          onPress={() => navigation.navigate('Support')}
          tint="#2563EB"
        />
      </View>

      {/* ── Logout ──────────────────────────────────────────────────────── */}
      <Pressable
        style={({ pressed }) => [
          styles.logoutButton,
          pressed && { opacity: 0.7 },
        ]}
        onPress={handleLogout}
        disabled={loggingOut}
      >
        {loggingOut ? (
          <ActivityIndicator size="small" color="#EF4444" />
        ) : (
          <Text style={styles.logoutText}>🚪 Log Out</Text>
        )}
      </Pressable>
    </ScrollView>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// SUB-COMPONENTS
// ─────────────────────────────────────────────────────────────────────────────
function InfoRow({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoIcon}>{icon}</Text>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue} numberOfLines={1}>{value}</Text>
    </View>
  );
}

function MenuButton({
  emoji, label, onPress, tint = '#2563EB',
}: {
  emoji: string; label: string; onPress: () => void; tint?: string;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.menuButton, pressed && { opacity: 0.7 }]}
      onPress={onPress}
    >
      <View style={[styles.menuIconBg, { backgroundColor: tint + '18' }]}>
        <Text style={styles.menuEmoji}>{emoji}</Text>
      </View>
      <Text style={styles.menuLabel}>{label}</Text>
      <Text style={styles.menuChevron}>›</Text>
    </Pressable>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// STYLES
// ─────────────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  scroll:     { flex: 1, backgroundColor: '#F3F4F6' },
  container:  { paddingBottom: 40 },
  loadingContainer: {
    flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F3F4F6',
  },
  loadingText: { marginTop: 12, color: '#6B7280', fontSize: 15 },

  avatarSection: {
    alignItems:              'center',
    paddingTop:              40,
    paddingBottom:           28,
    backgroundColor:         '#fff',
    borderBottomLeftRadius:  24,
    borderBottomRightRadius: 24,
    marginBottom:            20,
    shadowColor:             '#000',
    shadowOffset:            { width: 0, height: 2 },
    shadowOpacity:           0.06,
    shadowRadius:            8,
    elevation:               3,
  },
  uploadHint: {
    color: '#6B7280', fontSize: 13, marginTop: 4, textAlign: 'center', paddingHorizontal: 24,
  },
  userName: {
    fontSize: 22, fontWeight: '800', color: '#111827', marginTop: 12, marginBottom: 8,
  },
  roleBadge: {
    backgroundColor:  '#FFF4EE',
    paddingHorizontal: 14,
    paddingVertical:   5,
    borderRadius:      20,
    borderWidth:       1,
    borderColor:       '#FDDCCC',
  },
  roleBadgeText: { color: '#E8610A', fontSize: 13, fontWeight: '700' },

  completionCard: {
    marginHorizontal: 16, marginBottom: 14,
    backgroundColor: '#F0FDF4', borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: '#BBF7D0',
  },
  completionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  completionTitle: { fontSize: 13, fontWeight: '700', color: '#065F46' },
  completionPct: { fontSize: 13, fontWeight: '700', color: '#065F46' },
  completionBarBg: { height: 8, borderRadius: 4, backgroundColor: '#D1FAE5', marginBottom: 8 },
  completionBarFill: { height: 8, borderRadius: 4, backgroundColor: '#10B981' },
  completionTip: { fontSize: 12, color: '#374151', marginTop: 2 },

  subscriptionCard: {
    marginHorizontal: 16, borderRadius: 16, padding: 18, marginBottom: 14, borderWidth: 2,
  },
  subscriptionCardActive:   { backgroundColor: '#FFF4EE', borderColor: '#E8610A' },
  subscriptionCardInactive: { backgroundColor: '#FEF2F2', borderColor: '#FCA5A5' },
  subscriptionHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12,
  },
  subscriptionLabel:  { fontSize: 11, fontWeight: '800', color: '#6B7280', letterSpacing: 0.5, marginBottom: 4 },
  subscriptionPlan:   { fontSize: 20, fontWeight: '800', color: '#111827', marginBottom: 2 },
  subscriptionAmount: { fontSize: 14, fontWeight: '600', color: '#6B7280' },
  statusBadge:         { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  statusBadgeActive:   { backgroundColor: '#D1FAE5' },
  statusBadgeInactive: { backgroundColor: '#FEE2E2' },
  statusText:         { fontSize: 11, fontWeight: '800', letterSpacing: 0.3 },
  statusTextActive:   { color: '#065F46' },
  statusTextInactive: { color: '#991B1B' },
  subscriptionDetails: { gap: 8 },
  detailRow:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  detailLabel: { fontSize: 13, color: '#6B7280' },
  detailValue: { fontSize: 13, fontWeight: '600', color: '#111827' },
  expiredText: { fontSize: 13, color: '#991B1B', fontStyle: 'italic' },
  cancelButton: {
    marginTop:       12,
    paddingVertical: 10,
    backgroundColor: '#fff',
    borderRadius:    8,
    alignItems:      'center',
    borderWidth:     1,
    borderColor:     '#E5E7EB',
  },
  cancelButtonText: { fontSize: 13, fontWeight: '600', color: '#EF4444' },

  noSubscriptionCard: {
    marginHorizontal: 16,
    borderRadius:     16,
    padding:          24,
    marginBottom:     14,
    backgroundColor:  '#fff',
    alignItems:       'center',
    borderWidth:      2,
    borderColor:      '#E5E7EB',
    borderStyle:      'dashed',
  },
  noSubEmoji: { fontSize: 48, marginBottom: 12 },
  noSubTitle: { fontSize: 18, fontWeight: '700', color: '#111827', marginBottom: 6 },
  noSubText:  { fontSize: 14, color: '#6B7280', textAlign: 'center', marginBottom: 16 },
  subscribeNowButton: {
    backgroundColor:   '#E8610A',
    paddingVertical:   12,
    paddingHorizontal: 32,
    borderRadius:      10,
  },
  subscribeNowText: { color: '#fff', fontSize: 15, fontWeight: '700' },

  infoCard: {
    backgroundColor: '#fff',
    marginHorizontal: 16,
    borderRadius:     14,
    padding:          16,
    marginBottom:     14,
    shadowColor:      '#000',
    shadowOffset:     { width: 0, height: 1 },
    shadowOpacity:    0.06,
    shadowRadius:     4,
    elevation:        2,
  },
  infoCardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  editProfileBtn: { backgroundColor: '#F0FDF4', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 10, borderWidth: 1, borderColor: '#BBF7D0' },
  editProfileBtnText: { fontSize: 13, fontWeight: '700', color: '#065F46' },
  editFieldLabel: { fontSize: 12, fontWeight: '700', color: '#374151', marginTop: 10, marginBottom: 4 },
  editFieldHint: { fontWeight: '400', color: '#9CA3AF' },
  editFieldInput: {
    borderWidth: 1.5, borderColor: '#E5E7EB', borderRadius: 10,
    paddingHorizontal: 12, paddingVertical: 10,
    fontSize: 15, color: '#111827', backgroundColor: '#F9FAFB',
  },
  editFieldTextArea: { minHeight: 72, textAlignVertical: 'top' },
  editActionsRow: { flexDirection: 'row', gap: 10, marginTop: 16 },
  editCancelBtn: { flex: 1, paddingVertical: 11, borderRadius: 10, borderWidth: 1.5, borderColor: '#E5E7EB', alignItems: 'center' },
  editCancelBtnText: { fontWeight: '600', color: '#6B7280', fontSize: 14 },
  editSaveBtn: { flex: 1, paddingVertical: 11, borderRadius: 10, backgroundColor: '#E8610A', alignItems: 'center' },
  editSaveBtnText: { fontWeight: '700', color: '#fff', fontSize: 14 },
  cardTitle: {
    fontSize:        13,
    fontWeight:      '700',
    color:           '#6B7280',
    marginBottom:    14,
    textTransform:   'uppercase',
    letterSpacing:   0.5,
  },
  infoRow: {
    flexDirection:     'row',
    alignItems:        'center',
    paddingVertical:   8,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  infoIcon:  { fontSize: 16, marginRight: 10, width: 22 },
  infoLabel: { fontSize: 14, color: '#6B7280', flex: 0.8 },
  infoValue: { fontSize: 14, color: '#111827', fontWeight: '500', flex: 1.2, textAlign: 'right' },

  quickLinksCard: {
    backgroundColor: '#fff', marginHorizontal: 16, borderRadius: 14,
    padding: 16, marginBottom: 14,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4, elevation: 2,
  },
  quickLinkRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  quickLinkIcon: { fontSize: 18, marginRight: 10 },
  quickLinkText: { flex: 1, fontSize: 14, fontWeight: '600', color: '#111827' },
  quickLinkArrow: { fontSize: 18, color: '#9CA3AF', fontWeight: '700' },

  actionsCard: {
    backgroundColor:  '#fff',
    marginHorizontal: 16,
    borderRadius:     14,
    padding:          16,
    marginBottom:     14,
    shadowColor:      '#000',
    shadowOffset:     { width: 0, height: 1 },
    shadowOpacity:    0.06,
    shadowRadius:     4,
    elevation:        2,
  },
  menuButton: {
    flexDirection:     'row',
    alignItems:        'center',
    paddingVertical:   12,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  menuIconBg: {
    width:           36,
    height:          36,
    borderRadius:    10,
    justifyContent:  'center',
    alignItems:      'center',
    marginRight:     12,
  },
  menuEmoji:   { fontSize: 18 },
  menuLabel:   { flex: 1, fontSize: 15, color: '#111827', fontWeight: '500' },
  menuChevron: { fontSize: 20, color: '#9CA3AF', fontWeight: '300' },

  logoutButton: {
    marginHorizontal: 16,
    marginTop:        6,
    backgroundColor:  '#FEF2F2',
    borderWidth:      1.5,
    borderColor:      '#FECACA',
    paddingVertical:  15,
    borderRadius:     14,
    alignItems:       'center',
  },
  logoutText: { color: '#EF4444', fontSize: 16, fontWeight: '700' },

  referralCard: {
    backgroundColor:  '#fff',
    marginHorizontal: 16,
    borderRadius:     14,
    padding:          16,
    marginBottom:     14,
    shadowColor:      '#000',
    shadowOffset:     { width: 0, height: 1 },
    shadowOpacity:    0.06,
    shadowRadius:     4,
    elevation:        2,
  },
  referralDescription: {
    fontSize: 13, color: '#6B7280', lineHeight: 18, marginBottom: 14,
  },
  referralCodeBox: {
    backgroundColor:   '#FFF4EE',
    borderRadius:      12,
    paddingVertical:   14,
    paddingHorizontal: 20,
    alignItems:        'center',
    borderWidth:       1.5,
    borderColor:       '#FDDCCC',
    marginBottom:      10,
  },
  referralCodeLabel: {
    fontSize: 10, fontWeight: '800', color: '#E8610A', letterSpacing: 1.2, marginBottom: 4,
  },
  referralCodeText: {
    fontSize: 30, fontWeight: '900', color: '#111827', letterSpacing: 8,
  },
  referralLinkBox: {
    backgroundColor:   '#F0FDF4',
    borderRadius:      10,
    paddingVertical:   10,
    paddingHorizontal: 14,
    borderWidth:       1,
    borderColor:       '#BBF7D0',
    marginBottom:      10,
  },
  referralLinkLabel: {
    fontSize: 10, fontWeight: '800', color: '#16A34A', letterSpacing: 1.2, marginBottom: 3,
  },
  referralLinkText: {
    fontSize: 12, color: '#111827', fontWeight: '500',
  },
  referralLinkHint: {
    fontSize: 11, color: '#6B7280', marginTop: 4, lineHeight: 16,
  },
  referralRewardsText: {
    fontSize: 13, color: '#6B7280', textAlign: 'center', marginBottom: 10,
  },
  referralBtnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  copyButton: {
    borderWidth:     1.5,
    borderColor:     '#E8610A',
    borderRadius:    10,
    paddingVertical: 12,
    alignItems:      'center',
  },
  copyButtonText: { color: '#E8610A', fontSize: 14, fontWeight: '700' },
  shareButton: {
    backgroundColor: '#E8610A',
    borderRadius:    10,
    paddingVertical: 13,
    alignItems:      'center',
  },
  shareButtonText: { color: '#fff', fontSize: 14, fontWeight: '700' },

  // ── Professional stats card ─────────────────────────────────────────────────
  boostCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFBEB',
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#FCD34D',
  },
  boostTitle: { fontSize: 16, fontWeight: '800', color: '#92400E', marginBottom: 4 },
  boostText:  { fontSize: 13, color: '#B45309', lineHeight: 18 },
  boostArrow: { fontSize: 28, color: '#F59E0B', fontWeight: '900', marginLeft: 8 },

  walletCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  walletTitle: { fontSize: 16, fontWeight: '800', color: '#1E40AF', marginBottom: 4 },
  walletText:  { fontSize: 13, color: '#2563EB', lineHeight: 18 },
  walletArrow: { fontSize: 28, color: '#2563EB', fontWeight: '900', marginLeft: 8 },

  practiceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDFA',
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#99F6E4',
  },
  practiceTitle: { fontSize: 16, fontWeight: '800', color: '#0F766E', marginBottom: 4 },
  practiceText:  { fontSize: 13, color: '#0D9488', lineHeight: 18 },
  practiceArrow: { fontSize: 28, color: '#0D9488', fontWeight: '900', marginLeft: 8 },

  businessCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EEF2FF',
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  businessTitle: { fontSize: 16, fontWeight: '800', color: '#3730A3', marginBottom: 4 },
  businessText:  { fontSize: 13, color: '#4338CA', lineHeight: 18 },
  businessArrow: { fontSize: 28, color: '#4338CA', fontWeight: '900', marginLeft: 8 },

  statsCard: {
    backgroundColor: '#fff',
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.07,
    shadowRadius: 4,
    elevation: 2,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statsTitle: {
    fontSize: 13, fontWeight: '700', color: '#6B7280',
    textTransform: 'uppercase', letterSpacing: 0.5,
    marginBottom: 14,
  },
  statsGrid: { flexDirection: 'row', justifyContent: 'space-between' },
  statItem:  { alignItems: 'center', flex: 1 },
  statIcon:  { fontSize: 22, marginBottom: 4 },
  statValue: { fontSize: 20, fontWeight: '800', color: '#111827' },
  statLabel: { fontSize: 11, color: '#6B7280', marginTop: 2, textAlign: 'center' },
  tapBreakdown: {
    marginTop: 12, paddingTop: 12,
    borderTopWidth: 1, borderTopColor: '#F3F4F6',
    alignItems: 'center',
  },
  tapBreakdownText: { fontSize: 12, color: '#6B7280' },
});