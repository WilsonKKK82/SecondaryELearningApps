import React, { useContext, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { BellPlus, BookOpen, ClipboardList, Megaphone, Plus, X } from 'lucide-react-native';
import { AuthContext } from '../auth/AuthContext';
import { expoDesign } from '../constants/expoDesign';
import StateIllustration from '../components/StateIllustration';

const { color, radius, shadowWhisper } = expoDesign;
const accent = '#4F46E5';

function formatDateTime(value) {
  if (!value) return 'No date';
  const ts = new Date(value).getTime();
  if (!Number.isFinite(ts)) return 'No date';
  return new Date(ts).toLocaleString();
}

function formatTimeAgo(value) {
  if (!value) return 'just now';
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return 'just now';

  const diffMinutes = Math.floor((Date.now() - timestamp) / 60000);
  if (diffMinutes < 1) return 'just now';
  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(timestamp).toLocaleDateString();
}

function getInitials(value) {
  const parts = String(value || 'Teacher').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'T';
  return parts.length === 1
    ? parts[0].slice(0, 2).toUpperCase()
    : `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function ClassroomTimelineScreen({ route, navigation }) {
  const { classroomId, classroomName } = route.params || {};
  const { token, user, apiBaseUrl } = useContext(AuthContext);
  const insets = useSafeAreaInsets();

  const role = String(user?.role || '').toLowerCase();
  const canAnnounce = role === 'teacher';

  const [timeline, setTimeline] = useState([]);
  const [studentQuizMap, setStudentQuizMap] = useState({});
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [isPosting, setIsPosting] = useState(false);
  const [announcementModalVisible, setAnnouncementModalVisible] = useState(false);

  const [announcementTitle, setAnnouncementTitle] = useState('');
  const [announcementContent, setAnnouncementContent] = useState('');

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

  async function loadTimeline({ silent = false } = {}) {
    if (!token || !classroomId) return;
    if (!silent) setLoading(true);

    try {
      const result = await callApi(`/classrooms/${classroomId}/timeline`, {
        method: 'GET',
        headers,
      });
      if (!result.ok) {
        Alert.alert('Timeline unavailable', String(result?.data?.detail || 'Request failed'));
        return;
      }
      setTimeline(Array.isArray(result.data) ? result.data : []);
    } finally {
      if (!silent) setLoading(false);
    }
  }

  async function loadStudentQuizMap(showAlertOnError = false) {
    if (role !== 'student' || !token) {
      setStudentQuizMap({});
      return;
    }

    const result = await callApi('/students/me/quizzes', {
      method: 'GET',
      headers,
    });

    if (!result.ok) {
      if (showAlertOnError) {
        Alert.alert('Quizzes unavailable', String(result?.data?.detail || 'Request failed'));
      }
      setStudentQuizMap({});
      return;
    }

    const quizzes = Array.isArray(result.data) ? result.data : [];
    const map = {};
    for (const item of quizzes) {
      map[String(item.quiz_id)] = item;
    }
    setStudentQuizMap(map);
  }

  function getQuizActionText(event) {
    if (event?.event_type !== 'quiz') return '';

    if (role === 'student') {
      const quiz = studentQuizMap[String(event.source_id)];
      if (!quiz) return 'Not assigned to you yet';
      if (quiz.submission_id) return 'Tap to review your submission';
      return 'Tap to start quiz attempt';
    }

    if (role === 'teacher' || role === 'admin') {
      return 'Tap to view quiz detail and student submissions';
    }

    return '';
  }

  function handleQuizEventPress(event) {
    const quizId = Number(event?.source_id);
    if (!Number.isFinite(quizId)) return;

    if (role === 'student') {
      const quiz = studentQuizMap[String(quizId)];
      if (!quiz) {
        Alert.alert('Quiz unavailable', 'This quiz is not currently assigned to your account.');
        return;
      }

      if (quiz.submission_id) {
        navigation.navigate('StudentQuizReview', {
          quizId,
          title: event?.title || 'Quiz Review',
        });
        return;
      }

      navigation.navigate('StudentQuizAttempt', {
        quizId,
        title: event?.title || 'Quiz Attempt',
      });
      return;
    }

    if (role === 'teacher' || role === 'admin') {
      navigation.navigate('TeacherQuizDetail', {
        quizId,
        title: event?.title || 'Quiz Detail',
      });
    }
  }

  useFocusEffect(
    React.useCallback(() => {
      loadTimeline();
      if (role === 'student') {
        loadStudentQuizMap(false);
      }
    }, [token, classroomId, apiBaseUrl, role])
  );

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await loadTimeline({ silent: true });
      if (role === 'student') {
        await loadStudentQuizMap(false);
      }
    } finally {
      setRefreshing(false);
    }
  }

  async function handleCreateAnnouncement() {
    if (!announcementTitle.trim() || !announcementContent.trim()) {
      Alert.alert('Missing data', 'Announcement title and content are required.');
      return;
    }

    setIsPosting(true);
    try {
      const result = await callApi(`/announcements/classrooms/${classroomId}`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          title: announcementTitle.trim(),
          content: announcementContent.trim(),
        }),
      });

      if (!result.ok) {
        Alert.alert('Post announcement failed', String(result?.data?.detail || 'Request failed'));
        return;
      }

      setAnnouncementTitle('');
      setAnnouncementContent('');
      setAnnouncementModalVisible(false);
      await loadTimeline({ silent: true });
      Alert.alert('Announcement posted', 'Your classroom update is now on the timeline.');
    } finally {
      setIsPosting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right', 'bottom']}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: 8,
            paddingBottom: 26 + insets.bottom,
          },
        ]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
      >
        <View style={styles.headerCard}>
          <View style={styles.headerTopRow}>
            <View style={styles.headerCopy}>
              <Text style={styles.headerEyebrow}>Classroom Timeline</Text>
              <Text style={styles.headerTitle}>{classroomName || `Classroom #${classroomId}`}</Text>
            </View>

            {canAnnounce ? (
              <TouchableOpacity
                style={styles.createButton}
                onPress={() => setAnnouncementModalVisible(true)}
                accessibilityRole="button"
                accessibilityLabel="Create announcement"
              >
                <Plus size={17} color={color.white} />
                <Text style={styles.createButtonText}>Create</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <Text style={styles.headerBody}>Keep your class up to date with announcements and quiz releases.</Text>
        </View>

        <View style={styles.timelineHeadingRow}>
          <View style={styles.timelineHeadingLeft}>
            <ClipboardList size={18} color={color.headline} />
            <Text style={styles.timelineHeading}>Timeline Feed</Text>
          </View>
          <View style={styles.timelineCountPill}>
            <Text style={styles.timelineCountText}>{timeline.length}</Text>
          </View>
        </View>

        {loading ? <ActivityIndicator color={accent} style={{ marginTop: 10 }} /> : null}

        {!loading && timeline.length === 0 ? (
          <StateIllustration iconKey="classroom" title="No announcements or quizzes yet." style={styles.emptyText} />
        ) : (
          timeline.map((event) => {
            const isQuiz = event.event_type === 'quiz';
            const actionText = getQuizActionText(event);
            const authorName = event.author_name || 'Teacher';
            const EventCard = isQuiz ? TouchableOpacity : View;
            const eventInteractionProps = isQuiz
              ? { activeOpacity: 0.92, onPress: () => handleQuizEventPress(event) }
              : {};

            return (
              <EventCard
                key={`${event.event_type}-${event.source_id}`}
                style={[styles.eventCard, isQuiz && styles.quizEventCardClickable]}
                {...eventInteractionProps}
              >
                <View style={styles.eventTopRow}>
                  <View style={styles.authorRow}>
                    <View style={[styles.authorAvatar, isQuiz && styles.quizAuthorAvatar]}>
                      {isQuiz ? (
                        <BookOpen size={15} color={accent} />
                      ) : (
                        <Text style={styles.authorInitials}>{getInitials(authorName)}</Text>
                      )}
                    </View>
                    <View style={styles.authorCopy}>
                      <Text style={styles.authorName}>{isQuiz ? 'Quiz release' : authorName}</Text>
                      <Text style={styles.eventMeta}>{formatTimeAgo(event.created_at)} · {formatDateTime(event.created_at)}</Text>
                    </View>
                  </View>

                  <View style={[styles.eventBadge, isQuiz ? styles.quizBadge : styles.announcementBadge]}>
                    {isQuiz ? <BookOpen size={12} color={accent} /> : <Megaphone size={12} color={accent} />}
                    <Text style={styles.eventBadgeText}>{isQuiz ? 'QUIZ' : 'ANNOUNCEMENT'}</Text>
                  </View>
                </View>

                <Text style={styles.eventTitle}>{event.title}</Text>
                {event.description ? <Text style={styles.eventDescription}>{event.description}</Text> : null}

                {event.due_date || actionText ? (
                  <View style={styles.eventFooter}>
                    {event.due_date ? <Text style={styles.eventDue}>Due {formatDateTime(event.due_date)}</Text> : <View />}
                    {actionText ? <Text style={styles.eventActionHint}>{actionText}</Text> : null}
                  </View>
                ) : null}
              </EventCard>
            );
          })
        )}
      </ScrollView>

      <Modal
        visible={announcementModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!isPosting) setAnnouncementModalVisible(false);
        }}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={[styles.modalCard, { paddingBottom: 18 + insets.bottom }]}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <View style={styles.modalIconWrap}>
                  <BellPlus size={18} color={accent} />
                </View>
                <View>
                  <Text style={styles.modalTitle}>Create Announcement</Text>
                  <Text style={styles.modalSubtitle}>Share an update with this class.</Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => setAnnouncementModalVisible(false)}
                disabled={isPosting}
                accessibilityRole="button"
                accessibilityLabel="Close announcement form"
              >
                <X size={22} color={color.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalLabel}>Title</Text>
            <TextInput
              style={styles.input}
              value={announcementTitle}
              onChangeText={setAnnouncementTitle}
              placeholder="Announcement title"
              editable={!isPosting}
              autoFocus
            />

            <Text style={styles.modalLabel}>Description</Text>
            <TextInput
              style={[styles.input, styles.multiInput]}
              value={announcementContent}
              onChangeText={setAnnouncementContent}
              placeholder="Write the announcement details"
              multiline
              textAlignVertical="top"
              editable={!isPosting}
            />

            <TouchableOpacity
              style={[styles.button, isPosting && styles.buttonDisabled]}
              onPress={handleCreateAnnouncement}
              disabled={isPosting}
            >
              {isPosting ? <ActivityIndicator color={color.white} /> : <Text style={styles.buttonText}>Post Announcement</Text>}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: color.bg },
  container: { flex: 1, backgroundColor: color.bg },
  content: { paddingHorizontal: 16 },

  headerCard: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: '#D4DAFE',
    borderRadius: radius.panel,
    padding: 16,
    ...shadowWhisper,
  },
  headerTopRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  headerCopy: { flex: 1 },
  headerEyebrow: { color: accent, fontWeight: '700', letterSpacing: 0.3 },
  headerTitle: { marginTop: 4, color: color.headline, fontSize: 24, fontWeight: '800' },
  headerBody: { marginTop: 8, color: color.textSecondary, lineHeight: 20 },
  createButton: {
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  createButtonText: { color: color.white, fontSize: 13, fontWeight: '800' },

  input: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: radius.input,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  multiInput: { minHeight: 88, textAlignVertical: 'top' },

  button: {
    backgroundColor: accent,
    borderRadius: radius.pill,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonDisabled: { opacity: 0.7 },
  buttonText: { color: color.white, fontWeight: '700' },

  timelineHeadingRow: {
    marginTop: 14,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  timelineHeadingLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  timelineHeading: { color: color.headline, fontSize: 22, fontWeight: '800' },
  timelineCountPill: {
    minWidth: 28,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: '#EDE9FE',
    alignItems: 'center',
  },
  timelineCountText: { color: accent, fontSize: 12, fontWeight: '800' },

  eventCard: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.card,
    padding: 12,
    marginBottom: 10,
    ...shadowWhisper,
  },
  quizEventCardClickable: {
    borderColor: '#CAD3F6',
  },
  eventTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  authorRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9 },
  authorAvatar: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    backgroundColor: '#EEF2FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quizAuthorAvatar: { backgroundColor: '#F0FDF4' },
  authorInitials: { color: accent, fontSize: 12, fontWeight: '800' },
  authorCopy: { flex: 1 },
  authorName: { color: color.text, fontSize: 13, fontWeight: '800' },
  eventBadge: {
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  quizBadge: { backgroundColor: '#F0FDF4' },
  announcementBadge: { backgroundColor: '#EEF2FF' },
  eventBadgeText: { color: accent, fontSize: 10, fontWeight: '800', letterSpacing: 0.2 },
  eventMeta: { color: color.textSecondary, fontSize: 12 },
  eventTitle: { color: color.headline, fontWeight: '800', fontSize: 17, lineHeight: 22 },
  eventDescription: { marginTop: 6, color: color.text, lineHeight: 20 },
  eventFooter: { marginTop: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  eventDue: { color: accent, fontWeight: '700', fontSize: 12 },
  eventActionHint: { color: accent, fontSize: 12, fontWeight: '700', textAlign: 'right', flex: 1 },

  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.42)',
  },
  modalCard: {
    backgroundColor: color.surface,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: 18,
    ...shadowWhisper,
  },
  modalHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  modalTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  modalIconWrap: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: '#EEF2FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: { color: color.headline, fontSize: 19, fontWeight: '800' },
  modalSubtitle: { marginTop: 2, color: color.textSecondary, fontSize: 13 },
  modalLabel: { marginTop: 18, marginBottom: 7, color: color.text, fontSize: 14, fontWeight: '800' },

  emptyText: {
    marginTop: 4,
  },
});
