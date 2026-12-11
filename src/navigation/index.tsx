import React, {
  useState,
  useEffect,
  useCallback,
  createContext,
  useContext,
  Component,
  type ReactNode,
  type ErrorInfo,
} from 'react';
import { tr } from '../i18n/tr';
import {
  View,
  Text,
  ActivityIndicator,
  StyleSheet,
  Pressable,
} from 'react-native';
import { NavigationContainer, NavigatorScreenParams, type LinkingOptions } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import * as Notifications from 'expo-notifications';
import { supabase } from '../api/supabase';
import { useOnlineStatus } from '../utils/useOnlineStatus';
import { registerForPushNotificationsAsync, reportNotificationOpen } from '../utils/notifications';
import { loadStaffSession, getStaffSession, subscribeStaffSession } from '../utils/businessSession';

import HomeScreen                   from '../screens/HomeScreen';
import AuthScreen                   from '../screens/AuthScreen';
import RegisterScreen               from '../screens/RegisterScreen';
import ProfessionalsScreen          from '../screens/ProfessionalsScreen';
import ShopsScreen                  from '../screens/ShopsScreen';
import KennelsScreen                from '../screens/KennelsScreen';
import ProfileScreen                from '../screens/ProfileScreen';
import SubscriptionScreen           from '../screens/SubscriptionScreen';
import VetVerificationScreen        from '../screens/VetVerificationScreen';
import ProfessionalOnboardingScreen from '../screens/ProfessionalOnboardingScreen';
import KennelOnboardingScreen       from '../screens/KennelOnboardingScreen';
import ShopOnboardingScreen         from '../screens/ShopOnboardingScreen';
import ExploreOptionsScreen         from '../screens/ExploreOptionsScreen';
import VetProfileScreen             from '../screens/VetProfileScreen';
import ShopProfileScreen            from '../screens/ShopProfileScreen';
import KennelProfileScreen          from '../screens/KennelProfileScreen';
import ServiceProfileScreen         from '../screens/ServiceProfileScreen';
import ServiceScreen                from '../screens/ServiceScreen';
import VerifyProfessionalScreen     from '../screens/VerifyProfessionalScreen';
import AddressInputScreen           from '../screens/AddressInputScreen';
import PaystackWebView              from '../screens/PaystackWebView';
import BoostListingScreen           from '../screens/BoostListingScreen';
import MarketScreen                  from '../screens/MarketScreen';
import ListingDetailScreen          from '../screens/ListingDetailScreen';
import CreateListingScreen          from '../screens/CreateListingScreen';
import MyListingsScreen             from '../screens/MyListingsScreen';
import ListingBoostScreen           from '../screens/ListingBoostScreen';
import JobBoardScreen               from '../screens/JobBoardScreen';
import NearbySearchScreen           from '../screens/NearbySearchScreen';
import JobPostingDetailScreen       from '../screens/JobPostingDetailScreen';
import CreateJobPostingScreen       from '../screens/CreateJobPostingScreen';
import MyJobPostingsScreen          from '../screens/MyJobPostingsScreen';
import WalletScreen                 from '../screens/WalletScreen';
import PracticeRecordsScreen        from '../screens/PracticeRecordsScreen';
import ClinicalScreen               from '../screens/ClinicalScreen';
import FlowBoardScreen              from '../screens/FlowBoardScreen';
import LabQueueScreen               from '../screens/LabQueueScreen';
import BookingRequestsScreen        from '../screens/BookingRequestsScreen';
import OwnerUpdatesScreen           from '../screens/OwnerUpdatesScreen';
import EstimateScreen               from '../screens/EstimateScreen';
import PracticeUpgradeScreen        from '../screens/PracticeUpgradeScreen';
import ClientDetailScreen           from '../screens/ClientDetailScreen';
import PatientDetailScreen          from '../screens/PatientDetailScreen';
import VisitRecordScreen            from '../screens/VisitRecordScreen';
import InvoiceScreen                from '../screens/InvoiceScreen';
import FeeListScreen                from '../screens/FeeListScreen';
import OutstandingScreen            from '../screens/OutstandingScreen';
import ControlledRegisterScreen     from '../screens/ControlledRegisterScreen';
import DiaryScreen                  from '../screens/DiaryScreen';
import RemindersScreen              from '../screens/RemindersScreen';
import StatementScreen              from '../screens/StatementScreen';
import BusinessScreen               from '../screens/BusinessScreen';
import InventoryScreen              from '../screens/InventoryScreen';
import ProductDetailScreen          from '../screens/ProductDetailScreen';
import RecordSaleScreen             from '../screens/RecordSaleScreen';
import SalesReportScreen            from '../screens/SalesReportScreen';
import StaffScreen                  from '../screens/StaffScreen';
import AuditLogScreen               from '../screens/AuditLogScreen';
import ClinicUseScreen              from '../screens/ClinicUseScreen';
import StoreReportScreen            from '../screens/StoreReportScreen';
import BusinessUpgradeScreen        from '../screens/BusinessUpgradeScreen';
import ReceiptScreen                from '../screens/ReceiptScreen';
import DayReportScreen              from '../screens/DayReportScreen';
import ReceiptSettingsScreen        from '../screens/ReceiptSettingsScreen';
import StaffLoginScreen             from '../screens/StaffLoginScreen';
import PetRecordScreen from '../screens/PetRecordScreen';
import TrialScreen                  from '../screens/TrialScreen';
import DemoScreen                   from '../screens/DemoScreen';
import TreatmentSheetScreen         from '../screens/TreatmentSheetScreen';
import ReorderScreen                from '../screens/ReorderScreen';
import BusinessSuiteScreen          from '../screens/BusinessSuiteScreen';
import EmailVerifiedScreen          from '../screens/EmailVerifiedScreen';
import ConversationsScreen          from '../screens/ConversationsScreen';
import ChatScreen                   from '../screens/ChatScreen';
import PrivacyPolicyScreen          from '../screens/PrivacyPolicyScreen';
import TermsScreen                  from '../screens/TermsScreen';
import SupportScreen                from '../screens/SupportScreen';
import FavoritesScreen              from '../screens/FavoritesScreen';
import BlogScreen                   from '../screens/BlogScreen';
import BlogPostScreen               from '../screens/BlogPostScreen';
import HelpVideosScreen             from '../screens/HelpVideosScreen';
import HelpVideoPlayerScreen        from '../screens/HelpVideoPlayerScreen';

const BASE_URL = process.env.EXPO_PUBLIC_BACKEND_URL || 'https://vet-market-place-jsj5.onrender.com';

