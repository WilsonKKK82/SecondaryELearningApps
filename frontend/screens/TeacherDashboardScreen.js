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
import { ArrowRight, BookOpen, ClipboardCheck, Clock3, MessageCircleWarning, School, Users } from 'lucide-react-native';
import { AuthContext } from '../auth/AuthContext';
import { expoDesign } from '../constants/expoDesign';
import StateIllustration from '../components/StateIllustration';

const { color, radius, shadowWhisper } = expoDesign;
const accent = '#4F46E5';
const accentSoft = '#EEF2FF';

function formatDate(value) {
  if (!value) return 'No date';
  const ts = new Date(value).getTime();
  if (!Number.isFinite(ts)) return 'No date';
  return new Date(ts).toLocaleDateString();
}

function formatRelativeTime(value) {
  if (!value) return 'just now';
  const ts = new Date(value).getTime();
  if (!Number.isFinite(ts)) return 'just now';

  const diffMs = Date.now() - ts;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'just now';
  if (diffMin < 60) return `${diffMin}m ago`;

  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;

  return new Date(ts).toLocaleDateString();
}

function formatScore(value) {
  const score = Number(value);
  if (!Number.isFinite(score)) return 'N/A';
  return `${Math.round(score)}%`;
}

export default function TeacherDashboardScreen({ navigation }) {
  const { token, user, apiBaseUrl } = useContext(AuthContext);
  const insets = useSafeAreaInsets();

  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [classrooms, setClassrooms] = useState([]);
  const [pendingPosts, setPendingPosts] = useState([]);
  const [totalStudents, setTotalStudents] = useState(0);
  const [activeQuizCount, setActiveQuizCount] = useState(0);
  const [recentSubmissions, setRecentSubmissions] = useState([]);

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
      const [classroomRes, postsRes, quizzesRes] = await Promise.all([
        callApi('/classrooms/', { method: 'GET', headers }),
        callApi('/community/posts', { method: 'GET', headers }),
        callApi('/teachers/me/quizzes', { method: 'GET', headers }),
      ]);

      const classroomList = classroomRes.ok && Array.isArray(classroomRes.data) ? classroomRes.data : [];
      const postList = postsRes.ok && Array.isArray(postsRes.data) ? postsRes.data : [];
      const quizList = quizzesRes.ok && Array.isArray(quizzesRes.data) ? quizzesRes.data : [];

      if (!classroomRes.ok && classroomRes.status !== 0) {
        Alert.alert('Classrooms unavailable', String(classroomRes?.data?.detail || 'Request failed'));
      }
      if (!postsRes.ok && postsRes.status !== 0) {
        Alert.alert('Community feed unavailable', String(postsRes?.data?.detail || 'Request failed'));
      }
      if (!quizzesRes.ok && quizzesRes.status !== 0) {
        Alert.alert('Quiz metrics unavailable', String(quizzesRes?.data?.detail || 'Request failed'));
      }

      setClassrooms(classroomList);
      setPendingPosts(postList.filter((post) => !post.solved_comment_id).slice(0, 6));
      setActiveQuizCount(
        quizList.filter((quiz) => {
          if (!quiz?.due_date) return true;
          const dueTs = new Date(quiz.due_date).getTime();
          return Number.isFinite(dueTs) && dueTs >= Date.now();
        }).length
      );

      if (classroomList.length > 0) {
        const studentResults = await Promise.all(
          classroomList.map((classroom) =>
            callApi(`/classrooms/${classroom.id}/students`, { method: 'GET', headers })
          )
        );

        const uniqueStudentIds = new Set();
        for (const result of studentResults) {
          if (!result.ok || !Array.isArray(result.data)) continue;
          for (const student of result.data) {
            if (student?.id != null) {
              uniqueStudentIds.add(Number(student.id));
            }
          }
        }
        setTotalStudents(uniqueStudentIds.size);
      } else {
        setTotalStudents(0);
      }

      const targetQuizIds = quizList
        .filter((quiz) => Number(quiz?.submission_count || 0) > 0)
        .sort((a, b) => {
          const aTs = new Date(a?.created_at || 0).getTime();
          const bTs = new Date(b?.created_at || 0).getTime();
          return bTs - aTs;
        })
        .slice(0, 6)
        .map((quiz) => Number(quiz.quiz_id));

      if (targetQuizIds.length === 0) {
        setRecentSubmissions([]);
        return;
      }

      const submissionsByQuiz = await Promise.all(
        targetQuizIds.map((quizId) =>
          callApi(`/teachers/quizzes/${quizId}/submissions`, {
            method: 'GET',
            headers,
          })
        )
      );

      const nextSubmissions = [];
      for (let i = 0; i < targetQuizIds.length; i += 1) {
        const quizId = targetQuizIds[i];
        const quiz = quizList.find((item) => Number(item.quiz_id) === quizId);
        const result = submissionsByQuiz[i];
        if (!result.ok || !Array.isArray(result.data)) continue;

        result.data.slice(0, 4).forEach((submission) => {
          nextSubmissions.push({
            id: submission.id,
            quiz_id: submission.quiz_id,
            quiz_title: submission.quiz_title || quiz?.title || `Quiz #${quizId}`,
            classroom_name: submission.classroom_name || quiz?.classroom_name || 'Classroom',
            student_name: submission.student_name || `Student #${submission.student_id}`,
            score: submission.score,
            submitted_at: submission.submitted_at,
          });
        });
      }

      nextSubmissions.sort((a, b) => {
        const aTs = new Date(a?.submitted_at || 0).getTime();
        const bTs = new Date(b?.submitted_at || 0).getTime();
        return bTs - aTs;
      });
      setRecentSubmissions(nextSubmissions.slice(0, 6));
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
          <StateIllustration iconKey="classroom" title="Login first to view teacher dashboard." />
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
          <Text style={styles.heroEyebrow}>Teacher Workspace</Text>
          <Text style={styles.heroTitle}>Welcome, {user?.full_name || 'Teacher'}</Text>
          <Text style={styles.heroBody}>Track student progress, manage active quizzes, and keep classroom support responsive.</Text>
        </View>

        {isLoading ? <ActivityIndicator color={accent} style={{ marginBottom: 10 }} /> : null}

        <View style={styles.metricRow}>
          <View style={styles.metricCard}>
            <School size={18} color={accent} />
            <Text style={styles.metricValue}>{classrooms.length}</Text>
            <Text style={styles.metricLabel}>Classrooms</Text>
          </View>

          <View style={styles.metricCard}>
            <Users size={18} color={accent} />
            <Text style={styles.metricValue}>{totalStudents}</Text>
            <Text style={styles.metricLabel}>Students</Text>
          </View>

          <View style={styles.metricCard}>
            <BookOpen size={18} color={accent} />
            <Text style={styles.metricValue}>{activeQuizCount}</Text>
            <Text style={styles.metricLabel}>Active Quizzes</Text>
          </View>

          <View style={styles.metricCard}>
            <MessageCircleWarning size={18} color={accent} />
            <Text style={styles.metricValue}>{pendingPosts.length}</Text>
            <Text style={styles.metricLabel}>Need Review</Text>
          </View>
        </View>

        <View style={styles.quickActionsCard}>
          <Text style={styles.sectionTitle}>Quick Actions</Text>

          <TouchableOpacity style={styles.actionRow} onPress={() => navigation.navigate('Classrooms')}>
            <View style={styles.actionLeft}>
              <School size={18} color={accent} />
              <Text style={styles.actionText}>Open Classrooms</Text>
            </View>
            <ArrowRight size={18} color={accent} />
          </TouchableOpacity>

          <TouchableOpacity style={styles.actionRow} onPress={() => navigation.navigate('Quizzes')}>
            <View style={styles.actionLeft}>
              <BookOpen size={18} color={accent} />
              <Text style={styles.actionText}>Create and Assign Quiz</Text>
            </View>
            <ArrowRight size={18} color={accent} />
          </TouchableOpacity>

          <TouchableOpacity style={styles.actionRow} onPress={() => navigation.navigate('TeacherQuizResults')}>
            <View style={styles.actionLeft}>
              <ClipboardCheck size={18} color={accent} />
              <Text style={styles.actionText}>Review Quiz Results</Text>
            </View>
            <ArrowRight size={18} color={accent} />
          </TouchableOpacity>

          <TouchableOpacity style={styles.actionRow} onPress={() => navigation.navigate('Resources')}>
            <View style={styles.actionLeft}>
              <ClipboardCheck size={18} color={accent} />
              <Text style={styles.actionText}>Open Resources</Text>
            </View>
            <ArrowRight size={18} color={accent} />
          </TouchableOpacity>

          <TouchableOpacity style={styles.actionRow} onPress={() => navigation.navigate('TeacherCommunityFeed')}>
            <View style={styles.actionLeft}>
              <MessageCircleWarning size={18} color={accent} />
              <Text style={styles.actionText}>Open Community Feed</Text>
            </View>
            <ArrowRight size={18} color={accent} />
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionTitle}>My Classrooms</Text>
        {classrooms.length === 0 ? (
          <StateIllustration iconKey="classroom" title="No classrooms yet. Create one from Classroom tab." />
        ) : (
          classrooms.slice(0, 5).map((classroom) => (
            <View key={String(classroom.id)} style={styles.listCard}>
              <Text style={styles.listTitle}>{classroom.name}</Text>
              <Text style={styles.listMeta}>Code {classroom.class_code} • Classroom #{classroom.id}</Text>
            </View>
          ))
        )}

        <Text style={styles.sectionTitle}>Recent Quiz Submissions</Text>
        {recentSubmissions.length === 0 ? (
          <StateIllustration iconKey="quiz" title="No student submissions yet. Assigned quiz attempts will appear here." />
        ) : (
          recentSubmissions.map((submission) => (
            <TouchableOpacity
              key={String(submission.id)}
              style={styles.listCard}
              onPress={() =>
                navigation.navigate('TeacherQuizDetail', {
                  quizId: submission.quiz_id,
                  title: submission.quiz_title,
                })
              }
            >
              <Text style={styles.listTitle}>{submission.quiz_title}</Text>
              <Text style={styles.listMeta}>{submission.student_name} • {submission.classroom_name}</Text>
              <View style={styles.submissionMetaRow}>
                <View style={styles.submissionMetaGroup}>
                  <Clock3 size={13} color={color.textSecondary} />
                  <Text style={styles.listMeta}>{formatRelativeTime(submission.submitted_at)}</Text>
                </View>
                <Text style={styles.submissionScore}>{formatScore(submission.score)}</Text>
              </View>
            </TouchableOpacity>
          ))
        )}

        <Text style={styles.sectionTitle}>Questions Needing Review</Text>
        {pendingPosts.length === 0 ? (
          <StateIllustration iconKey="community" title="No pending community posts right now." />
        ) : (
          pendingPosts.map((post) => (
            <TouchableOpacity
              key={String(post.id)}
              style={styles.listCard}
              onPress={() => navigation.navigate('PostDetail', { postId: post.id })}
            >
              <Text style={styles.listTitle} numberOfLines={2}>{post.title}</Text>
              <Text style={styles.listMeta}>{post.student_name || `Student #${post.student_id}`} • {formatDate(post.created_at)}</Text>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: color.bg },
  container: { flex: 1, backgroundColor: color.bg },
  content: { paddingHorizontal: 16 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  notice: { color: color.textSecondary, fontSize: 16, textAlign: 'center' },
  heroCard: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: '#D4DAFE',
    borderRadius: radius.panel,
    padding: 18,
    marginBottom: 12,
    ...shadowWhisper,
  },
  heroEyebrow: { color: accent, fontWeight: '700', letterSpacing: 0.3 },
  heroTitle: { marginTop: 4, color: color.headline, fontSize: 22, fontWeight: '800' },
  heroBody: { marginTop: 8, color: color.textSecondary, lineHeight: 20 },
  metricRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, marginBottom: 12 },
  metricCard: {
    width: '48%',
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: '#D4DAFE',
    borderRadius: radius.card,
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 10,
    ...shadowWhisper,
  },
  metricValue: { marginTop: 8, fontSize: 24, fontWeight: '800', color: color.headline },
  metricLabel: { marginTop: 3, color: accent, fontWeight: '700', fontSize: 12 },
  quickActionsCard: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: '#D4DAFE',
    borderRadius: radius.panel,
    padding: 12,
    marginBottom: 12,
    ...shadowWhisper,
  },
  sectionTitle: {
    color: color.headline,
    fontSize: 18,
    fontWeight: '800',
    marginTop: 10,
    marginBottom: 8,
  },
  actionRow: {
    minHeight: 48,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: '#DCE2FF',
    paddingHorizontal: 8,
    marginBottom: 6,
    backgroundColor: accentSoft,
  },
  actionLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  actionText: { color: color.text, fontWeight: '700' },
  listCard: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.card,
    padding: 12,
    marginBottom: 9,
    ...shadowWhisper,
  },
  listTitle: { color: color.headline, fontWeight: '800', fontSize: 15 },
  listMeta: { marginTop: 5, color: color.textSecondary, fontSize: 12 },
  submissionMetaRow: { marginTop: 7, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  submissionMetaGroup: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  submissionScore: {
    borderWidth: 1,
    borderColor: '#DCE2FF',
    backgroundColor: accentSoft,
    color: accent,
    fontWeight: '800',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  emptyText: {
    color: color.textSecondary,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.card,
    backgroundColor: color.surface,
    padding: 12,
    marginBottom: 8,
    ...shadowWhisper,
  },
});
