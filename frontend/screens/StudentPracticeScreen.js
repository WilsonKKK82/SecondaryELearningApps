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
import { Award, CheckCircle, ClipboardList, Clock3, Layers, PlayCircle, Sparkles, ShieldAlert } from 'lucide-react-native';
import { AuthContext } from '../auth/AuthContext';
import { expoDesign } from '../constants/expoDesign';
import StateIllustration from '../components/StateIllustration';
import { DAILY_PRACTICE_COUNT } from '../constants/practice';
import { getTopicIconComponent } from '../utils/topicIcons';
import { getQuizTopicCategory, getQuizTopicLabel } from '../utils/topicUtils';

const { color, radius, shadowWhisper } = expoDesign;
const DAY_MS = 24 * 60 * 60 * 1000;

function formatShortDate(value) {
  if (!value) return 'No due date';
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) return 'No due date';
  return new Date(time).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function getQuestionCount(quiz) {
  const count = Number(quiz?.question_count);
  return Number.isFinite(count) && count > 0 ? count : 10;
}

function getDurationMinutes(quiz, questionCount) {
  const timeLimit = Number(quiz?.time_limit_minutes);
  if (Number.isFinite(timeLimit) && timeLimit > 0) return timeLimit;

  const minutes = Number(quiz?.estimated_duration_minutes);
  if (Number.isFinite(minutes) && minutes > 0) return minutes;
  return Math.max(15, Math.round((questionCount * 3) / 5) * 5);
}

function parseSortableDate(value, fallback = 0) {
  const ts = new Date(value || 0).getTime();
  return Number.isFinite(ts) ? ts : fallback;
}

