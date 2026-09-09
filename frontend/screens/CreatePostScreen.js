import React, { useContext, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ImagePlus, X } from 'lucide-react-native';
import { AuthContext } from '../auth/AuthContext';
import { expoDesign } from '../constants/expoDesign';
import { uploadImageAsset } from '../utils/imageStorage';

const { color, radius, shadowWhisper } = expoDesign;

export default function CreatePostScreen({ navigation }) {
  const { token, user, apiBaseUrl } = useContext(AuthContext);
  const insets = useSafeAreaInsets();
  const role = String(user?.role || '').toLowerCase();

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [topics, setTopics] = useState([]);
  const [topicsLoadError, setTopicsLoadError] = useState('');
  const [selectedTopicId, setSelectedTopicId] = useState('');
  const [isTopicPickerVisible, setIsTopicPickerVisible] = useState(false);
  const [imagePreviewUri, setImagePreviewUri] = useState('');
  const [imageAsset, setImageAsset] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selectedTopic = topics.find((item) => String(item.id) === selectedTopicId) || null;
  const selectedTopicMeta = selectedTopic
    ? `Form ${selectedTopic.form_level} - Ch ${selectedTopic.chapter_number}`
    : '';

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

  function parseNumber(value) {
    const num = Number(value);
    return Number.isFinite(num) ? num : null;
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

  useFocusEffect(
    React.useCallback(() => {
      if (!token) return undefined;
      loadTopics(false);
      return undefined;
    }, [token, apiBaseUrl])
  );

  async function handlePickImage() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission required', 'Please allow photo access to attach images.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.8,
    });

    if (result.canceled) return;
    const asset = result.assets?.[0];
    if (asset?.uri) {
      setImagePreviewUri(asset.uri);
      setImageAsset(asset);
    }
  }

  async function handleSubmit() {
    if (role !== 'student') {
      Alert.alert('Not allowed', 'Only students can create posts.');
      return;
    }

    if (!title.trim() || !content.trim()) {
      Alert.alert('Missing fields', 'Title and content are required.');
      return;
    }

    const topicId = parseNumber(selectedTopicId);
    if (!topicId) {
      Alert.alert('Missing topic', 'Please select a syllabus topic.');
      return;
    }

    setIsSubmitting(true);
    try {
      let uploadedImagePath = null;
      if (imageAsset?.uri) {
        try {
          uploadedImagePath = await uploadImageAsset({
            asset: imageAsset,
            apiBaseUrl,
            token,
          });
        } catch (error) {
          Alert.alert('Image upload failed', String(error?.message || 'Unable to upload image.'));
          return;
        }
      }

      const payload = {
        title: title.trim(),
        content: content.trim(),
        topic_id: topicId,
        image_url: uploadedImagePath || null,
      };

      const result = await callApi('/community/posts', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });

      if (!result.ok) {
        Alert.alert('Post failed', String(result?.data?.detail || 'Request failed'));
        return;
      }

      Alert.alert('Posted', 'Your question has been posted to the community.');
      navigation.goBack();
    } finally {
      setIsSubmitting(false);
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
            paddingBottom: 24 + insets.bottom,
          },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.title}>Ask a question</Text>
        <Text style={styles.subtitle}>Post to the community for help.</Text>

        <Text style={styles.label}>Title</Text>
        <TextInput
          style={styles.input}
          value={title}
          onChangeText={setTitle}
          placeholder="e.g. How to solve simultaneous equations?"
        />

        <Text style={styles.label}>Details</Text>
        <TextInput
          style={[styles.input, styles.multiInput]}
          value={content}
          onChangeText={setContent}
          placeholder="Describe your question with as much context as possible..."
          multiline
        />

        <Text style={styles.label}>Topic</Text>
        <TouchableOpacity
          style={[styles.selectorInput, topics.length === 0 && styles.selectorInputDisabled]}
          onPress={() => setIsTopicPickerVisible(true)}
          disabled={topics.length === 0}
        >
          <View style={styles.selectorRow}>
            <Text style={styles.selectorText} numberOfLines={1}>
              {topicsLoadError
                ? 'Unable to load topics'
                : selectedTopic
                  ? selectedTopic.name
                  : topics.length
                    ? 'Select topic'
                    : 'No topics in database'}
            </Text>
            {selectedTopicMeta ? (
              <Text style={styles.selectorMeta} numberOfLines={1}>{selectedTopicMeta}</Text>
            ) : null}
          </View>
        </TouchableOpacity>
        {topicsLoadError ? (
          <View style={styles.topicWarningRow}>
            <Text style={styles.topicWarningText}>Topic load failed: {topicsLoadError}</Text>
            <TouchableOpacity onPress={() => loadTopics(true)}>
              <Text style={styles.topicWarningAction}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <TouchableOpacity style={styles.attachButton} onPress={handlePickImage}>
          <ImagePlus size={18} color={color.text} />
          <Text style={styles.attachButtonText}>{imagePreviewUri ? 'Change image' : 'Attach image (optional)'}</Text>
        </TouchableOpacity>

        {imagePreviewUri ? (
          <View style={styles.previewWrap}>
            <Image source={{ uri: imagePreviewUri }} style={styles.previewImage} />
            <TouchableOpacity
              style={styles.removePreviewBtn}
              onPress={() => {
                setImagePreviewUri('');
                setImageAsset(null);
              }}
            >
              <X size={14} color={color.white} />
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.previewPlaceholder}>
            <Text style={styles.previewPlaceholderText}>Image preview appears here</Text>
          </View>
        )}

        <TouchableOpacity style={styles.submitButton} onPress={handleSubmit} disabled={isSubmitting}>
          {isSubmitting ? <ActivityIndicator color={color.white} /> : <Text style={styles.submitButtonText}>Post question</Text>}
        </TouchableOpacity>

        <Text style={styles.footerNote}>Your name will appear alongside the post.</Text>
      </ScrollView>

      <Modal visible={isTopicPickerVisible} transparent animationType="fade" onRequestClose={() => setIsTopicPickerVisible(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setIsTopicPickerVisible(false)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>Choose Topic</Text>
            <ScrollView style={styles.modalScroll}>
              {topics.map((item) => {
                const selected = String(item.id) === selectedTopicId;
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: color.bg },
  container: { flex: 1, backgroundColor: color.bg },
  content: { paddingHorizontal: 16 },
  title: { fontSize: 28, fontWeight: '800', color: color.headline, letterSpacing: -0.5, paddingTop: 8 },
  subtitle: { marginTop: 6, marginBottom: 8, color: color.textSecondary, fontSize: 14, lineHeight: 20 },
  label: { color: color.text, fontWeight: '600', fontSize: 14, marginBottom: 6, marginTop: 10 },
  input: {
    backgroundColor: color.surface,
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: color.inputBorder,
    paddingHorizontal: 12,
    paddingVertical: 10,
    ...shadowWhisper,
  },
  selectorInput: {
    backgroundColor: color.surface,
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: color.inputBorder,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 44,
    justifyContent: 'center',
    ...shadowWhisper,
  },
  selectorInputDisabled: {
    backgroundColor: color.bg,
    borderColor: color.border,
  },
  selectorRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  selectorText: { flex: 1, color: color.text, fontWeight: '600' },
  selectorMeta: { color: color.textSecondary, fontSize: 12, fontWeight: '600' },
  topicWarningRow: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  topicWarningText: {
    flex: 1,
    color: color.warning,
    fontSize: 12,
    lineHeight: 16,
  },
  topicWarningAction: {
    color: color.link,
    fontWeight: '700',
    fontSize: 12,
  },
  multiInput: { minHeight: 120, textAlignVertical: 'top' },
  attachButton: {
    marginTop: 12,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: color.surface,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.inputBorder,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  attachButtonText: { color: color.text, fontWeight: '600' },
  previewWrap: {
    marginTop: 12,
    borderRadius: radius.card,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: color.border,
  },
  previewImage: { width: '100%', height: 220, backgroundColor: color.border },
  previewPlaceholder: {
    marginTop: 12,
    minHeight: 96,
    borderRadius: radius.card,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: color.inputBorder,
    backgroundColor: color.bg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  previewPlaceholderText: {
    color: color.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  removePreviewBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 26,
    height: 26,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitButton: {
    marginTop: 16,
    backgroundColor: color.black,
    borderRadius: radius.pill,
    alignItems: 'center',
    paddingVertical: 13,
  },
  submitButtonText: { color: color.white, fontWeight: '700', fontSize: 16 },
  footerNote: {
    marginTop: 10,
    color: color.textSecondary,
    fontSize: 12,
    textAlign: 'center',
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
    borderColor: color.border,
    padding: 14,
    ...shadowWhisper,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: color.headline,
    marginBottom: 10,
  },
  modalScroll: { maxHeight: 320 },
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
    borderColor: color.black,
    backgroundColor: color.bg,
  },
  modalRowTitle: { color: color.headline, fontWeight: '700' },
  modalRowMeta: { marginTop: 4, color: color.textSecondary, fontSize: 12 },
});