import type { Session } from '@supabase/supabase-js';
let _bootstrapSession: Session | null | undefined = undefined;

// ─────────────────────────────────────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────────────────────────────────────
type UserRole =
  | 'vet' | 'kennel_owner' | 'shop_owner' | 'pet_owner'
  | 'groomer' | 'trainer' | 'pet_sitter'
  | 'pet_transport' | 'cremation_service' | 'agro_vet_supplier' | 'insurance_provider'
  | 'pet_pharmacy' | 'rescue_center' | 'pet_hotel' | 'farm'
  | null;

type AuthContextType = {
  session:         Session | null;
  userRole:        UserRole;
  businessOnly?:   boolean;
  isAuthenticated: boolean;
  signOut:         () => Promise<void>;
  refreshRole:     () => Promise<void>;
  refreshSession:  () => Promise<void>;
  unreadCount:     number;
  setUnreadCount:  (n: number) => void;
};

// ─────────────────────────────────────────────────────────────────────────────
// AUTH CONTEXT
// ─────────────────────────────────────────────────────────────────────────────
export const AuthContext = createContext<AuthContextType>({
  session:         null,
  userRole:        null,
  isAuthenticated: false,
  signOut:         async () => {},
  refreshRole:     async () => {},
  refreshSession:  async () => {},
  unreadCount:     0,
  setUnreadCount:  () => {},
});

export const useAuth = () => useContext(AuthContext);

// ─────────────────────────────────────────────────────────────────────────────
// NAVIGATION PARAM LISTS
// ─────────────────────────────────────────────────────────────────────────────
export type RootStackParamList = {
  Auth:             undefined;
  Register:         undefined;
  MainTabs:         NavigatorScreenParams<TabParamList> | undefined;
  EmailVerified:    undefined;
  VetProfile:             { vetId?: string } | undefined;
  ShopProfile:            { shopId?: string } | undefined;
  KennelProfile:          { kennelId?: string } | undefined;
  ServiceProfile:         { professionalId: string };
  Favorites:              undefined;
  ExploreOptions:         undefined;
  VerifyProfessional:     undefined;
  AddressInput:           { mode?: 'professional' } | undefined;
  SubscriptionScreen:     undefined;
  BoostListing:           undefined;
  Wallet:                 undefined;
  Market:                 { kind?: 'pet' | 'product' } | undefined;
  ListingDetail:          { id: string; mine?: boolean };
  CreateListing:          { kind?: 'pet' | 'product'; edit?: any } | undefined;
  MyListings:             undefined;
  ListingBoost:           { listingId: string };
  NearbySearch:           undefined;
  JobBoard:               undefined;
  JobPostingDetail:       { id: string; mine?: boolean };
  CreateJobPosting:       { kind?: 'position' | 'seeking_work'; edit?: any } | undefined;
  MyJobPostings:          undefined;
  PracticeRecords:        undefined;
  Clinical:               undefined;
  TreatmentSheet:         { stayId: string };
  FlowBoard:              undefined;
  LabQueue:               undefined;
  BookingRequests:        undefined;
  OwnerUpdates:           undefined;
  Estimate:               { patient: any; estimate?: any };
  PracticeUpgrade:        undefined;
  ClientDetail:           { clientId: string; client?: any };
  PatientDetail:          { patientId: string };
  VisitRecord:            { patient: any; visit?: any };
  Invoice:                { patient: any; visit?: any };
  FeeList:                undefined;
  Outstanding:            undefined;
  ControlledRegister:     undefined;
  Diary:                  undefined;
  Reminders:              undefined;
  Statement:              { clientId: string };
  Business:               undefined;
  Inventory:              undefined;
  Reorder:                undefined;
  ProductDetail:          { productId: string };
  RecordSale:             undefined;
  SalesReport:            undefined;
  Staff:                  undefined;
  AuditLog:               undefined;
  ClinicUse:              { patient?: { _id: string; name: string; species?: string } } | undefined;
  StoreReport:            undefined;
  BusinessUpgrade:        { seats?: boolean } | undefined;
  Receipt:                { saleId: string };
  DayReport:              undefined;
  ReceiptSettings:        undefined;
  StaffLogin:             undefined;
  PetRecord:              { token: string };
  Trial:                  { code: string };
  Demo:                   { country?: string } | undefined;
  BusinessSuiteHome:      undefined;
  ProfessionalOnboarding: { role?: string } | undefined;
  KennelOnboarding:       undefined;
  ShopOnboarding:         undefined;
  PaystackWebView: {
    authorization_url: string;
    reference:         string;
    amount:            number;
    callbackKey:       string;
  };
  Chat: { otherUserId: string; otherUserName: string; otherUserAvatar?: string };
  PrivacyPolicy: undefined;
  Terms:         undefined;
  Support:       undefined;
  Blog:          undefined;
  BlogPost:      { slug: string };
  HelpVideos:      undefined;
  HelpVideoPlayer: { id: string; title?: string };
};

export type TabParamList = {
  Home:            undefined;
  Professionals:   undefined;
  Kennels:         undefined;
  Shops:           undefined;
  Services:        undefined;
  Profile:         undefined;
  Subscription:    undefined;
  Network:         undefined;
  VetVerification: undefined;
  Messages:        undefined;
};

const RootStack = createNativeStackNavigator<RootStackParamList>();
const Tab       = createBottomTabNavigator<TabParamList>();

// ─────────────────────────────────────────────────────────────────────────────
// DEEP LINKING CONFIG
// ─────────────────────────────────────────────────────────────────────────────
const PUBLIC_WEB_PATHS = [
  '/trial',
  '/demo',         // shared demo clinic, pick a role
  '/pet',          // owner follow-up link (no login)
  '/staff-login',  // staff / trial username sign-in
  '/business-suite',
  '/auth/callback',
  '/auth/login',
  '/auth/register',
  '/privacy-policy',
  '/terms-and-conditions',
  '/support',
  // Blog is deliberately public (not in AUTH_WEB_PATHS below) — articles are
  // meant to be link-shareable and readable without an account, including
  // straight from the blog-post marketing email's "Read the full article"
  // button (see email.service.js's sendBlogPostEmail).
  '/Blog',
  // Same reasoning as Blog — tutorials are meant to be viewable without an
  // account, including shared straight from a WhatsApp/outreach link.
  '/HelpVideos',
];

