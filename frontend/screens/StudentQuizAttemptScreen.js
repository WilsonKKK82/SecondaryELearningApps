import React, { useContext, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ClipboardList, Clock3 } from 'lucide-react-native';
import { AuthContext } from '../auth/AuthContext';
import { expoDesign } from '../constants/expoDesign';
import ImageViewerModal from '../components/ImageViewerModal';
import MathText from '../components/MathText';
import { resolveBackendImageUrl } from '../utils/imageStorage';

const { color, radius, shadowWhisper } = expoDesign;
const accent = '#4F46E5';

function formatTimer(totalSeconds) {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return '--:--';
  }
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  const minsText = String(mins).padStart(2, '0');
  const secsText = String(secs).padStart(2, '0');
  return `${minsText}:${secsText}`;
}

export default function StudentQuizAttemptScreen({ route, navigation }) {
  const { quizId } = route.params || {};
  const { token, apiBaseUrl } = useContext(AuthContext);

  const [attempt, setAttempt] = useState(null);
  const [answers, setAnswers] = useState({});
  const [remainingSeconds, setRemainingSeconds] = useState(null);
  const [timeLeftSecondsFromServer, setTimeLeftSecondsFromServer] = useState(null);

  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [imageViewerVisible, setImageViewerVisible] = useState(false);
  const [imageViewerUrl, setImageViewerUrl] = useState('');

  const autoSubmittedRef = useRef(false);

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

  async function loadAttempt() {
    if (!token || !quizId) return;

    setIsLoading(true);
    try {
      const result = await callApi(`/students/me/quizzes/${quizId}/attempt`, {
        method: 'GET',
        headers,
      });

      if (!result.ok) {
        Alert.alert('Attempt unavailable', String(result?.data?.detail || 'Request failed'));
        navigation.goBack();
        return;
      }

      const payload = result.data;
      setAttempt(payload);

      const nextAnswers = {};
      for (const question of payload.questions || []) {
        nextAnswers[String(question.id)] = '';
      }
      setAnswers(nextAnswers);

      const remainingFromServer = Number(payload.time_left_seconds);
      const validServerRemaining = Number.isFinite(remainingFromServer) ? Math.max(0, Math.floor(remainingFromServer)) : null;
      setTimeLeftSecondsFromServer(validServerRemaining);

      if (validServerRemaining !== null) {
        setRemainingSeconds(validServerRemaining);
      } else if (payload.expires_at) {
        const expiresMs = new Date(payload.expires_at).getTime();
        const diffSeconds = Math.max(0, Math.floor((expiresMs - Date.now()) / 1000));
        setRemainingSeconds(diffSeconds);
      } else if (payload.time_limit_minutes && payload.time_limit_minutes > 0) {
        setRemainingSeconds(Number(payload.time_limit_minutes) * 60);
      } else {
        setRemainingSeconds(null);
      }

      autoSubmittedRef.current = false;
    } finally {
      setIsLoading(false);
    }
  }

  useFocusEffect(
    React.useCallback(() => {
      loadAttempt();
    }, [token, quizId])
  );

  React.useEffect(() => {
    if (remainingSeconds === null || isSubmitting) return undefined;

    if (remainingSeconds <= 0) {
      if (!autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        handleSubmit(true);
      }
      return undefined;
    }

    const timerId = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev === null) return null;
        if (prev <= 1) return 0;
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timerId);
  }, [remainingSeconds, isSubmitting]);

  function updateAnswer(questionId, value) {
    setAnswers((prev) => ({
      ...prev,
      [String(questionId)]: value,
    }));
  }

  const timerLabel = useMemo(() => {
    if (timeLeftSecondsFromServer !== null) {
      return 'Time left (server-synced)';
    }
    return 'Time left';
  }, [timeLeftSecondsFromServer]);

  async function handleSubmit(autoSubmit = false) {
    if (!attempt || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const result = await callApi(`/quizzes/${attempt.quiz_id}/submit`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ answers }),
      });

      if (!result.ok) {
        Alert.alert('Submit failed', String(result?.data?.detail || 'Request failed'));
        return;
      }

      if (autoSubmit) {
        Alert.alert(
          'Time up',
          'Your quiz was auto-submitted when the timer reached zero.',
          [
            {
              text: 'View Review',
              onPress: () => {
                navigation.replace('StudentQuizReview', {
                  quizId: attempt.quiz_id,
                  title: attempt.title,
                });
              },
            },
            {
              text: 'Done',
              onPress: () => navigation.goBack(),
            },
          ]
        );
      } else {
        Alert.alert(
          'Submitted',
          'Your quiz answers have been submitted.',
          [
            {
              text: 'View Review',
              onPress: () => {
                navigation.replace('StudentQuizReview', {
                  quizId: attempt.quiz_id,
                  title: attempt.title,
                });
              },
            },
            {
              text: 'Done',
              onPress: () => navigation.goBack(),
            },
          ]
        );
      }
    } finally {
      setIsSubmitting(false);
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

  if (isLoading || !attempt) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['left', 'right', 'bottom']}>
        <View style={styles.centered}>
          <ActivityIndicator color={accent} />
          <Text style={styles.loadingText}>Loading quiz attempt...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right', 'bottom']}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <View style={styles.headerCard}>
          <Text style={styles.title}>{attempt.title}</Text>
          {attempt.description ? <MathText value={attempt.description} style={styles.description} /> : null}

          <View style={styles.metaRow}>
            <View style={styles.metaPill}>
              <ClipboardList size={14} color={color.textSecondary} />
              <Text style={styles.metaText}>{attempt.questions.length}</Text>
            </View>
            {attempt.time_limit_minutes ? (
              <View style={styles.metaPill}>
                <Clock3 size={14} color={color.textSecondary} />
                <Text style={styles.metaText}>{attempt.time_limit_minutes}m</Text>
              </View>
            ) : null}
          </View>

          {remainingSeconds !== null ? (
            <View style={styles.timerPill}>
              <Clock3 size={16} color={color.white} />
              <Text style={styles.timerText}>{formatTimer(remainingSeconds)}</Text>
              <Text style={styles.timerSubText}>{timerLabel}</Text>
            </View>
          ) : null}
        </View>

        {attempt.questions.map((question, index) => {
          const questionId = String(question.id);
          const value = answers[questionId] || '';
          const resolvedQuestionImageUrl = resolveBackendImageUrl(question.image_url, apiBaseUrl);

          return (
            <View key={questionId} style={styles.questionCard}>
              <Text style={styles.questionLabel}>Question {index + 1}</Text>
              <MathText value={question.question_text} style={styles.questionText} />

              {resolvedQuestionImageUrl ? (
                <TouchableOpacity activeOpacity={0.92} onPress={() => openImageViewer(resolvedQuestionImageUrl)}>
                  <Image source={{ uri: resolvedQuestionImageUrl }} style={styles.questionImage} resizeMode="cover" />
                </TouchableOpacity>
              ) : null}

              <View style={styles.optionsWrap}>
                {(question.options || []).map((option, optionIndex) => {
                  const optionLetter = String(option?.id || String.fromCharCode(65 + optionIndex));
                  const optionText = typeof option === 'object' ? option.text : option;
                  const selected = value === optionLetter;
                  return (
                    <TouchableOpacity
                      key={`${questionId}-${optionLetter}`}
                      style={[styles.optionRow, selected && styles.optionRowSelected]}
                      onPress={() => updateAnswer(question.id, optionLetter)}
                    >
                      <Text style={[styles.optionLetter, selected && styles.optionLetterSelected]}>{optionLetter}</Text>
                      <MathText
                        value={optionText || `Option ${optionLetter}`}
                        style={[styles.optionText, selected && styles.optionTextSelected]}
                      />
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          );
        })}

        <TouchableOpacity style={[styles.submitButton, isSubmitting && styles.submitButtonDisabled]} onPress={() => handleSubmit(false)} disabled={isSubmitting}>
          {isSubmitting ? <ActivityIndicator color={color.white} /> : <Text style={styles.submitButtonText}>Submit Quiz</Text>}
        </TouchableOpacity>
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
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 8 },
  loadingText: { color: color.textSecondary, marginTop: 8 },

  headerCard: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: '#D4DAFE',
    borderRadius: radius.panel,
    padding: 14,
    ...shadowWhisper,
  },
  title: { color: color.headline, fontSize: 22, fontWeight: '800' },
  description: { marginTop: 6, color: color.textSecondary, lineHeight: 20 },
  metaRow: { marginTop: 8, flexDirection: 'row', gap: 12 },
  metaPill: {
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: radius.pill,
    backgroundColor: color.surface,
    paddingHorizontal: 10,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  metaText: { color: color.textSecondary, fontSize: 12, fontWeight: '600' },

  timerPill: {
    marginTop: 10,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: accent,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  timerText: { color: color.white, fontWeight: '700' },
  timerSubText: { color: '#E9EBFF', fontWeight: '600', fontSize: 11 },

  questionCard: {
    marginTop: 12,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.card,
    padding: 12,
    ...shadowWhisper,
  },
  questionLabel: { color: accent, fontSize: 12, fontWeight: '700', letterSpacing: 0.3 },
  questionText: { marginTop: 6, color: color.headline, fontWeight: '700', fontSize: 16, lineHeight: 22 },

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
    minHeight: 44,
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: radius.card,
    backgroundColor: color.surface,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    gap: 10,
  },
  optionRowSelected: {
    borderColor: accent,
    backgroundColor: '#EEF2FF',
  },
  optionLetter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: color.inputBorder,
    color: color.textSecondary,
    textAlign: 'center',
    textAlignVertical: 'center',
    fontSize: 12,
    fontWeight: '700',
    overflow: 'hidden',
  },
  optionLetterSelected: {
    backgroundColor: accent,
    borderColor: accent,
    color: color.white,
  },
  optionText: { color: color.text, fontSize: 14, flex: 1 },
  optionTextSelected: { color: color.headline, fontWeight: '700' },

  input: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: radius.input,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  multiInput: { minHeight: 88, textAlignVertical: 'top', marginTop: 10 },

  submitButton: {
    marginTop: 16,
    backgroundColor: accent,
    borderRadius: radius.pill,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitButtonDisabled: { opacity: 0.7 },
  submitButtonText: { color: color.white, fontWeight: '700', fontSize: 16 },
});
