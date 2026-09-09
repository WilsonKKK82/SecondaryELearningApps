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
import { Award, CheckCircle, Clock3 } from 'lucide-react-native';
import { AuthContext } from '../auth/AuthContext';
import { expoDesign } from '../constants/expoDesign';
import ImageViewerModal from '../components/ImageViewerModal';
import MathText from '../components/MathText';
import StateIllustration from '../components/StateIllustration';
import { resolveBackendImageUrl } from '../utils/imageStorage';
import { getQuizTopicLabel } from '../utils/topicUtils';
import { getOptionId, getOptionText } from '../utils/questionOptions';

const { color, radius, shadowWhisper } = expoDesign;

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

function getOptionRowStyles(option, index, selectedAnswer, correctAnswer, correctOptionId) {
  const optionId = getOptionId(option, index);
  const normalizedOption = normalizeAnswer(getOptionText(option));
  const isSelected = String(selectedAnswer || '').toUpperCase() === optionId || normalizeAnswer(selectedAnswer) === normalizedOption;
  const isCorrect = String(correctOptionId || '').toUpperCase() === optionId || normalizeAnswer(correctAnswer) === normalizedOption;

  if (isCorrect) {
    return {
      row: styles.optionRowCorrect,
      text: styles.optionTextStrong,
      flags: ['Correct'],
    };
  }

  if (isSelected) {
    return {
      row: styles.optionRowWrong,
      text: styles.optionTextStrong,
      flags: ['Your answer'],
    };
  }

  return {
    row: null,
    text: null,
    flags: [],
  };
}

