import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useContext, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { CheckCircle, ChevronDown, ChevronRight, Search, Sparkles } from 'lucide-react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthContext } from '../auth/AuthContext';
import StateIllustration from '../components/StateIllustration';
import { expoDesign } from '../constants/expoDesign';
import { getTopicCategoryLabel } from '../utils/topicUtils';
import { getTopicCategoryFromTopic, getTopicIconComponent } from '../utils/topicIcons';

const { color, radius, shadowWhisper } = expoDesign;

const CATEGORY_CHIPS = [
  { key: 'all', label: 'All' },
  { key: 'algebra_functions', label: 'Algebra & Functions' },
  { key: 'geometry_vectors', label: 'Geometry & Vectors' },
  { key: 'calculus_motion', label: 'Calculus & Motion' },
  { key: 'statistics_probability_decision_math', label: 'Statistics, Probability & Decision Math' },
];

const LEARN_EXPANDED_FORMS_STORAGE_KEY = '@student_learn_expanded_forms_v1';

function normalizeFormLevel(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.trunc(value);
  }

  const text = String(value || '').trim();
  const digits = text.replace(/[^0-9]/g, '');
  if (!digits) return null;

  const parsed = Number(digits);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : null;
}

function normalizeChapterNumber(value) {
  const parsed = Number(value);
  if (Number.isFinite(parsed) && parsed > 0) {
    return Math.trunc(parsed);
  }
  return null;
}

function deriveMasteryState({ mastery, progressPercent, practiceAttempts, completedQuizCount }) {
  if (typeof mastery === 'number' && mastery >= 80) {
    return 'mastered';
  }

  if (
    progressPercent > 0 ||
    practiceAttempts > 0 ||
    completedQuizCount > 0 ||
    (typeof mastery === 'number' && mastery > 0)
  ) {
    return 'in_progress';
  }

  return 'not_started';
}

function getMasteryMeta(state) {
  if (state === 'mastered') {
    return {
      label: 'Mastered',
      bgColor: '#deefe1',
      textColor: '#205d2f',
    };
  }

  if (state === 'in_progress') {
    return {
      label: 'In Progress',
      bgColor: '#e5eaf5',
      textColor: '#274579',
    };
  }

  return {
    label: 'Not Started',
    bgColor: '#e8e9ed',
    textColor: '#5a6170',
  };
}

