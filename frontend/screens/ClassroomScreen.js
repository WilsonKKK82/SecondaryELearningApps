import React, { useContext, useLayoutEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { BookOpen, ChevronRight, UserPlus, X } from 'lucide-react-native';
import { expoDesign } from '../constants/expoDesign';
import { AuthContext } from '../auth/AuthContext';
import StateIllustration from '../components/StateIllustration';

const { color, radius, shadowWhisper } = expoDesign;
const classroomAccents = ['#4F46E5', '#0D9488', '#D97706', '#DB2777', '#2563EB'];

function getClassroomAccent(classroomId, index = 0) {
  const numericId = Number(classroomId);
  return classroomAccents[(Number.isFinite(numericId) ? numericId : index) % classroomAccents.length];
}

function getClassroomInitials(name) {
  const words = String(name || 'Classroom').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return 'C';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function formatJoinedDate(value) {
  if (!value) return 'Joined recently';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Joined recently';
  return `Joined ${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`;
}

export default function ClassroomScreen({ navigation, route }) {
  const { token, user, apiBaseUrl } = useContext(AuthContext);
  const insets = useSafeAreaInsets();
  const role = String(user?.role || '').toLowerCase();
  const hasStackHeaderContext = route?.name === 'StudentClassrooms';
  const safeAreaEdges = hasStackHeaderContext ? ['left', 'right', 'bottom'] : ['top', 'left', 'right'];
  const topContentPadding = hasStackHeaderContext ? 8 : Math.max(8, insets.top * 0.35);

  const [classrooms, setClassrooms] = useState([]);
  const [selectedClassroomId, setSelectedClassroomId] = useState('');
  const [students, setStudents] = useState([]);
  const [announcements, setAnnouncements] = useState([]);

  const [newClassName, setNewClassName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [joinModalVisible, setJoinModalVisible] = useState(false);

  const [loading, setLoading] = useState(false);

  const selectedClassroom = classrooms.find((item) => String(item.id) === selectedClassroomId) || null;

  const headers = useMemo(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    }),
    [token]
  );

  useLayoutEffect(() => {
    if (hasStackHeaderContext && role === 'student') {
      navigation.setOptions({
        headerRight: () => (
          <TouchableOpacity
            accessibilityLabel="Join a classroom"
            hitSlop={10}
            onPress={() => setJoinModalVisible(true)}
            style={styles.headerJoinButton}
          >
            <UserPlus size={17} color={color.black} strokeWidth={2.2} />
            <Text style={styles.headerJoinText}>Join</Text>
          </TouchableOpacity>
        ),
      });
    } else {
      navigation.setOptions({ headerRight: undefined });
    }

    return () => navigation.setOptions({ headerRight: undefined });
  }, [hasStackHeaderContext, navigation, role]);

  async function callApi(path, options = {}) {
    try {
      const res = await fetch(`${apiBaseUrl}${path}`, options);
      const text = await res.text();
      let data = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = { detail: text || `HTTP ${res.status}` };
      }
      return { ok: res.ok, status: res.status, data };
    } catch (error) {
      return { ok: false, status: 0, data: { detail: 'Network error' }, error };
    }
  }

  async function loadClassrooms() {
    const res = await callApi('/classrooms/', { method: 'GET', headers });
    if (!res.ok) {
      Alert.alert('Load classrooms failed', String(res?.data?.detail || 'Request failed'));
      return [];
    }
    const nextClassrooms = Array.isArray(res.data) ? res.data : [];
    setClassrooms(nextClassrooms);
    return nextClassrooms;
  }

  async function loadClassroomDetail(classroomId) {
    const cid = Number(classroomId);
    if (!Number.isFinite(cid)) return;

    const announcementsRes = await callApi(`/announcements/classrooms/${cid}`, { method: 'GET', headers });
    if (announcementsRes.ok) {
      setAnnouncements(Array.isArray(announcementsRes.data) ? announcementsRes.data : []);
    } else {
      setAnnouncements([]);
    }

    if (role === 'admin') {
      const studentsRes = await callApi(`/classrooms/${cid}/students`, { method: 'GET', headers });
      if (studentsRes.ok) {
        setStudents(Array.isArray(studentsRes.data) ? studentsRes.data : []);
      } else {
        setStudents([]);
      }
    } else {
      setStudents([]);
    }
  }

  useFocusEffect(
    React.useCallback(() => {
      if (!token) return;
      setLoading(true);
      loadClassrooms().finally(() => setLoading(false));
    }, [token])
  );

  async function handleCreateClassroom() {
    if (role !== 'teacher') {
      Alert.alert('Not allowed', 'Only teachers can create classrooms.');
      return;
    }
    if (!newClassName.trim()) {
      Alert.alert('Missing classroom name', 'Please enter classroom name.');
      return;
    }

    setLoading(true);
    try {
      const result = await callApi('/classrooms/', {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: newClassName.trim() }),
      });
      if (!result.ok) {
        Alert.alert('Create classroom failed', String(result?.data?.detail || 'Request failed'));
        return;
      }
      setNewClassName('');
      await loadClassrooms();
    } finally {
      setLoading(false);
    }
  }

  async function handleJoinClassroom() {
    if (role !== 'student') {
      Alert.alert('Not allowed', 'Only students can join by code.');
      return;
    }
    if (!joinCode.trim()) {
      Alert.alert('Missing class code', 'Please enter classroom code.');
      return;
    }

    setLoading(true);
    try {
      const result = await callApi('/classrooms/join', {
        method: 'POST',
        headers,
        body: JSON.stringify({ code: joinCode.trim() }),
      });
      if (!result.ok) {
        Alert.alert('Join failed', String(result?.data?.detail || 'Request failed'));
        return;
      }

      setJoinCode('');
      setJoinModalVisible(false);
      const nextClassrooms = await loadClassrooms();
      const joinedClassroomId = Number(result?.data?.classroom_id);
      const joinedClassroom = nextClassrooms.find((item) => Number(item.id) === joinedClassroomId);
      if (Number.isFinite(joinedClassroomId)) {
        navigation.navigate('ClassroomTimeline', {
          classroomId: joinedClassroomId,
          classroomName: joinedClassroom?.name || 'Classroom Timeline',
        });
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleSelectClassroom(id) {
    if (role === 'teacher' || role === 'student') {
      const selected = classrooms.find((item) => Number(item.id) === Number(id));
      navigation.navigate('ClassroomTimeline', {
        classroomId: id,
        classroomName: selected?.name || `Classroom #${id}`,
      });
      return;
    }

    setSelectedClassroomId(String(id));
    setLoading(true);
    try {
      await loadClassroomDetail(id);
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={safeAreaEdges}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: topContentPadding,
            paddingBottom: 26 + insets.bottom,
          },
        ]}
      >
        {loading && <ActivityIndicator color={color.black} />}

        {role === 'student' && (
          <>
            <View style={styles.studentHero}>
              <View style={styles.studentHeroIcon}>
                <BookOpen size={24} color={color.white} strokeWidth={2.1} />
              </View>
              <View style={styles.studentHeroCopy}>
                <Text style={styles.studentHeroEyebrow}>LEARNING SPACES</Text>
                <Text style={styles.studentHeroTitle}>Your classrooms</Text>
                <Text style={styles.studentHeroSubtitle}>
                  Keep up with teacher announcements, quizzes, and class updates.
                </Text>
              </View>
            </View>

            <View style={styles.joinHint}>
              <View style={styles.joinHintCopy}>
                <Text style={styles.joinHintTitle}>Joining a new class?</Text>
                <Text style={styles.joinHintText}>Use the Join button in the top-right corner.</Text>
              </View>
              <UserPlus size={22} color="#4F46E5" strokeWidth={2} />
            </View>
          </>
        )}

        {loading && <ActivityIndicator color={color.black} style={styles.loadingIndicator} />}

        {role === 'teacher' && (
          <View style={styles.panel}>
            <Text style={styles.section}>Create Classroom</Text>
            <TextInput
              style={styles.input}
              value={newClassName}
              onChangeText={setNewClassName}
              placeholder="Classroom name"
            />
            <TouchableOpacity style={styles.buttonIndigo} onPress={handleCreateClassroom}>
              <Text style={styles.buttonText}>Create Classroom</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.sectionHeader}>
          <View>
            <Text style={[styles.section, styles.MyClassrooms]}>
              {role === 'student' ? 'Joined classrooms' : 'My Classrooms'}
            </Text>
            {role === 'student' ? (
              <Text style={styles.sectionMeta}>
                {classrooms.length} {classrooms.length === 1 ? 'class' : 'classes'} joined
              </Text>
            ) : null}
          </View>
          {role === 'student' && classrooms.length > 0 ? (
            <Text style={styles.sectionHint}>Tap a class to open it</Text>
          ) : null}
        </View>
        {classrooms.length === 0 ? (
          <View style={styles.emptyStateWrap}>
            <StateIllustration
              iconKey="classroom"
              title={role === 'student' ? 'No classrooms joined yet.' : 'No classrooms yet.'}
              style={styles.empty}
            />
            {role === 'student' ? (
              <Text style={styles.emptyHint}>Join a classroom with the code provided by your teacher.</Text>
            ) : null}
          </View>
        ) : (
          classrooms.map((item) => (
            role === 'student' ? (
              <TouchableOpacity
                key={String(item.id)}
                accessibilityLabel={`Open ${item.name || 'classroom'}`}
                style={[styles.studentClassroomCard, { borderLeftColor: getClassroomAccent(item.id) }]}
                onPress={() => handleSelectClassroom(item.id)}
                activeOpacity={0.82}
              >
                <View style={styles.studentCardTopRow}>
                  <View style={[styles.classroomAvatar, { backgroundColor: getClassroomAccent(item.id) }]}>
                    <Text style={styles.classroomAvatarText}>{getClassroomInitials(item.name)}</Text>
                  </View>
                  <View style={styles.studentCardCopy}>
                    <Text style={styles.studentCardTitle} numberOfLines={2}>
                      {item.name || 'Unnamed classroom'}
                    </Text>
                    <Text style={styles.studentCardTeacher} numberOfLines={1}>
                      {item.teacher_name ? `Teacher ${item.teacher_name}` : 'Teacher details unavailable'}
                    </Text>
                  </View>
                  <View style={styles.chevronCircle}>
                    <ChevronRight size={18} color={color.textSecondary} />
                  </View>
                </View>
                <View style={styles.studentCardDivider} />
                <View style={styles.studentCardFooter}>
                  <View style={styles.codePill}>
                    <Text style={styles.codePillText}>{item.class_code || 'No code'}</Text>
                  </View>
                  <Text style={styles.joinedText}>{formatJoinedDate(item.joined_at)}</Text>
                </View>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity key={String(item.id)} style={styles.card} onPress={() => handleSelectClassroom(item.id)}>
                <Text style={styles.cardTitle}>{item.name}</Text>
                <Text style={styles.meta}>Code {item.class_code}</Text>
                {role === 'teacher' ? <Text style={styles.linkText}>Open timeline feed</Text> : null}
              </TouchableOpacity>
            )
          ))
        )}

        {selectedClassroomId && role === 'admin' ? (
          <View style={styles.panel}>
            <Text style={styles.section}>Classroom Detail: {selectedClassroom?.name || 'Selected Classroom'}</Text>

            {role === 'admin' ? (
              <>
                <Text style={styles.subsection}>Students</Text>
                {students.length === 0 ? (
                  <StateIllustration iconKey="classroom" title="No students in this classroom." style={styles.empty} />
                ) : (
                  students.map((s) => (
                    <Text key={String(s.id)} style={styles.listLine}>• {s.full_name || 'Unnamed'} ({s.email})</Text>
                  ))
                )}
              </>
            ) : null}

            <Text style={styles.subsection}>Announcements</Text>
            {announcements.length === 0 ? (
              <StateIllustration iconKey="classroom" title="No announcements yet." style={styles.empty} />
            ) : (
              announcements.map((a) => (
                <View key={String(a.id)} style={styles.announcementCard}>
                  <Text style={styles.cardTitle}>{a.title}</Text>
                  <Text style={styles.body}>{a.content}</Text>
                  <Text style={styles.meta}>By {a.teacher_name || `Teacher #${a.teacher_id}`}</Text>
                </View>
              ))
            )}
          </View>
        ) : null}
      </ScrollView>

      <Modal
        visible={joinModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setJoinModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalRoot}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalOverlay}>
            <View style={[styles.joinSheet, { paddingBottom: Math.max(20, insets.bottom + 10) }]}>
              <View style={styles.sheetHeader}>
                <View>
                  <Text style={styles.sheetEyebrow}>CLASSROOM ACCESS</Text>
                  <Text style={styles.sheetTitle}>Join a classroom</Text>
                </View>
                <TouchableOpacity
                  accessibilityLabel="Close join classroom dialog"
                  hitSlop={10}
                  onPress={() => setJoinModalVisible(false)}
                  style={styles.closeButton}
                >
                  <X size={20} color={color.textSecondary} />
                </TouchableOpacity>
              </View>
              <Text style={styles.sheetDescription}>
                Enter the class code shared by your teacher to add this classroom to your list.
              </Text>
              <TextInput
                autoCapitalize="characters"
                autoCorrect={false}
                autoFocus
                onChangeText={setJoinCode}
                onSubmitEditing={handleJoinClassroom}
                placeholder="e.g. F4GEOM"
                placeholderTextColor={color.textMuted}
                returnKeyType="done"
                style={styles.joinInput}
                value={joinCode}
              />
              <TouchableOpacity
                disabled={loading || !joinCode.trim()}
                onPress={handleJoinClassroom}
                style={[styles.button, (!joinCode.trim() || loading) && styles.buttonDisabled]}
              >
                {loading ? (
                  <ActivityIndicator color={color.white} />
                ) : (
                  <Text style={styles.buttonText}>Join Classroom</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: color.bg },
  container: { flex: 1, backgroundColor: color.bg },
  content: { padding: 16 },
  loadingIndicator: { marginVertical: 8 },
  headerJoinButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginRight: 8,
    paddingHorizontal: 4,
    paddingVertical: 6,
  },
  headerJoinText: { color: color.black, fontSize: 15, fontWeight: '700' },
  studentHero: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: '#DCE1FF',
    borderRadius: radius.panel,
    padding: 18,
    ...shadowWhisper,
  },
  studentHeroIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.black,
    marginRight: 14,
  },
  studentHeroCopy: { flex: 1 },
  studentHeroEyebrow: {
    color: '#4F46E5',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  studentHeroTitle: {
    marginTop: 3,
    color: color.headline,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  studentHeroSubtitle: {
    marginTop: 5,
    color: color.textSecondary,
    fontSize: 13,
    lineHeight: 19,
  },
  joinHint: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
    borderRadius: 18,
  },
  joinHintCopy: { flex: 1, paddingRight: 12 },
  joinHintTitle: { color: color.headline, fontSize: 14, fontWeight: '800' },
  joinHintText: { marginTop: 3, color: '#4B5563', fontSize: 13, lineHeight: 18 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 22,
    marginBottom: 10,
  },
  sectionMeta: { marginTop: -3, color: color.textSecondary, fontSize: 13 },
  sectionHint: { color: color.textSecondary, fontSize: 12, paddingBottom: 2 },
  title: { fontSize: 28, fontWeight: '700', color: color.headline, letterSpacing: -0.5 },
  subtitle: { marginTop: 4, marginBottom: 12, color: color.textSecondary },
  panel: {
    marginTop: 12,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.panel,
    padding: 12,
    ...shadowWhisper,
  },
  section: { marginBottom: 8, fontWeight: '700', color: color.headline, fontSize: 20, letterSpacing: -0.2 },
  subsection: { marginTop: 12, marginBottom: 8, fontWeight: '700', color: color.text, fontSize: 16 },
  input: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: radius.input,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  button: {
    backgroundColor: color.black,
    borderRadius: radius.pill,
    paddingVertical: 10,
    alignItems: 'center',
  },
  buttonIndigo: {
    backgroundColor: '#4F46E5',
    borderRadius: radius.pill,
    paddingVertical: 10,
    alignItems: 'center',
  },
  buttonText: { color: color.white, fontWeight: '700' },
  card: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.card,
    padding: 12,
    marginBottom: 8,
    ...shadowWhisper,
  },
  cardTitle: { fontWeight: '700', color: color.headline, fontSize: 16 },
  meta: { marginTop: 4, color: color.textSecondary, fontSize: 12 },
  body: { marginTop: 6, color: color.text, lineHeight: 20 },
  studentClassroomCard: {
    marginBottom: 12,
    padding: 16,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderLeftWidth: 5,
    borderRadius: 20,
    ...shadowWhisper,
  },
  studentCardTopRow: { flexDirection: 'row', alignItems: 'center' },
  classroomAvatar: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  classroomAvatarText: { color: color.white, fontSize: 16, fontWeight: '800' },
  studentCardCopy: { flex: 1, marginLeft: 12, paddingRight: 8 },
  studentCardTitle: { color: color.headline, fontSize: 17, lineHeight: 22, fontWeight: '800' },
  studentCardTeacher: { marginTop: 4, color: color.textSecondary, fontSize: 13 },
  chevronCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F4F4F6',
  },
  studentCardDivider: { height: 1, backgroundColor: '#EEF0F3', marginVertical: 14 },
  studentCardFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  codePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: '#F1F5F9',
  },
  codePillText: { color: '#475569', fontSize: 12, fontWeight: '800', letterSpacing: 0.5 },
  joinedText: { color: color.textMuted, fontSize: 12 },
  emptyStateWrap: { alignItems: 'center' },
  emptyHint: { marginTop: -4, color: color.textSecondary, fontSize: 13, textAlign: 'center' },
  announcementCard: {
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.card,
    padding: 10,
    marginBottom: 8,
    backgroundColor: color.surface,
    ...shadowWhisper,
  },
  listLine: { color: color.text, marginBottom: 2 },
  empty: {},
  linkText: { marginTop: 8, color: '#4F46E5', fontWeight: '700', fontSize: 12 },
  MyClassrooms: { marginTop: 0 },
  modalRoot: { flex: 1 },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.42)',
  },
  joinSheet: {
    backgroundColor: color.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 22,
    ...shadowWhisper,
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  sheetEyebrow: { color: '#4F46E5', fontSize: 11, fontWeight: '800', letterSpacing: 1.1 },
  sheetTitle: { marginTop: 4, color: color.headline, fontSize: 24, fontWeight: '800' },
  closeButton: { padding: 4 },
  sheetDescription: { marginTop: 10, color: color.textSecondary, fontSize: 14, lineHeight: 20 },
  joinInput: {
    marginTop: 18,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    color: color.text,
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: 0.6,
  },
  buttonDisabled: { opacity: 0.45 },
});
