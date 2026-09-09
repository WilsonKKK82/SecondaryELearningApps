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
import { Bell, CheckCircle, Sparkles } from 'lucide-react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuthContext } from '../auth/AuthContext';
import { expoDesign } from '../constants/expoDesign';
import { getTopicIconComponent } from '../utils/topicIcons';
import { getQuizTopicCategory, getQuizTopicLabel, getTopicCategoryLabel } from '../utils/topicUtils';

const { color, radius, shadowWhisper } = expoDesign;
const DAY_MS = 24 * 60 * 60 * 1000;

function formatDate(value) {
  if (!value) return 'No due date';
  try {
    return new Date(value).toLocaleDateString();
  } catch {
    return String(value);
  }
}

function parseTimestamp(value, fallback = 0) {
  const ts = new Date(value || 0).getTime();
  return Number.isFinite(ts) ? ts : fallback;
}

function startOfToday() {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return now.getTime();
}

function getDueStatusLabel(dueDate) {
  if (!dueDate) {
    return { label: 'No deadline', tone: 'neutral' };
  }

  const due = parseTimestamp(dueDate, Number.NaN);
  if (!Number.isFinite(due)) {
    return { label: 'No deadline', tone: 'neutral' };
  }

  const diffDays = Math.floor((due - startOfToday()) / DAY_MS);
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
  return { label: `Due ${formatDate(dueDate)}`, tone: 'later' };
}

