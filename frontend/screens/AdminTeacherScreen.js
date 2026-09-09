import React, { useContext, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { GraduationCap, ShieldCheck, UserRoundPlus, Users } from 'lucide-react-native';
import { AuthContext } from '../auth/AuthContext';
import StateIllustration from '../components/StateIllustration';

const roleFilters = ['all', 'admin', 'teacher', 'student'];

function roleBadgeStyle(role) {
  const normalized = String(role || '').toLowerCase();
  if (normalized === 'admin') {
    return { bg: '#FFF1DC', border: '#FDBA74', text: '#9A3412' };
  }
  if (normalized === 'teacher') {
    return { bg: '#E9EDFF', border: '#C7D2FE', text: '#4338CA' };
  }
  return { bg: '#EEF2F7', border: '#D6DCE7', text: '#334155' };
}

export default function AdminTeacherScreen() {
  const { token, user, apiBaseUrl } = useContext(AuthContext);
  const insets = useSafeAreaInsets();
  const role = String(user?.role || '').toLowerCase();

  const [users, setUsers] = useState([]);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [activeRoleFilter, setActiveRoleFilter] = useState('all');
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const headers = useMemo(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    }),
    [token]
  );

  async function callApi(path, options = {}) {
    try {
      const res = await fetch(`${apiBaseUrl}${path}`, options);
      const text = await res.text();
      let data = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = { detail: text || `HTTP ${res.status}` };
      }
      return { ok: res.ok, status: res.status, data };
    } catch (error) {
      return { ok: false, status: 0, data: { detail: 'Network error' }, error };
    }
  }

  async function loadUsers({ silent = false, showAlertOnError = true } = {}) {
    if (!token || role !== 'admin') return;
    if (!silent) setIsLoading(true);

    try {
      const res = await callApi('/admin/users', { method: 'GET', headers });
      if (!res.ok) {
        if (showAlertOnError) {
          Alert.alert('User list unavailable', String(res?.data?.detail || 'Request failed'));
        }
        return;
      }
      setUsers(Array.isArray(res.data) ? res.data : []);
    } finally {
      if (!silent) setIsLoading(false);
    }
  }

  useFocusEffect(
    React.useCallback(() => {
      loadUsers({ showAlertOnError: false });
    }, [token, role])
  );

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await loadUsers({ silent: true, showAlertOnError: false });
    } finally {
      setIsRefreshing(false);
    }
  }

  async function handleCreateTeacher() {
    if (!fullName.trim() || !email.trim() || !password) {
      Alert.alert('Missing data', 'Full name, email and password are required.');
      return;
    }

    setIsLoading(true);
    try {
      const result = await callApi('/admin/teachers', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          full_name: fullName.trim(),
          email: email.trim(),
          password,
        }),
      });
      if (!result.ok) {
        Alert.alert('Create teacher failed', String(result?.data?.detail || 'Request failed'));
        return;
      }
      setFullName('');
      setEmail('');
      setPassword('');
      await loadUsers({ silent: true, showAlertOnError: false });
    } finally {
      setIsLoading(false);
    }
  }

  async function handleRoleChange(userId, nextRole) {
    const target = users.find((entry) => Number(entry.id) === Number(userId));
    if (!target) return;
    if (String(target.role || '').toLowerCase() === String(nextRole || '').toLowerCase()) return;

    const result = await callApi(`/admin/users/${userId}/role`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ role: nextRole }),
    });

    if (!result.ok) {
      Alert.alert('Role update failed', String(result?.data?.detail || 'Request failed'));
      return;
    }

    await loadUsers({ silent: true, showAlertOnError: false });
  }

  if (role !== 'admin') {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <StateIllustration iconKey="classroom" title="Only admin can access user management." />
        </View>
      </SafeAreaView>
    );
  }

  const adminCount = users.filter((entry) => String(entry.role || '').toLowerCase() === 'admin').length;
  const teacherCount = users.filter((entry) => String(entry.role || '').toLowerCase() === 'teacher').length;
  const studentCount = users.filter((entry) => String(entry.role || '').toLowerCase() === 'student').length;

  const visibleUsers = users.filter((entry) => {
    if (activeRoleFilter === 'all') return true;
    return String(entry.role || '').toLowerCase() === activeRoleFilter;
  });

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} />}
      >
        <View style={styles.heroCard}>
          <View style={styles.heroRow}>
            <ShieldCheck size={18} color="#9A3412" />
            <Text style={styles.heroTag}>User Management</Text>
          </View>
          <Text style={styles.heroTitle}>Accounts and Roles</Text>
          <View style={styles.countRow}>
            <View style={styles.countPill}>
              <Users size={14} color="#7C2D12" />
              <Text style={styles.countText}>{users.length}</Text>
            </View>
            <View style={styles.countPill}><Text style={styles.countMeta}>Admins {adminCount}</Text></View>
            <View style={styles.countPill}><Text style={styles.countMeta}>Teachers {teacherCount}</Text></View>
            <View style={styles.countPill}><Text style={styles.countMeta}>Students {studentCount}</Text></View>
          </View>
        </View>

        <View style={styles.panelCard}>
          <View style={styles.sectionHeaderRow}>
            <UserRoundPlus size={16} color="#9A3412" />
            <Text style={styles.sectionTitle}>Create Teacher</Text>
          </View>
          <TextInput style={styles.input} value={fullName} onChangeText={setFullName} placeholder="Full name" />
          <TextInput style={styles.input} value={email} onChangeText={setEmail} placeholder="Email" autoCapitalize="none" />
          <TextInput style={styles.input} value={password} onChangeText={setPassword} placeholder="Password" secureTextEntry />
          <TouchableOpacity style={styles.primaryButton} onPress={handleCreateTeacher} disabled={isLoading}>
            {isLoading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryButtonText}>Create Teacher Account</Text>}
          </TouchableOpacity>
        </View>

        <View style={styles.sectionHeaderRowOuter}>
          <Text style={styles.sectionTitle}>Users</Text>
          <Text style={styles.sectionMeta}>{visibleUsers.length} shown</Text>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {roleFilters.map((filterRole) => {
            const active = activeRoleFilter === filterRole;
            return (
              <TouchableOpacity
                key={filterRole}
                style={[styles.filterChip, active && styles.filterChipActive]}
                onPress={() => setActiveRoleFilter(filterRole)}
              >
                <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>{filterRole.toUpperCase()}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {visibleUsers.length === 0 ? (
          <StateIllustration iconKey="classroom" title="No users for this filter." />
        ) : (
          visibleUsers.map((entry) => {
            const roleStyle = roleBadgeStyle(entry.role);
            return (
              <View key={String(entry.id)} style={styles.userCard}>
                <View style={styles.userTopRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.userName}>{entry.full_name || 'Unnamed User'}</Text>
                    <Text style={styles.userMeta}>{entry.email}</Text>
                  </View>
                  <View style={[styles.roleBadge, { backgroundColor: roleStyle.bg, borderColor: roleStyle.border }]}>
                    {String(entry.role || '').toLowerCase() === 'teacher' ? <GraduationCap size={12} color={roleStyle.text} /> : null}
                    <Text style={[styles.roleBadgeText, { color: roleStyle.text }]}>{String(entry.role || '').toUpperCase()}</Text>
                  </View>
                </View>

                <View style={styles.roleActionRow}>
                  <TouchableOpacity style={styles.smallButton} onPress={() => handleRoleChange(entry.id, 'student')}>
                    <Text style={styles.smallButtonText}>Student</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.smallButton} onPress={() => handleRoleChange(entry.id, 'teacher')}>
                    <Text style={styles.smallButtonText}>Teacher</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.smallButton} onPress={() => handleRoleChange(entry.id, 'admin')}>
                    <Text style={styles.smallButtonText}>Admin</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#FAF4EC' },
  container: { flex: 1, backgroundColor: '#FAF4EC' },
  content: { paddingHorizontal: 16, paddingTop: 10 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  notice: { color: '#7C2D12', fontSize: 16, textAlign: 'center' },

  heroCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FDBA74',
    borderRadius: 16,
    padding: 14,
  },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroTag: { color: '#9A3412', fontWeight: '700' },
  heroTitle: { marginTop: 6, color: '#0F172A', fontWeight: '800', fontSize: 22 },
  countRow: { marginTop: 10, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  countPill: {
    borderWidth: 1,
    borderColor: '#FDBA74',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFF7ED',
  },
  countText: { color: '#7C2D12', fontWeight: '800' },
  countMeta: { color: '#9A3412', fontWeight: '700', fontSize: 12 },

  panelCard: {
    marginTop: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FDBA74',
    borderRadius: 16,
    padding: 12,
  },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  sectionHeaderRowOuter: {
    marginTop: 14,
    marginBottom: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: { color: '#7C2D12', fontWeight: '800', fontSize: 18 },
  sectionMeta: { color: '#9A3412', fontWeight: '700', fontSize: 12 },
  input: {
    backgroundColor: '#FFFBF6',
    borderWidth: 1,
    borderColor: '#FDBA74',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  primaryButton: {
    marginTop: 4,
    minHeight: 44,
    borderRadius: 999,
    backgroundColor: '#9A3412',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: { color: '#FFFFFF', fontWeight: '800' },

  filterRow: { gap: 8, paddingBottom: 10 },
  filterChip: {
    borderWidth: 1,
    borderColor: '#FDBA74',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#FFF7ED',
  },
  filterChipActive: {
    backgroundColor: '#9A3412',
    borderColor: '#9A3412',
  },
  filterChipText: { color: '#9A3412', fontWeight: '700', fontSize: 12 },
  filterChipTextActive: { color: '#FFFFFF' },

  userCard: {
    marginBottom: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FDBA74',
    borderRadius: 14,
    padding: 12,
  },
  userTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  userName: { color: '#0F172A', fontWeight: '800', fontSize: 15 },
  userMeta: { marginTop: 4, color: '#9A3412', fontSize: 12 },
  roleBadge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  roleBadgeText: { fontWeight: '800', fontSize: 11 },
  roleActionRow: { marginTop: 10, flexDirection: 'row', gap: 8 },
  smallButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#FDBA74',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    backgroundColor: '#FFF7ED',
  },
  smallButtonText: { color: '#7C2D12', fontWeight: '700', fontSize: 12 },
  emptyText: {
    color: '#9A3412',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FDBA74',
    borderRadius: 12,
    padding: 12,
  },
});
