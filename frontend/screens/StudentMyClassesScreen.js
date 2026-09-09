import React, { useContext, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowRight, CalendarDays, School } from 'lucide-react-native';
import { AuthContext } from '../auth/AuthContext';
import { expoDesign } from '../constants/expoDesign';
import StateIllustration from '../components/StateIllustration';

const { color, radius, shadowWhisper } = expoDesign;

function formatDate(value) {
  if (!value) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return date.toLocaleDateString();
}

export default function StudentMyClassesScreen({ navigation }) {
  const { token, apiBaseUrl } = useContext(AuthContext);
  const insets = useSafeAreaInsets();
  const [classes, setClasses] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState('');

  const headers = useMemo(
    () => ({
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + token,
    }),
    [token]
  );

  async function loadClasses({ silent = false } = {}) {
    if (!token) return;
    if (!silent) setIsLoading(true);
    setError('');
    try {
      const response = await fetch(apiBaseUrl + '/classrooms/', { method: 'GET', headers });
      const text = await response.text();
      let data = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = null;
      }

      if (!response.ok) {
        setError(String(data?.detail || 'Unable to load your classes.'));
        return;
      }
      setClasses(Array.isArray(data) ? data : []);
    } catch {
      setError('Unable to connect to the backend.');
    } finally {
      if (!silent) setIsLoading(false);
    }
  }

  useFocusEffect(
    React.useCallback(() => {
      loadClasses();
    }, [token, apiBaseUrl])
  );

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await loadClasses({ silent: true });
    } finally {
      setIsRefreshing(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right', 'bottom']}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} />}
      >
        <Text style={styles.intro}>Classes you have joined are listed here.</Text>

        {isLoading ? <ActivityIndicator color={color.black} style={styles.loader} /> : null}
        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        {!isLoading && !error && classes.length === 0 ? (
          <StateIllustration iconKey="classroom" title="You have not joined any classes yet." />
        ) : null}

        {classes.map((item) => {
          const joinedDate = formatDate(item.joined_at);
          return (
            <View key={String(item.id)} style={styles.classCard}>
              <View style={styles.classHeading}>
                <View style={styles.iconWrap}>
                  <School size={20} color={color.white} />
                </View>
                <Text style={styles.className}>{item.name}</Text>
              </View>

              <Text style={styles.meta}>Teacher: {item.teacher_name || 'Not available'}</Text>
              {joinedDate ? (
                <View style={styles.dateRow}>
                  <CalendarDays size={14} color={color.textSecondary} />
                  <Text style={styles.meta}>Joined {joinedDate}</Text>
                </View>
              ) : null}

              <TouchableOpacity
                style={styles.openButton}
                onPress={() =>
                  navigation.navigate('ClassroomTimeline', {
                    classroomId: item.id,
                    classroomName: item.name,
                  })
                }
                accessibilityRole="button"
                accessibilityLabel={'Open ' + item.name}
              >
                <Text style={styles.openButtonText}>Open Class</Text>
                <ArrowRight size={17} color={color.white} />
              </TouchableOpacity>
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: color.bg },
  screen: { flex: 1, backgroundColor: color.bg },
  content: { padding: 16 },
  intro: { color: color.textSecondary, fontSize: 15, lineHeight: 22, marginBottom: 14 },
  loader: { marginVertical: 18 },
  errorText: { color: '#B42318', fontSize: 14, lineHeight: 20, marginBottom: 14 },
  classCard: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.panel,
    padding: 16,
    marginBottom: 12,
    ...shadowWhisper,
  },
  classHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: radius.card,
    backgroundColor: color.black,
    alignItems: 'center',
    justifyContent: 'center',
  },
  className: { flex: 1, color: color.headline, fontSize: 18, fontWeight: '800' },
  meta: { color: color.textSecondary, fontSize: 14, lineHeight: 20 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  openButton: {
    backgroundColor: color.black,
    borderRadius: radius.button,
    minHeight: 44,
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  openButtonText: { color: color.white, fontSize: 15, fontWeight: '700' },
});
