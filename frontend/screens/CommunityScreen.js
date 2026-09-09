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
import { CheckCircle, MessageCircle } from 'lucide-react-native';
import { AuthContext } from '../auth/AuthContext';
import StateIllustration from '../components/StateIllustration';
import { getQuizTopicCategory } from '../utils/topicUtils';
import { getTopicCategoryFromTopic } from '../utils/topicIcons';
import { expoDesign } from '../constants/expoDesign';

const { color, radius, shadowWhisper, shadowStandard } = expoDesign;

const CATEGORY_CHIPS = [
  { key: 'all', label: 'All' },
  { key: 'algebra_functions', label: 'Algebra' },
  { key: 'geometry_vectors', label: 'Geometry' },
  { key: 'calculus_motion', label: 'Calculus' },
  { key: 'statistics_probability_decision_math', label: 'Stats & Prob' },
];

function formatTimeAgo(value) {
  if (!value) return 'just now';
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return 'just now';

  const diffMs = Date.now() - timestamp;
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;

  return new Date(timestamp).toLocaleDateString();
}

function getInitials(name) {
  const trimmed = String(name || '').trim();
  if (!trimmed) return 'ST';

  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }

  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

export default function CommunityScreen({ navigation }) {
  const { token, apiBaseUrl } = useContext(AuthContext);
  const insets = useSafeAreaInsets();

  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [posts, setPosts] = useState([]);
  const [topics, setTopics] = useState([]);
  const [topicsLoadError, setTopicsLoadError] = useState('');

  const [selectedFilterCategory, setSelectedFilterCategory] = useState('all');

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

  async function handleLoadPosts() {
    setIsLoading(true);
    try {
      const result = await callApi('/community/posts', { method: 'GET', headers });
      if (!result.ok) {
        Alert.alert('Load posts failed', String(result?.data?.detail || 'Request failed'));
        return;
      }
      setPosts(Array.isArray(result.data) ? result.data : []);
    } finally {
      setIsLoading(false);
    }
  }

  async function loadTopics(showAlertOnError = false) {
    const filteredResult = await callApi('/topics?subject_name=Additional%20Mathematics&active_only=true', {
      method: 'GET',
      headers,
    });

    let result = filteredResult;
    let nextTopics = filteredResult.ok && Array.isArray(filteredResult.data) ? filteredResult.data : [];

    // Fallback to all active topics if subject-specific filter returns no rows.
    if (filteredResult.ok && nextTopics.length === 0) {
      const fallbackResult = await callApi('/topics?active_only=true', {
        method: 'GET',
        headers,
      });
      if (fallbackResult.ok && Array.isArray(fallbackResult.data)) {
        result = fallbackResult;
        nextTopics = fallbackResult.data;
      }
    }

    if (!result.ok) {
      const errorDetail = String(result?.data?.detail || 'Request failed');
      setTopics([]);
      setTopicsLoadError(errorDetail);
      if (showAlertOnError) {
        Alert.alert('Topic list unavailable', errorDetail);
      }
      return;
    }

    setTopicsLoadError('');
    setTopics(nextTopics);
  }

  useFocusEffect(
    React.useCallback(() => {
      if (token && apiBaseUrl) {
        loadTopics();
        handleLoadPosts();
      }
      return () => {};
    }, [token, apiBaseUrl])
  );

  const topicsById = useMemo(
    () =>
      new Map(
        topics
          .map((topic) => [Number(topic?.id), topic])
          .filter(([topicId]) => Number.isFinite(topicId))
      ),
    [topics]
  );

  const postsWithCategory = useMemo(
    () =>
      posts.map((post) => {
        const topicId = Number(post?.topic_id);
        const mappedTopic = Number.isFinite(topicId) ? topicsById.get(topicId) : null;

        const category = mappedTopic
          ? getTopicCategoryFromTopic(mappedTopic)
          : getQuizTopicCategory({
              category_key: post?.category_key,
              category_label: post?.category_label,
              topic_name: post?.topic_name,
              topic_code: post?.topic_code,
            });

        return {
          ...post,
          category,
        };
      }),
    [posts, topicsById]
  );

  const categoryCounts = useMemo(() => {
    const counts = {
      all: postsWithCategory.length,
      algebra_functions: 0,
      geometry_vectors: 0,
      calculus_motion: 0,
      statistics_probability_decision_math: 0,
    };

    postsWithCategory.forEach((post) => {
      if (counts[post.category] !== undefined) {
        counts[post.category] += 1;
      }
    });

    return counts;
  }, [postsWithCategory]);

  const renderedPosts = useMemo(() => {
    if (selectedFilterCategory === 'all') {
      return postsWithCategory;
    }

    return postsWithCategory.filter((post) => post.category === selectedFilterCategory);
  }, [postsWithCategory, selectedFilterCategory]);

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await Promise.all([loadTopics(false), handleLoadPosts()]);
    } finally {
      setIsRefreshing(false);
    }
  }

  if (!token) {
    return (
      <View style={styles.centered}>
        <StateIllustration iconKey="community" title="Login first to use community features." />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
      <View style={styles.wrapper}>
        <ScrollView
          contentContainerStyle={[styles.container, { paddingBottom: 100 + insets.bottom }]}
          refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={color.black} />}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.headerSection}>
            <Text style={styles.title}>Community</Text>
            <Text style={styles.subtitle}>Ask questions, share answers.</Text>
          </View>

          {topicsLoadError ? (
            <View style={styles.topicWarningRow}>
              <Text style={styles.topicWarningText}>Topic load failed: {topicsLoadError}</Text>
              <TouchableOpacity onPress={() => loadTopics(true)}>
                <Text style={styles.topicWarningAction}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.topicRow}>
            {CATEGORY_CHIPS.map((chip) => (
              <TouchableOpacity
                key={`filter-category-${chip.key}`}
                style={[styles.topicChip, selectedFilterCategory === chip.key && styles.topicChipActive]}
                onPress={() => setSelectedFilterCategory(chip.key)}
              >
                <Text style={[styles.topicChipText, selectedFilterCategory === chip.key && styles.topicChipTextActive]}>
                  {chip.label} ({categoryCounts[chip.key] || 0})
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {isLoading && posts.length === 0 ? (
            <ActivityIndicator color={color.black} style={styles.loadingState} />
          ) : renderedPosts.length === 0 ? (
            <StateIllustration iconKey="community" title="No posts yet." />
          ) : (
            <View style={styles.postsList}>
              {renderedPosts.map((post) => {
                const replyCountNumber = Number(post?.reply_count);
                const replyCount = Number.isFinite(replyCountNumber)
                  ? replyCountNumber
                  : Array.isArray(post?.comments)
                    ? post.comments.length
                    : 0;

                const isSolved = !!post.solved_comment_id;
                const authorName = post.student_name || post.author_name || post.author?.name || 'Student';
                const authorInitials = getInitials(authorName);
                const metaText = post.topic_name
                  ? `${formatTimeAgo(post.created_at)} - ${post.topic_name}`
                  : formatTimeAgo(post.created_at);

                return (
                  <TouchableOpacity
                    key={String(post.id)}
                    style={styles.card}
                    activeOpacity={0.9}
                    onPress={() => navigation.navigate('PostDetail', { postId: post.id })}
                  >
                    <View style={styles.cardHeader}>
                      <View style={styles.authorAvatar}>
                        <Text style={styles.authorInitials}>{authorInitials}</Text>
                      </View>

                      <View style={styles.authorInfo}>
                        <Text style={styles.authorName}>{authorName}</Text>
                        <Text style={styles.postMeta}>{metaText}</Text>
                      </View>

                      {isSolved ? (
                        <View style={styles.solvedBadge}>
                          <CheckCircle size={12} color={color.success} />
                          <Text style={styles.solvedText}>Solved</Text>
                        </View>
                      ) : null}
                    </View>

                    <Text style={styles.cardTitle} numberOfLines={2}>{post.title}</Text>
                    <Text style={styles.cardPreview} numberOfLines={2}>{post.content}</Text>

                    <View style={styles.cardFooter}>
                      <View style={styles.replyCount}>
                        <MessageCircle size={14} color={color.textSecondary} />
                        <Text style={styles.replyCountText}>{replyCount} replies</Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </ScrollView>

        <TouchableOpacity
          style={[styles.fab, { bottom: 24 + insets.bottom }]}
          onPress={() => navigation.navigate('CreatePost')}
        >
          <Text style={styles.fabText}>+ Ask question</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: color.bg },
  wrapper: { flex: 1, backgroundColor: color.bg },
  container: { paddingHorizontal: 16, paddingTop: 12, gap: 14 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: color.bg },
  headerSection: { marginBottom: 2 },
  title: { fontSize: 32, fontWeight: '700', color: color.headline, letterSpacing: -0.6, lineHeight: 36 },
  subtitle: { marginTop: 2, color: color.textSecondary, fontSize: 14, lineHeight: 20 },
  topicWarningRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  topicWarningText: { flex: 1, color: color.warning, fontSize: 12, lineHeight: 16 },
  topicWarningAction: { color: color.link, fontWeight: '700', fontSize: 12 },
  topicRow: { flexDirection: 'row', alignItems: 'center', paddingRight: 10, gap: 8, marginBottom: 2 },
  topicChip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surface,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  topicChipActive: { borderColor: color.black, backgroundColor: color.black },
  topicChipText: { color: color.textSecondary, fontWeight: '600', fontSize: 13 },
  topicChipTextActive: { color: color.white },
  loadingState: { marginTop: 20 },
  postsList: { gap: 12 },
  card: {
    padding: 16,
    borderRadius: radius.panel,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    ...shadowWhisper,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  authorAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: color.bg,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    borderWidth: 1,
    borderColor: color.border,
  },
  authorInitials: {
    color: color.text,
    fontWeight: '700',
    fontSize: 14,
  },
  authorInfo: {
    flex: 1,
  },
  authorName: {
    fontWeight: '600',
    color: color.headline,
    fontSize: 14,
  },
  postMeta: {
    color: color.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  solvedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.success,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.pill,
    gap: 4,
  },
  solvedText: {
    color: color.success,
    fontSize: 11,
    fontWeight: '700',
  },
  cardTitle: { 
    fontWeight: '700', 
    color: color.headline, 
    fontSize: 16,
    marginBottom: 6,
    lineHeight: 22,
  },
  cardPreview: { 
    color: color.text, 
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 12,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: color.border,
    justifyContent: 'flex-end',
  },
  replyCount: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  replyCountText: {
    color: color.textSecondary,
    fontSize: 13,
    fontWeight: '500',
  },
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    backgroundColor: color.black,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: radius.pill,
    ...shadowStandard,
  },
  fabText: {
    color: color.white,
    fontWeight: '700',
    fontSize: 16,
  },
});
