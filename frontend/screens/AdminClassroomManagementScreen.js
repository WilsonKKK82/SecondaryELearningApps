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
import { BookOpen, Building2, Trash2, Users } from 'lucide-react-native';
import { AuthContext } from '../auth/AuthContext';
import StateIllustration from '../components/StateIllustration';

export default function AdminClassroomManagementScreen() {
  const { token, user, apiBaseUrl } = useContext(AuthContext);
  const insets = useSafeAreaInsets();
  const role = String(user?.role || '').toLowerCase();

  const [classrooms, setClassrooms] = useState([]);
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

  async function loadClassrooms({ silent = false, showAlertOnError = true } = {}) {
    if (!token || role !== 'admin') return;
    if (!silent) setIsLoading(true);

    try {
      const result = await callApi('/admin/classrooms', {
        method: 'GET',
        headers,
      });

      if (!result.ok) {
        if (showAlertOnError) {
          Alert.alert('Classroom list unavailable', String(result?.data?.detail || 'Request failed'));
        }
        return;
      }

      setClassrooms(Array.isArray(result.data) ? result.data : []);
    } finally {
      if (!silent) setIsLoading(false);
    }
  }

  useFocusEffect(
    React.useCallback(() => {
      loadClassrooms({ showAlertOnError: false });
    }, [token, role])
  );

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await loadClassrooms({ silent: true, showAlertOnError: false });
    } finally {
      setIsRefreshing(false);
    }
  }

  function handleDeleteClassroom(classroom) {
    Alert.alert(
      'Delete classroom?',
      `Remove ${classroom.name} and all related quizzes/submissions?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const result = await callApi(`/admin/classrooms/${classroom.id}`, {
              method: 'DELETE',
              headers,
            });
            if (!result.ok) {
              Alert.alert('Delete failed', String(result?.data?.detail || 'Request failed'));
              return;
            }
            await loadClassrooms({ silent: true, showAlertOnError: false });
          },
        },
      ]
    );
  }

  if (role !== 'admin') {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <StateIllustration iconKey="classroom" title="Only admin can access classroom management." />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} />}
      >
        <View style={styles.heroCard}>
          <View style={styles.heroRow}>
            <Building2 size={18} color="#9A3412" />
            <Text style={styles.heroTag}>Classroom Management</Text>
          </View>
          <Text style={styles.heroTitle}>Manage Active Classrooms</Text>
          <Text style={styles.heroBody}>Inspect classes and remove invalid or duplicate classrooms.</Text>
        </View>

        {isLoading ? <ActivityIndicator color="#9A3412" style={{ marginTop: 12 }} /> : null}

        {classrooms.length === 0 ? (
          <StateIllustration iconKey="classroom" title="No classrooms found." />
        ) : (
          classrooms.map((classroom) => (
            <View key={String(classroom.id)} style={styles.card}>
              <Text style={styles.className}>{classroom.name}</Text>
              <Text style={styles.classMeta}>Code {classroom.class_code}</Text>
              <Text style={styles.classMeta}>Teacher: {classroom.teacher_name || `Teacher #${classroom.teacher_id}`}</Text>

              <View style={styles.metricRow}>
                <View style={styles.metricPill}>
                  <Users size={14} color="#7C2D12" />
                  <Text style={styles.metricText}>{classroom.student_count || 0}</Text>
                </View>
                <View style={styles.metricPill}>
                  <BookOpen size={14} color="#7C2D12" />
                  <Text style={styles.metricText}>{classroom.quiz_count || 0}</Text>
                </View>
              </View>

              <TouchableOpacity style={styles.deleteButton} onPress={() => handleDeleteClassroom(classroom)}>
                <Trash2 size={14} color="#FFFFFF" />
                <Text style={styles.deleteButtonText}>Delete Classroom</Text>
              </TouchableOpacity>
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
  heroBody: { marginTop: 8, color: '#9A3412' },

  card: {
    marginTop: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FDBA74',
    borderRadius: 14,
    padding: 12,
  },
  className: { color: '#0F172A', fontWeight: '800', fontSize: 16 },
  classMeta: { marginTop: 4, color: '#9A3412', fontSize: 12 },
  metricRow: { marginTop: 10, flexDirection: 'row', gap: 8 },
  metricPill: {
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
  metricText: { color: '#7C2D12', fontWeight: '700' },
  deleteButton: {
    marginTop: 12,
    minHeight: 40,
    borderRadius: 999,
    backgroundColor: '#B42318',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  deleteButtonText: { color: '#FFFFFF', fontWeight: '800' },
  emptyText: {
    marginTop: 12,
    color: '#9A3412',
    borderWidth: 1,
    borderColor: '#FDBA74',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    padding: 12,
  },
});
