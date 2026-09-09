import React, { useContext, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect } from '@react-navigation/native';
import { CheckCircle2, Circle, ImagePlus, Plus, Trash2 } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AuthContext } from '../auth/AuthContext';
import { expoDesign } from '../constants/expoDesign';
import StateIllustration from '../components/StateIllustration';
import { uploadImageAsset } from '../utils/imageStorage';

const { color, radius, shadowWhisper } = expoDesign;
const accent = '#4F46E5';
const accentSoft = '#EEF2FF';

function parseNumber(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function formatDateTime(value) {
  if (!value) return 'Select due date and time';
  return new Date(value).toLocaleString();
}

function createQuestionDraft(seed = {}) {
  const normalizedOptions = Array.isArray(seed.options)
    ? seed.options.map((option) => (typeof option === 'object' ? String(option?.text || '') : String(option || ''))).slice(0, 4)
    : ['', '', '', ''];
  while (normalizedOptions.length < 4) normalizedOptions.push('');
  const inferredCorrectOptionIndex = Number.isFinite(seed.correct_option_index)
    ? seed.correct_option_index
    : normalizedOptions.findIndex((option) => String(option || '').trim() === String(seed.answer_key || '').trim());

  return {
    localId: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    question_id: seed.question_id || null,
    question_text: seed.question_text || '',
    question_type: 'multiple_choice',
    topic_id: seed.topic_id || '',
    options: normalizedOptions,
    correct_option_index: inferredCorrectOptionIndex >= 0 ? inferredCorrectOptionIndex : 0,
    answer_key: seed.answer_key || '',
    explanation: seed.explanation || '',
    marks: seed.marks || '1',
    image_url: seed.image_url || '',
    image_preview_uri: seed.image_preview_uri || '',
    image_asset: seed.image_asset || null,
    remoteId: seed.remoteId || null,
  };
}

export default function TeacherQuizScreen({ navigation }) {
  const { token, apiBaseUrl, user } = useContext(AuthContext);
  const role = String(user?.role || '').toLowerCase();
  const isTeacherLike = role === 'teacher' || role === 'admin';
  const { width: viewportWidth } = useWindowDimensions();
  const carouselItemWidth = Math.max(280, viewportWidth - 32);
  const questionCarouselRef = useRef(null);

  const [classrooms, setClassrooms] = useState([]);
  const [topics, setTopics] = useState([]);
  const [topicsLoadError, setTopicsLoadError] = useState('');
  const [selectedClassroomId, setSelectedClassroomId] = useState('');

  const [isClassroomPickerVisible, setIsClassroomPickerVisible] = useState(false);
  const [isTopicPickerVisible, setIsTopicPickerVisible] = useState(false);
  const [isQuestionTopicPickerVisible, setIsQuestionTopicPickerVisible] = useState(false);
  const [activeQuestionTopicIndex, setActiveQuestionTopicIndex] = useState(null);

  const [title, setTitle] = useState('');
  const [selectedTopicId, setSelectedTopicId] = useState('');
  const [timeLimitMinutes, setTimeLimitMinutes] = useState('30');
  const [dueDate, setDueDate] = useState(null);
  const [showDueDatePicker, setShowDueDatePicker] = useState(false);

  const [quizId, setQuizId] = useState('');
  const [questionDrafts, setQuestionDrafts] = useState([createQuestionDraft()]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [questionPool, setQuestionPool] = useState([]);
  const [questionPoolSearch, setQuestionPoolSearch] = useState('');
  const [questionPoolError, setQuestionPoolError] = useState('');
  const [isLoadingQuestionPool, setIsLoadingQuestionPool] = useState(false);
  const [isLinkingQuestionId, setIsLinkingQuestionId] = useState(null);

  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingClassrooms, setIsLoadingClassrooms] = useState(false);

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

  async function loadClassrooms(showAlertOnError = true) {
    const result = await callApi('/classrooms/', { method: 'GET', headers });
    if (!result.ok) {
      if (showAlertOnError) {
        Alert.alert('Classroom list unavailable', String(result?.data?.detail || 'Request failed'));
      }
      return;
    }

    const nextClassrooms = Array.isArray(result.data) ? result.data : [];
    setClassrooms(nextClassrooms);

    if (nextClassrooms.length === 0) {
      setSelectedClassroomId('');
      return;
    }

    const fallback = String(nextClassrooms[0].id);
    setSelectedClassroomId((prev) =>
      prev && nextClassrooms.some((item) => String(item.id) === prev) ? prev : fallback
    );
  }

  async function loadTopics(showAlertOnError = true) {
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
      setSelectedTopicId('');
      setTopicsLoadError(errorDetail);
      if (showAlertOnError) {
        Alert.alert('Topic list unavailable', errorDetail);
      }
      return;
    }

    setTopicsLoadError('');

    setTopics(nextTopics);

    if (nextTopics.length === 0) {
      setSelectedTopicId('');
      return;
    }

    setSelectedTopicId((prev) =>
      prev && nextTopics.some((item) => String(item.id) === prev) ? prev : String(nextTopics[0].id)
    );
  }

  async function loadQuestionPool(showAlertOnError = true) {
    setIsLoadingQuestionPool(true);
    try {
      const result = await callApi('/questions?type=quiz&limit=200', {
        method: 'GET',
        headers,
      });

      if (!result.ok) {
        const errorDetail = String(result?.data?.detail || 'Request failed');
        setQuestionPool([]);
        setQuestionPoolError(errorDetail);
        if (showAlertOnError) {
          Alert.alert('Question bank unavailable', errorDetail);
        }
        return;
      }

      setQuestionPool(Array.isArray(result.data) ? result.data : []);
      setQuestionPoolError('');
    } finally {
      setIsLoadingQuestionPool(false);
    }
  }

  useFocusEffect(
    React.useCallback(() => {
      if (!token || !isTeacherLike) return undefined;

      setIsLoadingClassrooms(true);
      Promise.all([loadClassrooms(false), loadTopics(false), loadQuestionPool(false)]).finally(() => {
        setIsLoadingClassrooms(false);
      });

      return undefined;
    }, [token, isTeacherLike, apiBaseUrl])
  );

  const selectedClassroom = classrooms.find((item) => String(item.id) === selectedClassroomId) || null;
  const selectedTopic = topics.find((item) => String(item.id) === selectedTopicId) || null;
  const linkedQuestionIds = useMemo(
    () =>
      new Set(
        questionDrafts
          .map((draft) => parseNumber(draft.question_id))
          .filter((questionId) => Number.isFinite(questionId) && questionId > 0)
      ),
    [questionDrafts]
  );
  const visibleQuestionPool = useMemo(() => {
    const selectedTopicNumeric = parseNumber(selectedTopicId);
    const searchText = questionPoolSearch.trim().toLowerCase();

    return questionPool
      .filter((item) => {
        if (!selectedTopicNumeric || selectedTopicNumeric <= 0) return true;
        return parseNumber(item.topic_id) === selectedTopicNumeric;
      })
      .filter((item) => {
        if (!searchText) return true;
        const haystack = `${String(item.question_text || '')} ${String(item.topic_name || '')} ${String(item.difficulty || '')}`.toLowerCase();
        return haystack.includes(searchText);
      })
      .slice(0, 24);
  }, [questionPool, selectedTopicId, questionPoolSearch]);

  function handleDueDateChange(event, pickedDate) {
    if (Platform.OS !== 'ios') {
      setShowDueDatePicker(false);
    }
    if (event.type === 'dismissed') return;
    if (pickedDate) {
      setDueDate(pickedDate);
    }
  }

  function updateDraft(index, patch) {
    setQuestionDrafts((prev) =>
      prev.map((draft, draftIndex) => {
        if (draftIndex !== index) return draft;
        if (draft.remoteId) return draft;
        return { ...draft, ...patch };
      })
    );
  }

  function updateDraftOption(index, optionIndex, value) {
    setQuestionDrafts((prev) =>
      prev.map((draft, draftIndex) => {
        if (draftIndex !== index) return draft;
        if (draft.remoteId) return draft;

        const nextOptions = [...draft.options];
        nextOptions[optionIndex] = value;
        return { ...draft, options: nextOptions };
      })
    );
  }

  async function handlePickQuestionImage(index) {
    const draft = questionDrafts[index];
    if (!draft || draft.remoteId) return;

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission required', 'Please allow photo library access to attach a question image.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.8,
    });

    if (result.canceled || !result.assets?.length) {
      return;
    }

    const selected = result.assets[0];
    updateDraft(index, {
      image_preview_uri: selected.uri,
      image_url: selected.uri,
      image_asset: selected,
    });
  }

  function handleRemoveQuestionImage(index) {
    updateDraft(index, {
      image_preview_uri: '',
      image_url: '',
      image_asset: null,
    });
  }

  function scrollToQuestion(targetIndex, totalCount = questionDrafts.length) {
    const maxIndex = Math.max(0, totalCount - 1);
    const safeIndex = Math.min(Math.max(0, targetIndex), maxIndex);
    setCurrentQuestionIndex(safeIndex);

    questionCarouselRef.current?.scrollTo({
      x: safeIndex * carouselItemWidth,
      y: 0,
      animated: true,
    });
  }

  function handleAddQuestion() {
    setQuestionDrafts((prev) => [...prev, createQuestionDraft()]);

    const nextIndex = questionDrafts.length;
    setTimeout(() => {
      scrollToQuestion(nextIndex, questionDrafts.length + 1);
    }, 0);
  }

  function handleRemoveQuestion(index) {
    const draft = questionDrafts[index];
    if (questionDrafts.length === 1) {
      Alert.alert('Cannot remove', 'At least one question is required.');
      return;
    }
    if (draft?.remoteId) {
      Alert.alert('Cannot remove', 'This question is already submitted to backend.');
      return;
    }

    const nextLength = questionDrafts.length - 1;
    const nextIndex = Math.min(index, Math.max(0, nextLength - 1));

    setQuestionDrafts((prev) => prev.filter((_, itemIndex) => itemIndex !== index));

    setTimeout(() => {
      scrollToQuestion(nextIndex, nextLength);
    }, 0);
  }

  function resetQuizDraftForm() {
    setTitle('');
    setDueDate(null);
    setTimeLimitMinutes('30');
    setQuestionDrafts([createQuestionDraft()]);
    setCurrentQuestionIndex(0);

    setTimeout(() => {
      scrollToQuestion(0, 1);
    }, 0);
  }

  async function handleCreateQuiz() {
    const classroomId = parseNumber(selectedClassroomId);
    const timer = parseNumber(timeLimitMinutes);

    if (!classroomId || !title.trim()) {
      Alert.alert('Missing data', 'Classroom and quiz title are required.');
      return;
    }

    if (timer !== null && timer <= 0) {
      Alert.alert('Invalid time limit', 'Time limit must be more than 0 minutes.');
      return;
    }

    setIsLoading(true);
    try {
      const result = await callApi('/quizzes', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          classroom_id: classroomId,
          title: title.trim(),
          description: selectedTopic ? `Topic: ${selectedTopic.name}` : null,
          topic_id: parseNumber(selectedTopicId),
          due_date: dueDate ? dueDate.toISOString() : null,
          time_limit_minutes: timer && timer > 0 ? timer : null,
        }),
      });

      if (!result.ok) {
        Alert.alert('Create quiz failed', String(result?.data?.detail || 'Request failed'));
        return;
      }

      setQuizId(String(result.data.id));
      resetQuizDraftForm();
      Alert.alert('Quiz created', `Quiz ID ${result.data.id}. Form reset for your next quiz.`);
    } finally {
      setIsLoading(false);
    }
  }

  async function submitQuestionDraft(index) {
    const qid = parseNumber(quizId);
    const draft = questionDrafts[index];

    if (!qid) {
      Alert.alert('Create quiz first', 'Create the quiz before submitting questions.');
      return;
    }

    if (!draft?.question_text?.trim()) {
      Alert.alert('Missing question text', `Question ${index + 1} needs text.`);
      return;
    }

    const marks = parseFloat(draft.marks || '1');
    if (!Number.isFinite(marks) || marks <= 0) {
      Alert.alert('Invalid marks', `Question ${index + 1} marks should be a positive number.`);
      return;
    }

    if (draft.remoteId) {
      return;
    }

    const questionTopicId = parseNumber(draft.topic_id) || parseNumber(selectedTopicId);
    if (!questionTopicId) {
      Alert.alert('Missing topic', `Question ${index + 1} needs a syllabus topic selected.`);
      return;
    }

    let imageUrl = String(draft.image_url || '').trim() || null;
    if (draft.image_asset?.uri) {
      try {
        imageUrl = await uploadImageAsset({
          asset: draft.image_asset,
          apiBaseUrl,
          token,
        });
      } catch (error) {
        Alert.alert('Image upload failed', `Question ${index + 1}: ${String(error?.message || 'Unable to upload image.')}`);
        return;
      }
    }

    const options = draft.options.map((item) => String(item || '').trim());
    const hasBlank = options.some((item) => !item);
    const hasDuplicate = new Set(options).size !== options.length;
    if (hasBlank) {
      Alert.alert('Incomplete options', `Question ${index + 1} needs all four options filled.`);
      return;
    }
    if (hasDuplicate) {
      Alert.alert('Duplicate options', `Question ${index + 1} options must be unique.`);
      return;
    }

    const correctOptionId = String.fromCharCode(65 + draft.correct_option_index);
    if (!['A', 'B', 'C', 'D'].includes(correctOptionId)) {
      Alert.alert('Missing correct answer', `Question ${index + 1} needs a correct option selected.`);
      return;
    }

    const payload = {
      question_text: draft.question_text.trim(),
      question_type: 'multiple_choice',
      topic_id: questionTopicId,
      options: options.map((text, optionIndex) => ({ id: String.fromCharCode(65 + optionIndex), text })),
      correct_option_id: correctOptionId,
      answer_key: correctOptionId,
      explanation: String(draft.explanation || '').trim() || null,
      image_url: imageUrl,
      marks,
    };

    setIsLoading(true);
    try {
      const result = await callApi(`/quizzes/${qid}/questions`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });

      if (!result.ok) {
        Alert.alert('Add question failed', String(result?.data?.detail || 'Request failed'));
        return;
      }

      setQuestionDrafts((prev) =>
        prev.map((item, itemIndex) =>
          itemIndex === index
            ? {
                ...item,
                question_id: result?.data?.question_id || null,
                image_url: imageUrl || '',
                image_asset: null,
                remoteId: result?.data?.id || null,
              }
            : item
        )
      );
    } finally {
      setIsLoading(false);
    }
  }

  async function handleSaveAllQuestions() {
    const pending = questionDrafts
      .map((draft, index) => ({ draft, index }))
      .filter((item) => !item.draft.remoteId);

    if (pending.length === 0) {
      Alert.alert('No pending questions', 'All questions are already saved.');
      return;
    }

    for (const item of pending) {
      // Save one-by-one to preserve ordering.
      // eslint-disable-next-line no-await-in-loop
      await submitQuestionDraft(item.index);
    }

    Alert.alert('Saved', 'Pending questions were sent to backend.');
  }

  async function handleLinkQuestionFromPool(poolQuestion) {
    const qid = parseNumber(quizId);
    const poolQuestionId = parseNumber(poolQuestion?.id);

    if (!qid) {
      Alert.alert('Create quiz first', 'Create the quiz before linking existing questions.');
      return;
    }
    if (!poolQuestionId) return;

    if (linkedQuestionIds.has(poolQuestionId)) {
      Alert.alert('Already linked', 'This question is already added to the current quiz.');
      return;
    }

    setIsLinkingQuestionId(poolQuestionId);
    try {
      const result = await callApi(`/quizzes/${qid}/questions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          question_id: poolQuestionId,
          topic_id: parseNumber(poolQuestion.topic_id) || parseNumber(selectedTopicId) || null,
          marks: 1,
          difficulty: poolQuestion.difficulty || 'medium',
        }),
      });

      if (!result.ok) {
        Alert.alert('Link failed', String(result?.data?.detail || 'Request failed'));
        return;
      }

      const linked = result.data || {};
      const linkedTopicId = parseNumber(linked.topic_id) || parseNumber(poolQuestion.topic_id) || parseNumber(selectedTopicId);

      setQuestionDrafts((prev) => {
        const next = [
          ...prev,
          createQuestionDraft({
            question_id: parseNumber(linked.question_id) || poolQuestionId,
            question_text: String(linked.question_text || poolQuestion.question_text || ''),
            question_type: String(linked.question_type || poolQuestion.question_type || 'multiple_choice'),
            topic_id: linkedTopicId ? String(linkedTopicId) : '',
            options: Array.isArray(linked.options)
              ? linked.options
              : Array.isArray(poolQuestion.options)
                ? poolQuestion.options
                : ['', '', '', ''],
            answer_key: String(linked.answer_key || poolQuestion.answer_key || ''),
            image_url: String(linked.image_url || poolQuestion.image_url || ''),
            image_preview_uri: String(linked.image_url || poolQuestion.image_url || ''),
            marks: String(linked.marks || 1),
            remoteId: parseNumber(linked.id),
          }),
        ];

        setTimeout(() => {
          scrollToQuestion(next.length - 1, next.length);
        }, 0);

        return next;
      });
    } finally {
      setIsLinkingQuestionId(null);
    }
  }

  async function handleAssignQuiz() {
    const qid = parseNumber(quizId);
    const classroomId = parseNumber(selectedClassroomId);

    if (!qid || !classroomId) {
      Alert.alert('Missing data', 'Create a quiz and select classroom first.');
      return;
    }

    setIsLoading(true);
    try {
      const result = await callApi(`/quizzes/${qid}/assign`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ classroom_id: classroomId }),
      });

      if (!result.ok) {
        Alert.alert('Assign failed', String(result?.data?.detail || 'Request failed'));
        return;
      }

      Alert.alert('Quiz assigned', `Assigned to ${result.data.assigned_count} students.`);
    } finally {
      setIsLoading(false);
    }
  }

  if (!token) {
    return (
      <View style={styles.centered}>
        <StateIllustration iconKey="quiz" title="Login first to use teacher quiz tools." />
      </View>
    );
  }

  if (!isTeacherLike) {
    return (
      <View style={styles.centered}>
        <StateIllustration iconKey="quiz" title="Only teacher/admin accounts can access this screen." />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right', 'bottom']}>
      <ScrollView style={styles.safeArea} contentContainerStyle={styles.container}>
        <Text style={styles.pageTitle}>Create Quiz</Text>
        <Text style={styles.pageSubtitle}>Design engaging assessments for your classroom</Text>

        <View style={styles.metaCard}>
          <Text style={styles.inputLabel}>Quiz Title</Text>
          <TextInput
            style={styles.input}
            value={title}
            onChangeText={setTitle}
            placeholder="e.g. Weekly Math Review - Week 4"
          />

          <View style={styles.twoColumnRow}>
            <View style={styles.columnItem}>
              <Text style={styles.inputLabel}>Time Limit (mins)</Text>
              <TextInput
                style={styles.input}
                value={timeLimitMinutes}
                onChangeText={setTimeLimitMinutes}
                placeholder="30"
                keyboardType="numeric"
              />
            </View>

            <View style={styles.columnItem}>
              <Text style={styles.inputLabel}>Topic</Text>
              <TouchableOpacity
                style={[styles.selectorInput, topics.length === 0 && styles.selectorInputDisabled]}
                onPress={() => setIsTopicPickerVisible(true)}
                disabled={topics.length === 0}
              >
                <Text style={styles.selectorText}>
                  {topicsLoadError
                    ? 'Unable to load topics'
                    : selectedTopic
                      ? selectedTopic.name
                      : topics.length
                        ? 'Select topic'
                        : 'No topics in database'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
          <Text style={styles.timerHint}>Timer starts when a student opens the quiz attempt.</Text>
          {topicsLoadError ? (
            <View style={styles.topicWarningRow}>
              <Text style={styles.topicWarningText}>Topic load failed: {topicsLoadError}</Text>
              <TouchableOpacity onPress={() => loadTopics(true)}>
                <Text style={styles.topicWarningAction}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : null}
          {topics.length === 0 ? <Text style={styles.topicHint}>Create at least one community topic first to reuse it here.</Text> : null}

          <Text style={styles.inputLabel}>Classroom</Text>
          <TouchableOpacity style={styles.selectorInput} onPress={() => setIsClassroomPickerVisible(true)}>
            <Text style={styles.selectorText}>
              {selectedClassroom
                ? `${selectedClassroom.name} (Code ${selectedClassroom.class_code})`
                : 'Choose classroom'}
            </Text>
          </TouchableOpacity>

          <Text style={styles.inputLabel}>Due Date</Text>
          <TouchableOpacity style={styles.selectorInput} onPress={() => setShowDueDatePicker(true)}>
            <Text style={styles.selectorText}>{formatDateTime(dueDate)}</Text>
          </TouchableOpacity>

          {showDueDatePicker ? (
            <View style={styles.datePickerWrap}>
              <DateTimePicker
                value={dueDate || new Date()}
                mode="datetime"
                minimumDate={new Date()}
                display={Platform.OS === 'ios' ? 'inline' : 'default'}
                onChange={handleDueDateChange}
              />
              {Platform.OS === 'ios' ? (
                <TouchableOpacity style={styles.smallOutlineButton} onPress={() => setShowDueDatePicker(false)}>
                  <Text style={styles.smallOutlineButtonText}>Done</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}

          <TouchableOpacity style={[styles.primaryButton, isLoading && styles.buttonDisabled]} onPress={handleCreateQuiz} disabled={isLoading}>
            {isLoading ? <ActivityIndicator color={color.white} /> : <Text style={styles.primaryButtonText}>Create Quiz Draft</Text>}
          </TouchableOpacity>

          {quizId ? <Text style={styles.quizIdText}>Quiz ID: #{quizId}</Text> : null}
          {quizId ? (
            <TouchableOpacity
              style={styles.smallOutlineButton}
              onPress={() =>
                navigation.navigate('TeacherQuizDetail', {
                  quizId: Number(quizId),
                  title: title.trim() || 'Quiz Detail',
                })
              }
            >
              <Text style={styles.smallOutlineButtonText}>Open Quiz Detail</Text>
            </TouchableOpacity>
          ) : null}
          {isLoadingClassrooms ? <ActivityIndicator color={accent} style={{ marginTop: 8 }} /> : null}
        </View>


        <View style={styles.questionNavHeader}>
          <TouchableOpacity
            style={[styles.navButton, currentQuestionIndex === 0 && styles.navButtonDisabled]}
            onPress={() => scrollToQuestion(currentQuestionIndex - 1)}
            disabled={currentQuestionIndex === 0}
          >
            <Text style={styles.navButtonText}>Prev</Text>
          </TouchableOpacity>

          <Text style={styles.currentQuestionText}>
            Question {currentQuestionIndex + 1} of {questionDrafts.length}
          </Text>

          <TouchableOpacity
            style={[styles.navButton, currentQuestionIndex >= questionDrafts.length - 1 && styles.navButtonDisabled]}
            onPress={() => scrollToQuestion(currentQuestionIndex + 1)}
            disabled={currentQuestionIndex >= questionDrafts.length - 1}
          >
            <Text style={styles.navButtonText}>Next</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.questionNumberNavRow}
          style={styles.questionNumberNavScroll}
        >
          {questionDrafts.map((draft, index) => (
            <TouchableOpacity
              key={`question-nav-${draft.localId}`}
              style={[styles.questionNumberPill, currentQuestionIndex === index && styles.questionNumberPillActive]}
              onPress={() => scrollToQuestion(index)}
            >
              <Text style={[styles.questionNumberPillText, currentQuestionIndex === index && styles.questionNumberPillTextActive]}>
                Q{index + 1}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <ScrollView
          ref={questionCarouselRef}
          horizontal
          pagingEnabled
          nestedScrollEnabled
          decelerationRate="fast"
          snapToInterval={carouselItemWidth}
          snapToAlignment="start"
          showsHorizontalScrollIndicator={false}
          style={styles.carouselScroll}
          onMomentumScrollEnd={(event) => {
            const offsetX = event.nativeEvent.contentOffset.x;
            const nextIndex = Math.round(offsetX / carouselItemWidth);
            const maxIndex = Math.max(0, questionDrafts.length - 1);
            const safeIndex = Math.min(Math.max(0, nextIndex), maxIndex);
            setCurrentQuestionIndex(safeIndex);
          }}
        >
          {questionDrafts.map((draft, index) => {
            const editable = !draft.remoteId;
            const questionTopic = topics.find((item) => String(item.id) === String(draft.topic_id)) || null;
            return (
              <View key={draft.localId} style={[styles.carouselItem, { width: carouselItemWidth }]}>
                <View style={styles.questionCard}>
                  <View style={styles.questionCardTopRow}>
                    <Text style={styles.questionPill}>QUESTION {String(index + 1).padStart(2, '0')}</Text>
                    <TouchableOpacity onPress={() => handleRemoveQuestion(index)} disabled={!editable}>
                      <Trash2 size={16} color={editable ? '#8B93A2' : '#C7CCD8'} />
                    </TouchableOpacity>
                  </View>

                  <TextInput
                    style={[styles.input, styles.questionTextInput]}
                    value={draft.question_text}
                    onChangeText={(value) => updateDraft(index, { question_text: value })}
                    placeholder="Enter your question here..."
                    editable={editable}
                    multiline
                  />

                  <Text style={styles.questionFieldLabel}>Question Topic</Text>
                  <TouchableOpacity
                    style={[styles.selectorInput, styles.questionTopicSelector, (topics.length === 0 || !editable || !!topicsLoadError) && styles.selectorInputDisabled]}
                    onPress={() => {
                      setActiveQuestionTopicIndex(index);
                      setIsQuestionTopicPickerVisible(true);
                    }}
                    disabled={topics.length === 0 || !editable || !!topicsLoadError}
                  >
                    <Text style={styles.selectorText}>
                      {topicsLoadError
                        ? 'Unable to load topics'
                        : questionTopic?.name || selectedTopic?.name || (topics.length ? 'Select question topic' : 'No topics in database')}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.uploadArea, !editable && styles.buttonDisabled]}
                    onPress={() => handlePickQuestionImage(index)}
                    disabled={!editable}
                  >
                    <ImagePlus size={20} color="#B7BED0" />
                    <Text style={styles.uploadText}>{draft.image_preview_uri ? 'CHANGE REFERENCE IMAGE' : 'UPLOAD REFERENCE IMAGE (OPTIONAL)'}</Text>
                  </TouchableOpacity>

                  {draft.image_preview_uri ? (
                    <View style={styles.previewWrap}>
                      <Image source={{ uri: draft.image_preview_uri }} style={styles.previewImage} resizeMode="cover" />
                      <TouchableOpacity
                        style={[styles.smallOutlineButton, !editable && styles.buttonDisabled]}
                        onPress={() => handleRemoveQuestionImage(index)}
                        disabled={!editable}
                      >
                        <Text style={styles.smallOutlineButtonText}>Remove Image</Text>
                      </TouchableOpacity>
                    </View>
                  ) : null}

                  <View style={styles.optionGroup}>
                    {draft.options.map((option, optionIndex) => {
                      const selected = draft.correct_option_index === optionIndex;
                      const optionLabel = String.fromCharCode(65 + optionIndex);
                      return (
                        <View key={`${draft.localId}-opt-${optionIndex}`} style={styles.optionRowWrap}>
                          <TouchableOpacity
                            style={styles.correctSelector}
                            onPress={() => updateDraft(index, { correct_option_index: optionIndex })}
                            disabled={!editable}
                          >
                            {selected ? <CheckCircle2 size={18} color={accent} /> : <Circle size={18} color="#A8B0BF" />}
                          </TouchableOpacity>
                          <TextInput
                            style={styles.optionInput}
                            value={option}
                            onChangeText={(value) => updateDraftOption(index, optionIndex, value)}
                            placeholder={`Option ${optionLabel}`}
                            editable={editable}
                          />
                        </View>
                      );
                    })}
                  </View>

                  <TextInput
                    style={[styles.input, styles.explanationInput]}
                    value={draft.explanation}
                    onChangeText={(value) => updateDraft(index, { explanation: value })}
                    placeholder="Explanation after submission (optional)"
                    editable={editable}
                    multiline
                  />

                  <View style={styles.questionBottomRow}>
                    <TextInput
                      style={styles.marksInput}
                      value={draft.marks}
                      onChangeText={(value) => updateDraft(index, { marks: value })}
                      placeholder="Marks"
                      keyboardType="numeric"
                      editable={editable}
                    />
                    <TouchableOpacity
                      style={[styles.smallPrimaryButton, (!editable || isLoading) && styles.buttonDisabled]}
                      onPress={() => submitQuestionDraft(index)}
                      disabled={!editable || isLoading}
                    >
                      <Text style={styles.smallPrimaryButtonText}>{draft.remoteId ? 'Saved' : 'Save Question'}</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            );
          })}
        </ScrollView>

        <TouchableOpacity style={styles.addQuestionButton} onPress={handleAddQuestion}>
          <Plus size={18} color={accent} />
          <Text style={styles.addQuestionButtonText}>Add Another Question</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.primaryButton, isLoading && styles.buttonDisabled]} onPress={handleSaveAllQuestions} disabled={isLoading}>
          <Text style={styles.primaryButtonText}>Save All Questions</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.secondaryButton, isLoading && styles.buttonDisabled]} onPress={handleAssignQuiz} disabled={isLoading}>
          <Text style={styles.secondaryButtonText}>Assign Quiz To Classroom</Text>
        </TouchableOpacity>

        <View style={styles.questionBankCard}>
          <View style={styles.questionBankHeaderRow}>
            <Text style={styles.questionBankTitle}>Reuse From Question Bank</Text>
            <TouchableOpacity onPress={() => loadQuestionPool(true)} disabled={isLoadingQuestionPool}>
              <Text style={styles.questionBankRefresh}>{isLoadingQuestionPool ? 'Loading...' : 'Refresh'}</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.questionBankHint}>Attach existing quiz questions instead of rewriting them from scratch.</Text>

          <TextInput
            style={styles.input}
            value={questionPoolSearch}
            onChangeText={setQuestionPoolSearch}
            placeholder="Search question text"
          />

          {!quizId ? <Text style={styles.questionBankWarning}>Create a quiz draft first to start linking questions.</Text> : null}

          {questionPoolError ? (
            <View style={styles.topicWarningRow}>
              <Text style={styles.topicWarningText}>Question bank load failed: {questionPoolError}</Text>
              <TouchableOpacity onPress={() => loadQuestionPool(true)}>
                <Text style={styles.topicWarningAction}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {isLoadingQuestionPool ? (
            <ActivityIndicator color={accent} style={{ marginTop: 10 }} />
          ) : visibleQuestionPool.length === 0 ? (
            <Text style={styles.questionBankEmpty}>No matching questions found in the shared pool.</Text>
          ) : (
            visibleQuestionPool.map((item) => {
              const linked = linkedQuestionIds.has(parseNumber(item.id));
              const isBusy = isLinkingQuestionId === parseNumber(item.id);
              return (
                <View key={`question-pool-${item.id}`} style={styles.questionBankRow}>
                  <View style={styles.questionBankRowTextWrap}>
                    <Text style={styles.questionBankQuestionText} numberOfLines={3}>
                      {item.question_text}
                    </Text>
                    <Text style={styles.questionBankMetaText}>
                      {item.topic_name || 'General'} • {item.question_type === 'multiple_choice' ? 'MCQ' : 'Open Ended'} • {String(item.difficulty || 'medium').toUpperCase()}
                    </Text>
                  </View>

                  <TouchableOpacity
                    style={[styles.questionBankAddButton, (linked || !quizId || !!isLinkingQuestionId) && styles.buttonDisabled]}
                    onPress={() => handleLinkQuestionFromPool(item)}
                    disabled={linked || !quizId || !!isLinkingQuestionId}
                  >
                    {isBusy ? (
                      <ActivityIndicator size="small" color={accent} />
                    ) : (
                      <Text style={styles.questionBankAddButtonText}>{linked ? 'Added' : 'Add'}</Text>
                    )}
                  </TouchableOpacity>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      <Modal visible={isClassroomPickerVisible} transparent animationType="fade" onRequestClose={() => setIsClassroomPickerVisible(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setIsClassroomPickerVisible(false)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>Choose Classroom</Text>
            <ScrollView style={styles.modalScroll}>
              {classrooms.map((item) => {
                const selected = selectedClassroomId === String(item.id);
                return (
                  <TouchableOpacity
                    key={String(item.id)}
                    style={[styles.modalRow, selected && styles.modalRowSelected]}
                    onPress={() => {
                      setSelectedClassroomId(String(item.id));
                      setIsClassroomPickerVisible(false);
                    }}
                  >
                    <Text style={styles.modalRowTitle}>{item.name}</Text>
                    <Text style={styles.modalRowMeta}>Code {item.class_code}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={isTopicPickerVisible} transparent animationType="fade" onRequestClose={() => setIsTopicPickerVisible(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setIsTopicPickerVisible(false)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>Choose Topic</Text>
            <ScrollView style={styles.modalScroll}>
              {topics.map((item) => {
                const selected = selectedTopicId === String(item.id);
                return (
                  <TouchableOpacity
                    key={String(item.id)}
                    style={[styles.modalRow, selected && styles.modalRowSelected]}
                    onPress={() => {
                      setSelectedTopicId(String(item.id));
                      setIsTopicPickerVisible(false);
                    }}
                  >
                    <Text style={styles.modalRowTitle}>{item.name}</Text>
                    <Text style={styles.modalRowMeta}>Form {item.form_level} - Chapter {item.chapter_number}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={isQuestionTopicPickerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setIsQuestionTopicPickerVisible(false);
          setActiveQuestionTopicIndex(null);
        }}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => {
            setIsQuestionTopicPickerVisible(false);
            setActiveQuestionTopicIndex(null);
          }}
        >
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>Choose Question Topic</Text>
            <ScrollView style={styles.modalScroll}>
              {topics.map((item) => {
                const activeDraft =
                  activeQuestionTopicIndex !== null && questionDrafts[activeQuestionTopicIndex]
                    ? questionDrafts[activeQuestionTopicIndex]
                    : null;
                const selected = !!activeDraft && String(activeDraft.topic_id) === String(item.id);

                return (
                  <TouchableOpacity
                    key={`question-topic-${item.id}`}
                    style={[styles.modalRow, selected && styles.modalRowSelected]}
                    onPress={() => {
                      if (activeQuestionTopicIndex !== null) {
                        updateDraft(activeQuestionTopicIndex, { topic_id: String(item.id) });
                      }
                      setIsQuestionTopicPickerVisible(false);
                      setActiveQuestionTopicIndex(null);
                    }}
                  >
                    <Text style={styles.modalRowTitle}>{item.name}</Text>
                    <Text style={styles.modalRowMeta}>Form {item.form_level} - Chapter {item.chapter_number}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: color.bg },
  container: { padding: 16, paddingBottom: 30 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  notice: { color: color.textSecondary, fontSize: 16, textAlign: 'center' },

  pageTitle: { color: color.headline, fontSize: 24, fontWeight: '800', textAlign: 'center', letterSpacing: -0.3 },
  pageSubtitle: { marginTop: 8, marginBottom: 14, textAlign: 'center', color: color.textSecondary, fontSize: 14 },

  metaCard: {
    backgroundColor: '#E8E9EC',
    borderRadius: radius.panel,
    borderWidth: 1,
    borderColor: color.border,
    padding: 14,
    ...shadowWhisper,
  },
  inputLabel: {
    marginTop: 8,
    marginBottom: 6,
    color: color.text,
    fontWeight: '700',
    fontSize: 11,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  input: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: radius.input,
    paddingHorizontal: 12,
    paddingVertical: 11,
    color: color.text,
  },
  selectorInput: {
    minHeight: 46,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: radius.input,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  selectorInputDisabled: {
    backgroundColor: '#F1F3F8',
    borderColor: '#DFE3EE',
  },
  selectorText: { color: color.text, fontWeight: '600' },
  twoColumnRow: { marginTop: 4, flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  columnItem: { flex: 1 },
  timerHint: {
    marginTop: 5,
    color: color.textSecondary,
    fontSize: 11,
    lineHeight: 15,
  },
  topicHint: {
    marginTop: 4,
    color: '#7A8498',
    fontSize: 11,
    lineHeight: 15,
  },
  topicWarningRow: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  topicWarningText: {
    flex: 1,
    color: '#B54708',
    fontSize: 11,
    lineHeight: 15,
  },
  topicWarningAction: {
    color: accent,
    fontWeight: '700',
    fontSize: 11,
  },

  datePickerWrap: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#D7DBF4',
    borderRadius: radius.card,
    backgroundColor: color.surface,
    padding: 8,
  },

  primaryButton: {
    marginTop: 12,
    minHeight: 48,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: accent,
  },
  primaryButtonText: { color: color.white, fontWeight: '700', fontSize: 15 },
  secondaryButton: {
    marginTop: 10,
    minHeight: 48,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: '#C6CCEA',
  },
  secondaryButtonText: { color: accent, fontWeight: '700', fontSize: 15 },
  buttonDisabled: { opacity: 0.7 },

  quizIdText: { marginTop: 10, color: accent, fontWeight: '700', fontSize: 12 },

  sectionTitle: {
    marginTop: 16,
    marginBottom: 10,
    color: color.headline,
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.2,
  },

  questionNavHeader: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    gap: 8,
  },
  navButton: {
    minWidth: 68,
    minHeight: 34,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: '#C6CCEA',
    backgroundColor: color.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  navButtonDisabled: {
    opacity: 0.5,
  },
  navButtonText: {
    color: accent,
    fontWeight: '700',
    fontSize: 12,
  },
  currentQuestionText: {
    flex: 1,
    textAlign: 'center',
    color: color.headline,
    fontWeight: '700',
    fontSize: 13,
  },
  questionNumberNavScroll: {
    marginBottom: 8,
  },
  questionNumberNavRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  questionNumberPill: {
    minHeight: 32,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: '#CFD5E8',
    backgroundColor: color.surface,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  questionNumberPillActive: {
    borderColor: accent,
    backgroundColor: accentSoft,
  },
  questionNumberPillText: {
    color: color.textSecondary,
    fontWeight: '700',
    fontSize: 12,
  },
  questionNumberPillTextActive: {
    color: accent,
  },
  carouselScroll: {
    marginBottom: 2,
  },
  carouselItem: {
    paddingRight: 8,
  },

  questionCard: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.panel,
    padding: 12,
    marginBottom: 12,
    ...shadowWhisper,
  },
  questionCardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  questionPill: {
    backgroundColor: accentSoft,
    color: accent,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    overflow: 'hidden',
  },

  questionTextInput: {
    minHeight: 84,
    textAlignVertical: 'top',
  },
  questionFieldLabel: {
    marginTop: 10,
    marginBottom: 6,
    color: color.text,
    fontWeight: '700',
    fontSize: 11,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  questionTopicSelector: {
    minHeight: 44,
  },

  uploadArea: {
    marginTop: 10,
    minHeight: 96,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD2E3',
    borderRadius: radius.card,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#F8F9FC',
  },
  uploadText: {
    color: '#A0A8BA',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    textAlign: 'center',
  },

  previewWrap: { marginTop: 10 },
  previewImage: {
    width: '100%',
    height: 170,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.bg,
  },

  questionTypeRow: { marginTop: 10, flexDirection: 'row', gap: 8 },
  typeChip: {
    flex: 1,
    minHeight: 38,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: '#C8CEE8',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.surface,
  },
  typeChipActive: { borderColor: accent, backgroundColor: accentSoft },
  typeChipText: { color: color.textSecondary, fontWeight: '700', fontSize: 12 },
  typeChipTextActive: { color: accent },

  optionGroup: { marginTop: 10, gap: 8 },
  optionRowWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  correctSelector: {
    width: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionInput: {
    flex: 1,
    minHeight: 44,
    backgroundColor: '#F2F3F7',
    borderWidth: 1,
    borderColor: '#E1E4EE',
    borderRadius: radius.card,
    paddingHorizontal: 12,
    color: color.text,
  },

  openEndedInput: {
    marginTop: 10,
    minHeight: 80,
    textAlignVertical: 'top',
  },

  explanationInput: {
    marginTop: 10,
    minHeight: 64,
    textAlignVertical: 'top',
  },

  questionBottomRow: {
    marginTop: 10,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  marksInput: {
    width: 90,
    minHeight: 42,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: radius.input,
    paddingHorizontal: 10,
    color: color.text,
  },
  smallPrimaryButton: {
    flex: 1,
    minHeight: 42,
    backgroundColor: accent,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallPrimaryButtonText: { color: color.white, fontWeight: '700' },

  addQuestionButton: {
    minHeight: 54,
    borderRadius: radius.input,
    borderWidth: 2,
    borderColor: accent,
    backgroundColor: color.surface,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  addQuestionButtonText: { color: accent, fontWeight: '700', fontSize: 16 },

  smallOutlineButton: {
    marginTop: 8,
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: '#C8CEEF',
    backgroundColor: color.surface,
    paddingVertical: 7,
    paddingHorizontal: 11,
  },
  smallOutlineButtonText: { color: color.text, fontWeight: '700', fontSize: 12 },

  questionBankCard: {
    marginTop: 14,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.panel,
    padding: 12,
    ...shadowWhisper,
  },
  questionBankHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  questionBankTitle: {
    color: color.headline,
    fontWeight: '800',
    fontSize: 16,
  },
  questionBankRefresh: {
    color: accent,
    fontWeight: '700',
    fontSize: 12,
  },
  questionBankHint: {
    marginTop: 6,
    marginBottom: 10,
    color: color.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  questionBankWarning: {
    marginTop: 8,
    color: '#B54708',
    fontSize: 11,
    lineHeight: 15,
  },
  questionBankEmpty: {
    marginTop: 10,
    color: color.textSecondary,
    fontSize: 12,
  },
  questionBankRow: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#DEE2EF',
    borderRadius: radius.card,
    padding: 10,
    backgroundColor: '#F8F9FC',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  questionBankRowTextWrap: {
    flex: 1,
  },
  questionBankQuestionText: {
    color: color.headline,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
  },
  questionBankMetaText: {
    marginTop: 4,
    color: color.textSecondary,
    fontSize: 11,
  },
  questionBankAddButton: {
    minWidth: 64,
    minHeight: 34,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: '#C6CCEA',
    backgroundColor: color.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  questionBankAddButtonText: {
    color: accent,
    fontWeight: '700',
    fontSize: 12,
  },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.35)',
    paddingHorizontal: 20,
    justifyContent: 'center',
  },
  modalCard: {
    maxHeight: '70%',
    backgroundColor: color.surface,
    borderRadius: radius.panel,
    borderWidth: 1,
    borderColor: '#D4DAFE',
    padding: 14,
    ...shadowWhisper,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: color.headline,
    marginBottom: 10,
  },
  modalScroll: {
    maxHeight: 320,
  },
  modalRow: {
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: color.border,
    marginBottom: 8,
    backgroundColor: color.surface,
  },
  modalRowSelected: {
    borderColor: accent,
    backgroundColor: accentSoft,
  },
  modalRowTitle: {
    color: color.headline,
    fontWeight: '700',
  },
  modalRowMeta: {
    marginTop: 4,
    color: color.textSecondary,
    fontSize: 12,
  },
});