function calculateStudyStreak(completedQuizzes, practiceActivityDates = []) {
  const completedDates = new Set(
    [
      ...completedQuizzes.map((quiz) => quiz.submission_submitted_at),
      ...practiceActivityDates,
    ]
      .map((value) => parseSortableDate(value, Number.NaN))
      .filter(Number.isFinite)
      .map((timestamp) => {
        const date = new Date(timestamp);
        return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
      })
  );

  if (completedDates.size === 0) return 0;

  const cursor = new Date();
  const todayKey = `${cursor.getFullYear()}-${cursor.getMonth()}-${cursor.getDate()}`;
  if (!completedDates.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
    const yesterdayKey = `${cursor.getFullYear()}-${cursor.getMonth()}-${cursor.getDate()}`;
    if (!completedDates.has(yesterdayKey)) return 0;
  }

  let streak = 0;
  while (true) {
    const dateKey = `${cursor.getFullYear()}-${cursor.getMonth()}-${cursor.getDate()}`;
    if (!completedDates.has(dateKey)) break;
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function startOfToday() {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return now.getTime();
}

function getDueStatus(dueDate) {
  if (!dueDate) {
    return { label: 'No deadline', tone: 'neutral' };
  }

  const dueTs = parseSortableDate(dueDate, Number.NaN);
  if (!Number.isFinite(dueTs)) {
    return { label: 'No deadline', tone: 'neutral' };
  }

  const diffDays = Math.floor((dueTs - startOfToday()) / DAY_MS);
  if (diffDays < 0) {
    return { label: `Overdue ${Math.abs(diffDays)}d`, tone: 'overdue' };
  }
  if (diffDays === 0) {
    return { label: 'Due today', tone: 'today' };
  }
  if (diffDays === 1) {
    return { label: 'Due tomorrow', tone: 'soon' };
  }
  if (diffDays <= 4) {
    return { label: `Due in ${diffDays}d`, tone: 'soon' };
  }
  return { label: `Due ${formatShortDate(dueDate)}`, tone: 'later' };
}

function getCompletionState(quiz) {
  if (!quiz?.submission_id) return 'Not started';

  const submittedTs = parseSortableDate(quiz.submission_submitted_at, Number.NaN);
  const dueTs = parseSortableDate(quiz.due_date, Number.NaN);

  if (!Number.isFinite(submittedTs) || !Number.isFinite(dueTs)) {
    return 'Completed';
  }

  return submittedTs <= dueTs ? 'Completed on time' : 'Completed late';
}

function getScoreState(quiz) {
  const correctCount = Number(quiz?.submission_correct_count);
  const totalQuestions = Number(quiz?.submission_total_questions || quiz?.question_count);
  if (Number.isFinite(correctCount) && Number.isFinite(totalQuestions) && totalQuestions > 0) {
    return `${Math.round((correctCount / totalQuestions) * 100)}%`;
  }

  const scoreNumber = Number(quiz?.submission_score);
  if (Number.isFinite(scoreNumber)) {
    return `${Math.round(Math.max(0, Math.min(100, scoreNumber)))}%`;
  }
  if (quiz?.submission_id) {
    return 'Awaiting score';
  }
  return 'Unscored';
}

function getTopicMasterySignals(accuracyPercent, attemptedCount, quizAverage) {
  const practiceScore = Number.isFinite(accuracyPercent) ? Number(accuracyPercent) : null;
  const quizScore = Number.isFinite(quizAverage) ? Number(quizAverage) : null;

  let compositeScore = null;
  if (practiceScore !== null && quizScore !== null) {
    compositeScore = Math.round(practiceScore * 0.6 + quizScore * 0.4);
  } else if (practiceScore !== null) {
    compositeScore = Math.round(practiceScore);
  } else if (quizScore !== null) {
    compositeScore = Math.round(quizScore);
  }

  if ((!attemptedCount || attemptedCount <= 0) && compositeScore === null) {
    return { label: 'Not started', tone: 'idle', score: null };
  }
  if (compositeScore !== null && compositeScore >= 85 && (attemptedCount || 0) >= 4) {
    return { label: 'Mastered', tone: 'strong', score: compositeScore };
  }
  if (compositeScore !== null && compositeScore >= 65) {
    return { label: 'Improving', tone: 'mid', score: compositeScore };
  }
  return { label: 'Needs focus', tone: 'low', score: compositeScore };
}

export default function StudentPracticeScreen({ navigation }) {
  const { token, apiBaseUrl, user } = useContext(AuthContext);
  const role = String(user?.role || '').toLowerCase();
  const isStudent = role === 'student';

  const [isLoadingQuizzes, setIsLoadingQuizzes] = useState(false);
  const [isLoadingPractice, setIsLoadingPractice] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [quizzes, setQuizzes] = useState([]);
  const [dailyPractice, setDailyPractice] = useState([]);
  const [mixedPractice, setMixedPractice] = useState([]);
  const [topics, setTopics] = useState([]);
  const [practiceSummary, setPracticeSummary] = useState(null);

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

  async function loadAssignedQuizzes({ silent = false } = {}) {
    if (!token) return;
    if (!silent) setIsLoadingQuizzes(true);

    try {
      const result = await callApi('/students/me/quizzes', { method: 'GET', headers });
      if (!result.ok) {
        Alert.alert('Load failed', String(result?.data?.detail || 'Request failed'));
        return;
      }
      setQuizzes(Array.isArray(result.data) ? result.data : []);
    } finally {
      if (!silent) setIsLoadingQuizzes(false);
    }
  }

  async function loadPracticeContent({ silent = false } = {}) {
    if (!token) return;
    if (!silent) setIsLoadingPractice(true);

    try {
      const [dailyResult, mixedResult, topicsResult, summaryResult] = await Promise.all([
        callApi(`/practice/questions/daily?limit=${DAILY_PRACTICE_COUNT}`, { method: 'GET', headers }),
        callApi('/practice/questions/mixed?limit=12', { method: 'GET', headers }),
        callApi('/topics?subject_name=Additional%20Mathematics&active_only=true', { method: 'GET', headers }),
        callApi('/practice/summary', { method: 'GET', headers }),
      ]);

      if (dailyResult.ok && Array.isArray(dailyResult.data)) {
        setDailyPractice(dailyResult.data);
      } else {
        setDailyPractice([]);
      }

      if (mixedResult.ok && Array.isArray(mixedResult.data)) {
        setMixedPractice(mixedResult.data);
      } else {
        setMixedPractice([]);
      }

      if (topicsResult.ok && Array.isArray(topicsResult.data)) {
        setTopics(topicsResult.data);
      } else {
        setTopics([]);
      }

      if (summaryResult.ok && summaryResult.data) {
        setPracticeSummary(summaryResult.data);
      } else {
        setPracticeSummary(null);
      }
    } finally {
      if (!silent) setIsLoadingPractice(false);
    }
  }

  useFocusEffect(
    React.useCallback(() => {
      Promise.all([loadAssignedQuizzes(), loadPracticeContent()]);
    }, [token, apiBaseUrl, headers])
  );

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await Promise.all([loadAssignedQuizzes({ silent: true }), loadPracticeContent({ silent: true })]);
    } finally {
      setIsRefreshing(false);
    }
  }

  const activeQuizzes = quizzes
    .filter((quiz) => !quiz.submission_id)
    .sort(
      (a, b) =>
        parseSortableDate(a.due_date, parseSortableDate(a.assigned_at)) -
        parseSortableDate(b.due_date, parseSortableDate(b.assigned_at))
    );

  const completedQuizzes = quizzes
    .filter((quiz) => !!quiz.submission_id)
    .sort(
      (a, b) =>
        parseSortableDate(b.submission_submitted_at, parseSortableDate(b.assigned_at)) -
        parseSortableDate(a.submission_submitted_at, parseSortableDate(a.assigned_at))
    );

  const gradedScores = completedQuizzes
    .map((quiz) => Number(quiz.submission_score))
    .filter((score) => Number.isFinite(score));
  const averageScore =
    gradedScores.length > 0
      ? Math.round(gradedScores.reduce((sum, score) => sum + score, 0) / Math.max(gradedScores.length, 1))
      : null;

  const practiceBreakdown = Array.isArray(practiceSummary?.topic_breakdown)
    ? practiceSummary.topic_breakdown
    : [];
  const practiceByTopicId = new Map(
    practiceBreakdown
      .filter((item) => Number.isFinite(Number(item?.topic_id)))
      .map((item) => [Number(item.topic_id), item])
  );

  const scoresByTopicId = completedQuizzes.reduce((acc, quiz) => {
    const topicId = Number(quiz.topic_id);
    const score = Number(quiz.submission_score);
    if (!Number.isFinite(topicId) || !Number.isFinite(score)) return acc;
    if (!acc[topicId]) acc[topicId] = [];
    acc[topicId].push(score);
    return acc;
  }, {});

  const topicPracticeCards = topics.map((topic) => {
    const topicId = Number(topic.id);
    const practiceTopic = practiceByTopicId.get(topicId) || null;
    const attemptedCount = Number(practiceTopic?.attempted_count || 0);
    const practiceAccuracy = Number(practiceTopic?.accuracy_percent);
    const category = getQuizTopicCategory({ topic_name: topic.name, topic_code: topic.code });
    const TopicIcon = getTopicIconComponent(category);
    const categoryScores = scoresByTopicId[topicId] || [];
    const quizAverage = categoryScores.length > 0
      ? categoryScores.reduce((sum, score) => sum + score, 0) / Math.max(categoryScores.length, 1)
      : null;
    const mastery = getTopicMasterySignals(practiceAccuracy, attemptedCount, quizAverage);

    return {
      ...topic,
      category,
      TopicIcon,
      attemptedCount,
      practiceAccuracy: Number.isFinite(practiceAccuracy) ? Math.round(practiceAccuracy) : null,
      mastery,
    };
  });

  // This recommendation is calculated using student performance records, not AI.
  const recommendationPool = topicPracticeCards
    .filter((topic) => {
      const completedQuizCount = (scoresByTopicId[Number(topic.id)] || []).length;
      return (
        Number.isFinite(topic.mastery.score) &&
        (topic.attemptedCount >= 3 || completedQuizCount >= 1)
      );
    })
    .sort((a, b) => a.mastery.score - b.mastery.score);

  const recommendedTopic = recommendationPool.length > 0 ? recommendationPool[0] : null;
  const recommendationText = recommendedTopic
    ? recommendedTopic.mastery.label === 'Not started'
      ? `Start ${recommendedTopic.name} to build your next topic foundation.`
      : `Best next step: strengthen ${recommendedTopic.name} (${recommendedTopic.mastery.label.toLowerCase()}).`
    : 'Complete more practice questions to unlock topic recommendation.';

  function handleStartQuiz(quiz) {
    navigation.navigate('StudentQuizAttempt', {
      quizId: quiz.quiz_id,
      title: quiz.title,
    });
  }

  function handleOpenReview(quiz) {
    navigation.navigate('StudentQuizReview', {
      quizId: quiz.quiz_id,
      title: quiz.title,
    });
  }

  function handleStartMixedRevision() {
    navigation.navigate('StudentPracticeSession', {
      mode: 'mixed',
      title: 'Mixed Revision',
    });
  }

  function handleStartTopicPractice(topic) {
    if (!topic?.id) return;
    navigation.navigate('StudentPracticeSession', {
      mode: 'topic',
      topicId: topic.id,
      topicName: topic.name,
      title: `Practice ${topic.name}`,
    });
  }

  function handleStartRecommendedTopic() {
    if (recommendedTopic) {
      handleStartTopicPractice(recommendedTopic);
      return;
    }
    handleStartMixedRevision();
  }

  const needsPracticeTopic = recommendedTopic;

  function handlePracticeWeakArea() {
    if (needsPracticeTopic) {
      navigation.navigate('StudentPracticeSession', {
        mode: 'topic',
        topicId: needsPracticeTopic.id,
        topicName: needsPracticeTopic.name,
        title: `Practice ${needsPracticeTopic.name}`,
      });
      return;
    }

    handleStartMixedRevision();
  }

  if (!token) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['right', 'bottom', 'left']}>
        <View style={styles.centered}>
          <StateIllustration iconKey="quiz" title="Login first to view practice and quizzes." />
        </View>
      </SafeAreaView>
    );
  }

  if (!isStudent) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['right', 'bottom', 'left']}>
        <View style={styles.centered}>
          <StateIllustration iconKey="quiz" title="This screen is for student accounts." />
        </View>
      </SafeAreaView>
    );
  }

  const activeQuizPreview = activeQuizzes.slice(0, 3);
  const recentCompleted = completedQuizzes.slice(0, 2);
  const dailyQuestionCount = Math.min(Number(dailyPractice.length || 0), DAILY_PRACTICE_COUNT);
  const dailyEstimateMinutes = Math.max(5, dailyQuestionCount * 2);
  const continueTitle = recommendedTopic ? `Continue ${recommendedTopic.name}` : 'Start Mixed Revision';
  const continueText = recommendedTopic
    ? `${recommendedTopic.mastery.label}${recommendedTopic.attemptedCount > 0 ? ` • ${recommendedTopic.attemptedCount} attempts` : ''}`
    : `${mixedPractice.length} mixed questions available`;
  const studyStreak = calculateStudyStreak(
    completedQuizzes,
    Array.isArray(practiceSummary?.activity_dates) ? practiceSummary.activity_dates : []
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['right', 'top', 'left']}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={color.black} />}
      >
        <View style={styles.sectionContainer}>
          <View style={styles.dailyHeroCard}>
            <View style={styles.dailyHeroTopRow}>
              <View style={styles.dailyHeroIconWrap}>
                <Sparkles size={20} color={color.black} />
              </View>
              <View style={styles.dailyHeroTextWrap}>
                <Text style={styles.dailyHeroTitle}>Daily Practice</Text>
                <Text style={styles.dailyHeroMeta}>
                  {isLoadingPractice
                    ? 'Loading questions...'
                    : `${DAILY_PRACTICE_COUNT} questions • ~${dailyEstimateMinutes} min`}
                </Text>
              </View>
            </View>

            <Text style={styles.dailyHeroBody}>Start here to keep consistency and momentum.</Text>

            <TouchableOpacity
              style={[styles.dailyHeroButton, dailyQuestionCount === 0 && styles.buttonDisabled]}
              onPress={() => navigation.navigate('StudentPracticeSession', { mode: 'daily', title: 'Daily Practice' })}
              disabled={dailyQuestionCount === 0}
            >
              <PlayCircle size={18} color={color.black} />
              <Text style={styles.dailyHeroButtonText}>Start Daily Practice</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{averageScore !== null ? `${averageScore}%` : '--'}</Text>
            <Text style={styles.statLabel}>Quiz Avg</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{completedQuizzes.length}</Text>
            <Text style={styles.statLabel}>Quiz Sessions</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{studyStreak}</Text>
            <Text style={styles.statLabel}>Day Streak</Text>
          </View>
        </View>

        <View style={styles.sectionContainer}>
          <View style={styles.suggestionRow}>
            <View style={styles.suggestionCard}>
              <View style={styles.suggestionCardContent}>
                <View style={styles.suggestionIconWrap}>
                  <Clock3 size={20} color={color.black} />
                </View>
                <Text style={styles.suggestionTitle}>Continue</Text>
                <Text style={styles.suggestionBody} numberOfLines={2}>
                  {recommendedTopic ? recommendedTopic.name : 'Mixed Revision'}
                </Text>
              </View>
              <TouchableOpacity style={styles.suggestionButtonPrimary} onPress={handleStartRecommendedTopic}>
                <Text style={styles.suggestionButtonPrimaryText}>Practice</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.suggestionCard}>
              <View style={styles.suggestionCardContent}>
                <View style={styles.suggestionIconWrap}>
                  <ShieldAlert size={20} color={color.black} />
                </View>
                <Text style={[styles.suggestionTitle, styles.suggestionTitleUrgent]}>Needs Practice</Text>
                <Text style={styles.suggestionBody} numberOfLines={2}>
                  {needsPracticeTopic
                    ? needsPracticeTopic.name
                    : 'Complete more practice questions to unlock topic recommendation.'}
                </Text>
              </View>
              <TouchableOpacity
                style={[styles.suggestionButtonGhost, !needsPracticeTopic && styles.buttonDisabled]}
                onPress={handlePracticeWeakArea}
                disabled={!needsPracticeTopic}
              >
                <Text style={styles.suggestionButtonGhostText}>Practice</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionHeading}>Topic Practice</Text>
            <Text style={styles.sectionMeta}>{topicPracticeCards.length} topics</Text>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.topicRow}>
            {topicPracticeCards.map((topic) => {
              const TopicIcon = topic.TopicIcon;
              return (
                <TouchableOpacity
                  key={String(topic.id)}
                  style={styles.topicChip}
                  onPress={() => handleStartTopicPractice(topic)}
                >
                  <TopicIcon size={30} color={color.black} />
                  <View style={styles.topicChipTextWrap}>
                    <Text style={styles.topicChipTitle} numberOfLines={1}>{topic.name}</Text>
                    <Text style={styles.topicChipBadgeText}>{topic.mastery.label}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
            {!isLoadingPractice && topicPracticeCards.length === 0 ? (
              <View style={styles.topicEmptyCard}>
                <StateIllustration iconKey="resource" title="No topics available." compact />
              </View>
            ) : null}
          </ScrollView>
        </View>

        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionHeading}>Assigned Quizzes</Text>
            <Text style={styles.sectionMeta}>{activeQuizzes.length} active</Text>
          </View>

          {isLoadingQuizzes && quizzes.length === 0 ? (
            <ActivityIndicator color={color.black} style={{ marginTop: 8 }} />
          ) : activeQuizPreview.length === 0 ? (
            <StateIllustration iconKey="quiz" title="No assigned quizzes right now." />
          ) : (
            activeQuizPreview.map((quiz) => {
              const topicLabel = getQuizTopicLabel(quiz);
              const questionCount = getQuestionCount(quiz);
              const durationMinutes = getDurationMinutes(quiz, questionCount);
              const dueStatus = getDueStatus(quiz.due_date);
              
              const isUrgent = dueStatus.tone === 'today' || dueStatus.tone === 'overdue';

              return (
                <View key={String(quiz.quiz_id)} style={styles.quizCard}>
                  <View style={styles.quizHeaderRow}>
                    <Text style={styles.quizTitle} numberOfLines={1}>{quiz.title}</Text>
                    <Text style={[styles.quizDue, isUrgent && styles.quizDueUrgent]}>{dueStatus.label}</Text>
                  </View>
                  <Text style={styles.quizMeta}>{topicLabel} • {questionCount}Q • {durationMinutes}m</Text>
                  <TouchableOpacity style={styles.quizAction} onPress={() => handleStartQuiz(quiz)}>
                    <ClipboardList size={15} color={color.white} />
                    <Text style={styles.quizActionText}>Start Quiz</Text>
                  </TouchableOpacity>
                </View>
              );
            })
          )}

          {activeQuizzes.length > activeQuizPreview.length ? (
            <Text style={styles.sectionHint}>Showing first {activeQuizPreview.length} quizzes.</Text>
          ) : null}
        </View>

        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionHeading}>Completed Quizzes</Text>
            <Text style={styles.sectionMeta}>{completedQuizzes.length} completed</Text>
          </View>

          {recentCompleted.length === 0 ? (
            <StateIllustration iconKey="quiz" title="No completed quizzes yet." />
          ) : (
            <View style={styles.reviewRow}>
            {recentCompleted.map((quiz) => (
              (() => {
                const displayedScore = getScoreState(quiz);
                const recalculatedScore = Number.isFinite(Number(quiz.submission_correct_count)) && Number(quiz.submission_total_questions) > 0
                  ? Math.round((Number(quiz.submission_correct_count) / Number(quiz.submission_total_questions)) * 100)
                  : null;

                if (__DEV__) {
                  console.log({
                    quizId: quiz.quiz_id,
                    title: quiz.title,
                    displayedScore,
                    rawScoreFields: {
                      score: quiz.score,
                      percentage: quiz.percentage,
                      score_percentage: quiz.score_percentage,
                      correct_count: quiz.correct_count,
                      total_questions: quiz.total_questions,
                    },
                    questionsCount: quiz.submission_total_questions || quiz.question_count,
                    answersCount: quiz.submission_answers_count,
                    recalculatedScore,
                  });
                }

                return (
                  <TouchableOpacity
                    key={String(quiz.quiz_id)}
                    style={styles.reviewCard}
                    activeOpacity={0.9}
                    onPress={() => handleOpenReview(quiz)}
                  >
                    <Text style={styles.reviewScore}>{displayedScore}</Text>
                    <Text style={styles.reviewTitle} numberOfLines={1}>{quiz.title}</Text>
                    <Text style={styles.reviewMeta}>{getCompletionState(quiz)}</Text>
                  </TouchableOpacity>
                );
              })()
            ))}
            </View>
          )}

          {completedQuizzes.length > recentCompleted.length ? (
            <Text style={styles.sectionHint}>Showing latest {recentCompleted.length} reviews.</Text>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: color.bg },
  screen: { flex: 1, backgroundColor: color.bg },
  container: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 28 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  notice: { color: color.textSecondary, fontSize: 16, textAlign: 'center' },

  statsRow: { flexDirection: 'row', gap: 12, marginBottom: 24 },
  statCard: {
    flex: 1,
    backgroundColor: color.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.border,
    paddingVertical: 16,
    paddingHorizontal: 8,
    alignItems: 'center',
    ...shadowWhisper,
  },
  statValue: { color: color.headline, fontSize: 24, fontWeight: '800', letterSpacing: -0.3 },
  statLabel: { marginTop: 4, color: color.textSecondary, fontSize: 12, fontWeight: '600', textTransform: 'uppercase' },

  sectionContainer: { marginBottom: 24 },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  sectionHeading: { color: color.headline, fontSize: 18, fontWeight: '800', letterSpacing: -0.2 },
  sectionMeta: { color: color.textSecondary, fontSize: 13, fontWeight: '600' },
  sectionHint: { marginTop: 8, color: color.textSecondary, fontSize: 12 },

  dailyHeroCard: {
    borderRadius: radius.panel,
    backgroundColor: color.black,
    padding: 20,
    ...shadowWhisper,
  },
  dailyHeroTopRow: { flexDirection: 'row', alignItems: 'center' },
  dailyHeroIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.surface,
    marginRight: 12,
  },
  dailyHeroTextWrap: { flex: 1 },
  dailyHeroTitle: { color: color.white, fontSize: 22, fontWeight: '800', letterSpacing: -0.3 },
  dailyHeroMeta: { marginTop: 4, color: '#a1a5ab', fontSize: 13, fontWeight: '600' },
  dailyHeroBody: { marginTop: 12, color: '#cfd2d8', fontSize: 14, lineHeight: 20 },
  dailyHeroButton: {
    marginTop: 16,
    minHeight: 48,
    borderRadius: radius.pill,
    backgroundColor: color.white,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  dailyHeroButtonText: { color: color.black, fontSize: 15, fontWeight: '800' },

  suggestionRow: { flexDirection: 'row', gap: 12 },
  suggestionCard: {
    flex: 1,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.card,
    backgroundColor: color.surface,
    padding: 14,
    justifyContent: 'space-between',
    ...shadowWhisper,
  },
  suggestionCardContent: { flex: 1 },
  suggestionIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: color.bg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  suggestionTitle: { color: color.textSecondary, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4 },
  suggestionTitleUrgent: { color: '#d92d20' },
  suggestionBody: { color: color.headline, fontSize: 16, fontWeight: '800', lineHeight: 22, marginBottom: 16 },
  weakSuccessCard: { marginTop: 10 },
  suggestionButtonPrimary: {
    minHeight: 40,
    borderRadius: radius.pill,
    backgroundColor: color.black,
    alignItems: 'center',
    justifyContent: 'center',
  },
  suggestionButtonPrimaryText: { color: color.white, fontSize: 13, fontWeight: '700' },
  suggestionButtonGhost: {
    minHeight: 40,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.inputBorder,
    backgroundColor: color.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  suggestionButtonGhostText: { color: color.text, fontSize: 13, fontWeight: '700' },

  topicRow: { gap: 10, paddingBottom: 4 },
  topicChip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: radius.card,
    backgroundColor: color.surface,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 56,
    ...shadowWhisper,
  },
  topicChipTextWrap: { flexDirection: 'column', marginLeft: 10, gap: 2, paddingRight: 4 },
  topicChipTitle: { color: color.headline, fontSize: 14, fontWeight: '600' },
  topicChipBadgeText: { color: color.textSecondary, fontSize: 12, fontWeight: '500' },
  topicEmptyCard: {
    width: 200,
    minHeight: 80,
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: radius.card,
    backgroundColor: color.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },

  quizCard: {
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: radius.card,
    backgroundColor: color.surface,
    padding: 14,
    marginBottom: 10,
    ...shadowWhisper,
  },
  quizHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  quizTitle: { flex: 1, color: color.headline, fontSize: 16, fontWeight: '700' },
  quizDue: { color: color.textSecondary, fontSize: 12, fontWeight: '700' },
  quizDueUrgent: { color: '#d92d20' },
  quizMeta: { marginTop: 6, color: color.textSecondary, fontSize: 13, lineHeight: 18 },
  quizAction: {
    marginTop: 12,
    minHeight: 40,
    borderRadius: radius.pill,
    backgroundColor: color.black,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  quizActionText: { color: color.white, fontSize: 13, fontWeight: '700' },

  reviewRow: { flexDirection: 'row', gap: 10 },
  reviewCard: {
    flex: 1,
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: radius.card,
    backgroundColor: color.surface,
    padding: 14,
    ...shadowWhisper,
  },
  reviewScore: { color: color.headline, fontSize: 26, fontWeight: '800', letterSpacing: -0.5 },
  reviewTitle: { marginTop: 6, color: color.headline, fontSize: 14, fontWeight: '700' },
  reviewMeta: { marginTop: 4, color: color.textSecondary, fontSize: 12, lineHeight: 16 },

  buttonDisabled: { opacity: 0.55 },
});