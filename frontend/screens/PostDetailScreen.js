import React, { useContext, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useHeaderHeight } from '@react-navigation/elements';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckCircle2, SendHorizontal, ShieldCheck } from 'lucide-react-native';
import { AuthContext } from '../auth/AuthContext';
import { expoDesign } from '../constants/expoDesign';
import ImageViewerModal from '../components/ImageViewerModal';
import StateIllustration from '../components/StateIllustration';
import { resolveBackendImageUrl } from '../utils/imageStorage';

const { color, radius, shadowWhisper } = expoDesign;
const solvedGreen = '#2F7A57';
const solvedBackground = '#EAF8EC';

function safeText(value, fallback = '') {
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (typeof value === 'number') return String(value);
  return fallback;
}

function getInitials(value, fallback = 'U') {
  const name = safeText(value, '');
  if (!name) return fallback;

  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function sameId(left, right) {
  return left != null && right != null && String(left) === String(right);
}

function timeAgo(value) {
  if (!value) return 'just now';
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return 'just now';

  const diffMs = Math.max(0, Date.now() - timestamp);
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return minutes + ' min ago';

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours + ' hour' + (hours > 1 ? 's' : '') + ' ago';

  const days = Math.floor(hours / 24);
  if (days < 7) return days + ' day' + (days > 1 ? 's' : '') + ' ago';

  return new Date(timestamp).toLocaleDateString();
}

function getCommentAuthor(comment) {
  const fallback = String(comment?.user_role || '').toLowerCase() === 'teacher' ? 'Teacher' : 'Student';
  return safeText(comment?.user_name, fallback);
}

export default function PostDetailScreen({ route }) {
  const { postId } = route.params || {};
  const { token, user, apiBaseUrl } = useContext(AuthContext);
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const role = String(user?.role || '').toLowerCase();

  const [post, setPost] = useState(null);
  const [comments, setComments] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const [activeCommentAction, setActiveCommentAction] = useState(null);
  const [commentText, setCommentText] = useState('');
  const [imageViewerVisible, setImageViewerVisible] = useState(false);
  const [imageViewerUrl, setImageViewerUrl] = useState('');
  const [imageAspectRatio, setImageAspectRatio] = useState(16 / 9);

  const headers = useMemo(
    () => ({
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + token,
    }),
    [token]
  );

  async function callApi(path, options = {}) {
    try {
      const res = await fetch(apiBaseUrl + path, options);
      const text = await res.text();
      let data = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = { detail: text || 'HTTP ' + res.status };
      }
      return { ok: res.ok, status: res.status, data };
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
    if (!token || !postId) return;
    if (!silent) setIsLoading(true);

    try {
      const [postRes, commentsRes] = await Promise.all([
        callApi('/community/posts/' + postId, { method: 'GET', headers }),
        callApi('/community/posts/' + postId + '/comments', { method: 'GET', headers }),
      ]);

      if (!postRes.ok) {
        Alert.alert('Load failed', safeText(postRes?.data?.detail, 'Cannot load post.'));
        return;
      }
      if (!commentsRes.ok) {
        Alert.alert('Load answers failed', safeText(commentsRes?.data?.detail, 'Cannot load answers.'));
        return;
      }

      setPost(postRes.data);
      setComments(Array.isArray(commentsRes.data) ? commentsRes.data : []);
    } finally {
      if (!silent) setIsLoading(false);
    }
  }

  useFocusEffect(
    React.useCallback(() => {
      loadDetail();
    }, [postId, token, apiBaseUrl])
  );

  const resolvedPostImageUrl = resolveBackendImageUrl(post?.image_url, apiBaseUrl);

  useEffect(() => {
    if (!resolvedPostImageUrl) {
      setImageAspectRatio(16 / 9);
      return;
    }

    Image.getSize(
      resolvedPostImageUrl,
      (width, height) => {
        if (width > 0 && height > 0) setImageAspectRatio(width / height);
      },
      () => setImageAspectRatio(16 / 9)
    );
  }, [resolvedPostImageUrl]);

  const isPostSolved = !!post?.solved_comment_id;
  const canVerify = role === 'teacher' || role === 'admin';
  const canMarkSolved =
    !!post &&
    (sameId(post.student_id, user?.id) || canVerify);
  const isBusy = isLoading || isSubmittingComment || !!activeCommentAction;
  const canSendComment = commentText.trim().length > 0 && !isBusy;

  const orderedComments = useMemo(
    () =>
      [...comments].sort((left, right) => {
        const leftSolved = sameId(left.id, post?.solved_comment_id);
        const rightSolved = sameId(right.id, post?.solved_comment_id);
        if (leftSolved && !rightSolved) return -1;
        if (!leftSolved && rightSolved) return 1;

        const leftTime = new Date(left.created_at || 0).getTime();
        const rightTime = new Date(right.created_at || 0).getTime();
        return leftTime - rightTime;
      }),
    [comments, post?.solved_comment_id]
  );

  async function handleAddComment() {
    const content = commentText.trim();
    if (!content || isSubmittingComment) return;

    setIsSubmittingComment(true);
    try {
      const result = await callApi('/community/posts/' + postId + '/comments', {
        method: 'POST',
        headers,
        body: JSON.stringify({ content }),
      });
      if (!result.ok) {
        Alert.alert('Answer failed', safeText(result?.data?.detail, 'Unable to post your answer.'));
        return;
      }

      setCommentText('');
      await loadDetail({ silent: true });
    } finally {
      setIsSubmittingComment(false);
    }
  }

  async function handleMarkSolved(commentId) {
    if (!canMarkSolved) return;
    if (isPostSolved) {
      Alert.alert('Already solved', 'This post already has a solved answer.');
      return;
    }

    setActiveCommentAction('solve-' + commentId);
    try {
      const result = await callApi('/community/posts/' + postId + '/mark-solved', {
        method: 'POST',
        headers,
        body: JSON.stringify({ comment_id: commentId }),
      });

      if (!result.ok) {
        if (result.status === 409) {
          Alert.alert('Already solved', 'This post already has a solved answer.');
        } else {
          Alert.alert('Mark solved failed', safeText(result?.data?.detail, 'Request failed.'));
        }
        return;
      }

      await loadDetail({ silent: true });
    } finally {
      setActiveCommentAction(null);
    }
  }

  async function handleVerifyComment(commentId) {
    if (!canVerify) return;

    setActiveCommentAction('verify-' + commentId);
    try {
      const result = await callApi('/community/comments/' + commentId + '/verify', {
        method: 'POST',
        headers,
      });
      if (!result.ok) {
        Alert.alert('Verify failed', safeText(result?.data?.detail, 'Request failed.'));
        return;
      }
      await loadDetail({ silent: true });
    } finally {
      setActiveCommentAction(null);
    }
  }

  const cardImageWidth = Math.max(windowWidth - 68, 180);
  const cardImageHeight = Math.min(cardImageWidth / imageAspectRatio, windowHeight * 0.56);

  function openImageViewer(url) {
    if (!url) return;
    setImageViewerUrl(url);
    setImageViewerVisible(true);
  }

  function closeImageViewer() {
    setImageViewerVisible(false);
    setImageViewerUrl('');
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? headerHeight : 0}
      >
        <View style={styles.layoutBody}>
          <ScrollView
            style={styles.container}
            contentContainerStyle={[styles.content, { paddingBottom: 112 + insets.bottom }]}
            contentInsetAdjustmentBehavior="automatic"
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          >
            {isLoading && post ? <ActivityIndicator color={color.black} style={styles.loadingIndicator} /> : null}

            {post ? (
              <View style={styles.postCard}>
                <View style={styles.postTopRow}>
                  <View style={styles.topicChip}>
                    <Text style={styles.topicChipText}>{safeText(post.topic_name, 'General')}</Text>
                  </View>
                  {isPostSolved ? (
                    <View style={styles.solvedStatusBadge}>
                      <CheckCircle2 size={15} color={solvedGreen} />
                      <Text style={styles.solvedStatusText}>Solved</Text>
                    </View>
                  ) : null}
                </View>

                <Text style={styles.postTitle}>{safeText(post.title, 'Community post')}</Text>
                <View style={styles.postMetaRow}>
                  <Text style={styles.postAuthor}>{safeText(post.student_name, 'Student')}</Text>
                  <Text style={styles.metaSeparator}>•</Text>
                  <Text style={styles.postMeta}>{timeAgo(post.created_at)}</Text>
                </View>
                <Text style={styles.postBody}>{safeText(post.content, 'No post content.')}</Text>

                {resolvedPostImageUrl ? (
                  <TouchableOpacity
                    activeOpacity={0.92}
                    onPress={() => openImageViewer(resolvedPostImageUrl)}
                    style={styles.postImageWrap}
                  >
                    <Image
                      source={{ uri: resolvedPostImageUrl }}
                      style={[styles.postImage, { width: cardImageWidth, height: cardImageHeight }]}
                      resizeMode="contain"
                    />
                    <Text style={styles.imageHint}>Tap image to view full size</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : (
              <StateIllustration iconKey="community" title="Loading post..." style={styles.empty} />
            )}

            <View style={styles.answersHeader}>
              <Text style={styles.sectionTitle}>Answers</Text>
              <View style={styles.countBadge}>
                <Text style={styles.countBadgeText}>{comments.length}</Text>
              </View>
            </View>

            {orderedComments.length === 0 ? (
              <View style={styles.emptyAnswers}>
                <StateIllustration iconKey="community" title="No answers yet. Be the first to reply." style={styles.empty} />
              </View>
            ) : (
              orderedComments.map((item) => {
                const isSolvedComment = sameId(item.id, post?.solved_comment_id);
                const isVerified = !!item.is_teacher_verified;
                const commentAction = activeCommentAction;
                const author = getCommentAuthor(item);

                return (
                  <View
                    key={String(item.id)}
                    style={[styles.commentCard, isSolvedComment && styles.solvedCommentCard]}
                  >
                    <View style={styles.commentHeader}>
                      <View style={[styles.avatar, isSolvedComment && styles.solvedAvatar]}>
                        <Text style={styles.avatarText}>{getInitials(author)}</Text>
                      </View>
                      <View style={styles.commentIdentity}>
                        <Text style={styles.commentAuthor}>{author}</Text>
                        <Text style={styles.commentTime}>{timeAgo(item.created_at)}</Text>
                      </View>
                    </View>

                    <Text style={styles.commentBody}>{safeText(item.content, 'No answer content.')}</Text>

                    {(isSolvedComment || isVerified) ? (
                      <View style={styles.badgeRow}>
                        {isSolvedComment ? (
                          <View style={styles.solvedBadge}>
                            <CheckCircle2 size={14} color={solvedGreen} />
                            <Text style={styles.solvedBadgeText}>Solved Answer</Text>
                          </View>
                        ) : null}
                        {isVerified ? (
                          <View style={styles.verifiedBadge}>
                            <ShieldCheck size={14} color="#2563EB" />
                            <Text style={styles.verifiedBadgeText}>Teacher Verified</Text>
                          </View>
                        ) : null}
                      </View>
                    ) : null}

                    {(canMarkSolved && !isPostSolved) || (canVerify && !isVerified) ? (
                      <View style={styles.actionRow}>
                        {canMarkSolved && !isPostSolved ? (
                          <TouchableOpacity
                            style={[styles.actionButton, isBusy && styles.actionButtonDisabled]}
                            onPress={() => handleMarkSolved(item.id)}
                            disabled={isBusy}
                            accessibilityRole="button"
                            accessibilityLabel="Mark answer as solved"
                          >
                            {commentAction === 'solve-' + item.id ? (
                              <ActivityIndicator color={color.white} size="small" />
                            ) : (
                              <Text style={styles.actionButtonText}>Mark as Solved</Text>
                            )}
                          </TouchableOpacity>
                        ) : null}

                        {canVerify && !isVerified ? (
                          <TouchableOpacity
                            style={[styles.verifyButton, isBusy && styles.actionButtonDisabled]}
                            onPress={() => handleVerifyComment(item.id)}
                            disabled={isBusy}
                            accessibilityRole="button"
                            accessibilityLabel="Verify answer"
                          >
                            {commentAction === 'verify-' + item.id ? (
                              <ActivityIndicator color={color.text} size="small" />
                            ) : (
                              <Text style={styles.verifyButtonText}>Verify</Text>
                            )}
                          </TouchableOpacity>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                );
              })
            )}
          </ScrollView>

          <View
            style={[
              styles.composerContainer,
              { paddingBottom: Math.max(insets.bottom, 10) },
            ]}
          >
            <View style={styles.composerRow}>
              <TextInput
                style={styles.composerInput}
                value={commentText}
                onChangeText={setCommentText}
                placeholder="Write an answer..."
                placeholderTextColor={color.textMuted}
                multiline
                maxLength={2000}
                editable={!!token && !isSubmittingComment}
                textAlignVertical="top"
              />
              <TouchableOpacity
                style={[styles.sendButton, !canSendComment && styles.sendButtonDisabled]}
                onPress={handleAddComment}
                disabled={!canSendComment}
                accessibilityRole="button"
                accessibilityLabel="Send answer"
              >
                {isSubmittingComment ? (
                  <ActivityIndicator color={color.white} size="small" />
                ) : (
                  <SendHorizontal size={20} color={canSendComment ? color.white : '#AEB8C6'} />
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>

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
  flex: { flex: 1 },
  layoutBody: { flex: 1 },
  container: { flex: 1, backgroundColor: color.bg },
  content: { padding: 16, paddingBottom: 112 },
  loadingIndicator: { marginBottom: 10 },
  empty: {},

  postCard: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.panel,
    padding: 18,
    ...shadowWhisper,
  },
  postTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  topicChip: {
    alignSelf: 'flex-start',
    backgroundColor: '#F0F1F4',
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  topicChipText: { color: color.textSecondary, fontSize: 12, fontWeight: '700' },
  solvedStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: solvedBackground,
    borderWidth: 1,
    borderColor: '#A9D6AE',
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  solvedStatusText: { color: solvedGreen, fontSize: 12, fontWeight: '800' },
  postTitle: {
    marginTop: 16,
    color: color.headline,
    fontSize: 23,
    lineHeight: 29,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  postMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 9,
  },
  postAuthor: { color: color.text, fontSize: 13, fontWeight: '700' },
  postMeta: { color: color.textSecondary, fontSize: 13 },
  metaSeparator: { color: color.textMuted, fontSize: 13 },
  postBody: { color: color.text, fontSize: 16, lineHeight: 24, marginTop: 16 },
  postImageWrap: { marginTop: 14 },
  postImage: {
    alignSelf: 'center',
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: '#EFF2F8',
  },
  imageHint: {
    marginTop: 7,
    color: color.textSecondary,
    fontSize: 12,
    textAlign: 'center',
  },

  answersHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginTop: 26,
    marginBottom: 11,
  },
  sectionTitle: { color: color.headline, fontSize: 23, fontWeight: '800', letterSpacing: -0.3 },
  countBadge: {
    minWidth: 28,
    height: 28,
    borderRadius: radius.pill,
    backgroundColor: '#E4E7EC',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  countBadgeText: { color: color.text, fontSize: 13, fontWeight: '800' },
  emptyAnswers: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.panel,
    paddingVertical: 10,
  },

  commentCard: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.panel,
    padding: 16,
    marginBottom: 12,
    ...shadowWhisper,
  },
  solvedCommentCard: {
    backgroundColor: '#F4FBF5',
    borderColor: '#A9D6AE',
  },
  commentHeader: { flexDirection: 'row', alignItems: 'center' },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: radius.pill,
    backgroundColor: '#1C2024',
    alignItems: 'center',
    justifyContent: 'center',
  },
  solvedAvatar: { backgroundColor: solvedGreen },
  avatarText: { color: color.white, fontSize: 15, fontWeight: '800' },
  commentIdentity: { flex: 1, marginLeft: 11 },
  commentAuthor: { color: color.text, fontSize: 15, fontWeight: '800' },
  commentTime: { color: color.textSecondary, fontSize: 12, marginTop: 3 },
  commentBody: { color: color.text, fontSize: 15, lineHeight: 22, marginTop: 14 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 13 },
  solvedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: solvedBackground,
    borderWidth: 1,
    borderColor: '#A9D6AE',
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  solvedBadgeText: { color: solvedGreen, fontSize: 12, fontWeight: '800' },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  verifiedBadgeText: { color: '#2563EB', fontSize: 12, fontWeight: '800' },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: color.border,
  },
  actionButton: {
    minHeight: 38,
    borderRadius: radius.pill,
    backgroundColor: color.black,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 13,
  },
  actionButtonText: { color: color.white, fontSize: 12, fontWeight: '800' },
  verifyButton: {
    minHeight: 38,
    borderRadius: radius.pill,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.inputBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 13,
  },
  verifyButtonText: { color: color.text, fontSize: 12, fontWeight: '800' },
  actionButtonDisabled: { opacity: 0.55 },

  composerContainer: {
    borderTopWidth: 1,
    borderTopColor: color.border,
    backgroundColor: '#FAFBFD',
    paddingHorizontal: 12,
    paddingTop: 9,
  },
  composerRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  composerInput: {
    flex: 1,
    minHeight: 46,
    maxHeight: 120,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: 24,
    color: color.text,
    fontSize: 15,
    paddingHorizontal: 15,
    paddingTop: 12,
    paddingBottom: 11,
  },
  sendButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: color.black,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: { backgroundColor: '#E3E8F0' },
});