export default function StudentDashboardScreen({ navigation }) {
  const { token, user, apiBaseUrl } = useContext(AuthContext);
  const insets = useSafeAreaInsets();

  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [classrooms, setClassrooms] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [communityPosts, setCommunityPosts] = useState([]);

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
    if (!silent) {
      setIsLoading(true);
    }

    try {
      const [classroomsRes, quizzesRes, postsRes] = await Promise.all([
        callApi('/classrooms/', { method: 'GET', headers }),
        callApi('/students/me/quizzes', { method: 'GET', headers }),
        callApi('/community/posts', { method: 'GET', headers }),
      ]);

      const classroomList = classroomsRes.ok && Array.isArray(classroomsRes.data) ? classroomsRes.data : [];
      const quizList = quizzesRes.ok && Array.isArray(quizzesRes.data) ? quizzesRes.data : [];
      const allPosts = postsRes.ok && Array.isArray(postsRes.data) ? postsRes.data : [];

      if (!classroomsRes.ok && classroomsRes.status !== 0) {
        Alert.alert('Classrooms unavailable', String(classroomsRes?.data?.detail || 'Request failed'));
      }
      if (!quizzesRes.ok && quizzesRes.status !== 0) {
        Alert.alert('Quizzes unavailable', String(quizzesRes?.data?.detail || 'Request failed'));
      }

      setClassrooms(classroomList);
      setQuizzes(quizList);
      setCommunityPosts(allPosts);

      const mergedAnnouncements = [];
      if (classroomList.length > 0) {
        const announcementResults = await Promise.all(
          classroomList.map((classroom) =>
            callApi(`/announcements/classrooms/${classroom.id}`, { method: 'GET', headers })
          )
        );

        for (let i = 0; i < announcementResults.length; i += 1) {
          const result = announcementResults[i];
          const classroom = classroomList[i];
          if (!result.ok || !Array.isArray(result.data)) {
            continue;
          }

          for (const announcement of result.data) {
            mergedAnnouncements.push({
              ...announcement,
              classroom_name: classroom?.name || `Class ${classroom?.id}`,
            });
          }
        }
      }

      mergedAnnouncements.sort((a, b) => parseTimestamp(b.created_at) - parseTimestamp(a.created_at));
      setAnnouncements(mergedAnnouncements);
    } finally {
      if (!silent) {
        setIsLoading(false);
      }
    }
  }

  useFocusEffect(
    React.useCallback(() => {
      loadDashboardData();
    }, [token, apiBaseUrl, headers])
  );

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await loadDashboardData({ silent: true });
    } finally {
      setIsRefreshing(false);
    }
  }

  const activeQuizzes = quizzes.filter((quiz) => !quiz.submission_id);
  const completedQuizzes = quizzes.filter((quiz) => !!quiz.submission_id);
  const gradedQuizzes = quizzes.filter((quiz) => typeof quiz.submission_score === 'number');

  const avgScore =
    gradedQuizzes.length > 0
      ? gradedQuizzes.reduce((sum, quiz) => sum + Number(quiz.submission_score || 0), 0) / gradedQuizzes.length
      : null;

  const completionRate = quizzes.length > 0 ? Math.round((completedQuizzes.length / quizzes.length) * 100) : 0;

  const pendingPractice = [...activeQuizzes]
    .sort(
      (a, b) =>
        parseTimestamp(a.due_date, parseTimestamp(a.assigned_at)) -
        parseTimestamp(b.due_date, parseTimestamp(b.assigned_at))
    )
    .slice(0, 3);

  const urgentCount = activeQuizzes.filter((quiz) => {
    const tone = getDueStatusLabel(quiz.due_date).tone;
    return tone === 'overdue' || tone === 'today' || tone === 'soon';
  }).length;

  const studentPostsThisWeek = communityPosts.filter(
    (post) => post.student_id === user?.id && parseTimestamp(post.created_at) >= Date.now() - 7 * DAY_MS
  ).length;

  const topicScoreMap = gradedQuizzes.reduce((acc, quiz) => {
    const category = getQuizTopicCategory(quiz);
    if (!acc[category]) {
      acc[category] = [];
    }
    acc[category].push(Number(quiz.submission_score || 0));
    return acc;
  }, {});

  let recommendedCategory = pendingPractice.length > 0 ? getQuizTopicCategory(pendingPractice[0]) : 'algebra';
  let weakestAvg = null;

  for (const [category, scores] of Object.entries(topicScoreMap)) {
    const avg = scores.reduce((sum, score) => sum + score, 0) / Math.max(scores.length, 1);
    if (weakestAvg === null || avg < weakestAvg) {
      weakestAvg = avg;
      recommendedCategory = category;
    }
  }

  const recommendedTopic = getTopicCategoryLabel(recommendedCategory);

  const recommendationHint =
    weakestAvg === null
      ? 'Start from your next pending quiz to build consistency today.'
      : `Recent ${recommendedTopic} average: ${Math.round(weakestAvg)}%. A quick review can improve this fast.`;
  const RecommendedTopicIcon = getTopicIconComponent(recommendedCategory);

  const latestAnnouncements = announcements.slice(0, 2);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: 16,
            paddingBottom: 32 + insets.bottom,
          },
        ]}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={color.black} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heroSection}>
          <Text style={styles.heroTitle}>Hello, {user?.full_name?.split(' ')[0] || 'Student'}.</Text>
          <Text style={styles.heroSubtitle}>Your math plan for today.</Text>
        </View>

        <View style={styles.statsGrid}>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{urgentCount}</Text>
            <Text style={styles.statLabel}>Due Soon</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{completionRate}%</Text>
            <Text style={styles.statLabel}>Completion</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{avgScore === null ? '--' : `${avgScore.toFixed(0)}`}</Text>
            <Text style={styles.statLabel}>Avg Score</Text>
          </View>
        </View>

        <View style={styles.cardFeatured}>
          <View style={styles.cardFeaturedTop}>
            <View style={styles.iconCircle}>
              <RecommendedTopicIcon size={16} color={color.black} />
            </View>
            <Text style={styles.cardEyebrow}>RECOMMENDED TOPIC</Text>
          </View>
          <Text style={styles.cardFeaturedTitle}>{recommendedTopic}</Text>
          <Text style={styles.cardFeaturedBody}>{recommendationHint}</Text>
          <View style={styles.cardFeaturedActions}>
            <TouchableOpacity style={styles.buttonGhost} onPress={() => navigation.navigate('Learn')}>
              <Text style={styles.buttonGhostText}>Review</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.buttonPrimary} onPress={() => navigation.navigate('Practice')}>
              <Text style={styles.buttonPrimaryText}>Practice Now</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.sectionSpacer} />

        <TouchableOpacity style={styles.vqaBanner} activeOpacity={0.9} onPress={() => navigation.navigate('VQA Tutor')}>
          <View style={styles.vqaBannerText}>
            <Text style={styles.vqaBannerTitle}>Stuck on a problem?</Text>
            <Text style={styles.vqaBannerSub}>Ask the VQA Tutor</Text>
          </View>
          <View style={styles.vqaBannerIcon}>
            <Sparkles size={16} color={color.white} />
          </View>
        </TouchableOpacity>

        <View style={styles.sectionSpacer} />

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Pending Practice</Text>
          <TouchableOpacity onPress={() => navigation.navigate('Practice')}>
            <Text style={styles.sectionAction}>View all</Text>
          </TouchableOpacity>
        </View>

        {isLoading && quizzes.length === 0 ? (
          <ActivityIndicator color={color.black} style={{ marginTop: 16 }} />
        ) : pendingPractice.length === 0 ? (
          <View style={styles.emptyState}>
            <CheckCircle size={24} color={color.textSecondary} />
            <Text style={styles.emptyStateTitle}>All caught up</Text>
            <Text style={styles.emptyStateSub}>You have no pending practice.</Text>
          </View>
        ) : (
          pendingPractice.map((quiz) => {
            const due = getDueStatusLabel(quiz.due_date);
            const PendingTopicIcon = getTopicIconComponent(getQuizTopicCategory(quiz));
            const isUrgent = due.tone === 'overdue' || due.tone === 'today';

            return (
              <TouchableOpacity
                key={String(quiz.quiz_id)}
                style={styles.listItem}
                activeOpacity={0.8}
                onPress={() => navigation.navigate('Practice')}
              >
                <View style={styles.listIconWrap}>
                  <PendingTopicIcon size={18} color={color.black} />
                </View>
                <View style={styles.listItemBody}>
                  <Text style={styles.listItemTitle}>{quiz.title}</Text>
                  <Text style={styles.listItemSub}>
                    {quiz.classroom_name || `Classroom ${quiz.classroom_id}`}
                  </Text>
                </View>
                <View style={[styles.badge, isUrgent && styles.badgeUrgent]}>
                  <Text style={[styles.badgeText, isUrgent && styles.badgeTextUrgent]}>{due.label}</Text>
                </View>
              </TouchableOpacity>
            );
          })
        )}

        <View style={styles.sectionSpacer} />

        <Text style={styles.sectionTitle}>Spaces</Text>
        <View style={styles.spacesGrid}>
          <TouchableOpacity
            style={styles.spaceCard}
            activeOpacity={0.8}
            onPress={() => navigation.navigate('StudentClassrooms')}
          >
            <Text style={styles.spaceCardTitle}>Classrooms</Text>
            <Text style={styles.spaceCardSub}>{classrooms.length} joined</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.spaceCard} activeOpacity={0.8} onPress={() => navigation.navigate('Community')}>
            <Text style={styles.spaceCardTitle}>Community</Text>
            <Text style={styles.spaceCardSub}>{studentPostsThisWeek} posts</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.sectionSpacer} />

        <Text style={[styles.sectionTitle, { paddingBottom: 8 }]}>Announcements</Text>
        {latestAnnouncements.length === 0 ? (
          <View style={styles.emptyState}>
            <Bell size={24} color={color.textSecondary} />
            <Text style={styles.emptyStateTitle}>No news</Text>
          </View>
        ) : (
          latestAnnouncements.map((announcement) => (
            <View key={String(announcement.id)} style={styles.announcementItem}>
              <View style={styles.announcementHeader}>
                <Text style={styles.announcementClass}>{announcement.classroom_name}</Text>
                <Text style={styles.announcementDate}>{formatDate(announcement.created_at)}</Text>
              </View>
              <Text style={styles.announcementTitle}>{announcement.title}</Text>
              <Text style={styles.announcementContent} numberOfLines={3}>
                {announcement.content}
              </Text>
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
  content: { paddingHorizontal: 16, paddingBottom: 32 },
  
  heroSection: {
    marginTop: 8,
    marginBottom: 24,
  },
  heroTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: color.headline,
    letterSpacing: -0.3,
    lineHeight: 28,
  },
  heroSubtitle: {
    marginTop: 4,
    fontSize: 14,
    color: color.textSecondary,
    fontWeight: '400',
    lineHeight: 20,
  },

  statsGrid: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 24,
  },
  statBox: {
    flex: 1,
    paddingVertical: 16,
    paddingHorizontal: 12,
    backgroundColor: color.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.border,
    alignItems: 'center',
    ...shadowWhisper,
  },
  statValue: {
    fontSize: 22,
    fontWeight: '700',
    color: color.headline,
    letterSpacing: -0.3,
    lineHeight: 28,
  },
  statLabel: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: '500',
    color: color.textSecondary,
    textTransform: 'uppercase',
  },

  sectionSpacer: {
    height: 24,
  },

  cardFeatured: {
    backgroundColor: color.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: color.border,
    ...shadowWhisper,
  },
  cardFeaturedTop: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: color.bg,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  cardEyebrow: {
    fontSize: 12,
    fontWeight: '600',
    color: color.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  cardFeaturedTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: color.headline,
    letterSpacing: -0.2,
    marginBottom: 8,
    lineHeight: 24,
  },
  cardFeaturedBody: {
    fontSize: 14,
    color: color.textSecondary,
    lineHeight: 20,
    marginBottom: 16,
  },
  cardFeaturedActions: {
    flexDirection: 'row',
    gap: 8,
  },
  buttonGhost: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.inputBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonGhostText: {
    fontSize: 14,
    fontWeight: '500',
    color: color.text,
  },
  buttonPrimary: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: color.black,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPrimaryText: {
    fontSize: 14,
    fontWeight: '500',
    color: color.white,
  },

  vqaBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: color.black,
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 16,
    justifyContent: 'space-between',
    ...shadowWhisper,
  },
  vqaBannerText: {
    flex: 1,
  },
  vqaBannerTitle: {
    color: color.white,
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 22,
  },
  vqaBannerSub: {
    color: color.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  vqaBannerIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#1c2024',
    alignItems: 'center',
    justifyContent: 'center',
  },

  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: color.headline,
    letterSpacing: -0.2,
    lineHeight: 24,
  },
  sectionAction: {
    fontSize: 14,
    fontWeight: '500',
    color: color.link,
  },

  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: color.border,
  },
  listIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  listItemBody: {
    flex: 1,
    justifyContent: 'center',
  },
  listItemTitle: {
    fontSize: 16,
    fontWeight: '500',
    color: color.headline,
    lineHeight: 22,
    marginBottom: 2,
  },
  listItemSub: {
    fontSize: 12,
    color: color.textSecondary,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
  },
  badgeUrgent: {
    backgroundColor: color.black,
    borderColor: color.black,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '500',
    color: color.textSecondary,
  },
  badgeTextUrgent: {
    color: color.white,
  },

  emptyState: {
    alignItems: 'center',
    paddingVertical: 24,
    backgroundColor: color.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: color.border,
    ...shadowWhisper,
  },
  emptyStateTitle: {
    marginTop: 12,
    fontSize: 16,
    fontWeight: '600',
    color: color.headline,
  },
  emptyStateSub: {
    marginTop: 4,
    fontSize: 14,
    color: color.textSecondary,
  },

  spacesGrid: {
    paddingTop: 8,
    flexDirection: 'row',
    gap: 12,
  },
  spaceCard: {
    flex: 1,
    padding: 16,
    backgroundColor: color.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: color.border,
    ...shadowWhisper,
  },
  spaceCardTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: color.headline,
    marginBottom: 4,
    lineHeight: 22,
  },
  spaceCardSub: {
    fontSize: 12,
    color: color.textSecondary,
  },

  announcementItem: {
    backgroundColor: color.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: color.border,
    marginBottom: 12,
    ...shadowWhisper,
  },
  announcementHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  announcementClass: {
    fontSize: 12,
    fontWeight: '500',
    color: color.textSecondary,
    textTransform: 'uppercase',
  },
  announcementDate: {
    fontSize: 12,
    color: color.textMuted,
  },
  announcementTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: color.headline,
    marginBottom: 4,
    lineHeight: 22,
  },
  announcementContent: {
    fontSize: 14,
    color: color.textSecondary,
    lineHeight: 20,
  },
});
