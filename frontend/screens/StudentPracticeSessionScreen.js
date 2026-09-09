import React, { useContext, useMemo, useState } from 'react';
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
import { Award, CheckCircle, Clock3, XCircle } from 'lucide-react-native';
import { AuthContext } from '../auth/AuthContext';
import { expoDesign } from '../constants/expoDesign';
import { resolveBackendImageUrl } from '../utils/imageStorage';
import ImageViewerModal from '../components/ImageViewerModal';
import MathText from '../components/MathText';
import StateIllustration from '../components/StateIllustration';
import { getOptionId, getOptionText } from '../utils/questionOptions';
import { DAILY_PRACTICE_COUNT } from '../constants/practice';

const { color, radius, shadowWhisper } = expoDesign;

export default function StudentPracticeSessionScreen({ route, navigation }) {
  const { mode = 'daily', topicId = null, topicName = 'Topic Practice' } = route.params || {};
  const { token, apiBaseUrl } = useContext(AuthContext);

  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [draftAnswer, setDraftAnswer] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [attemptedCount, setAttemptedCount] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [submittedQuestionIds, setSubmittedQuestionIds] = useState({});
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

  async function loadPracticeQuestions() {
    if (!token) return;

    setIsLoading(true);
    try {
      const endpoint =
        mode === 'topic' && topicId
          ? `/practice/questions?topic_id=${encodeURIComponent(String(topicId))}&limit=12`
          : mode === 'mixed'
            ? '/practice/questions/mixed?limit=12'
            : `/practice/questions/daily?limit=${DAILY_PRACTICE_COUNT}`;

      const result = await callApi(endpoint, { method: 'GET', headers });
      if (!result.ok) {
        Alert.alert('Practice unavailable', String(result?.data?.detail || 'Request failed'));
        return;
      }

      const nextQuestions = Array.isArray(result.data) ? result.data : [];
      if (__DEV__) {
        console.log({
          dailyPracticeCount: DAILY_PRACTICE_COUNT,
          receivedQuestionsCount: nextQuestions.length,
          selectedQuestionIds: nextQuestions.map((question) => question.id),
          selectedQuestionTopics: nextQuestions.map((question) => question.topic_code || question.topic_name),
        });
      }
      setQuestions(nextQuestions);
      setCurrentIndex(0);
      setDraftAnswer('');
      setFeedback(null);
      setAttemptedCount(0);
      setCorrectCount(0);
      setSubmittedQuestionIds({});
    } finally {
      setIsLoading(false);
    }
  }

  useFocusEffect(
    React.useCallback(() => {
      loadPracticeQuestions();
    }, [token, apiBaseUrl, mode, topicId])
  );

  const currentQuestion = questions[currentIndex] || null;
  const isLastQuestion = currentIndex >= questions.length - 1;
  const progressLabel = `${Math.min(currentIndex + 1, Math.max(questions.length, 1))}/${Math.max(questions.length, 1)}`;

  function handleSelectOption(option) {
    setDraftAnswer(String(option?.id || ''));
  }

  function goToNextQuestion() {
    if (isLastQuestion) {
      return;
    }
    setCurrentIndex((prev) => prev + 1);
    setDraftAnswer('');
    setFeedback(null);
  }

  async function handleCheckAnswer() {
    if (!currentQuestion || isSubmitting) return;

    const nextAnswer = String(draftAnswer || '').trim();
    if (!nextAnswer) {
      Alert.alert('Missing answer', 'Please choose an option before checking.');
      return;
    }

    const selectedOption = (currentQuestion.options || []).find((option, optionIndex) => {
      const optionId = getOptionId(option, optionIndex);
      return optionId === nextAnswer;
    });

    setIsSubmitting(true);
    try {
      const result = await callApi(`/practice/questions/${currentQuestion.id}/attempt`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ selected_answer: nextAnswer }),
      });

      if (!result.ok) {
        Alert.alert('Submit failed', String(result?.data?.detail || 'Request failed'));
        return;
      }

      const response = result.data || {};
      const correctOptionId = String(response.correct_option_id || '').toUpperCase();
      const isCorrect = nextAnswer.toUpperCase() === correctOptionId;
      console.log({
        selectedOptionId: nextAnswer,
        selectedOptionText: typeof selectedOption === 'object' ? selectedOption?.text : selectedOption,
        correctOptionId,
        correctOptionText: response.correct_answer,
        isCorrect,
      });
      response.is_correct = isCorrect;
      setFeedback(response);

      if (!submittedQuestionIds[currentQuestion.id]) {
        setSubmittedQuestionIds((prev) => ({ ...prev, [currentQuestion.id]: true }));
        setAttemptedCount((prev) => prev + 1);
        if (response.is_correct) {
          setCorrectCount((prev) => prev + 1);
        }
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

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['left', 'right', 'bottom']}>
        <View style={styles.centered}>
          <ActivityIndicator color={color.black} />
          <Text style={styles.loadingText}>Loading practice questions...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!currentQuestion) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['left', 'right', 'bottom']}>
        <View style={styles.centered}>
          <StateIllustration
            iconKey="quiz"
            title="No practice questions yet"
            description="Try another topic or check back after teachers add practice items."
          />
          <TouchableOpacity style={styles.primaryButton} onPress={() => navigation.goBack()}>
            <Text style={styles.primaryButtonText}>Back to Practice</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const resolvedImageUrl = resolveBackendImageUrl(currentQuestion.image_url, apiBaseUrl);
  const sessionAccuracy = attemptedCount > 0 ? Math.round((correctCount / attemptedCount) * 100) : 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right', 'bottom']}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <View style={styles.headerCard}>
          <Text style={styles.title}>{mode === 'topic' ? topicName : mode === 'mixed' ? 'Mixed Revision' : 'Daily Practice'}</Text>
          <Text style={styles.subtitle}>Instant feedback mode</Text>

          <View style={styles.metaRow}>
            <View style={styles.metaPill}>
              <Clock3 size={14} color={color.textSecondary} />
              <Text style={styles.metaText}>{progressLabel}</Text>
            </View>
            <View style={styles.metaPill}>
              <CheckCircle size={14} color={color.textSecondary} />
              <Text style={styles.metaText}>{correctCount}/{attemptedCount || 0}</Text>
            </View>
            <View style={styles.metaPill}>
              <Text style={styles.metaText}>{sessionAccuracy}%</Text>
            </View>
          </View>
        </View>

        <View style={styles.questionCard}>
          <Text style={styles.questionLabel}>Question {currentIndex + 1}</Text>
          <MathText value={currentQuestion.question_text} style={styles.questionText} />

          {resolvedImageUrl ? (
            <TouchableOpacity activeOpacity={0.92} onPress={() => openImageViewer(resolvedImageUrl)}>
              <Image source={{ uri: resolvedImageUrl }} style={styles.questionImage} resizeMode="cover" />
            </TouchableOpacity>
          ) : null}

          <View style={styles.optionsWrap}>
            {(currentQuestion.options || []).map((option, optionIndex) => {
              const optionId = getOptionId(option, optionIndex);
              const optionText = getOptionText(option);
              const selected = draftAnswer === optionId;
              const isCorrectOption = feedback?.correct_option_id === optionId;
              const isWrongSelection = Boolean(feedback && selected && !feedback.is_correct);
              return (
                <TouchableOpacity
                  key={`${currentQuestion.id}-${optionId}`}
                  style={[
                    styles.optionRow,
                    selected && styles.optionRowSelected,
                    isCorrectOption && styles.optionRowCorrect,
                    isWrongSelection && styles.optionRowWrong,
                  ]}
                  onPress={() => handleSelectOption({ id: optionId })}
                  disabled={!!feedback}
                >
                  <Text style={styles.optionPrefix}>{optionId}.</Text>
                  <MathText
                    value={String(optionText || '')}
                    style={[styles.optionText, isCorrectOption && styles.optionTextCorrect]}
                  />
                </TouchableOpacity>
              );
            })}
          </View>

          {feedback ? (
            <View style={[styles.feedbackCard, feedback.is_correct ? styles.feedbackCorrect : styles.feedbackWrong]}>
              <View style={styles.feedbackTitleRow}>
                {feedback.is_correct ? <Award size={18} color="#92400E" /> : <XCircle size={18} color="#B91C1C" />}
                <Text style={styles.feedbackTitle}>{feedback.is_correct ? 'Correct!' : 'Not quite right'}</Text>
              </View>
              {!feedback.is_correct ? (
                <MathText value={`Correct answer: ${feedback.correct_answer || 'N/A'}`} style={styles.feedbackText} />
              ) : (
                <Text style={styles.feedbackText}>Great work. Move to the next question.</Text>
              )}
              {feedback.explanation ? <MathText value={feedback.explanation} style={styles.feedbackText} /> : null}
            </View>
          ) : null}

          {!feedback ? (
            <TouchableOpacity style={styles.primaryButton} onPress={handleCheckAnswer} disabled={isSubmitting}>
              {isSubmitting ? <ActivityIndicator color={color.white} /> : <Text style={styles.primaryButtonText}>Check Answer</Text>}
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.secondaryButton} onPress={isLastQuestion ? () => navigation.goBack() : goToNextQuestion}>
              <Text style={styles.secondaryButtonText}>{isLastQuestion ? 'Finish Session' : 'Next Question'}</Text>
            </TouchableOpacity>
          )}
        </View>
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
  content: { padding: 16, paddingBottom: 30 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  loadingText: { marginTop: 8, color: color.textSecondary },
  emptyTitle: { color: color.headline, fontSize: 20, fontWeight: '800' },
  emptySubtitle: { marginTop: 8, color: color.textSecondary, textAlign: 'center', lineHeight: 20, marginBottom: 14 },

  headerCard: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.card,
    padding: 14,
    ...shadowWhisper,
  },
  title: { color: color.headline, fontSize: 22, fontWeight: '800' },
  subtitle: { marginTop: 4, color: color.textSecondary, fontSize: 13 },
  metaRow: { marginTop: 10, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metaPill: {
    minHeight: 30,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.inputBorder,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: color.surface,
  },
  metaText: { color: color.textSecondary, fontWeight: '600', fontSize: 12 },

  questionCard: {
    marginTop: 12,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.card,
    padding: 14,
    ...shadowWhisper,
  },
  questionLabel: { color: color.textSecondary, textTransform: 'uppercase', fontWeight: '700', fontSize: 12, letterSpacing: 0.4 },
  questionText: { marginTop: 6, color: color.headline, fontSize: 17, fontWeight: '700', lineHeight: 23 },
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
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: color.inputBorder,
    backgroundColor: color.surface,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    gap: 8,
  },
  optionRowSelected: {
    borderColor: color.black,
    backgroundColor: '#ECEFF3',
  },
  optionRowCorrect: {
    borderColor: '#15803D',
    backgroundColor: '#DCFCE7',
  },
  optionRowWrong: {
    borderColor: '#B91C1C',
    backgroundColor: '#FEE2E2',
  },
  optionPrefix: { color: color.textSecondary, fontWeight: '700' },
  optionText: { color: color.text, fontSize: 14, flex: 1 },
  optionTextCorrect: { color: '#166534', fontWeight: '700' },
  answerInput: {
    marginTop: 10,
    minHeight: 92,
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: color.inputBorder,
    backgroundColor: color.surface,
    paddingHorizontal: 12,
    paddingVertical: 10,
    textAlignVertical: 'top',
  },
  feedbackCard: {
    marginTop: 12,
    borderRadius: radius.card,
    borderWidth: 1,
    padding: 10,
  },
  feedbackCorrect: {
    backgroundColor: '#ECFDF3',
    borderColor: '#A8E1BA',
  },
  feedbackWrong: {
    backgroundColor: '#FFF1F1',
    borderColor: '#F2B2B2',
  },
  feedbackTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  feedbackTitle: { color: color.headline, fontWeight: '700', fontSize: 14 },
  feedbackText: { marginTop: 6, color: color.textSecondary, fontSize: 13, lineHeight: 18 },

  primaryButton: {
    marginTop: 12,
    minHeight: 46,
    borderRadius: radius.pill,
    backgroundColor: color.black,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: { color: color.white, fontWeight: '700', fontSize: 15 },
  secondaryButton: {
    marginTop: 12,
    minHeight: 46,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.inputBorder,
    backgroundColor: color.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: { color: color.text, fontWeight: '700', fontSize: 15 },
});
