import React, { useContext, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BookMarked, BookOpen, ChevronRight, ClipboardCheck, KeyRound, LogOut, Mail, MessageCircle, Pencil, School, Users } from 'lucide-react-native';
import { AuthContext } from '../auth/AuthContext';
import { expoDesign } from '../constants/expoDesign';
import StateIllustration from '../components/StateIllustration';

const { color, radius, shadowWhisper } = expoDesign;
const accent = '#4F46E5';

function getInitial(value) {
  const text = String(value || '').trim();
  if (!text) return 'T';
  return text.charAt(0).toUpperCase();
}

export default function TeacherProfileScreen({ navigation }) {
  const { token, user, apiBaseUrl, logout } = useContext(AuthContext);

  const [isLoading, setIsLoading] = useState(false);
  const [classrooms, setClassrooms] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [resources, setResources] = useState([]);
  const [pendingCommunityCount, setPendingCommunityCount] = useState(0);
  const [totalStudents, setTotalStudents] = useState(0);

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

  async function loadProfileData() {
    if (!token) return;

    setIsLoading(true);
    try {
      const [classroomsRes, quizzesRes, resourcesRes, postsRes] = await Promise.all([
        callApi('/classrooms/', { method: 'GET', headers }),
        callApi('/teachers/me/quizzes', { method: 'GET', headers }),
        callApi('/teachers/resources', { method: 'GET', headers }),
        callApi('/community/posts', { method: 'GET', headers }),
      ]);

      const classroomList = classroomsRes.ok && Array.isArray(classroomsRes.data) ? classroomsRes.data : [];
      const quizList = quizzesRes.ok && Array.isArray(quizzesRes.data) ? quizzesRes.data : [];
      const resourceList = resourcesRes.ok && Array.isArray(resourcesRes.data) ? resourcesRes.data : [];
      const postList = postsRes.ok && Array.isArray(postsRes.data) ? postsRes.data : [];

      setClassrooms(classroomList);
      setQuizzes(quizList);
      setResources(resourceList);
      setPendingCommunityCount(postList.filter((post) => !post.solved_comment_id).length);

      if (classroomList.length === 0) {
        setTotalStudents(0);
        return;
      }

      const studentResList = await Promise.all(
        classroomList.map((classroom) =>
          callApi(`/classrooms/${classroom.id}/students`, {
            method: 'GET',
            headers,
          })
        )
      );

      const uniqueIds = new Set();
      studentResList.forEach((result) => {
        if (!result.ok || !Array.isArray(result.data)) return;
        result.data.forEach((student) => {
          if (student?.id != null) {
            uniqueIds.add(Number(student.id));
          }
        });
      });

      setTotalStudents(uniqueIds.size);
    } finally {
      setIsLoading(false);
    }
  }

  useFocusEffect(
    React.useCallback(() => {
      loadProfileData();
    }, [token, apiBaseUrl])
  );

  async function handleLogout() {
    await logout();
    navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
  }

  const activeQuizCount = quizzes.filter((quiz) => {
    if (!quiz?.due_date) return true;
    const dueTs = new Date(quiz.due_date).getTime();
    return Number.isFinite(dueTs) && dueTs >= Date.now();
  }).length;

  const totalAssigned = quizzes.reduce((sum, quiz) => sum + Number(quiz?.assigned_count || 0), 0);
  const totalSubmitted = quizzes.reduce((sum, quiz) => sum + Number(quiz?.submission_count || 0), 0);
  const submissionRate = totalAssigned > 0 ? Math.round((totalSubmitted / totalAssigned) * 100) : 0;
  const quizzesCreatedCount = quizzes.length;
  const resourcesUploadedCount = resources.length;

  const accountItems = [
    { label: 'Edit Profile', route: 'TeacherEditProfile', icon: Pencil },
    { label: 'Change Password', route: 'TeacherChangePassword', icon: KeyRound },
    { label: 'Community Feed', route: 'TeacherCommunityFeed', icon: MessageCircle, badge: pendingCommunityCount },
  ];

  if (!token) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.centered}>
          <StateIllustration iconKey="classroom" title="Login first to view your profile." />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View style={styles.profileCard}>
          <View style={styles.profileRow}>
            <View style={styles.avatarWrap}>
              <Text style={styles.avatarText}>{getInitial(user?.full_name)}</Text>
            </View>

            <View style={styles.identityWrap}>
              <Text style={styles.fullName}>{user?.full_name || 'Teacher'}</Text>
              <Text style={styles.roleText}>Teacher Profile</Text>
            </View>
          </View>

          <View style={styles.metaRow}>
            <Mail size={16} color={color.textSecondary} />
            <Text style={styles.metaText}>{user?.email || 'No email'}</Text>
          </View>
        </View>

        {isLoading ? <ActivityIndicator color={accent} style={{ marginBottom: 12 }} /> : null}

        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <School size={18} color={accent} />
            <Text style={styles.statValue}>{classrooms.length}</Text>
            <Text style={styles.statLabel}>Classrooms</Text>
          </View>

          <View style={styles.statCard}>
            <Users size={18} color={accent} />
            <Text style={styles.statValue}>{totalStudents}</Text>
            <Text style={styles.statLabel}>Students</Text>
          </View>

          <View style={styles.statCard}>
            <BookOpen size={18} color={accent} />
            <Text style={styles.statValue}>{quizzesCreatedCount}</Text>
            <Text style={styles.statLabel}>Quizzes Created</Text>
          </View>

          <View style={styles.statCard}>
            <BookMarked size={18} color={accent} />
            <Text style={styles.statValue}>{resourcesUploadedCount}</Text>
            <Text style={styles.statLabel}>Resources Uploaded</Text>
          </View>

          <View style={styles.statCard}>
            <BookOpen size={18} color={accent} />
            <Text style={styles.statValue}>{activeQuizCount}</Text>
            <Text style={styles.statLabel}>Active Quizzes</Text>
          </View>

          <View style={styles.statCard}>
            <ClipboardCheck size={18} color={accent} />
            <Text style={styles.statValue}>{submissionRate}%</Text>
            <Text style={styles.statLabel}>Submission Rate</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Account</Text>
        <View style={styles.accountCard}>
          {accountItems.map((item, index) => {
            const Icon = item.icon;
            return (
              <TouchableOpacity
                key={item.route}
                style={[styles.accountRow, index < accountItems.length - 1 && styles.accountRowDivider]}
                onPress={() => navigation.navigate(item.route)}
                accessibilityRole="button"
                accessibilityLabel={item.label}
              >
                <View style={styles.accountRowLeft}>
                  {Icon ? <Icon size={18} color={accent} /> : null}
                  <Text style={styles.accountLabel}>{item.label}</Text>
                </View>
                <View style={styles.accountRowRight}>
                  {item.badge > 0 ? <Text style={styles.accountBadge}>{item.badge}</Text> : null}
                  <ChevronRight size={20} color={color.textMuted} />
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.sectionTitle}>Quick Actions</Text>
        <View style={styles.quickCard}>
          <TouchableOpacity style={styles.quickRow} onPress={() => navigation.navigate('Dashboard')}>
            <Text style={styles.quickText}>Open Dashboard</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.quickRow} onPress={() => navigation.navigate('Quizzes')}>
            <Text style={styles.quickText}>Open Quiz Management</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.quickRow} onPress={() => navigation.navigate('Resources')}>
            <Text style={styles.quickText}>Open Resources</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.quickRow} onPress={() => navigation.navigate('Classrooms')}>
            <Text style={styles.quickText}>Open Classrooms</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionTitle}>Classroom Snapshot</Text>
        {classrooms.length === 0 ? (
          <StateIllustration iconKey="classroom" title="No classrooms created yet." />
        ) : (
          classrooms.slice(0, 5).map((classroom) => (
            <View key={String(classroom.id)} style={styles.classroomCard}>
              <Text style={styles.classroomName}>{classroom.name}</Text>
              <Text style={styles.classroomMeta}>Code {classroom.class_code}</Text>
            </View>
          ))
        )}

        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
          <LogOut size={18} color={color.white} />
          <Text style={styles.logoutText}>Logout</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: color.bg },
  screen: { flex: 1, backgroundColor: color.bg },
  content: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 20 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  notice: { color: color.textSecondary, fontSize: 16, textAlign: 'center' },

  profileCard: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: '#D4DAFE',
    borderRadius: radius.panel,
    padding: 16,
    marginBottom: 12,
    ...shadowWhisper,
  },
  profileRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  avatarWrap: {
    width: 74,
    height: 74,
    borderRadius: radius.pill,
    backgroundColor: accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#FFFFFF', fontSize: 30, fontWeight: '800' },
  identityWrap: { marginLeft: 12, flex: 1 },
  fullName: { color: color.headline, fontSize: 20, fontWeight: '800' },
  roleText: { marginTop: 2, color: color.textSecondary, fontWeight: '600' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  metaText: { color: color.textSecondary, fontSize: 14 },

  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 12,
  },
  statCard: {
    width: '48%',
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: '#D4DAFE',
    borderRadius: radius.card,
    alignItems: 'center',
    paddingVertical: 12,
    ...shadowWhisper,
  },
  statValue: { marginTop: 7, color: color.headline, fontSize: 18, fontWeight: '800' },
  statLabel: { marginTop: 4, color: color.textSecondary, fontSize: 12, fontWeight: '700' },

  accountCard: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.panel,
    overflow: 'hidden',
    marginBottom: 12,
    ...shadowWhisper,
  },
  accountRow: {
    minHeight: 58,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  accountRowDivider: { borderBottomWidth: 1, borderBottomColor: color.border },
  accountRowLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  accountRowRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  accountLabel: { color: color.text, fontSize: 16, fontWeight: '600' },
  accountBadge: {
    minWidth: 24,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: '#EEF2FF',
    color: accent,
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
    overflow: 'hidden',
  },

  sectionTitle: {
    color: color.headline,
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 8,
    marginTop: 6,
  },
  quickCard: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.card,
    marginBottom: 12,
    ...shadowWhisper,
  },
  quickRow: {
    minHeight: 46,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF1F6',
  },
  quickText: { color: color.text, fontWeight: '700' },

  emptyText: {
    color: color.textSecondary,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.card,
    backgroundColor: color.surface,
    padding: 12,
    marginBottom: 10,
  },
  classroomCard: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.card,
    padding: 12,
    marginBottom: 8,
    ...shadowWhisper,
  },
  classroomName: { color: color.headline, fontWeight: '800' },
  classroomMeta: { marginTop: 3, color: color.textSecondary, fontSize: 12 },

  logoutButton: {
    marginTop: 10,
    marginBottom: 4,
    backgroundColor: accent,
    borderRadius: radius.pill,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  logoutText: { color: color.white, fontWeight: '800', fontSize: 15 },
});