const AUTH_WEB_PATHS = [
  '/home',
  '/professionals',
  '/kennels',
  '/shops',
  '/profile',
  '/services',
  '/messages',
  '/subscription',
  '/network',
  '/verify',
  '/VetProfile',
  '/ShopProfile',
  '/KennelProfile',
  '/ServiceProfile',
  '/ExploreOptions',
  '/VerifyProfessional',
  '/Market',
  '/ListingDetail',
  '/MyListings',
  '/NearbySearch',
  '/JobBoard',
  '/JobPostingDetail',
  '/MyJobPostings',
  '/ProfessionalOnboarding',
  '/Business',
];

const linking: LinkingOptions<RootStackParamList> = {
  prefixes: [
    'https://xpressvetmarketplace.com',
    'http://xpressvetmarketplace.com',
    'xpressvet://',
  ],
  getInitialURL: async () => {
    if (typeof window === 'undefined') return null;
    const { pathname, origin, href } = window.location;

    const matchesPath = (list: string[]) =>
      list.some((p) => pathname === p || pathname.startsWith(p + '?') || pathname.startsWith(p + '/'));

    if (matchesPath(PUBLIC_WEB_PATHS)) return href;

    if (matchesPath(AUTH_WEB_PATHS)) {
      if (_bootstrapSession) return href;
      // Only save non-root paths as redirect targets to avoid loop
      if (pathname !== '/') {
        try { sessionStorage.setItem('postLoginRedirect', href); } catch {}
      }
      return origin + '/';
    }

    return origin + '/';
  },
  config: {
    screens: {
      EmailVerified: 'auth/callback',
      Trial:         { path: 'trial/:code', parse: { code: String } },
      Demo:          { path: 'demo/:country?' },
      StaffLogin:    'staff-login',
      PetRecord:     { path: 'pet/:token', parse: { token: String } },
      BusinessSuiteHome: 'business-suite',
      Auth:          'auth/login',
      Register:      'auth/register',
      PrivacyPolicy: 'privacy-policy',
      Terms:         'terms-and-conditions',
      Support:       'support',
      VetProfile:     { path: 'VetProfile',     parse: { vetId:          String } },
      ShopProfile:    { path: 'ShopProfile',     parse: { shopId:         String } },
      KennelProfile:  { path: 'KennelProfile',   parse: { kennelId:       String } },
      ServiceProfile: { path: 'ServiceProfile',  parse: { professionalId: String } },
      ExploreOptions: 'ExploreOptions',
      VerifyProfessional: 'VerifyProfessional',
      Market:         'Market',
      ListingDetail:  { path: 'ListingDetail', parse: { id: String } },
      MyListings:     'MyListings',
      NearbySearch:      'NearbySearch',
      JobBoard:          'JobBoard',
      JobPostingDetail:  { path: 'JobPostingDetail', parse: { id: String } },
      MyJobPostings:     'MyJobPostings',
      ProfessionalOnboarding: 'ProfessionalOnboarding',
      Business:               'Business',
      Blog:                   'Blog',
      BlogPost:               { path: 'Blog/:slug', parse: { slug: String } },
      HelpVideos:             'HelpVideos',
      HelpVideoPlayer:        { path: 'HelpVideos/:id', parse: { id: String } },
      MainTabs:      {
        screens: {
          Home:          'home',
          Professionals: 'professionals',
          Kennels:       'kennels',
          Shops:         'shops',
          Services:      'services',
          Messages:      'messages',
          Subscription:  'subscription',
          Network:       'network',
          VetVerification: 'verify',
          Profile:       'profile',
        },
      },
    },
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// LOADING SCREEN
// ─────────────────────────────────────────────────────────────────────────────
function LoadingScreen() {
  return (
    <View style={styles.centered}>
      <Text style={styles.appName}>Xpress Vet</Text>
      <ActivityIndicator size="large" color="#E8610A" style={{ marginTop: 24 }} />
    </View>
  );
}

function OfflineBanner() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;
  return (
    <View style={styles.offlineBanner}>
      <Ionicons name="cloud-offline-outline" size={16} color="#fff" style={{ marginRight: 6 }} />
      <Text style={styles.offlineBannerText}>No internet connection</Text>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// ERROR BOUNDARY
// ─────────────────────────────────────────────────────────────────────────────
type ErrorBoundaryState = { hasError: boolean; message: string };

class NavigationErrorBoundary extends Component<
  { children: ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[NavigationErrorBoundary]', error, info);
    const { Platform } = require('react-native');
    fetch(`${BASE_URL}/api/v1/report-error`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        error:    error.message,
        stack:    error.stack,
        platform: Platform.OS,
        url:      typeof window !== 'undefined' ? window.location?.href : undefined,
      }),
    }).catch(() => {});
  }

  handleRetry = () => this.setState({ hasError: false, message: '' });

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.centered}>
          <Ionicons name="warning-outline" size={48} color="#FF3B30" />
          <Text style={styles.errorTitle}>Something went wrong</Text>
          <Text style={styles.errorMessage}>{this.state.message}</Text>
          <Pressable style={styles.retryButton} onPress={this.handleRetry}>
            <Text style={styles.retryText}>Try Again</Text>
          </Pressable>
        </View>
      );
    }
    return this.props.children;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// SHARED STYLE HELPERS
// ─────────────────────────────────────────────────────────────────────────────
const tabScreenOptions = {
  tabBarActiveTintColor:   '#E8610A',
  tabBarInactiveTintColor: '#8E8E93',
  tabBarStyle: {
    backgroundColor: '#fff',
    borderTopColor:  '#E5E5EA',
    borderTopWidth:  1,
    paddingBottom:   5,
    paddingTop:      5,
    height:          60,
  },
  headerStyle:      { backgroundColor: '#E8610A' },
  headerTintColor:  '#fff',
  headerTitleStyle: { fontWeight: 'bold' as const },
};

