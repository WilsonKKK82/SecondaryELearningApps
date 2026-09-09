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
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckCircle, MessageCircle, Plus } from 'lucide-react-native';
import { AuthContext } from '../auth/AuthContext';
import { expoDesign } from '../constants/expoDesign';
import ImageViewerModal from '../components/ImageViewerModal';
import StateIllustration from '../components/StateIllustration';
import { resolveBackendImageUrl } from '../utils/imageStorage';
import { getQuizTopicCategory } from '../utils/topicUtils';
import { getTopicCategoryFromTopic } from '../utils/topicIcons';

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

export default function FeedScreen({ navigation }) {
  const { token, user, apiBaseUrl } = useContext(AuthContext);
  const insets = useSafeAreaInsets();
  const role = String(user?.role || '').toLowerCase();
  const feedAccent = role === 'teacher' ? color.link : color.black;

  const [posts, setPosts] = useState([]);
  const [commentCounts, setCommentCounts] = useState({});
  const [topics, setTopics] = useState([]);
  const [topicsLoadError, setTopicsLoadError] = useState('');
  const [selectedFilterCategory, setSelectedFilterCategory] = useState('all');
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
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

  async function loadCommentCounts(postList) {
    const countResults = await Promise.all(
      postList.map((post) =>
        callApi(`/community/posts/${post.id}/comments`, {
          method: 'GET',
          headers,
        })
      )
    );

    const counts = {};
    for (let i = 0; i < postList.length; i += 1) {
      const post = postList[i];
      const resultCount = countResults[i];
      counts[String(post.id)] = resultCount.ok && Array.isArray(resultCount.data) ? resultCount.data.length : 0;
    }
    setCommentCounts(counts);
  }

  async function loadPosts() {
    if (!token) return;

    const result = await callApi('/community/posts', { method: 'GET', headers });
    if (!result.ok) {
      Alert.alert('Load feed failed', String(result?.data?.detail || 'Request failed'));
      return;
    }

    const postList = Array.isArray(result.data) ? result.data : [];
    setPosts(postList);
    await loadCommentCounts(postList);
  }

  async function loadTopics() {
    if (!token) return;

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
      setTopics([]);
      setTopicsLoadError(String(result?.data?.detail || 'Request failed'));
      return;
    }

    setTopicsLoadError('');
    setTopics(nextTopics);
  }

  useFocusEffect(
    React.useCallback(() => {
      let cancelled = false;

      async function refreshOnFocus() {
        setLoading(true);
        try {
          await Promise.all([loadPosts(), loadTopics()]);
        } finally {
          if (!cancelled) {
            setLoading(false);
          }
        }
      }

      refreshOnFocus();
      return () => {
        cancelled = true;
      };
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

  const filteredPosts = useMemo(() => {
    if (selectedFilterCategory === 'all') {
      return postsWithCategory;
    }

    return postsWithCategory.filter((post) => post.category === selectedFilterCategory);
  }, [postsWithCategory, selectedFilterCategory]);

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await Promise.all([loadPosts(), loadTopics()]);
    } finally {
      setRefreshing(false);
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
      <View style={styles.centered}>
        <StateIllustration iconKey="community" title="Login first to use community features." />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['right', 'top', 'left']}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={[styles.content, { paddingBottom: 96 + insets.bottom }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={color.black} />}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.headerSection}>
          <Text style={styles.title}>Community</Text>
          <Text style={styles.subtitle}>Ask questions, share answers.</Text>
        </View>

        {topicsLoadError ? (
          <View style={styles.topicWarningRow}>
            <Text style={styles.topicWarningText}>Topic list unavailable: {topicsLoadError}</Text>
            <TouchableOpacity onPress={() => loadTopics()}>
              <Text style={styles.topicWarningAction}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.topicRow}>
          {CATEGORY_CHIPS.map((chip) => (
            <TouchableOpacity
              key={chip.key}
              style={[
                styles.topicChip,
                selectedFilterCategory === chip.key && styles.topicChipActive,
                selectedFilterCategory === chip.key && { borderColor: feedAccent, backgroundColor: feedAccent },
              ]}
              onPress={() => setSelectedFilterCategory(chip.key)}
            >
              <Text style={[styles.topicChipText, selectedFilterCategory === chip.key && styles.topicChipTextActive]}>
                {chip.label} ({categoryCounts[chip.key] || 0})
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {loading && posts.length === 0 ? (
          <ActivityIndicator color={feedAccent} style={styles.loadingState} />
        ) : filteredPosts.length === 0 ? (
          <StateIllustration
            iconKey="community"
            title={posts.length === 0 ? 'There is no posts in the community by now.' : 'No posts in this category yet.'}
            style={styles.empty}
          />
        ) : (
          <View style={styles.postsList}>
            {filteredPosts.map((post) => {
              const replyCountFromComments = Number(commentCounts[String(post.id)]);
              const replyCountFromPayload = Number(post?.reply_count);
              const replyCount = Number.isFinite(replyCountFromComments)
                ? replyCountFromComments
                : Number.isFinite(replyCountFromPayload)
                  ? replyCountFromPayload
                  : Array.isArray(post?.comments)
                    ? post.comments.length
                    : 0;

              const isSolved = !!post.solved_comment_id;
              const authorName = post.student_name || post.author_name || post.author?.name || 'Student';
              const authorInitials = getInitials(authorName);
              const metaText = formatTimeAgo(post.created_at);
              const resolvedImageUrl = resolveBackendImageUrl(post.image_url, apiBaseUrl);

              return (
                <TouchableOpacity
                  key={String(post.id)}
                  style={styles.card}
                  activeOpacity={0.92}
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

                  {resolvedImageUrl ? (
                    <TouchableOpacity
                      activeOpacity={0.92}
                      onPress={(event) => {
                        event.stopPropagation?.();
                        openImageViewer(resolvedImageUrl);
                      }}
                    >
                      <Image source={{ uri: resolvedImageUrl }} style={styles.cardImage} />
                    </TouchableOpacity>
                  ) : null}

                  <View style={styles.cardFooter}>
                    <View style={styles.topicPill}>
                      <Text style={styles.topicPillText}>{post.topic_name || 'General'}</Text>
                    </View>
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

      <ImageViewerModal
        visible={imageViewerVisible}
        imageUrl={imageViewerUrl}
        onClose={closeImageViewer}
      />

      {role === 'student' ? (
        <TouchableOpacity
          style={[styles.fab, { bottom: 18 }]}
          onPress={() => navigation.navigate('CreatePost')}
        >
          <Plus size={18} color={color.white} />
          <Text style={styles.fabText}>Ask question</Text>
        </TouchableOpacity>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: color.bg },
  container: { flex: 1, backgroundColor: color.bg },
  content: { paddingHorizontal: 16, paddingTop: 10 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },

  headerSection: { marginBottom: 4 },
  title: {
    color: color.headline,
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: -0.6,
    lineHeight: 36,
  },
  subtitle: {
    marginTop: 2,
    color: color.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },

  topicWarningRow: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  topicWarningText: { flex: 1, color: color.warning, fontSize: 12, lineHeight: 16 },
  topicWarningAction: { color: color.link, fontWeight: '700', fontSize: 12 },

  topicRow: {
    marginTop: 10,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingRight: 10,
  },
  topicChip: {
    borderRadius: radius.pill,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.inputBorder,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  topicChipActive: { backgroundColor: color.black, borderColor: color.black },
  topicChipText: { color: color.textSecondary, fontWeight: '600', fontSize: 13 },
  topicChipTextActive: { color: color.white },

  loadingState: { marginTop: 12 },
  empty: { marginTop: 10 },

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
    marginBottom: 10,
    justifyContent: 'space-between',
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
  authorInfo: { flex: 1 },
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
    marginBottom: 10,
  },
  cardImage: {
    marginTop: 2,
    width: '100%',
    height: 150,
    borderRadius: radius.media,
    backgroundColor: color.border,
  },
  cardFooter: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: color.border,
  },
  topicPill: {
    backgroundColor: color.surface,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.inputBorder,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  topicPillText: {
    color: color.textSecondary,
    fontWeight: '600',
    fontSize: 12,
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
    right: 18,
    backgroundColor: color.black,
    borderRadius: radius.pill,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    ...shadowStandard,
  },
  fabText: {
    color: color.white,
    fontWeight: '700',
    fontSize: 15,
  },
});
