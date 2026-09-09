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
import { SafeAreaView } from 'react-native-safe-area-context';
import { PlusCircle } from 'lucide-react-native';
import { AuthContext } from '../auth/AuthContext';
import { expoDesign } from '../constants/expoDesign';
import StateIllustration from '../components/StateIllustration';

const { color, radius, shadowWhisper } = expoDesign;
const accent = '#4F46E5';

function formatDateTime(value) {
  if (!value) return 'No due date';
  const ts = new Date(value).getTime();
  if (!Number.isFinite(ts)) return 'No due date';
  return new Date(ts).toLocaleString();
}

function formatAverage(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 'N/A';
  return `${num.toFixed(1)}%`;
}

function getQuizStatus(quiz) {
  const assigned = Number(quiz?.assigned_count || 0);
  const dueTs = quiz?.due_date ? new Date(quiz.due_date).getTime() : null;

  if (assigned <= 0) {
    return { label: 'Draft', tone: 'neutral' };
  }

  if (Number.isFinite(dueTs) && dueTs < Date.now()) {
    return { label: 'Closed', tone: 'muted' };
  }

  return { label: 'Active', tone: 'active' };
}

export default function TeacherQuizListScreen({ navigation, route }) {
  const { token, user, apiBaseUrl } = useContext(AuthContext);
  const role = String(user?.role || '').toLowerCase();
  const hasStackHeaderContext = route?.name === 'TeacherQuizResults';
  const safeAreaEdges = hasStackHeaderContext ? ['left', 'right', 'bottom'] : ['top', 'left', 'right'];

  const [quizzes, setQuizzes] = useState([]);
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

  async function loadQuizzes({ silent = false } = {}) {
    if (!token) return;
    if (!silent) setIsLoading(true);

    try {
      const result = await callApi('/teachers/me/quizzes', {
        method: 'GET',
        headers,
      });

      if (!result.ok) {
        Alert.alert('Quiz list unavailable', String(result?.data?.detail || 'Request failed'));
        return;
      }

      setQuizzes(Array.isArray(result.data) ? result.data : []);
    } finally {
      if (!silent) setIsLoading(false);
    }
  }

  useFocusEffect(
    React.useCallback(() => {
      loadQuizzes();
    }, [token])
  );

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await loadQuizzes({ silent: true });
    } finally {
      setIsRefreshing(false);
    }
  }

  if (!token || (role !== 'teacher' && role !== 'admin')) {
    return (
      <SafeAreaView style={styles.safeArea} edges={safeAreaEdges}>
        <View style={styles.centered}>
          <StateIllustration iconKey="quiz" title="Only teacher/admin accounts can access quiz management." />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={safeAreaEdges}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={accent} />}
      >
        <View style={styles.headerCard}>
          <Text style={styles.title}>Quiz Management</Text>
          <Text style={styles.subtitle}>Create, monitor, and review classroom quiz performance.</Text>

          <TouchableOpacity style={styles.createButton} onPress={() => navigation.navigate('TeacherQuizCreate')}>
            <PlusCircle size={18} color={color.white} />
            <Text style={styles.createButtonText}>Create Quiz</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>Your Quizzes</Text>
          <Text style={styles.sectionMeta}>{quizzes.length} total</Text>
        </View>

        {isLoading ? <ActivityIndicator color={accent} style={{ marginTop: 12 }} /> : null}

        {!isLoading && quizzes.length === 0 ? (
          <View style={styles.emptyCard}>
            <StateIllustration
              iconKey="quiz"
              title="No quizzes yet"
              description="Create your first quiz to assign it to a classroom."
            />
          </View>
        ) : (
          quizzes.map((quiz) => {
            const status = getQuizStatus(quiz);
            const assignedCount = Number(quiz.assigned_count || 0);
            const submissionCount = Number(quiz.submission_count || 0);
            const completionRate =
              assignedCount > 0 ? Math.round((submissionCount / assignedCount) * 100) : 0;

            return (
              <TouchableOpacity
                key={String(quiz.quiz_id)}
                style={styles.quizCard}
                activeOpacity={0.9}
                onPress={() =>
                  navigation.navigate('TeacherQuizDetail', {
                    quizId: quiz.quiz_id,
                    title: quiz.title,
                  })
                }
              >
                <View style={styles.quizHeaderRow}>
                  <Text style={styles.quizTitle}>{quiz.title}</Text>
                  <View
                    style={[
                      styles.statusBadge,
                      status.tone === 'active' && styles.statusBadgeActive,
                      status.tone === 'muted' && styles.statusBadgeMuted,
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusBadgeText,
                        status.tone === 'active' && styles.statusBadgeTextActive,
                        status.tone === 'muted' && styles.statusBadgeTextMuted,
                      ]}
                    >
                      {status.label}
                    </Text>
                  </View>
                </View>

                <Text style={styles.quizSub}>{quiz.classroom_name || `Classroom #${quiz.classroom_id}`}</Text>
                <Text style={styles.quizSub}>Due: {formatDateTime(quiz.due_date)}</Text>

                <View style={styles.metricRow}>
                  <View style={styles.metricCell}>
                    <Text style={styles.metricLabel}>Assigned</Text>
                    <Text style={styles.metricValue}>{quiz.assigned_count || 0}</Text>
                  </View>
                  <View style={styles.metricCell}>
                    <Text style={styles.metricLabel}>Submitted</Text>
                    <Text style={styles.metricValue}>{quiz.submission_count || 0}</Text>
                  </View>
                  <View style={styles.metricCell}>
                    <Text style={styles.metricLabel}>Avg</Text>
                    <Text style={styles.metricValue}>{formatAverage(quiz.average_score)}</Text>
                  </View>
                </View>

                <Text style={styles.completionHint}>Completion rate: {completionRate}%</Text>
                <Text style={styles.openHint}>Tap to open quiz detail and student reviews</Text>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: color.bg },
  container: { flex: 1, backgroundColor: color.bg },
  content: { padding: 16, paddingBottom: 28 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  notice: { color: color.textSecondary, fontSize: 16, textAlign: 'center' },

  headerCard: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: '#D4DAFE',
    borderRadius: radius.panel,
    padding: 14,
    ...shadowWhisper,
  },
  title: { color: color.headline, fontSize: 24, fontWeight: '800' },
  subtitle: { marginTop: 6, color: color.textSecondary, lineHeight: 20 },
  createButton: {
    marginTop: 12,
    minHeight: 46,
    borderRadius: radius.pill,
    backgroundColor: accent,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  createButtonText: { color: color.white, fontWeight: '700', fontSize: 15 },

  sectionRow: {
    marginTop: 16,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: { color: color.headline, fontSize: 22, fontWeight: '800' },
  sectionMeta: { color: color.textSecondary, fontWeight: '700' },

  emptyCard: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.card,
    padding: 14,
    ...shadowWhisper,
  },
  emptyTitle: { color: color.headline, fontWeight: '800', fontSize: 16 },
  emptyBody: { marginTop: 6, color: color.textSecondary, lineHeight: 20 },

  quizCard: {
    marginBottom: 10,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.card,
    padding: 12,
    ...shadowWhisper,
  },
  quizHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  quizTitle: { color: color.headline, fontWeight: '800', fontSize: 16 },
  quizSub: { marginTop: 4, color: color.textSecondary, fontSize: 12 },
  statusBadge: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  statusBadgeActive: { borderColor: '#AAD6B3', backgroundColor: '#ECFDF3' },
  statusBadgeMuted: { borderColor: '#E2E8F0', backgroundColor: '#F8FAFC' },
  statusBadgeText: { color: '#475569', fontWeight: '700', fontSize: 11 },
  statusBadgeTextActive: { color: '#166534' },
  statusBadgeTextMuted: { color: '#64748B' },

  metricRow: {
    marginTop: 10,
    flexDirection: 'row',
    gap: 8,
  },
  metricCell: {
    flex: 1,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.card,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: 'center',
    backgroundColor: '#FAFBFD',
  },
  metricLabel: { color: color.textSecondary, fontSize: 11, fontWeight: '700' },
  metricValue: { marginTop: 4, color: color.text, fontSize: 14, fontWeight: '800' },

  completionHint: { marginTop: 8, color: color.textSecondary, fontSize: 12, fontWeight: '600' },
  openHint: { marginTop: 10, color: accent, fontSize: 12, fontWeight: '700' },
});
