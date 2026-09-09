import React, { useContext, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ClipboardList, Users } from 'lucide-react-native';
import { AuthContext } from '../auth/AuthContext';
import { expoDesign } from '../constants/expoDesign';
import ImageViewerModal from '../components/ImageViewerModal';
import StateIllustration from '../components/StateIllustration';
import { resolveBackendImageUrl } from '../utils/imageStorage';
import MathText from '../components/MathText';
import { getOptionId, getOptionText } from '../utils/questionOptions';

const { color, radius, shadowWhisper } = expoDesign;
const accent = '#4F46E5';

function formatDateTime(value) {
  if (!value) return 'N/A';
  const ts = new Date(value).getTime();
  if (!Number.isFinite(ts)) return 'N/A';
  return new Date(ts).toLocaleString();
}

function formatDuration(seconds) {
  const raw = Number(seconds);
  if (!Number.isFinite(raw) || raw < 0) return 'N/A';

  const total = Math.floor(raw);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;

  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

function normalizeAnswer(value) {
  if (value == null) return '';
  return String(value).trim().toLowerCase().replace(/\s+/g, ' ');
}

function optionStyles(option, index, selectedAnswer, correctAnswer, correctOptionId) {
  const optionId = getOptionId(option, index);
  const optionNorm = normalizeAnswer(getOptionText(option));
  const selectedNorm = normalizeAnswer(selectedAnswer);
  const correctNorm = normalizeAnswer(correctAnswer);

  const isSelected = String(selectedAnswer || '').toUpperCase() === optionId || selectedNorm === optionNorm;
  const isCorrect = String(correctOptionId || '').toUpperCase() === optionId || correctNorm === optionNorm;

  if (isCorrect) {
    return {
      row: styles.optionRowCorrect,
      text: styles.optionTextStrong,
      tags: ['Correct'],
    };
  }

  if (isSelected) {
    return {
      row: styles.optionRowWrong,
      text: styles.optionTextStrong,
      tags: ['Selected'],
    };
  }

  return {
    row: null,
    text: null,
    tags: [],
  };
}

export default function TeacherQuizDetailScreen({ route, navigation }) {
  const { quizId } = route.params || {};
  const { token, user, apiBaseUrl } = useContext(AuthContext);
  const role = String(user?.role || '').toLowerCase();
  const safeAreaEdges = ['left', 'right', 'bottom'];

  const [detail, setDetail] = useState(null);
  const [selectedStudentReview, setSelectedStudentReview] = useState(null);
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingStudentReview, setIsLoadingStudentReview] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [imageViewerVisible, setImageViewerVisible] = useState(false);
  const [imageViewerUrl, setImageViewerUrl] = useState('');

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

  async function loadDetail({ silent = false } = {}) {
    if (!token || !quizId) return;
    if (!silent) setIsLoading(true);

    try {
      const result = await callApi(`/teachers/quizzes/${quizId}/detail`, {
        method: 'GET',
        headers,
      });

      if (!result.ok) {
        Alert.alert('Quiz detail unavailable', String(result?.data?.detail || 'Request failed'));
        return;
      }

      const payload = result.data || null;
      setDetail(payload);

      if (
        selectedStudentId &&
        payload?.completed_students?.some((student) => Number(student.student_id) === Number(selectedStudentId))
      ) {
        await loadStudentReview(selectedStudentId, false);
      } else {
        setSelectedStudentId(null);
        setSelectedStudentReview(null);
      }
    } finally {
      if (!silent) setIsLoading(false);
    }
  }

  async function loadStudentReview(studentId, showAlertOnError = true) {
    if (!studentId) return;
    setIsLoadingStudentReview(true);

    try {
      const result = await callApi(`/teachers/quizzes/${quizId}/students/${studentId}/review`, {
        method: 'GET',
        headers,
      });

      if (!result.ok) {
        if (showAlertOnError) {
          Alert.alert('Student review unavailable', String(result?.data?.detail || 'Request failed'));
        }
        return;
      }

      setSelectedStudentId(Number(studentId));
      setSelectedStudentReview(result.data || null);
    } finally {
      setIsLoadingStudentReview(false);
    }
  }

  useFocusEffect(
    React.useCallback(() => {
      loadDetail();
    }, [token, quizId])
  );

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await loadDetail({ silent: true });
    } finally {
      setIsRefreshing(false);
    }
  }

  function openImageViewer(url) {
    if (!url) return;
    setImageViewerUrl(url);
    setImageViewerVisible(true);
  }

  function closeImageViewer() {
    setImageViewerVisible(false);
    setImageViewerUrl('');
  }

  if (!token || (role !== 'teacher' && role !== 'admin')) {
    return (
      <SafeAreaView style={styles.safeArea} edges={safeAreaEdges}>
        <View style={styles.centered}>
          <StateIllustration iconKey="quiz" title="Only teacher/admin accounts can access quiz detail." />
        </View>
      </SafeAreaView>
    );
  }

  if (isLoading && !detail) {
    return (
      <SafeAreaView style={styles.safeArea} edges={safeAreaEdges}>
        <View style={styles.centered}>
          <ActivityIndicator color={accent} />
          <Text style={styles.loadingText}>Loading quiz detail...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!detail) {
    return (
      <SafeAreaView style={styles.safeArea} edges={safeAreaEdges}>
        <View style={styles.centered}>
          <StateIllustration iconKey="quiz" title="Quiz detail is not available." />
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
            <Text style={styles.backButtonText}>Go Back</Text>
          </TouchableOpacity>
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
          <Text style={styles.title}>{detail.title}</Text>
          <Text style={styles.subTitle}>{detail.classroom_name || `Classroom #${detail.classroom_id}`}</Text>
          {detail.description ? <Text style={styles.description}>{detail.description}</Text> : null}

          <Text style={styles.metaText}>Due: {formatDateTime(detail.due_date)}</Text>

          <View style={styles.metricRow}>
            <View style={styles.metricCell}>
              <Text style={styles.metricLabel}>Assigned</Text>
              <Text style={styles.metricValue}>{detail.assigned_count}</Text>
            </View>
            <View style={styles.metricCell}>
              <Text style={styles.metricLabel}>Submitted</Text>
              <Text style={styles.metricValue}>{detail.submission_count}</Text>
            </View>
            <View style={styles.metricCell}>
              <Text style={styles.metricLabel}>Average</Text>
              <Text style={styles.metricValue}>{Number.isFinite(Number(detail.average_score)) ? `${Number(detail.average_score).toFixed(1)}%` : 'N/A'}</Text>
            </View>
          </View>
        </View>

        <View style={styles.sectionHeader}>
          <ClipboardList size={18} color={color.headline} />
          <Text style={styles.sectionTitle}>Question List</Text>
        </View>

        {(detail.questions || []).map((question, index) => {
          const imageUrl = resolveBackendImageUrl(question.image_url, apiBaseUrl);
          return (
            <View key={String(question.id)} style={styles.questionCard}>
              <Text style={styles.questionLabel}>Question {index + 1}</Text>
              <MathText value={question.question_text} style={styles.questionText} />
              {imageUrl ? (
                <TouchableOpacity activeOpacity={0.92} onPress={() => openImageViewer(imageUrl)}>
                  <Image source={{ uri: imageUrl }} style={styles.questionImage} resizeMode="cover" />
                </TouchableOpacity>
              ) : null}
              {Array.isArray(question.options) && question.options.length > 0 ? (
                <View style={styles.questionOptionsWrap}>
                  {question.options.map((option, optionIndex) => (
                    <MathText
                      key={`${question.id}-${optionIndex}`}
                      value={`${getOptionId(option, optionIndex)}. ${getOptionText(option)}`}
                      style={styles.questionOptionText}
                    />
                  ))}
                </View>
              ) : null}
              <Text style={styles.correctAnswerText}>Correct: {question.correct_answer || 'N/A'}</Text>
            </View>
          );
        })}

        <View style={styles.sectionHeader}>
          <Users size={18} color={color.headline} />
          <Text style={styles.sectionTitle}>Submissions</Text>
        </View>

        <Text style={styles.subSectionLabel}>Completed ({detail.completed_students.length})</Text>
        {detail.completed_students.length === 0 ? (
          <StateIllustration iconKey="quiz" title="No completed submissions yet." />
        ) : (
          detail.completed_students.map((student) => {
            const selected = Number(student.student_id) === Number(selectedStudentId);
            return (
              <TouchableOpacity
                key={String(student.student_id)}
                style={[styles.studentRow, selected && styles.studentRowActive]}
                onPress={() => loadStudentReview(student.student_id, true)}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.studentName}>{student.student_name || `Student #${student.student_id}`}</Text>
                  <Text style={styles.studentMeta}>Submitted: {formatDateTime(student.submitted_at)}</Text>
                </View>
                <Text style={styles.studentScore}>{Number.isFinite(Number(student.score)) ? `${Math.round(Number(student.score))}%` : 'N/A'}</Text>
              </TouchableOpacity>
            );
          })
        )}

        <Text style={styles.subSectionLabel}>Not Completed ({detail.pending_students.length})</Text>
        {detail.pending_students.length === 0 ? (
          <StateIllustration iconKey="success" title="All assigned students have submitted." />
        ) : (
          detail.pending_students.map((student) => (
            <View key={String(student.student_id)} style={styles.pendingRow}>
              <Text style={styles.pendingName}>{student.student_name || `Student #${student.student_id}`}</Text>
            </View>
          ))
        )}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Selected Student Review</Text>
        </View>

        {isLoadingStudentReview ? <ActivityIndicator color={accent} style={{ marginBottom: 10 }} /> : null}

        {!isLoadingStudentReview && !selectedStudentReview ? (
          <StateIllustration iconKey="quiz" title="Select a completed student to inspect question-by-question answers." />
        ) : null}

        {selectedStudentReview ? (
          <View style={styles.reviewCard}>
            <Text style={styles.reviewTitle}>{selectedStudentReview.student_name || `Student #${selectedStudentReview.student_id}`}</Text>
            <Text style={styles.reviewMeta}>Submitted: {formatDateTime(selectedStudentReview.submitted_at)}</Text>
            <Text style={styles.reviewMeta}>Score: {Number.isFinite(Number(selectedStudentReview.score)) ? `${Math.round(Number(selectedStudentReview.score))}%` : 'N/A'}</Text>
            <Text style={styles.reviewMeta}>Correct: {selectedStudentReview.correct_count}/{selectedStudentReview.total_questions}</Text>
            <Text style={styles.reviewMeta}>Time used: {formatDuration(selectedStudentReview.time_used_seconds)}</Text>

            {(selectedStudentReview.questions || []).map((question, index) => {
              const imageUrl = resolveBackendImageUrl(question.image_url, apiBaseUrl);
              const selectedAnswer = question.selected_answer;
              const correctAnswer = question.correct_answer;

              return (
                <View key={`review-${question.id}`} style={styles.reviewQuestionCard}>
                  <Text style={styles.reviewQuestionLabel}>Q{index + 1}</Text>
                  <Text style={styles.reviewQuestionText}>{question.question_text}</Text>

                  {imageUrl ? (
                    <TouchableOpacity activeOpacity={0.92} onPress={() => openImageViewer(imageUrl)}>
                      <Image source={{ uri: imageUrl }} style={styles.questionImage} resizeMode="cover" />
                    </TouchableOpacity>
                  ) : null}

                  {Array.isArray(question.options) && question.options.length > 0 ? (
                    <View style={styles.optionsWrap}>
                      {question.options.map((option, optionIndex) => {
                        const stylesForOption = optionStyles(option, optionIndex, selectedAnswer, correctAnswer, question.correct_option_id);
                        return (
                          <View key={`${question.id}-${optionIndex}`} style={[styles.optionRow, stylesForOption.row]}>
                            <Text style={styles.optionPrefix}>{getOptionId(option, optionIndex)}.</Text>
                            <View style={styles.optionTextWrap}>
                              <MathText value={getOptionText(option)} style={[styles.optionText, stylesForOption.text]} />
                              {stylesForOption.tags.length > 0 ? (
                                <View style={styles.tagRow}>
                                  {stylesForOption.tags.map((tag) => (
                                    <Text key={`${question.id}-${optionIndex}-${tag}`} style={styles.tagText}>{tag}</Text>
                                  ))}
                                </View>
                              ) : null}
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  ) : (
                    <View style={styles.answerBoxWrap}>
                      <View style={[styles.answerBox, question.is_correct && styles.answerBoxCorrect, !question.is_correct && question.is_answered && styles.answerBoxWrong]}>
                        <Text style={styles.answerLabel}>Selected</Text>
                        <Text style={styles.answerValue}>{question.is_answered ? selectedAnswer : 'Unanswered'}</Text>
                      </View>
                      <View style={[styles.answerBox, styles.answerBoxCorrect]}>
                        <Text style={styles.answerLabel}>Correct</Text>
                        <Text style={styles.answerValue}>{correctAnswer || 'N/A'}</Text>
                      </View>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        ) : null}
      </ScrollView>

      <ImageViewerModal
        visible={imageViewerVisible}
        imageUrl={imageViewerUrl}
        onClose={closeImageViewer}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: color.bg },
  container: { flex: 1, backgroundColor: color.bg },
  content: { padding: 16, paddingBottom: 28 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 10, padding: 24 },
  notice: { color: color.textSecondary, fontSize: 16, textAlign: 'center' },
  loadingText: { color: color.textSecondary },
  backButton: {
    minHeight: 40,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  backButtonText: { color: color.text, fontWeight: '700' },

  headerCard: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: '#D4DAFE',
    borderRadius: radius.panel,
    padding: 14,
    ...shadowWhisper,
  },
  title: { color: color.headline, fontSize: 22, fontWeight: '800' },
  subTitle: { marginTop: 4, color: color.textSecondary, fontWeight: '600' },
  description: { marginTop: 8, color: color.text, lineHeight: 20 },
  metaText: { marginTop: 8, color: color.textSecondary, fontSize: 13 },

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
    alignItems: 'center',
    backgroundColor: '#FAFBFD',
  },
  metricLabel: { color: color.textSecondary, fontSize: 11, fontWeight: '700' },
  metricValue: { marginTop: 4, color: color.text, fontSize: 14, fontWeight: '800' },

  sectionHeader: {
    marginTop: 16,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: { color: color.headline, fontSize: 21, fontWeight: '800' },

  questionCard: {
    marginBottom: 10,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.card,
    padding: 12,
    ...shadowWhisper,
  },
  questionLabel: { color: color.textSecondary, fontWeight: '700', fontSize: 12, textTransform: 'uppercase' },
  questionText: { marginTop: 6, color: color.headline, fontWeight: '700', fontSize: 15, lineHeight: 21 },
  questionImage: {
    marginTop: 10,
    width: '100%',
    height: 170,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.bg,
  },
  questionOptionsWrap: { marginTop: 8, gap: 4 },
  questionOptionText: { color: color.text, fontSize: 13 },
  correctAnswerText: { marginTop: 8, color: accent, fontWeight: '700', fontSize: 12 },

  subSectionLabel: {
    marginTop: 8,
    marginBottom: 6,
    color: color.text,
    fontWeight: '800',
    fontSize: 15,
  },
  studentRow: {
    marginBottom: 8,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.card,
    backgroundColor: color.surface,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    ...shadowWhisper,
  },
  studentRowActive: {
    borderColor: accent,
    backgroundColor: '#EEF2FF',
  },
  studentName: { color: color.headline, fontWeight: '700', fontSize: 14 },
  studentMeta: { marginTop: 4, color: color.textSecondary, fontSize: 12 },
  studentScore: { color: color.text, fontWeight: '800', fontSize: 15 },

  pendingRow: {
    marginBottom: 6,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.card,
    backgroundColor: '#FAFBFD',
    padding: 10,
  },
  pendingName: { color: color.text, fontWeight: '600' },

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

  reviewCard: {
    borderWidth: 1,
    borderColor: '#D4DAFE',
    borderRadius: radius.panel,
    backgroundColor: color.surface,
    padding: 12,
    ...shadowWhisper,
  },
  reviewTitle: { color: color.headline, fontSize: 18, fontWeight: '800' },
  reviewMeta: { marginTop: 4, color: color.textSecondary, fontSize: 12 },

  reviewQuestionCard: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.card,
    padding: 10,
    backgroundColor: '#FBFBFD',
  },
  reviewQuestionLabel: { color: color.textSecondary, fontWeight: '700', fontSize: 11, textTransform: 'uppercase' },
  reviewQuestionText: { marginTop: 4, color: color.headline, fontWeight: '700', fontSize: 14, lineHeight: 20 },

  optionsWrap: { marginTop: 8, gap: 7 },
  optionRow: {
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: radius.card,
    backgroundColor: color.surface,
    paddingHorizontal: 10,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  optionRowCorrect: { borderColor: '#A8E1BA', backgroundColor: '#ECFDF3' },
  optionRowWrong: { borderColor: '#F2B2B2', backgroundColor: '#FFF1F1' },
  optionPrefix: { color: color.textSecondary, fontWeight: '700' },
  optionTextWrap: { flex: 1 },
  optionText: { color: color.text, fontSize: 14 },
  optionTextStrong: { color: color.headline, fontWeight: '700' },
  tagRow: { marginTop: 5, flexDirection: 'row', gap: 6 },
  tagText: {
    fontSize: 11,
    fontWeight: '700',
    color: color.text,
    backgroundColor: '#E7EAEE',
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },

  answerBoxWrap: { marginTop: 8, gap: 7 },
  answerBox: {
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: radius.card,
    backgroundColor: color.surface,
    padding: 9,
  },
  answerBoxCorrect: { borderColor: '#A8E1BA', backgroundColor: '#ECFDF3' },
  answerBoxWrong: { borderColor: '#F2B2B2', backgroundColor: '#FFF1F1' },
  answerLabel: { color: color.textSecondary, fontSize: 12, fontWeight: '600' },
  answerValue: { marginTop: 4, color: color.text, fontWeight: '700' },
});
