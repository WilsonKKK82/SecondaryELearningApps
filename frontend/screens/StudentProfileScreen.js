import React, { useContext } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronRight, LogOut, Mail } from 'lucide-react-native';
import { AuthContext } from '../auth/AuthContext';
import { expoDesign } from '../constants/expoDesign';
import StateIllustration from '../components/StateIllustration';

const { color, radius, shadowWhisper } = expoDesign;

function titleCaseRole(role) {
  const normalized = String(role || '').toLowerCase();
  if (!normalized) return 'Student';
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

function getInitial(fullName, email) {
  const value = String(fullName || email || '').trim();
  return value ? value.charAt(0).toUpperCase() : 'S';
}

export default function StudentProfileScreen({ navigation }) {
  const { token, user, logout } = useContext(AuthContext);

  async function handleLogout() {
    await logout();
    navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
  }

  if (!token) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.centered}>
          <StateIllustration iconKey="classroom" title="Login first to view your profile." />
        </View>
      </SafeAreaView>
    );
  }

  const displayName = user?.full_name || 'Student';
  const accountItems = [
    { label: 'Edit Profile', route: 'StudentEditProfile' },
    { label: 'Change Password', route: 'StudentChangePassword' },
    { label: 'My Classes', route: 'StudentMyClasses' },
    { label: 'Help / About', route: 'StudentHelpAbout' },
  ];

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
      >
        <Text style={styles.pageTitle}>Student Profile</Text>

        <View style={styles.profileCard}>
          <View style={styles.profileTopRow}>
            <View style={styles.avatarWrap}>
              <Text style={styles.avatarText}>{getInitial(user?.full_name, user?.email)}</Text>
            </View>

            <View style={styles.identityWrap}>
              <Text style={styles.fullName}>{displayName}</Text>
              <Text style={styles.roleText}>Role: {titleCaseRole(user?.role)}</Text>
            </View>
          </View>

          <View style={styles.contactRow}>
            <Mail size={18} color={color.textMuted} />
            <Text style={styles.contactText}>{user?.email || 'No email'}</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Account</Text>
        <View style={styles.settingsCard}>
          {accountItems.map((item, index) => (
            <TouchableOpacity
              key={item.route}
              style={[styles.settingRow, index < accountItems.length - 1 && styles.settingRowDivider]}
              onPress={() => navigation.navigate(item.route)}
              accessibilityRole="button"
              accessibilityLabel={item.label}
            >
              <Text style={styles.settingLabel}>{item.label}</Text>
              <ChevronRight size={20} color={color.textMuted} />
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity
          style={styles.logoutButton}
          onPress={handleLogout}
          accessibilityRole="button"
          accessibilityLabel="Logout"
        >
          <LogOut size={20} color={color.text} />
          <Text style={styles.logoutText}>Logout</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: color.bg },
  screen: { flex: 1, backgroundColor: color.bg },
  content: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },

  pageTitle: {
    color: color.headline,
    fontSize: 28,
    fontWeight: '800',
    marginBottom: 14,
    letterSpacing: -0.5,
  },
  profileCard: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.panel,
    padding: 18,
    ...shadowWhisper,
  },
  profileTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarWrap: {
    width: 76,
    height: 76,
    borderRadius: radius.pill,
    backgroundColor: color.black,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: color.white,
    fontSize: 32,
    fontWeight: '700',
  },
  identityWrap: { marginLeft: 14, flex: 1 },
  fullName: {
    color: color.headline,
    fontSize: 20,
    fontWeight: '800',
  },
  roleText: {
    marginTop: 5,
    color: color.textSecondary,
    fontSize: 14,
  },
  contactRow: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  contactText: {
    color: color.textSecondary,
    fontSize: 14,
    flex: 1,
  },

  sectionTitle: {
    color: color.headline,
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 10,
    marginTop: 24,
  },
  settingsCard: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.panel,
    overflow: 'hidden',
    ...shadowWhisper,
  },
  settingRow: {
    minHeight: 62,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  settingRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: color.border,
  },
  settingLabel: {
    color: color.text,
    fontSize: 17,
    fontWeight: '600',
  },
  logoutButton: {
    marginTop: 18,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: radius.button,
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    ...shadowWhisper,
  },
  logoutText: {
    color: color.text,
    fontSize: 16,
    fontWeight: '700',
  },
});
