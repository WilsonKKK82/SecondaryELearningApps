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
import { MessageSquare, ShieldCheck, Trash2 } from 'lucide-react-native';
import { AuthContext } from '../auth/AuthContext';
import StateIllustration from '../components/StateIllustration';

function timeAgo(value) {
  if (!value) return 'just now';
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return 'just now';

  const diffMs = Date.now() - timestamp;
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;

  return new Date(timestamp).toLocaleDateString();
}

export default function AdminModerationScreen() {
  const { token, user, apiBaseUrl } = useContext(AuthContext);
  const insets = useSafeAreaInsets();
  const role = String(user?.role || '').toLowerCase();

  const [posts, setPosts] = useState([]);
  const [commentCounts, setCommentCounts] = useState({});
  const [selectedPostId, setSelectedPostId] = useState(null);
  const [selectedPostComments, setSelectedPostComments] = useState([]);
  const [isLoadingPosts, setIsLoadingPosts] = useState(false);
  const [isLoadingComments, setIsLoadingComments] = useState(false);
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

  async function loadPosts({ silent = false, showAlertOnError = true } = {}) {
    if (!token || role !== 'admin') return;
    if (!silent) setIsLoadingPosts(true);

    try {
      const result = await callApi('/community/posts', { method: 'GET', headers });
      if (!result.ok) {
        if (showAlertOnError) {
          Alert.alert('Moderation feed unavailable', String(result?.data?.detail || 'Request failed'));
        }
        return;
      }

      const postRows = Array.isArray(result.data) ? result.data : [];
      setPosts(postRows);

      const countResults = await Promise.all(
        postRows.map((post) =>
          callApi(`/community/posts/${post.id}/comments`, {
            method: 'GET',
            headers,
          })
        )
      );

      const nextCounts = {};
      for (let i = 0; i < postRows.length; i += 1) {
        const post = postRows[i];
        const commentsResult = countResults[i];
        nextCounts[String(post.id)] = commentsResult.ok && Array.isArray(commentsResult.data) ? commentsResult.data.length : 0;
      }
      setCommentCounts(nextCounts);
    } finally {
      if (!silent) setIsLoadingPosts(false);
    }
  }

  useFocusEffect(
    React.useCallback(() => {
      loadPosts({ showAlertOnError: false });
    }, [token, role])
  );

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await loadPosts({ silent: true, showAlertOnError: false });
      if (selectedPostId) {
        await handleOpenComments(selectedPostId, false);
      }
    } finally {
      setIsRefreshing(false);
    }
  }

  async function handleOpenComments(postId, showAlertOnError = true) {
    setSelectedPostId(postId);
    setIsLoadingComments(true);

    try {
      const result = await callApi(`/community/posts/${postId}/comments`, {
        method: 'GET',
        headers,
      });
      if (!result.ok) {
        if (showAlertOnError) {
          Alert.alert('Comments unavailable', String(result?.data?.detail || 'Request failed'));
        }
        return;
      }
      setSelectedPostComments(Array.isArray(result.data) ? result.data : []);
    } finally {
      setIsLoadingComments(false);
    }
  }

  function handleDeletePost(postId) {
    Alert.alert(
      'Delete post?',
      'This will remove the post and all related comments.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const result = await callApi(`/admin/community/posts/${postId}`, {
              method: 'DELETE',
              headers,
            });
            if (!result.ok) {
              Alert.alert('Delete failed', String(result?.data?.detail || 'Request failed'));
              return;
            }

            if (Number(selectedPostId) === Number(postId)) {
              setSelectedPostId(null);
              setSelectedPostComments([]);
            }
            await loadPosts({ silent: true, showAlertOnError: false });
          },
        },
      ]
    );
  }

  function handleDeleteComment(commentId) {
    Alert.alert(
      'Delete comment?',
      'This comment will be removed immediately.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const result = await callApi(`/admin/community/comments/${commentId}`, {
              method: 'DELETE',
              headers,
            });
            if (!result.ok) {
              Alert.alert('Delete failed', String(result?.data?.detail || 'Request failed'));
              return;
            }

            if (selectedPostId) {
              await handleOpenComments(selectedPostId, false);
            }
            await loadPosts({ silent: true, showAlertOnError: false });
          },
        },
      ]
    );
  }

  if (role !== 'admin') {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <StateIllustration iconKey="classroom" title="Only admin can access moderation tools." />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} />}
      >
        <View style={styles.heroCard}>
          <View style={styles.heroRow}>
            <ShieldCheck size={18} color="#9A3412" />
            <Text style={styles.heroTag}>Community Moderation</Text>
          </View>
          <Text style={styles.heroTitle}>Review Reported Content</Text>
          <Text style={styles.heroBody}>Delete inappropriate posts or comments directly.</Text>
        </View>

        <Text style={styles.sectionTitle}>Posts</Text>
        {isLoadingPosts ? <ActivityIndicator color="#9A3412" style={{ marginBottom: 10 }} /> : null}

        {posts.length === 0 ? (
          <StateIllustration iconKey="community" title="No community posts found." />
        ) : (
          posts.map((post) => (
            <View key={String(post.id)} style={styles.postCard}>
              <Text style={styles.postTitle}>{post.title}</Text>
              <Text style={styles.postMeta}>{post.student_name || `Student #${post.student_id}`}</Text>
              <Text style={styles.postBody} numberOfLines={2}>{post.content}</Text>

              <View style={styles.postFooter}>
                <View style={styles.metaPill}>
                  <MessageSquare size={13} color="#7C2D12" />
                  <Text style={styles.metaPillText}>{commentCounts[String(post.id)] || 0}</Text>
                </View>
                <Text style={styles.metaTime}>{timeAgo(post.created_at)}</Text>
              </View>

              <View style={styles.actionRow}>
                <TouchableOpacity style={styles.secondaryButton} onPress={() => handleOpenComments(post.id, true)}>
                  <Text style={styles.secondaryButtonText}>View Comments</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.deleteButton} onPress={() => handleDeletePost(post.id)}>
                  <Trash2 size={13} color="#FFFFFF" />
                  <Text style={styles.deleteButtonText}>Delete Post</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}

        <Text style={styles.sectionTitle}>Comments {selectedPostId ? `for Post #${selectedPostId}` : ''}</Text>
        {isLoadingComments ? <ActivityIndicator color="#9A3412" style={{ marginBottom: 10 }} /> : null}

        {!isLoadingComments && selectedPostId && selectedPostComments.length === 0 ? (
          <StateIllustration iconKey="community" title="No comments for this post." />
        ) : null}

        {selectedPostComments.map((comment) => (
          <View key={String(comment.id)} style={styles.commentCard}>
            <Text style={styles.commentMeta}>{comment.user_name || `User #${comment.user_id}`} • {comment.user_role || 'user'}</Text>
            <Text style={styles.commentBody}>{comment.content}</Text>
            <View style={styles.commentFooter}>
              <Text style={styles.metaTime}>{timeAgo(comment.created_at)}</Text>
              <TouchableOpacity style={styles.commentDeleteButton} onPress={() => handleDeleteComment(comment.id)}>
                <Trash2 size={12} color="#B42318" />
                <Text style={styles.commentDeleteText}>Delete</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#FAF4EC' },
  container: { flex: 1, backgroundColor: '#FAF4EC' },
  content: { paddingHorizontal: 16, paddingTop: 10 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  notice: { color: '#7C2D12', fontSize: 16, textAlign: 'center' },

  heroCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FDBA74',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
  },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroTag: { color: '#9A3412', fontWeight: '700' },
  heroTitle: { marginTop: 6, color: '#0F172A', fontWeight: '800', fontSize: 22 },
  heroBody: { marginTop: 8, color: '#9A3412' },

  sectionTitle: {
    color: '#7C2D12',
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 8,
    marginTop: 8,
  },
  postCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FDBA74',
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
  },
  postTitle: { color: '#0F172A', fontWeight: '800', fontSize: 16 },
  postMeta: { marginTop: 4, color: '#9A3412', fontSize: 12 },
  postBody: { marginTop: 6, color: '#334155', lineHeight: 20 },
  postFooter: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  metaPill: {
    borderWidth: 1,
    borderColor: '#FDBA74',
    borderRadius: 999,
    backgroundColor: '#FFF7ED',
    paddingHorizontal: 10,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaPillText: { color: '#7C2D12', fontWeight: '700' },
  metaTime: { color: '#9A3412', fontSize: 12 },
  actionRow: { marginTop: 10, flexDirection: 'row', gap: 8 },
  secondaryButton: {
    flex: 1,
    minHeight: 38,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FDBA74',
    backgroundColor: '#FFF7ED',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: { color: '#7C2D12', fontWeight: '700' },
  deleteButton: {
    flex: 1,
    minHeight: 38,
    borderRadius: 10,
    backgroundColor: '#B42318',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  deleteButtonText: { color: '#FFFFFF', fontWeight: '700' },

  commentCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FDBA74',
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
  },
  commentMeta: { color: '#9A3412', fontWeight: '700', fontSize: 12 },
  commentBody: { marginTop: 6, color: '#334155', lineHeight: 20 },
  commentFooter: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  commentDeleteButton: {
    borderWidth: 1,
    borderColor: '#F5B7B1',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FDECEC',
  },
  commentDeleteText: { color: '#B42318', fontWeight: '700', fontSize: 12 },
  emptyText: {
    color: '#9A3412',
    borderWidth: 1,
    borderColor: '#FDBA74',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    padding: 12,
    marginBottom: 8,
  },
});