function TabIcon(name: keyof typeof Ionicons.glyphMap) {
  return ({ color, size }: { color: string; size: number }) => (
    <Ionicons name={name} size={size} color={color} />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// TAB NAVIGATORS
// ─────────────────────────────────────────────────────────────────────────────
function UserTabs() {
  const { unreadCount } = useAuth();
  return (
    <Tab.Navigator screenOptions={tabScreenOptions}>
      <Tab.Screen name="Home"          component={HomeScreen}          options={{ tabBarIcon: TabIcon('home'),               headerShown: false }} />
      <Tab.Screen name="Professionals" component={ProfessionalsScreen} options={{ title: 'Find Vets', tabBarLabel: 'Vets',   tabBarIcon: TabIcon('medkit'),            headerShown: false }} />
      <Tab.Screen name="Kennels"       component={KennelsScreen}       options={{ tabBarIcon: TabIcon('paw'),                headerShown: false }} />
      <Tab.Screen name="Shops"         component={ShopsScreen}         options={{ title: 'Pet Shops', tabBarLabel: 'Shops', tabBarIcon: TabIcon('basket'),            headerShown: false }} />
      <Tab.Screen name="Services"      component={ServiceScreen}       options={{ title: 'Pet Services', tabBarLabel: 'Services', tabBarIcon: TabIcon('grid-outline'), headerShown: false }} />
      <Tab.Screen name="Messages"      component={ConversationsScreen} options={{ title: 'Messages', tabBarIcon: TabIcon('chatbubbles-outline'), tabBarBadge: unreadCount > 0 ? unreadCount : undefined, headerShown: false }} />
      <Tab.Screen name="Subscription"  component={SubscriptionScreen}  options={{ title: 'Subscription', tabBarLabel: 'Plans', tabBarIcon: TabIcon('star'),           headerShown: false }} />
      <Tab.Screen name="Profile"       component={ProfileScreen}       options={{ tabBarIcon: TabIcon('person'),              headerShown: false }} />
    </Tab.Navigator>
  );
}

function ProfessionalTabs() {
  const { unreadCount } = useAuth();
  return (
    <Tab.Navigator screenOptions={tabScreenOptions}>
      <Tab.Screen name="Home"            component={HomeScreen}            options={{ tabBarIcon: TabIcon('home'),                headerShown: false }} />
      <Tab.Screen name="Network"         component={ProfessionalsScreen}   options={{ tabBarIcon: TabIcon('people'),              headerShown: false }} />
      <Tab.Screen name="Professionals"   component={ProfessionalsScreen}   options={{ tabBarButton: () => null,                  headerShown: false }} />
      <Tab.Screen name="Kennels"         component={KennelsScreen}         options={{ tabBarButton: () => null,                  headerShown: false }} />
      <Tab.Screen name="Services"        component={ServiceScreen}         options={{ title: 'Pet Services', tabBarLabel: 'Services', tabBarIcon: TabIcon('grid-outline'), headerShown: false }} />
      <Tab.Screen name="Shops"           component={ShopsScreen}           options={{ title: 'Pet Shops', tabBarLabel: 'Shops',   tabBarIcon: TabIcon('basket'),          headerShown: false }} />
      <Tab.Screen name="Subscription"    component={SubscriptionScreen}    options={{ title: 'Subscription', tabBarIcon: TabIcon('star'),                                  headerShown: false }} />
      <Tab.Screen name="Messages"        component={ConversationsScreen}   options={{ title: 'Messages', tabBarIcon: TabIcon('chatbubbles-outline'), tabBarBadge: unreadCount > 0 ? unreadCount : undefined, headerShown: false }} />
      <Tab.Screen name="VetVerification" component={VetVerificationScreen} options={{ title: 'Get Verified', tabBarLabel: 'Verify', tabBarIcon: TabIcon('checkmark-circle'), headerShown: false }} />
      <Tab.Screen name="Profile"         component={ProfileScreen}         options={{ tabBarIcon: TabIcon('person'),              headerShown: false }} />
    </Tab.Navigator>
  );
}

function KennelOwnerTabs() {
  const { unreadCount } = useAuth();
  return (
    <Tab.Navigator screenOptions={tabScreenOptions}>
      <Tab.Screen name="Home"          component={HomeScreen}          options={{ tabBarIcon: TabIcon('home'),  headerShown: false }} />
      <Tab.Screen name="Kennels"       component={KennelsScreen}       options={{ tabBarIcon: TabIcon('paw'),   headerShown: false }} />
      <Tab.Screen name="Professionals" component={ProfessionalsScreen} options={{ tabBarButton: () => null,     headerShown: false }} />
      <Tab.Screen name="Services"      component={ServiceScreen}       options={{ tabBarButton: () => null,     headerShown: false }} />
      <Tab.Screen name="Shops"         component={ShopsScreen}         options={{ tabBarButton: () => null,     headerShown: false }} />
      <Tab.Screen name="Messages"      component={ConversationsScreen} options={{ title: 'Messages', tabBarIcon: TabIcon('chatbubbles-outline'), tabBarBadge: unreadCount > 0 ? unreadCount : undefined, headerShown: false }} />
      <Tab.Screen name="Subscription"  component={SubscriptionScreen}  options={{ title: 'Subscription', tabBarIcon: TabIcon('star'), headerShown: false }} />
      <Tab.Screen name="Profile"       component={ProfileScreen}       options={{ tabBarIcon: TabIcon('person'), headerShown: false }} />
    </Tab.Navigator>
  );
}

function ShopOwnerTabs() {
  const { unreadCount } = useAuth();
  return (
    <Tab.Navigator screenOptions={tabScreenOptions}>
      <Tab.Screen name="Home"          component={HomeScreen}          options={{ tabBarIcon: TabIcon('home'),   headerShown: false }} />
      <Tab.Screen name="Shops"         component={ShopsScreen}         options={{ title: 'My Shops', tabBarIcon: TabIcon('basket'), headerShown: false }} />
      <Tab.Screen name="Professionals" component={ProfessionalsScreen} options={{ tabBarButton: () => null,     headerShown: false }} />
      <Tab.Screen name="Kennels"       component={KennelsScreen}       options={{ tabBarButton: () => null,     headerShown: false }} />
      <Tab.Screen name="Services"      component={ServiceScreen}       options={{ tabBarButton: () => null,     headerShown: false }} />
      <Tab.Screen name="Messages"      component={ConversationsScreen} options={{ title: 'Messages', tabBarIcon: TabIcon('chatbubbles-outline'), tabBarBadge: unreadCount > 0 ? unreadCount : undefined, headerShown: false }} />
      <Tab.Screen name="Subscription"  component={SubscriptionScreen}  options={{ title: 'Subscription', tabBarIcon: TabIcon('star'), headerShown: false }} />
      <Tab.Screen name="Profile"       component={ProfileScreen}       options={{ tabBarIcon: TabIcon('person'), headerShown: false }} />
    </Tab.Navigator>
  );
}

const SERVICE_PROFESSIONAL_ROLES = new Set([
  'vet', 'groomer', 'trainer', 'pet_sitter',
  'pet_transport', 'cremation_service', 'agro_vet_supplier', 'insurance_provider',
  'pet_pharmacy', 'rescue_center', 'pet_hotel', 'farm',
]);

function MainTabs() {
  const { userRole } = useAuth();
  if (userRole && SERVICE_PROFESSIONAL_ROLES.has(userRole)) return <ProfessionalTabs />;
  switch (userRole) {
    case 'kennel_owner': return <KennelOwnerTabs />;
    case 'shop_owner':   return <ShopOwnerTabs />;
    default:             return <UserTabs />;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// ROOT NAVIGATOR
// ─────────────────────────────────────────────────────────────────────────────
export default function AppNavigator() {
  const [session,      setSession]      = useState<Session | null>(null);
  const [userRole,     setUserRole]     = useState<UserRole>(null);
  const [loading,      setLoading]      = useState(true);
  const [unreadCount,  setUnreadCount]  = useState(0);
  const [hasStaffSession, setHasStaffSession] = useState(false);

  const isAuthenticated = !!session;
  // A staff member signed in on their own phone (no Supabase account). When this
  // is true and there's no owner session, the navigator runs in staff mode:
  // only the permission-scoped Business Suite screens are available.
  // A no-password trial link takes priority over any account already signed in
  // on this browser (Exit trial on the Business hub returns to that account).
  const [trialSession, setTrialSession] = useState(false);
  const staffMode = hasStaffSession && (!isAuthenticated || trialSession);
  // Business-only accounts (signed up at /business-suite) see just the Business
  // Suite — same screens as staff mode, as the owner.
  const [businessOnlyFlag, setBusinessOnlyFlag] = useState(false);
  const bizOnly = isAuthenticated && !staffMode && (businessOnlyFlag || !!session?.user?.user_metadata?.businessOnly);
  const ownerMode = isAuthenticated && !staffMode && !bizOnly;

  const fetchRoleFromBackend = useCallback(async (currentSession: Session | null) => {
    if (!currentSession) {
      setUserRole(null);
      return;
    }
    try {
      const res = await fetch(`${BASE_URL}/api/auth/me`, {
        headers: { Authorization: `Bearer ${currentSession.access_token}` },
      });
      if (res.ok) {
        const json = await res.json();
        setUserRole((json?.user?.role as UserRole) ?? null);
        setBusinessOnlyFlag(!!json?.user?.businessOnly);
      } else {
        setUserRole((currentSession.user?.user_metadata?.role as UserRole) ?? 'pet_owner');
      }
    } catch {
      setUserRole((currentSession.user?.user_metadata?.role as UserRole) ?? 'pet_owner');
    }
  }, []);

  const refreshRole = useCallback(async () => {
    const { data: { session: current } } = await supabase.auth.getSession();
    await fetchRoleFromBackend(current);
  }, [fetchRoleFromBackend]);

  // Explicitly re-pulls the session and pushes it into state, instead of
  // waiting on supabase's onAuthStateChange listener. AuthScreen calls this
  // right after a successful signInWithPassword() — the listener normally
  // covers this too, but it can lag (or on some platform/timing combos not
  // fire promptly at all), which is what left users stuck on the sign-in
  // screen until a manual refresh even though the login itself succeeded.
  const refreshSession = useCallback(async () => {
    const { data: { session: current } } = await supabase.auth.getSession();
    _bootstrapSession = current;
    setSession(current);
    await fetchRoleFromBackend(current);
  }, [fetchRoleFromBackend]);

  useEffect(() => {
    let mounted = true;

    const bootstrap = async () => {
      const { data: { session: initial } } = await supabase.auth.getSession();
      if (!mounted) return;
      _bootstrapSession = initial;
      setSession(initial);
      await fetchRoleFromBackend(initial);
      setLoading(false);
    };

    bootstrap();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (_event, newSession) => {
        if (!mounted) return;
        _bootstrapSession = newSession;
        if (!newSession && typeof window !== 'undefined' && window.history) {
          const { pathname } = window.location;
          const isPublic =
            pathname === '/' ||
            PUBLIC_WEB_PATHS.some((p) => pathname === p || pathname.startsWith(p + '/'));
          if (!isPublic) window.history.replaceState({}, '', '/');
        }
        setSession(newSession);
        await fetchRoleFromBackend(newSession);
      },
    );

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [fetchRoleFromBackend]);

  // Track the individual staff (username/password) session so the navigator can
  // switch into staff mode. StaffLoginScreen sets it; BusinessScreen clears it.
  useEffect(() => {
    let mounted = true;
    loadStaffSession().then(() => { if (mounted) { const s = getStaffSession(); setHasStaffSession(!!s); setTrialSession(!!(s?.staff?.trial || s?.staff?.demo)); } });
    const unsub = subscribeStaffSession((s) => { if (mounted) { setHasStaffSession(!!s); setTrialSession(!!(s?.staff?.trial || s?.staff?.demo)); } });
    return () => { mounted = false; unsub(); };
  }, []);

  // After login, redirect to the URL the user was trying to reach before auth.
  // NOTE: this must be a real navigation (window.location.href), not just
  // history.replaceState — React Navigation's web linking only re-syncs the
  // screen on a `popstate` event (browser back/forward); it does not listen
  // for pushState/replaceState, so replaceState alone silently updates the
  // address bar while leaving the user stuck on whatever screen they landed
  // on after signing in (e.g. Home instead of the onboarding form they
  // actually clicked through from an email). We remove the stored redirect
  // from sessionStorage *before* reloading, so the reload's own getInitialURL
  // pass (which will now see a real, already-established session) can't loop.
  useEffect(() => {
    if (!isAuthenticated || loading) return;
    if (typeof window === 'undefined') return;
    try {
      const pending = sessionStorage.getItem('postLoginRedirect');
      if (!pending) return;
      sessionStorage.removeItem('postLoginRedirect');
      const url = new URL(pending);
      // Only redirect if it's a different non-root path to avoid loop
      if (url.pathname !== '/' && url.pathname !== window.location.pathname) {
        window.location.href = url.pathname + url.search;
      }
    } catch {}
  }, [isAuthenticated, loading]);

  // Reset URL to root when unauthenticated and on a protected path
  useEffect(() => {
    if (loading || isAuthenticated) return;
    if (typeof window !== 'undefined' && window.history) {
      const { pathname } = window.location;
      const isPublic =
        pathname === '/' ||
        PUBLIC_WEB_PATHS.some((p) => pathname === p || pathname.startsWith(p + '/'));
      if (!isPublic) window.history.replaceState({}, '', '/');
    }
  }, [isAuthenticated, loading]);

  // Register for push notifications once logged in; clean up listeners on logout
  useEffect(() => {
    if (!isAuthenticated || loading || !session) return;

    registerForPushNotificationsAsync(session.access_token).catch(() => {});

    const foregroundSub = Notifications.addNotificationReceivedListener((notification) => {
      console.log('[Push] Foreground notification:', notification.request.content);
    });

    const tapSub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as Record<string, unknown>;
      console.log('[Push] Notification tapped:', data);
      reportNotificationOpen(data, session.access_token);
    });

    return () => {
      foregroundSub.remove();
      tapSub.remove();
    };
  }, [isAuthenticated, loading, session]);

  const signOut = useCallback(async () => {
    if (typeof window !== 'undefined' && window.history) {
      window.history.replaceState({}, '', '/');
    }
    setSession(null);
    setUserRole(null);
    await supabase.auth.signOut();
  }, []);

  if (loading) return <LoadingScreen />;

  return (
    <AuthContext.Provider value={{ session, userRole, businessOnly: bizOnly, isAuthenticated, signOut, refreshRole, refreshSession, unreadCount, setUnreadCount }}>
      <NavigationErrorBoundary>
        <View style={{ flex: 1 }}>
          <OfflineBanner />
        <NavigationContainer linking={linking}>
          <RootStack.Navigator
            key={ownerMode ? 'owner' : bizOnly ? 'biz' : staffMode ? 'staff' : 'public'}
            screenOptions={{ headerShown: false }}
            initialRouteName={ownerMode ? 'MainTabs' : (staffMode || bizOnly) ? 'Business' : 'Auth'}
          >
            <RootStack.Screen name="Auth"     component={AuthScreen} />
            <RootStack.Screen name="Register" component={RegisterScreen} />
            <RootStack.Screen
              name="EmailVerified"
              component={EmailVerifiedScreen}
              options={{ headerShown: false }}
            />
            <RootStack.Screen
              name="PrivacyPolicy"
              component={PrivacyPolicyScreen}
              options={{ headerShown: false }}
            />
            <RootStack.Screen
              name="Terms"
              component={TermsScreen}
              options={{ headerShown: false }}
            />
            <RootStack.Screen
              name="Support"
              component={SupportScreen}
              options={{ headerShown: false }}
            />
            <RootStack.Screen
              name="StaffLogin"
              component={StaffLoginScreen}
              options={{ headerShown: false }}
            />
            {!staffMode && <RootStack.Screen name="Trial" component={TrialScreen} options={{ headerShown: false }} />}
            {!staffMode && <RootStack.Screen name="Demo" component={DemoScreen} options={{ headerShown: false, title: 'Demo clinic' }} />}
            <RootStack.Screen name="PetRecord" component={PetRecordScreen} options={() => ({ headerShown: false, title: tr("Health record") })} />
            {!staffMode && !bizOnly && !ownerMode && <RootStack.Screen name="BusinessSuiteHome" component={BusinessSuiteScreen} options={{ headerShown: false, title: 'Business Suite' }} />}

            {/* Staff-mode: a staff member signed in on their own phone gets only
                the permission-scoped Business Suite screens. */}
            {(staffMode || bizOnly) && (
              <>
                <RootStack.Screen name="Business"        component={BusinessScreen}        options={() => ({ headerShown: true, title: tr('Business Suite') })} />
                <RootStack.Screen name="Inventory"       component={InventoryScreen}       options={() => ({ headerShown: true, title: tr('Inventory') })} />
                <RootStack.Screen name="Reorder"         component={ReorderScreen}         options={() => ({ headerShown: true, title: tr('Reorder & supplier orders') })} />
                <RootStack.Screen name="ProductDetail"   component={ProductDetailScreen}   options={() => ({ headerShown: true, title: tr("Product") })} />
                <RootStack.Screen name="RecordSale"      component={RecordSaleScreen}      options={() => ({ headerShown: true, title: tr('Record Sale') })} />
                <RootStack.Screen name="SalesReport"     component={SalesReportScreen}     options={() => ({ headerShown: true, title: tr('Sales & Reports') })} />
                <RootStack.Screen name="Staff"           component={StaffScreen}           options={() => ({ headerShown: true, title: tr("Staff") })} />
                <RootStack.Screen name="AuditLog"        component={AuditLogScreen}        options={() => ({ headerShown: true, title: tr('Audit Log') })} />
                <RootStack.Screen name="DayReport"       component={DayReportScreen}       options={() => ({ headerShown: true, title: tr("Day Close & Reports") })} />
                <RootStack.Screen name="Receipt"         component={ReceiptScreen}         options={() => ({ headerShown: true, title: tr("Receipt") })} />
                <RootStack.Screen name="ReceiptSettings" component={ReceiptSettingsScreen} options={() => ({ headerShown: true, title: tr('Settings') })} />
                <RootStack.Screen name="PracticeRecords" component={PracticeRecordsScreen} options={() => ({ headerShown: true, title: tr('Practice Records') })} />
                <RootStack.Screen name="Clinical"        component={ClinicalScreen}        options={() => ({ headerShown: true, title: tr("Ward · Surgery · Grooming") })} />
                <RootStack.Screen name="FlowBoard"       component={FlowBoardScreen}       options={() => ({ headerShown: true, title: tr("Patient flow") })} />
                <RootStack.Screen name="TreatmentSheet"  component={TreatmentSheetScreen}  options={() => ({ headerShown: true, title: tr("Treatment sheet") })} />
                <RootStack.Screen name="LabQueue"        component={LabQueueScreen}        options={() => ({ headerShown: true, title: tr("Lab queue") })} />
                <RootStack.Screen name="BookingRequests" component={BookingRequestsScreen} options={() => ({ headerShown: true, title: tr("Booking requests") })} />
                <RootStack.Screen name="OwnerUpdates" component={OwnerUpdatesScreen} options={() => ({ headerShown: true, title: tr("Owner updates") })} />
                <RootStack.Screen name="Estimate"        component={EstimateScreen}        options={() => ({ headerShown: true, title: tr("Estimate") })} />
                <RootStack.Screen name="ClientDetail"    component={ClientDetailScreen}    options={() => ({ headerShown: true, title: tr("Client") })} />
                <RootStack.Screen name="PatientDetail"   component={PatientDetailScreen}   options={() => ({ headerShown: true, title: tr('Patient') })} />
                <RootStack.Screen name="VisitRecord"     component={VisitRecordScreen}     options={{ headerShown: true, title: 'Visit Record' }} />
                <RootStack.Screen name="Invoice"         component={InvoiceScreen}         options={() => ({ headerShown: true, title: tr("Bill this visit") })} />
                <RootStack.Screen name="FeeList"         component={FeeListScreen}         options={() => ({ headerShown: true, title: tr("Fee List") })} />
                <RootStack.Screen name="Outstanding"     component={OutstandingScreen}     options={() => ({ headerShown: true, title: tr("Unpaid Bills") })} />
                <RootStack.Screen name="ControlledRegister" component={ControlledRegisterScreen} options={() => ({ headerShown: true, title: tr('Controlled-Drug Register') })} />
                <RootStack.Screen name="ClinicUse" component={ClinicUseScreen} options={() => ({ headerShown: true, title: tr('Use in clinic') })} />
                <RootStack.Screen name="StoreReport" component={StoreReportScreen} options={() => ({ headerShown: true, title: tr('Store report') })} />
                <RootStack.Screen name="Diary" component={DiaryScreen} options={() => ({ headerShown: true, title: tr("Diary") })} />
                <RootStack.Screen name="Reminders" component={RemindersScreen} options={() => ({ headerShown: true, title: tr("Reminders") })} />
                <RootStack.Screen name="Statement" component={StatementScreen} options={() => ({ headerShown: true, title: tr("Monthly Statement") })} />
                <RootStack.Screen name="PracticeUpgrade" component={PracticeUpgradeScreen} options={() => ({ headerShown: true, title: tr('Practice Records') })} />
                <RootStack.Screen name="BusinessUpgrade" component={BusinessUpgradeScreen} options={() => ({ headerShown: true, title: tr('Business Suite') })} />
                <RootStack.Screen name="PaystackWebView" component={PaystackWebView}       options={{ headerShown: false }} />
              </>
            )}

            {ownerMode && (
              <>
                <RootStack.Screen name="MainTabs" component={MainTabs} />
                <RootStack.Screen
                  name="VetProfile"
                  component={VetProfileScreen}
                  options={{ headerShown: true, title: 'Vet Profile' }}
                />
                <RootStack.Screen
                  name="ShopProfile"
                  component={ShopProfileScreen}
                  options={{ headerShown: true, title: 'Shop Profile' }}
                />
                <RootStack.Screen
                  name="KennelProfile"
                  component={KennelProfileScreen}
                  options={{ headerShown: true, title: 'Kennel Profile' }}
                />
                <RootStack.Screen
                  name="ServiceProfile"
                  component={ServiceProfileScreen}
                  options={{ headerShown: true, title: 'Profile' }}
                />
                <RootStack.Screen
                  name="Favorites"
                  component={FavoritesScreen}
                  options={{ headerShown: true, title: 'My Favourites' }}
                />
                <RootStack.Screen
                  name="ExploreOptions"
                  component={ExploreOptionsScreen}
                  options={{ headerShown: true, title: 'Explore' }}
                />
                <RootStack.Screen
                  name="VerifyProfessional"
                  component={VerifyProfessionalScreen}
                  options={{ headerShown: true, title: 'Verify Professional' }}
                />
                <RootStack.Screen
                  name="AddressInput"
                  component={AddressInputScreen}
                  options={{ headerShown: true, title: 'Enter Address' }}
                />
                <RootStack.Screen
                  name="SubscriptionScreen"
                  component={SubscriptionScreen}
                  options={{ headerShown: true, title: 'Subscription' }}
                />
                <RootStack.Screen
                  name="BoostListing"
                  component={BoostListingScreen}
                  options={{ headerShown: true, title: 'Boost Listing' }}
                />
                <RootStack.Screen
                  name="Wallet"
                  component={WalletScreen}
                  options={{ headerShown: true, title: 'My Wallet' }}
                />
                <RootStack.Screen name="Blog"     component={BlogScreen}     options={{ headerShown: true, title: 'Blog' }} />
                <RootStack.Screen name="BlogPost" component={BlogPostScreen} options={{ headerShown: true, title: 'Article' }} />
                <RootStack.Screen name="HelpVideos"      component={HelpVideosScreen}      options={{ headerShown: true, title: 'Help & Tutorials' }} />
                <RootStack.Screen name="HelpVideoPlayer" component={HelpVideoPlayerScreen} options={{ headerShown: false }} />
                <RootStack.Screen name="Market"        component={MarketScreen}        options={{ headerShown: true, title: 'Xpress Market' }} />
                <RootStack.Screen name="ListingDetail" component={ListingDetailScreen} options={{ headerShown: true, title: 'Listing' }} />
                <RootStack.Screen name="CreateListing" component={CreateListingScreen} options={{ headerShown: true, title: 'Sell an Item' }} />
                <RootStack.Screen name="MyListings"    component={MyListingsScreen}    options={{ headerShown: true, title: 'My Listings' }} />
                <RootStack.Screen name="ListingBoost"  component={ListingBoostScreen}  options={{ headerShown: true, title: 'Boost Listing' }} />
                <RootStack.Screen name="NearbySearch"      component={NearbySearchScreen}      options={{ headerShown: true, title: 'Near Me' }} />
                <RootStack.Screen name="JobBoard"          component={JobBoardScreen}          options={{ headerShown: true, title: 'Job Board' }} />
                <RootStack.Screen name="JobPostingDetail"  component={JobPostingDetailScreen}  options={{ headerShown: true, title: 'Job Posting' }} />
                <RootStack.Screen name="CreateJobPosting"  component={CreateJobPostingScreen}  options={{ headerShown: true, title: 'Post a Job' }} />
                <RootStack.Screen name="MyJobPostings"     component={MyJobPostingsScreen}     options={{ headerShown: true, title: 'My Job Postings' }} />
                <RootStack.Screen
                  name="PracticeRecords"
                  component={PracticeRecordsScreen}
                  options={() => ({ headerShown: true, title: tr('Practice Records') })}
                />
                <RootStack.Screen
                  name="Clinical"
                  component={ClinicalScreen}
                  options={() => ({ headerShown: true, title: tr("Ward · Surgery · Grooming") })}
                />
                <RootStack.Screen name="FlowBoard" component={FlowBoardScreen} options={() => ({ headerShown: true, title: tr("Patient flow") })} />
                <RootStack.Screen name="TreatmentSheet" component={TreatmentSheetScreen} options={() => ({ headerShown: true, title: tr("Treatment sheet") })} />
                <RootStack.Screen name="LabQueue" component={LabQueueScreen} options={() => ({ headerShown: true, title: tr("Lab queue") })} />
                <RootStack.Screen name="BookingRequests" component={BookingRequestsScreen} options={() => ({ headerShown: true, title: tr("Booking requests") })} />
                <RootStack.Screen name="OwnerUpdates" component={OwnerUpdatesScreen} options={() => ({ headerShown: true, title: tr("Owner updates") })} />
                <RootStack.Screen name="Estimate" component={EstimateScreen} options={() => ({ headerShown: true, title: tr("Estimate") })} />
                <RootStack.Screen
                  name="PracticeUpgrade"
                  component={PracticeUpgradeScreen}
                  options={() => ({ headerShown: true, title: tr('Practice Records') })}
                />
                <RootStack.Screen
                  name="Business"
                  component={BusinessScreen}
                  options={() => ({ headerShown: true, title: tr('Business Suite') })}
                />
                <RootStack.Screen
                  name="Inventory"
                  component={InventoryScreen}
                  options={() => ({ headerShown: true, title: tr('Inventory') })}
                />
                <RootStack.Screen name="Reorder" component={ReorderScreen} options={() => ({ headerShown: true, title: tr('Reorder & supplier orders') })} />
                <RootStack.Screen
                  name="ProductDetail"
                  component={ProductDetailScreen}
                  options={() => ({ headerShown: true, title: tr("Product") })}
                />
                <RootStack.Screen
                  name="RecordSale"
                  component={RecordSaleScreen}
                  options={() => ({ headerShown: true, title: tr('Record Sale') })}
                />
                <RootStack.Screen
                  name="SalesReport"
                  component={SalesReportScreen}
                  options={() => ({ headerShown: true, title: tr('Sales & Reports') })}
                />
                <RootStack.Screen
                  name="Staff"
                  component={StaffScreen}
                  options={{ headerShown: true, title: 'Sales Reps' }}
                />
                <RootStack.Screen
                  name="AuditLog"
                  component={AuditLogScreen}
                  options={() => ({ headerShown: true, title: tr('Audit Log') })}
                />
                <RootStack.Screen
                  name="DayReport"
                  component={DayReportScreen}
                  options={() => ({ headerShown: true, title: tr("Day Close & Reports") })}
                />
                <RootStack.Screen
                  name="Receipt"
                  component={ReceiptScreen}
                  options={() => ({ headerShown: true, title: tr("Receipt") })}
                />
                <RootStack.Screen
                  name="ReceiptSettings"
                  component={ReceiptSettingsScreen}
                  options={() => ({ headerShown: true, title: tr('Settings') })}
                />
                <RootStack.Screen
                  name="BusinessUpgrade"
                  component={BusinessUpgradeScreen}
                  options={() => ({ headerShown: true, title: tr('Business Suite') })}
                />
                <RootStack.Screen
                  name="ClientDetail"
                  component={ClientDetailScreen}
                  options={() => ({ headerShown: true, title: tr("Client") })}
                />
                <RootStack.Screen
                  name="PatientDetail"
                  component={PatientDetailScreen}
                  options={() => ({ headerShown: true, title: tr('Patient') })}
                />
                <RootStack.Screen
                  name="VisitRecord"
                  component={VisitRecordScreen}
                  options={{ headerShown: true, title: 'Visit Record' }}
                />
                <RootStack.Screen name="Invoice" component={InvoiceScreen} options={() => ({ headerShown: true, title: tr("Bill this visit") })} />
                <RootStack.Screen name="FeeList" component={FeeListScreen} options={() => ({ headerShown: true, title: tr("Fee List") })} />
                <RootStack.Screen name="Outstanding" component={OutstandingScreen} options={() => ({ headerShown: true, title: tr("Unpaid Bills") })} />
                <RootStack.Screen name="ControlledRegister" component={ControlledRegisterScreen} options={() => ({ headerShown: true, title: tr('Controlled-Drug Register') })} />
                <RootStack.Screen name="ClinicUse" component={ClinicUseScreen} options={() => ({ headerShown: true, title: tr('Use in clinic') })} />
                <RootStack.Screen name="StoreReport" component={StoreReportScreen} options={() => ({ headerShown: true, title: tr('Store report') })} />
                <RootStack.Screen name="Diary" component={DiaryScreen} options={() => ({ headerShown: true, title: tr("Diary") })} />
                <RootStack.Screen name="Reminders" component={RemindersScreen} options={() => ({ headerShown: true, title: tr("Reminders") })} />
                <RootStack.Screen name="Statement" component={StatementScreen} options={() => ({ headerShown: true, title: tr("Monthly Statement") })} />
                <RootStack.Screen
                  name="ProfessionalOnboarding"
                  component={ProfessionalOnboardingScreen}
                  options={{ presentation: 'modal', headerShown: true, title: 'Professional Onboarding' }}
                />
                <RootStack.Screen
                  name="KennelOnboarding"
                  component={KennelOnboardingScreen}
                  options={{ presentation: 'modal', headerShown: true, title: 'Kennel Onboarding' }}
                />
                <RootStack.Screen
                  name="ShopOnboarding"
                  component={ShopOnboardingScreen}
                  options={{ presentation: 'modal', headerShown: true, title: 'Shop Onboarding' }}
                />
                <RootStack.Screen
                  name="PaystackWebView"
                  component={PaystackWebView}
                  options={{ headerShown: false }}
                />
                <RootStack.Screen
                  name="Chat"
                  component={ChatScreen}
                  options={({ route }) => ({
                    headerShown: true,
                    title: route.params.otherUserName,
                    headerStyle:      { backgroundColor: '#E8610A' },
                    headerTintColor:  '#fff',
                    headerTitleStyle: { fontWeight: 'bold' },
                  })}
                />
              </>
            )}
          </RootStack.Navigator>
        </NavigationContainer>
        </View>
      </NavigationErrorBoundary>
    </AuthContext.Provider>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// STYLES
// ─────────────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  centered: {
    flex:            1,
    justifyContent:  'center',
    alignItems:      'center',
    backgroundColor: '#fff',
    padding:         24,
  },
  appName: {
    fontSize:      28,
    fontWeight:    '700',
    color:         '#E8610A',
    letterSpacing: 0.5,
  },
  errorTitle: {
    fontSize:   20,
    fontWeight: '700',
    color:      '#1C1C1E',
    marginTop:  16,
  },
  errorMessage: {
    fontSize:  14,
    color:     '#8E8E93',
    marginTop: 8,
    textAlign: 'center',
  },
  retryButton: {
    marginTop:         24,
    backgroundColor:   '#E8610A',
    paddingHorizontal: 32,
    paddingVertical:   12,
    borderRadius:      10,
  },
  retryText: {
    color:      '#fff',
    fontSize:   16,
    fontWeight: '600',
  },
  offlineBanner: {
    backgroundColor: '#1F2937',
    flexDirection:   'row',
    alignItems:      'center',
    justifyContent:  'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
    zIndex: 999,
  },
  offlineBannerText: {
    color:      '#fff',
    fontSize:   13,
    fontWeight: '600',
  },
});