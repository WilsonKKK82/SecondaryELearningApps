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
import { AuthContext } from '../auth/AuthContext';
import { expoDesign } from '../constants/expoDesign';
import StateIllustration from '../components/StateIllustration';

const { color, radius, shadowWhisper } = expoDesign;
const accent = '#4F46E5';

function formatDateTime(value) {
  if (!value) return 'No date';
  const ts = new Date(value).getTime();
  if (!Number.isFinite(ts)) return 'No date';
  return new Date(ts).toLocaleString();
}

export default function TeacherQuizResultsScreen() {
  const { token, user, apiBaseUrl } = useContext(AuthContext);
  const insets = useSafeAreaInsets();

  const [quizzes, setQuizzes] = useState([]);
  const [selectedQuizId, setSelectedQuizId] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [isLoadingQuizzes, setIsLoadingQuizzes] = useState(false);
  const [isLoadingSubmissions, setIsLoadingSubmissions] = useState(false);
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

  async function loadSubmissions(quizId, showAlertOnError = true) {
    if (!quizId) {
      setSubmissions([]);
      return;
    }

    setIsLoadingSubmissions(true);
    try {
      const result = await callApi(`/teachers/quizzes/${quizId}/submissions`, {
        method: 'GET',
        headers,
      });

      if (!result.ok) {
        if (showAlertOnError) {
          Alert.alert('Submission list unavailable', String(result?.data?.detail || 'Request failed'));
        }
        return;
      }

      setSubmissions(Array.isArray(result.data) ? result.data : []);
    } finally {
      setIsLoadingSubmissions(false);
    }
  }

  async function loadQuizzes(showAlertOnError = true) {
    if (!token) return;

    setIsLoadingQuizzes(true);
    try {
      const result = await callApi('/teachers/me/quizzes', {
        method: 'GET',
        headers,
      });

      if (!result.ok) {
        if (showAlertOnError) {
          Alert.alert('Quiz list unavailable', String(result?.data?.detail || 'Request failed'));
        }
        setQuizzes([]);
        setSelectedQuizId(null);
        setSubmissions([]);
        return;
      }

      const nextQuizzes = Array.isArray(result.data) ? result.data : [];
      setQuizzes(nextQuizzes);

      if (nextQuizzes.length === 0) {
        setSelectedQuizId(null);
        setSubmissions([]);
        return;
      }

      const fallbackQuizId = Number(nextQuizzes[0].quiz_id);
      const nextSelectedQuizId =
        selectedQuizId && nextQuizzes.some((quiz) => Number(quiz.quiz_id) === Number(selectedQuizId))
          ? Number(selectedQuizId)
          : fallbackQuizId;

      setSelectedQuizId(nextSelectedQuizId);
      await loadSubmissions(nextSelectedQuizId, showAlertOnError);
    } finally {
      setIsLoadingQuizzes(false);
    }
  }

  useFocusEffect(
    React.useCallback(() => {
      loadQuizzes(false);
    }, [token, apiBaseUrl])
  );

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await loadQuizzes(false);
    } finally {
      setIsRefreshing(false);
    }
  }

  const selectedQuiz = quizzes.find((quiz) => Number(quiz.quiz_id) === Number(selectedQuizId)) || null;
  const role = String(user?.role || '').toLowerCase();
  if (!token || (role !== 'teacher' && role !== 'admin')) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <StateIllustration iconKey="quiz" title="Only teacher/admin accounts can review quiz results." />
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
            paddingTop: Math.max(8, insets.top * 0.35),
            paddingBottom: 26 + insets.bottom,
          },
        ]}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} />}
      >
        <Text style={styles.title}>Quiz Results Review</Text>
        <Text style={styles.subtitle}>Select a quiz to inspect student submissions and scores.</Text>

        {isLoadingQuizzes ? <ActivityIndicator color={accent} style={{ marginBottom: 10 }} /> : null}

        <Text style={styles.sectionTitle}>Your Quizzes</Text>
        {quizzes.length === 0 ? (
          <StateIllustration iconKey="quiz" title="No quizzes found yet." />
        ) : (
          quizzes.map((quiz) => {
            const selected = Number(selectedQuizId) === Number(quiz.quiz_id);
            return (
              <TouchableOpacity
                key={String(quiz.quiz_id)}
                style={[styles.quizCard, selected && styles.quizCardSelected]}
                onPress={async () => {
                  setSelectedQuizId(Number(quiz.quiz_id));
                  await loadSubmissions(Number(quiz.quiz_id), true);
                }}
              >
                <Text style={styles.quizTitle}>{quiz.title}</Text>
                <Text style={styles.quizMeta}>{quiz.classroom_name || `Classroom #${quiz.classroom_id}`}</Text>
                <Text style={styles.quizMeta}>
                  Assigned: {quiz.assigned_count} • Submitted: {quiz.submission_count} • Avg: {quiz.average_score == null ? 'N/A' : `${quiz.average_score.toFixed(1)}%`}
                </Text>
                <Text style={styles.quizMeta}>Due: {formatDateTime(quiz.due_date)}</Text>
              </TouchableOpacity>
            );
          })
        )}

        <Text style={styles.sectionTitle}>Submissions {selectedQuiz ? `for ${selectedQuiz.title}` : ''}</Text>
        {isLoadingSubmissions ? <ActivityIndicator color={accent} style={{ marginBottom: 10 }} /> : null}

        {!isLoadingSubmissions && submissions.length === 0 ? (
          <StateIllustration iconKey="quiz" title="No submissions yet for this quiz." />
        ) : (
          submissions.map((submission) => (
            <View key={String(submission.id)} style={styles.submissionCard}>
              <Text style={styles.submissionTitle}>{submission.student_name || `Student #${submission.student_id}`}</Text>
              <Text style={styles.submissionMeta}>Score: {submission.score == null ? 'N/A' : `${submission.score}%`}</Text>
              <Text style={styles.submissionMeta}>Submitted: {formatDateTime(submission.submitted_at)}</Text>
              <Text style={styles.submissionMeta}>Classroom: {submission.classroom_name || `Classroom #${submission.classroom_id}`}</Text>
              {submission.answers_json ? (
                <Text style={styles.answersPreview} numberOfLines={3}>Answers: {submission.answers_json}</Text>
              ) : (
                <Text style={styles.answersPreview}>Answers: not provided</Text>
              )}
            </View>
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

  title: { color: color.headline, fontSize: 24, fontWeight: '800' },
  subtitle: { marginTop: 6, marginBottom: 12, color: color.textSecondary },
  sectionTitle: { marginTop: 12, marginBottom: 8, color: color.headline, fontSize: 18, fontWeight: '800' },

  quizCard: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.card,
    padding: 12,
    marginBottom: 8,
    ...shadowWhisper,
  },
  quizCardSelected: {
    borderColor: accent,
    backgroundColor: '#EEF2FF',
  },
  quizTitle: { color: color.headline, fontWeight: '800', fontSize: 15 },
  quizMeta: { marginTop: 4, color: color.textSecondary, fontSize: 12 },

  submissionCard: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.card,
    padding: 12,
    marginBottom: 8,
    ...shadowWhisper,
  },
  submissionTitle: { color: color.headline, fontWeight: '800', fontSize: 15 },
  submissionMeta: { marginTop: 4, color: color.textSecondary, fontSize: 12 },
  answersPreview: { marginTop: 8, color: color.text, fontSize: 12, lineHeight: 18 },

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