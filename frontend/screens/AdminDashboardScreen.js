import React, { useContext, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowRight, Building2, ShieldCheck, UserRoundPlus, Users } from 'lucide-react-native';
import { AuthContext } from '../auth/AuthContext';
import StateIllustration from '../components/StateIllustration';

export default function AdminDashboardScreen({ navigation }) {
  const { token, user, apiBaseUrl } = useContext(AuthContext);
  const insets = useSafeAreaInsets();

  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [teachers, setTeachers] = useState([]);
  const [classrooms, setClassrooms] = useState([]);
  const [unresolvedPosts, setUnresolvedPosts] = useState(0);

  const headers = useMemo(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    }),
    [token]
  );

  async function callApi(path, options = {}) {
    try {
      const response = await fetch(`${apiBaseUrl}${path}`, options);
      const text = await response.text();
      let data = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = { detail: text || `HTTP ${response.status}` };
      }
      return { ok: response.ok, status: response.status, data };
    } catch (error) {
      return {
        ok: false,
        status: 0,
        data: { detail: 'Cannot connect to backend.' },
        error,
      };
    }
  }

  async function loadDashboardData({ silent = false } = {}) {
    if (!token) return;
    if (!silent) setIsLoading(true);

    try {
      const [teachersRes, classroomsRes, postsRes] = await Promise.all([
        callApi('/admin/teachers', { method: 'GET', headers }),
        callApi('/classrooms/', { method: 'GET', headers }),
        callApi('/community/posts', { method: 'GET', headers }),
      ]);

      if (!teachersRes.ok && teachersRes.status !== 0) {
        Alert.alert('Teacher list unavailable', String(teachersRes?.data?.detail || 'Request failed'));
      }

      const teacherList = teachersRes.ok && Array.isArray(teachersRes.data) ? teachersRes.data : [];
      const classroomList = classroomsRes.ok && Array.isArray(classroomsRes.data) ? classroomsRes.data : [];
      const postList = postsRes.ok && Array.isArray(postsRes.data) ? postsRes.data : [];

      setTeachers(teacherList);
      setClassrooms(classroomList);
      setUnresolvedPosts(postList.filter((post) => !post.solved_comment_id).length);
    } finally {
      if (!silent) setIsLoading(false);
    }
  }

  useFocusEffect(
    React.useCallback(() => {
      loadDashboardData();
    }, [token, apiBaseUrl])
  );

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await loadDashboardData({ silent: true });
    } finally {
      setIsRefreshing(false);
    }
  }

  if (!token) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <StateIllustration iconKey="classroom" title="Login first to view admin dashboard." />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: 8,
            paddingBottom: 26 + insets.bottom,
          },
        ]}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} />}
      >
        <View style={styles.heroCard}>
          <View style={styles.heroRow}>
            <ShieldCheck size={22} color="#FFE6B6" />
            <Text style={styles.heroTag}>Admin Control Center</Text>
          </View>
          <Text style={styles.heroTitle}>Welcome, {user?.full_name || 'Administrator'}</Text>
          <Text style={styles.heroBody}>Monitor teacher provisioning, classroom growth, and unresolved learning discussions.</Text>
        </View>

        {isLoading ? <ActivityIndicator color="#9A3412" style={{ marginBottom: 12 }} /> : null}

        <View style={styles.metricRow}>
          <View style={styles.metricCard}>
            <Users size={18} color="#9A3412" />
            <Text style={styles.metricValue}>{teachers.length}</Text>
            <Text style={styles.metricLabel}>Teachers</Text>
          </View>

          <View style={styles.metricCard}>
            <Building2 size={18} color="#9A3412" />
            <Text style={styles.metricValue}>{classrooms.length}</Text>
            <Text style={styles.metricLabel}>Classrooms</Text>
          </View>

          <View style={styles.metricCard}>
            <UserRoundPlus size={18} color="#9A3412" />
            <Text style={styles.metricValue}>{unresolvedPosts}</Text>
            <Text style={styles.metricLabel}>Unresolved Posts</Text>
          </View>
        </View>

        <View style={styles.panelCard}>
          <Text style={styles.sectionTitle}>Admin Actions</Text>

          <TouchableOpacity style={styles.actionRow} onPress={() => navigation.navigate('Users')}>
            <View style={styles.actionLeft}>
              <Users size={18} color="#9A3412" />
              <Text style={styles.actionText}>Manage Teachers</Text>
            </View>
            <ArrowRight size={18} color="#9A3412" />
          </TouchableOpacity>

          <TouchableOpacity style={styles.actionRow} onPress={() => navigation.navigate('Classrooms')}>
            <View style={styles.actionLeft}>
              <Building2 size={18} color="#9A3412" />
              <Text style={styles.actionText}>Review Classrooms</Text>
            </View>
            <ArrowRight size={18} color="#9A3412" />
          </TouchableOpacity>

          <TouchableOpacity style={styles.actionRow} onPress={() => navigation.navigate('Moderation')}>
            <View style={styles.actionLeft}>
              <ShieldCheck size={18} color="#9A3412" />
              <Text style={styles.actionText}>Community Moderation View</Text>
            </View>
            <ArrowRight size={18} color="#9A3412" />
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionTitle}>Latest Teacher Accounts</Text>
        {teachers.length === 0 ? (
          <StateIllustration iconKey="classroom" title="No teacher accounts yet." />
        ) : (
          teachers.slice(0, 6).map((teacher) => (
            <View key={String(teacher.id)} style={styles.listCard}>
              <Text style={styles.listTitle}>{teacher.full_name || 'Unnamed Teacher'}</Text>
              <Text style={styles.listMeta}>{teacher.email}</Text>
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#FAF4EC' },
  container: { flex: 1, backgroundColor: '#FAF4EC' },
  content: { paddingHorizontal: 16 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  notice: { color: '#7C2D12', fontSize: 16, textAlign: 'center' },
  heroCard: {
    backgroundColor: '#9A3412',
    borderRadius: 20,
    padding: 18,
    marginBottom: 12,
  },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroTag: { color: '#FFE6B6', fontWeight: '700' },
  heroTitle: { marginTop: 6, color: '#FFFFFF', fontSize: 22, fontWeight: '800' },
  heroBody: { marginTop: 8, color: '#FED7AA', lineHeight: 20 },
  metricRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  metricCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FDBA74',
    borderRadius: 14,
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 8,
  },
  metricValue: { marginTop: 8, fontSize: 24, fontWeight: '800', color: '#7C2D12' },
  metricLabel: { marginTop: 4, color: '#9A3412', fontWeight: '600', fontSize: 12, textAlign: 'center' },
  panelCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FDBA74',
    borderRadius: 16,
    padding: 12,
  },
  sectionTitle: {
    color: '#7C2D12',
    fontSize: 18,
    fontWeight: '800',
    marginTop: 10,
    marginBottom: 8,
  },
  actionRow: {
    minHeight: 48,
    borderRadius: 10,
    backgroundColor: '#FFF7ED',
    paddingHorizontal: 8,
    marginBottom: 6,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  actionLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  actionText: { color: '#7C2D12', fontWeight: '700' },
  listCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FDBA74',
    borderRadius: 14,
    padding: 12,
    marginBottom: 9,
  },
  listTitle: { color: '#0F172A', fontWeight: '800', fontSize: 15 },
  listMeta: { marginTop: 4, color: '#9A3412', fontSize: 12 },
  emptyText: {
    color: '#9A3412',
    borderWidth: 1,
    borderColor: '#FDBA74',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    padding: 12,
    marginBottom: 8,
  },
});