export default function StudentQuizReviewScreen({ route, navigation }) {
  const { quizId } = route.params || {};
  const { token, apiBaseUrl } = useContext(AuthContext);
  const safeAreaEdges = ['left', 'right', 'bottom'];

  const [review, setReview] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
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

  async function loadReview({ silent = false } = {}) {
    if (!token || !quizId) return;
    if (!silent) setIsLoading(true);

    try {
      const result = await callApi(`/students/me/quizzes/${quizId}/review`, {
        method: 'GET',
        headers,
      });

      if (!result.ok) {
        Alert.alert('Review unavailable', String(result?.data?.detail || 'Request failed'));
        return;
      }

      setReview(result.data || null);
    } finally {
      if (!silent) setIsLoading(false);
    }
  }

  useFocusEffect(
    React.useCallback(() => {
      loadReview();
    }, [token, quizId])
  );

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await loadReview({ silent: true });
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

  if (!token) {
    return (
      <SafeAreaView style={styles.safeArea} edges={safeAreaEdges}>
        <View style={styles.centered}>
          <StateIllustration iconKey="quiz" title="Login first to review quiz results." />
        </View>
      </SafeAreaView>
    );
  }

  if (isLoading && !review) {
    return (
      <SafeAreaView style={styles.safeArea} edges={safeAreaEdges}>
        <View style={styles.centered}>
          <ActivityIndicator color={color.black} />
          <Text style={styles.loadingText}>Loading quiz review...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!review) {
    return (
      <SafeAreaView style={styles.safeArea} edges={safeAreaEdges}>
        <View style={styles.centered}>
          <StateIllustration iconKey="quiz" title="No completed quiz review available yet." />
        </View>
      </SafeAreaView>
    );
  }

  const score = Number(review.score);
  const scorePercent = Number.isFinite(score) ? Math.max(0, Math.min(100, Math.round(score))) : null;
  const computedAccuracy = review.total_questions > 0
    ? Math.round((review.correct_count / review.total_questions) * 100)
    : null;
  const accuracyPercent = computedAccuracy ?? scorePercent;
  const topicLabel = review.topic_name
    ? getQuizTopicLabel({ topic_name: review.topic_name, topic_code: review.topic_code })
    : 'General';

  let performanceNote = 'Keep practicing steadily to improve retention.';
  if (accuracyPercent !== null) {
    if (accuracyPercent >= 85) {
      performanceNote = 'Excellent accuracy. Keep your momentum with mixed revision.';
    } else if (accuracyPercent >= 70) {
      performanceNote = 'Good progress. A short revision round can lift this further.';
    } else if (accuracyPercent >= 50) {
      performanceNote = 'You are close. Focus on this topic to strengthen core concepts.';
    } else {
      performanceNote = 'This topic needs reinforcement. Start topic practice before the next quiz.';
    }
  }

  function handlePracticeTopic() {
    const topicId = Number(review.topic_id);
    if (Number.isFinite(topicId) && topicId > 0) {
      navigation.navigate('StudentPracticeSession', {
        mode: 'topic',
        topicId,
        topicName: topicLabel,
        title: `Practice ${topicLabel}`,
      });
      return;
    }

    navigation.navigate('StudentPracticeSession', {
      mode: 'mixed',
      title: 'Mixed Revision',
    });
  }

  function handleReviewWeakAreas() {
    navigation.navigate('StudentPracticeSession', {
      mode: 'mixed',
      title: 'Mixed Revision',
    });
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={safeAreaEdges}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={color.black} />}
      >
        <View style={styles.summaryCard}>
          <Text style={styles.title}>{review.title}</Text>
          <Text style={styles.subtitle}>{review.classroom_name || `Classroom #${review.classroom_id}`}</Text>
          <View style={styles.topicPill}>
            <Text style={styles.topicPillText}>{topicLabel}</Text>
          </View>

          <View style={styles.metaGrid}>
            <View style={styles.metaCell}>
              <View style={styles.metaIconRow}>
                <CheckCircle size={14} color={color.textSecondary} />
                <Text style={styles.metaValue}>{formatDateTime(review.submitted_at)}</Text>
              </View>
            </View>
            <View style={styles.metaCell}>
              <View style={styles.metaIconRow}>
                <Award size={14} color={color.textSecondary} />
                <Text style={styles.metaValue}>{scorePercent == null ? 'N/A' : `${scorePercent}%`}</Text>
              </View>
            </View>
            <View style={styles.metaCell}>
              <View style={styles.metaIconRow}>
                <CheckCircle size={14} color={color.textSecondary} />
                <Text style={styles.metaValue}>{review.correct_count}/{review.total_questions}</Text>
              </View>
            </View>
            <View style={styles.metaCell}>
              <View style={styles.timeRow}>
                <Clock3 size={14} color={color.textSecondary} />
                <Text style={styles.metaValue}>{formatDuration(review.time_used_seconds)}</Text>
              </View>
            </View>
          </View>

          {scorePercent != null ? (
            <View style={styles.scoreTrack}>
              <View style={[styles.scoreFill, { width: `${scorePercent}%` }]} />
            </View>
          ) : null}

          {accuracyPercent !== null && accuracyPercent >= 85 ? (
            <StateIllustration
              iconKey="success"
              title="Strong performance"
              description="Excellent accuracy. Keep your momentum with mixed revision."
              compact
            />
          ) : null}

          <Text style={styles.performanceNote}>{performanceNote}</Text>

          <View style={styles.actionRow}>
            <TouchableOpacity style={styles.actionButtonGhost} onPress={handlePracticeTopic}>
              <Text style={styles.actionButtonGhostText}>Practice This Topic</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionButtonPrimary} onPress={handleReviewWeakAreas}>
              <Text style={styles.actionButtonPrimaryText}>Review Weak Areas</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.sectionHeader}>
          <CheckCircle size={18} color={color.black} />
          <Text style={styles.sectionTitle}>Question Review</Text>
        </View>

        {(review.questions || []).map((question, index) => {
          const imageUrl = resolveBackendImageUrl(question.image_url, apiBaseUrl);
          const selected = question.selected_answer;
          const correct = question.correct_answer;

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
                <View style={styles.optionsWrap}>
                  {question.options.map((option, optionIndex) => {
                    const optionStyles = getOptionRowStyles(option, optionIndex, selected, correct, question.correct_option_id);
                    return (
                      <View key={`${question.id}-${optionIndex}`} style={[styles.optionRow, optionStyles.row]}>
                        <Text style={styles.optionPrefix}>{getOptionId(option, optionIndex)}.</Text>
                        <View style={styles.optionTextWrap}>
                          <MathText value={getOptionText(option)} style={[styles.optionText, optionStyles.text]} />
                          {optionStyles.flags.length > 0 ? (
                            <View style={styles.flagRow}>
                              {optionStyles.flags.map((flag) => (
                                <Text key={`${question.id}-${optionIndex}-${flag}`} style={styles.flagText}>{flag}</Text>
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
                    <Text style={styles.answerLabel}>Your answer</Text>
                    <MathText value={question.is_answered ? selected : 'Unanswered'} style={styles.answerValue} />
                  </View>
                  <View style={[styles.answerBox, styles.answerBoxCorrect]}>
                    <Text style={styles.answerLabel}>Correct answer</Text>
                    <MathText value={correct || 'N/A'} style={styles.answerValue} />
                  </View>
                </View>
              )}
            </View>
          );
        })}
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
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 8, padding: 24 },
  notice: { color: color.textSecondary, fontSize: 16, textAlign: 'center' },
  loadingText: { color: color.textSecondary },

  summaryCard: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: '#D7DCE8',
    borderRadius: radius.panel,
    padding: 14,
    ...shadowWhisper,
  },
  title: { color: color.headline, fontSize: 22, fontWeight: '800' },
  subtitle: { marginTop: 6, color: color.textSecondary, fontSize: 14 },
  topicPill: {
    marginTop: 10,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: radius.pill,
    backgroundColor: color.surface,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  topicPillText: { color: color.textSecondary, fontSize: 12, fontWeight: '700' },

  metaGrid: {
    marginTop: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 10,
    columnGap: 8,
  },
  metaCell: {
    width: '48%',
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.card,
    padding: 10,
    backgroundColor: '#FAFBFD',
  },
  metaIconRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaValue: { color: color.text, fontSize: 13, fontWeight: '700', flexShrink: 1 },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },

  scoreTrack: {
    marginTop: 12,
    height: 10,
    backgroundColor: '#DEE2EA',
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  scoreFill: {
    height: '100%',
    backgroundColor: color.black,
  },
  performanceNote: {
    marginTop: 10,
    color: color.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  actionRow: {
    marginTop: 10,
    flexDirection: 'row',
    gap: 8,
  },
  actionButtonGhost: {
    flex: 1,
    minHeight: 38,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.inputBorder,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.surface,
  },
  actionButtonGhostText: {
    color: color.text,
    fontSize: 12,
    fontWeight: '700',
  },
  actionButtonPrimary: {
    flex: 1,
    minHeight: 38,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.black,
  },
  actionButtonPrimaryText: {
    color: color.white,
    fontSize: 12,
    fontWeight: '700',
  },

  sectionHeader: {
    marginTop: 18,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: { color: color.headline, fontSize: 22, fontWeight: '800' },

  questionCard: {
    marginBottom: 12,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.card,
    padding: 12,
    ...shadowWhisper,
  },
  questionLabel: { color: color.textSecondary, fontWeight: '700', fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5 },
  questionText: { marginTop: 6, color: color.headline, fontSize: 16, fontWeight: '700', lineHeight: 22 },
  questionImage: {
    marginTop: 10,
    width: '100%',
    height: 170,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.bg,
  },

  optionsWrap: { marginTop: 10, gap: 8 },
  optionRow: {
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: radius.card,
    paddingHorizontal: 10,
    paddingVertical: 10,
    backgroundColor: color.surface,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  optionRowCorrect: {
    borderColor: '#A8E1BA',
    backgroundColor: '#ECFDF3',
  },
  optionRowWrong: {
    borderColor: '#F2B2B2',
    backgroundColor: '#FFF1F1',
  },
  optionPrefix: { color: color.textSecondary, fontWeight: '700', marginTop: 1 },
  optionTextWrap: { flex: 1 },
  optionText: { color: color.text, fontSize: 14 },
  optionTextStrong: { fontWeight: '700', color: color.headline },
  flagRow: { marginTop: 5, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  flagText: {
    backgroundColor: '#E7EAEE',
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
    color: color.text,
    fontSize: 11,
    fontWeight: '700',
  },

  answerBoxWrap: { marginTop: 10, gap: 8 },
  answerBox: {
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: radius.card,
    backgroundColor: color.surface,
    padding: 10,
  },
  answerBoxCorrect: {
    borderColor: '#A8E1BA',
    backgroundColor: '#ECFDF3',
  },
  answerBoxWrong: {
    borderColor: '#F2B2B2',
    backgroundColor: '#FFF1F1',
  },
  answerLabel: { color: color.textSecondary, fontSize: 12, fontWeight: '600' },
  answerValue: { marginTop: 5, color: color.text, fontSize: 14, fontWeight: '700' },
});