export default function StudentLearnScreen({ navigation }) {
  const { token, apiBaseUrl } = useContext(AuthContext);
  const insets = useSafeAreaInsets();

  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [quizzes, setQuizzes] = useState([]);
  const [topics, setTopics] = useState([]);
  const [practiceSummary, setPracticeSummary] = useState(null);
  const [searchText, setSearchText] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedTopicId, setSelectedTopicId] = useState(null);
  const [expandedForms, setExpandedForms] = useState({});
  const [hasHydratedExpandedForms, setHasHydratedExpandedForms] = useState(false);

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
    } catch {
      return {
        ok: false,
        status: 0,
        data: { detail: 'Cannot connect to backend.' },
      };
    }
  }

  async function loadLearnData({ silent = false } = {}) {
    if (!token) return;
    if (!silent) setIsLoading(true);

    try {
      const [quizzesResult, topicsResult, summaryResult] = await Promise.all([
        callApi('/students/me/quizzes', { method: 'GET', headers }),
        callApi('/topics?subject_name=Additional%20Mathematics&active_only=true', {
          method: 'GET',
          headers,
        }),
        callApi('/practice/summary', { method: 'GET', headers }),
      ]);

      if (quizzesResult.ok && Array.isArray(quizzesResult.data)) {
        setQuizzes(quizzesResult.data);
      } else {
        setQuizzes([]);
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
      if (!silent) setIsLoading(false);
    }
  }

  useFocusEffect(
    React.useCallback(() => {
      loadLearnData();
    }, [token, apiBaseUrl, headers])
  );

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await loadLearnData({ silent: true });
    } finally {
      setIsRefreshing(false);
    }
  }

  const practiceBreakdown = Array.isArray(practiceSummary?.topic_breakdown)
    ? practiceSummary.topic_breakdown
    : [];

  const practiceByTopicId = new Map(
    practiceBreakdown
      .filter((item) => Number.isFinite(Number(item?.topic_id)))
      .map((item) => [Number(item.topic_id), item])
  );

  const topicCards = useMemo(() => {
    return topics.map((topic) => {
      const topicId = Number(topic.id);
      const category = getTopicCategoryFromTopic(topic);
      const categoryLabel = getTopicCategoryLabel(category);

      const relatedQuizzes = quizzes.filter((quiz) => Number(quiz?.topic_id) === topicId);
      const completedQuizzes = relatedQuizzes.filter((quiz) => !!quiz.submission_id);
      const gradedQuizzes = relatedQuizzes.filter((quiz) => typeof quiz.submission_score === 'number');

      const practiceTopic = practiceByTopicId.get(topicId) || null;
      const practiceAttempts = Number(practiceTopic?.attempted_count || 0);
      const practiceAccuracy = Number(practiceTopic?.accuracy_percent);

      const quizProgress =
        relatedQuizzes.length > 0
          ? Math.round((completedQuizzes.length / relatedQuizzes.length) * 100)
          : 0;
      const practiceProgress = Number.isFinite(practiceAccuracy) ? Math.round(practiceAccuracy) : 0;
      const progressPercent = Math.max(quizProgress, practiceProgress);

      let mastery = null;
      if (gradedQuizzes.length > 0) {
        mastery = Math.round(
          gradedQuizzes.reduce((sum, quiz) => sum + Number(quiz.submission_score || 0), 0) /
            Math.max(gradedQuizzes.length, 1)
        );
      } else if (practiceAttempts > 0 && Number.isFinite(practiceAccuracy)) {
        mastery = Math.round(practiceAccuracy);
      }

      const masteryState = deriveMasteryState({
        mastery,
        progressPercent,
        practiceAttempts,
        completedQuizCount: completedQuizzes.length,
      });

      const formLevel = normalizeFormLevel(topic.form_level) || 4;
      const chapterNumber = normalizeChapterNumber(topic.chapter_number) || 1;
      const sortOrder = Number(topic.sort_order);
      const resolvedSortOrder = Number.isFinite(sortOrder)
        ? sortOrder
        : formLevel * 100 + chapterNumber;

      let indicator = 'Not started';
      if (practiceAttempts > 0) {
        indicator = `${practiceAttempts} practice attempts`;
      } else if (relatedQuizzes.length > 0) {
        indicator = `${completedQuizzes.length}/${relatedQuizzes.length} quizzes completed`;
      }

      return {
        ...topic,
        id: topicId,
        form_level: formLevel,
        chapter_number: chapterNumber,
        sort_order: resolvedSortOrder,
        category,
        categoryLabel,
        indicator,
        progressPercent,
        mastery,
        masteryState,
        searchBlob: `${topic.name || ''} ${topic.code || ''} form ${formLevel} chapter ${chapterNumber} ${categoryLabel}`.toLowerCase(),
      };
    });
  }, [topics, quizzes, practiceByTopicId]);

  const filteredTopics = useMemo(() => {
    const trimmedSearch = searchText.trim().toLowerCase();

    return topicCards.filter((topic) => {
      const categoryMatch = selectedCategory === 'all' || topic.category === selectedCategory;
      if (!categoryMatch) return false;

      if (!trimmedSearch) return true;
      return topic.searchBlob.includes(trimmedSearch);
    });
  }, [topicCards, searchText, selectedCategory]);

  const groupedTopics = useMemo(() => {
    const sorted = [...filteredTopics].sort((a, b) => {
      if (a.form_level !== b.form_level) return a.form_level - b.form_level;
      if (a.chapter_number !== b.chapter_number) return a.chapter_number - b.chapter_number;
      if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
      return String(a.name || '').localeCompare(String(b.name || ''));
    });

    const byForm = new Map();
    sorted.forEach((topic) => {
      const formKey = String(topic.form_level);
      if (!byForm.has(formKey)) {
        byForm.set(formKey, {
          formLevel: topic.form_level,
          topics: [],
        });
      }
      byForm.get(formKey).topics.push(topic);
    });

    return Array.from(byForm.values())
      .sort((a, b) => a.formLevel - b.formLevel)
      .map((formGroup) => {
        const chapterMap = new Map();
        formGroup.topics.forEach((topic) => {
          const chapterKey = String(topic.chapter_number);
          if (!chapterMap.has(chapterKey)) {
            chapterMap.set(chapterKey, {
              chapterNumber: topic.chapter_number,
              topics: [],
            });
          }
          chapterMap.get(chapterKey).topics.push(topic);
        });

        const chapters = Array.from(chapterMap.values()).sort(
          (a, b) => a.chapterNumber - b.chapterNumber
        );

        return {
          formLevel: formGroup.formLevel,
          chapters,
          topicCount: formGroup.topics.length,
          startedCount: formGroup.topics.filter((topic) => topic.masteryState !== 'not_started').length,
          masteredCount: formGroup.topics.filter((topic) => topic.masteryState === 'mastered').length,
        };
      });
  }, [filteredTopics]);

  useEffect(() => {
    let isMounted = true;

    async function hydrateExpandedForms() {
      try {
        const raw = await AsyncStorage.getItem(LEARN_EXPANDED_FORMS_STORAGE_KEY);
        if (!isMounted || !raw) return;

        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          setExpandedForms(parsed);
        }
      } catch {
        // Ignore storage failures to keep UX responsive.
      } finally {
        if (isMounted) {
          setHasHydratedExpandedForms(true);
        }
      }
    }

    hydrateExpandedForms();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!hasHydratedExpandedForms) return;

    AsyncStorage.setItem(LEARN_EXPANDED_FORMS_STORAGE_KEY, JSON.stringify(expandedForms)).catch(() => {
      // Ignore persistence failures.
    });
  }, [expandedForms, hasHydratedExpandedForms]);

  useEffect(() => {
    if (!hasHydratedExpandedForms) return;

    setExpandedForms((prev) => {
      const next = { ...prev };
      let changed = false;

      groupedTopics.forEach((group) => {
        const key = String(group.formLevel);
        if (typeof next[key] !== 'boolean') {
          next[key] = true;
          changed = true;
        }
      });

      return changed ? next : prev;
    });
  }, [groupedTopics, hasHydratedExpandedForms]);

  useEffect(() => {
    if (selectedTopicId === null) return;
    const stillExists = topicCards.some((topic) => Number(topic.id) === Number(selectedTopicId));
    if (!stillExists) {
      setSelectedTopicId(null);
    }
  }, [topicCards, selectedTopicId]);

  const selectedTopic = useMemo(() => {
    if (selectedTopicId === null) return null;
    return topicCards.find((topic) => Number(topic.id) === Number(selectedTopicId)) || null;
  }, [selectedTopicId, topicCards]);

  const categoryCounts = useMemo(() => {
    const counts = {
      all: topicCards.length,
      algebra_functions: 0,
      geometry_vectors: 0,
      calculus_motion: 0,
      statistics_probability_decision_math: 0,
    };

    topicCards.forEach((topic) => {
      if (counts[topic.category] !== undefined) {
        counts[topic.category] += 1;
      }
    });

    return counts;
  }, [topicCards]);

  const topicsStarted = topicCards.filter((topic) => topic.progressPercent > 0).length;
  const topicsMastered = topicCards.filter((topic) => topic.masteryState === 'mastered').length;

  const masteryValues = topicCards
    .filter((topic) => typeof topic.mastery === 'number')
    .map((topic) => Number(topic.mastery));

  const averageMastery =
    masteryValues.length > 0
      ? Math.round(
          masteryValues.reduce((sum, value) => sum + value, 0) /
            Math.max(masteryValues.length, 1)
        )
      : null;

  function toggleFormExpanded(formLevel) {
    const key = String(formLevel);
    setExpandedForms((prev) => ({
      ...prev,
      [key]: !(prev[key] !== false),
    }));
  }

  function handleOpenSelectedTopic() {
    if (!selectedTopic) return;

    navigation.navigate('StudentTopicDetail', {
      topicId: selectedTopic.id,
      topicName: selectedTopic.name,
      progressPercent: selectedTopic.progressPercent,
    });
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.container}>
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={color.black} />}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.headerSection}>
            <Text style={styles.screenTitle}>Learn</Text>
            <Text style={styles.screenSubtitle}>
              Pick a topic, review content by form and chapter, and continue with guided learning.
            </Text>
          </View>

          <View style={styles.summaryRow}>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryTitle}>Topics started</Text>
              <Text style={styles.summaryValue}>{topicsStarted}</Text>
              <Text style={styles.summaryRemaining}>
                {topicCards.length - topicsStarted} remaining
              </Text>
            </View>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryTitle}>Average mastery</Text>
              <Text style={styles.summaryValue}>
                {averageMastery === null ? '--' : `${averageMastery}%`}
              </Text>
              <Text style={styles.summaryRemaining}>
                {topicsMastered} fully mastered
              </Text>
            </View>
          </View>

          <View style={styles.searchWrap}>
            <Search size={17} color={color.textSecondary} />
            <TextInput
              style={styles.searchInput}
              value={searchText}
              onChangeText={setSearchText}
              placeholder="Search by topic, code, form, or chapter"
              placeholderTextColor={color.textMuted}
              autoCorrect={false}
              autoCapitalize="none"
            />
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            {CATEGORY_CHIPS.map((chip) => {
              const isActive = chip.key === selectedCategory;
              const count = categoryCounts[chip.key] || 0;

              return (
                <TouchableOpacity
                  key={chip.key}
                  style={[styles.chip, isActive && styles.chipActive]}
                  onPress={() => setSelectedCategory(chip.key)}
                  activeOpacity={0.85}
                >
                  <Text style={[styles.chipText, isActive && styles.chipTextActive]}>
                    {chip.label} ({count})
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          

          {isLoading && topicCards.length === 0 ? (
            <ActivityIndicator color={color.black} style={styles.loadingIndicator} />
          ) : null}

          {!isLoading && topicCards.length === 0 ? (
            <View style={styles.emptyState}>
              <StateIllustration
                iconKey="resource"
                title="No topics available yet"
                description="Seed topics first. This Learn screen will then organize them by form and chapter."
              />
            </View>
          ) : null}

          {!isLoading && topicCards.length > 0 && filteredTopics.length === 0 ? (
            <View style={styles.emptyState}>
              <StateIllustration
                iconKey="community"
                title="No matches for current filters"
                description="Try a different keyword or switch category chips to see more topics."
              />
            </View>
          ) : null}

          {!isLoading && filteredTopics.length > 0 ? (
            <View style={styles.formSectionList}>
              {groupedTopics.map((formGroup) => {
                const formKey = String(formGroup.formLevel);
                const isExpanded = expandedForms[formKey] !== false;

                return (
                  <View key={`form-${formKey}`} style={styles.formCard}>
                    <TouchableOpacity
                      style={styles.formHeader}
                      activeOpacity={0.85}
                      onPress={() => toggleFormExpanded(formGroup.formLevel)}
                    >
                      <View>
                        <Text style={styles.formTitle}>Form {formGroup.formLevel}</Text>
                        <Text style={styles.formMeta}>
                          {formGroup.topicCount} topics - {formGroup.startedCount} started - {formGroup.masteredCount} mastered
                        </Text>
                      </View>
                      {isExpanded ? (
                        <ChevronDown size={18} color={color.textSecondary} />
                      ) : (
                        <ChevronRight size={18} color={color.textSecondary} />
                      )}
                    </TouchableOpacity>

                    {isExpanded ? (
                      <View style={styles.chapterList}>
                        {formGroup.chapters.map((chapterGroup) => (
                          <View
                            key={`form-${formKey}-chapter-${chapterGroup.chapterNumber}`}
                            style={styles.chapterCard}
                          >
                            <Text style={styles.chapterTitle}>Chapter {chapterGroup.chapterNumber}</Text>

                            <View style={styles.topicList}>
                              {chapterGroup.topics.map((topic) => {
                                const TopicIcon = getTopicIconComponent(topic.category);
                                const masteryMeta = getMasteryMeta(topic.masteryState);
                                const selected = Number(selectedTopicId) === Number(topic.id);

                                return (
                                  <TouchableOpacity
                                    key={String(topic.id)}
                                    style={[styles.topicCard, selected && styles.topicCardSelected]}
                                    activeOpacity={0.9}
                                    onPress={() => setSelectedTopicId(topic.id)}
                                  >
                                    <View style={styles.topicHeaderRow}>
                                      <View style={styles.iconWrap}>
                                        <TopicIcon size={18} color={color.black} />
                                      </View>

                                      <View style={styles.topicTextWrap}>
                                        <View style={styles.topicTitleRow}>
                                          <Text style={styles.topicCardTitle}>{topic.name}</Text>
                                          <View style={[styles.masteryBadge, { backgroundColor: masteryMeta.bgColor }]}>
                                            <Text style={[styles.masteryBadgeText, { color: masteryMeta.textColor }]}>
                                              {masteryMeta.label}
                                            </Text>
                                          </View>
                                        </View>

                                        <Text style={styles.topicMetaRow}>
                                          {topic.categoryLabel} - {topic.mastery === null ? `${topic.progressPercent}% progress` : `Mastery ${topic.mastery}%`}
                                        </Text>
                                        <Text style={styles.topicIndicator}>{topic.indicator}</Text>

                                        <View style={styles.progressTrack}>
                                          <View style={[styles.progressFill, { width: `${topic.progressPercent}%` }]} />
                                        </View>
                                      </View>
                                    </View>
                                  </TouchableOpacity>
                                );
                              })}
                            </View>
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ) : null}
        </ScrollView>

        <View style={[styles.stickyFooter, { paddingBottom: Math.max(12, insets.bottom) }]}>
          <View style={styles.stickyTextRow}>
            <Text style={styles.stickyLabel}>Selected topic</Text>
            <Text style={styles.stickyTopicName} numberOfLines={1}>
              {selectedTopic ? selectedTopic.name : 'None'}
            </Text>
          </View>

          <View style={styles.stickyActions}>
            <TouchableOpacity
              style={styles.footerGhostButton}
              onPress={() => navigation.navigate('VQA Tutor')}
              activeOpacity={0.9}
            >
              <Text style={styles.footerGhostButtonText}>Ask VQA Tutor</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.footerPrimaryButton, !selectedTopic && styles.footerPrimaryButtonDisabled]}
              activeOpacity={selectedTopic ? 0.9 : 1}
              disabled={!selectedTopic}
              onPress={handleOpenSelectedTopic}
            >
              <Text style={styles.footerPrimaryButtonText}>
                {selectedTopic ? 'Open Topic' : 'Select a Topic'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: color.bg,
  },
  container: {
    flex: 1,
    backgroundColor: color.bg,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 160,
  },

  headerSection: {
    marginTop: 8,
    marginBottom: 24,
  },
  screenTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: color.headline,
    letterSpacing: -0.3,
    lineHeight: 28,
  },
  screenSubtitle: {
    marginTop: 4,
    fontSize: 14,
    color: color.textSecondary,
    fontWeight: '400',
    lineHeight: 20,
  },

  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: color.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.inputBorder,
    paddingHorizontal: 12,
    marginBottom: 24,
    ...shadowWhisper,
  },
  searchInput: {
    flex: 1,
    height: 44,
    marginLeft: 8,
    color: color.text,
    fontSize: 14,
  },

  chipRow: {
    paddingVertical: 6,
    paddingRight: 6,
    gap: 8,
    marginBottom: 24,
  },
  chip: {
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: 9999,
    backgroundColor: color.surface,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipActive: {
    backgroundColor: color.black,
    borderColor: color.black,
  },
  chipText: {
    fontSize: 12,
    color: color.text,
    fontWeight: '500',
  },
  chipTextActive: {
    color: color.white,
  },

  summaryRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 24,
  },
  summaryCard: {
    flex: 1,
    backgroundColor: color.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: color.border,
    ...shadowWhisper,
  },
  summaryTitle: {
    fontSize: 14,
    color: color.textSecondary,
    marginBottom: 4,
    fontWeight: '500',
  },
  summaryValue: {
    fontSize: 32,
    fontWeight: '700',
    color: color.headline,
    letterSpacing: -0.5,
    lineHeight: 38,
    marginBottom: 4,
  },
  summaryRemaining: {
    fontSize: 13,
    color: color.textSecondary,
  },

  loadingIndicator: {
    marginTop: 16,
  },

  formSectionList: {
    gap: 24,
  },
  formCard: {
    backgroundColor: color.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: color.border,
    ...shadowWhisper,
  },
  formHeader: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: color.border,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  formTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: color.headline,
    letterSpacing: -0.2,
    lineHeight: 24,
  },
  formMeta: {
    marginTop: 2,
    fontSize: 12,
    color: color.textSecondary,
  },

  chapterList: {
    padding: 16,
    gap: 16,
  },
  chapterCard: {
  },
  chapterTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: color.headline,
    marginBottom: 12,
  },

  topicList: {
    gap: 12,
  },
  topicCard: {
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.bg,
    borderRadius: 12,
    padding: 12,
  },
  topicCardSelected: {
    borderColor: color.black,
  },
  topicHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  topicTextWrap: {
    flex: 1,
  },
  topicTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  topicCardTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '500',
    color: color.headline,
    lineHeight: 22,
  },
  masteryBadge: {
    borderRadius: 9999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  masteryBadgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  topicMetaRow: {
    marginTop: 4,
    fontSize: 12,
    color: color.textSecondary,
  },
  topicIndicator: {
    marginTop: 3,
    fontSize: 12,
    color: color.textSecondary,
  },
  progressTrack: {
    marginTop: 12,
    height: 8,
    borderRadius: 9999,
    backgroundColor: color.border,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: color.black,
    borderRadius: 9999,
  },

  emptyState: {
    alignItems: 'center',
    paddingVertical: 24,
    paddingHorizontal: 12,
    backgroundColor: color.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: color.border,
    marginBottom: 12,
    ...shadowWhisper,
  },

  stickyFooter: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: color.bg,
    borderTopWidth: 1,
    borderTopColor: color.border,
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  stickyTextRow: {
    marginBottom: 8,
  },
  stickyLabel: {
    fontSize: 12,
    color: color.textSecondary,
    marginBottom: 2,
  },
  stickyTopicName: {
    fontSize: 14,
    color: color.headline,
    fontWeight: '600',
  },
  stickyActions: {
    flexDirection: 'row',
    gap: 12,
  },
  footerGhostButton: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.inputBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerGhostButtonText: {
    fontSize: 14,
    fontWeight: '500',
    color: color.text,
  },
  footerPrimaryButton: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: color.black,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerPrimaryButtonDisabled: {
    backgroundColor: '#a8adb9',
  },
  footerPrimaryButtonText: {
    fontSize: 14,
    fontWeight: '500',
    color: color.white,
  },
});
