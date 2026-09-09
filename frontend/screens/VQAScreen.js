import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Platform,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { fetch as expoFetch } from 'expo/fetch';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ImagePlus, Sparkles, Upload } from 'lucide-react-native';
import { AuthContext } from '../auth/AuthContext';
import { expoDesign } from '../constants/expoDesign';
import AIAnswerRenderer from '../components/AIAnswerRenderer';
import ImageViewerModal from '../components/ImageViewerModal';

const { color, radius, shadowWhisper } = expoDesign;
const defaultQuestion = 'Explain how to solve this question step by step.';
const noSuggestionMessage = 'No clear math question detected. You can still type your question manually.';

function textValue(value) {
  if (typeof value === 'string') {
    const normalized = value.trim();
    return normalized === '[object Object]' ? '' : normalized;
  }
  if (typeof value === 'number') return String(value);
  return '';
}

function apiMessage(value, fallback = '') {
  const direct = textValue(value);
  if (direct) return direct;

  if (Array.isArray(value)) {
    const messages = value.map((item) => apiMessage(item, '')).filter(Boolean);
    if (messages.length > 0) return messages.join(' ');
  }

  if (value && typeof value === 'object') {
    for (const key of ['message', 'detail', 'msg', 'error', 'reason']) {
      const nested = apiMessage(value[key], '');
      if (nested) return nested;
    }
  }

  return fallback;
}

function suggestionText(value) {
  const direct = textValue(value);
  if (direct) return direct;
  if (!value || typeof value !== 'object') return '';

  for (const key of ['question', 'text', 'prompt', 'label', 'title']) {
    const nested = textValue(value[key]);
    if (nested) return nested;
  }
  return '';
}

async function appendImageFile(formData, imageUri, metadata) {
  const fileName = metadata?.name || 'math-question.jpg';
  const mimeType = metadata?.type || 'image/jpeg';

  if (Platform.OS === 'web') {
    const imageResponse = await fetch(imageUri);
    if (!imageResponse.ok) {
      throw new Error('Unable to read the selected image.');
    }
    const blob = await imageResponse.blob();
    formData.append('file', blob, fileName);
    return;
  }

  // Expo SDK 57's multipart encoder accepts Blob/File values, not the
  // legacy React Native { uri, name, type } FormData part.
  formData.append('file', new File(imageUri));
}

export default function VQAScreen({ route }) {
  const { apiBaseUrl } = useContext(AuthContext);
  const [selectedImage, setSelectedImage] = useState(null);
  const [imageMetadata, setImageMetadata] = useState(null);
  const [question, setQuestion] = useState(defaultQuestion);
  const [suggestions, setSuggestions] = useState([]);
  const [suggestionMessage, setSuggestionMessage] = useState('');
  const [suggestionsAttempted, setSuggestionsAttempted] = useState(false);
  const [querySource, setQuerySource] = useState('manual');
  const [selectedMode, setSelectedMode] = useState('auto');
  const [forceImageContext, setForceImageContext] = useState(false);
  const [responseHint, setResponseHint] = useState('');
  const [pipelineResponse, setPipelineResponse] = useState(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isGeneratingSuggestions, setIsGeneratingSuggestions] = useState(false);
  const [imageViewerVisible, setImageViewerVisible] = useState(false);
  const suggestionRequestIdRef = useRef(0);

  useEffect(() => {
    const prefillQuestion = String(route?.params?.prefillQuestion || '').trim();
    if (prefillQuestion) {
      setQuestion(prefillQuestion);
    }
  }, [route?.params?.prefillQuestion]);

  async function handlePickImage() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission required', 'Please allow image access for VQA.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.9,
    });

    if (result.canceled) return;
    const asset = result.assets?.[0];
    if (asset?.uri) {
      suggestionRequestIdRef.current += 1;
      setSelectedImage(asset.uri);
      setImageMetadata({
        name: asset.fileName || 'math-question.jpg',
        type: asset.mimeType || 'image/jpeg',
      });
      setSuggestions([]);
      setSuggestionMessage('');
      setSuggestionsAttempted(false);
      setQuerySource('manual');
      setSelectedMode('auto');
      setForceImageContext(false);
      setResponseHint('');
      setPipelineResponse(null);
    }
  }

  function handleSuggestionPress(suggestion) {
    setQuestion(suggestion);
    setQuerySource('image_suggestion');
    setSelectedMode('image');
    setForceImageContext(true);
  }

  function handleQuestionChange(value) {
    setQuestion(value);
    if (querySource === 'image_suggestion') {
      setQuerySource('manual');
      setSelectedMode('auto');
      setForceImageContext(false);
    }
  }

  const handleGenerateSuggestions = useCallback(async (imageUri, metadata) => {
    if (!imageUri) return;

    const requestId = suggestionRequestIdRef.current + 1;
    suggestionRequestIdRef.current = requestId;

    setIsGeneratingSuggestions(true);
    setSuggestionsAttempted(true);
    setSuggestions([]);
    setSuggestionMessage('');

    try {
      const formData = new FormData();
      await appendImageFile(formData, imageUri, metadata);

      const response = await expoFetch(`${apiBaseUrl}/vqa/suggest-questions`, {
        method: 'POST',
        body: formData,
      });

      let data = null;
      try {
        data = await response.json();
      } catch {
        data = null;
      }

      if (!response.ok) {
        throw new Error(apiMessage(data?.detail, `HTTP ${response.status}`));
      }

      const nextSuggestions = Array.isArray(data?.suggestions)
        ? data.suggestions.map(suggestionText).filter(Boolean)
        : [];
      if (requestId !== suggestionRequestIdRef.current) return;
      setSuggestions(nextSuggestions);
      if (data?.status === 'clarification_required' || nextSuggestions.length === 0) {
        setSuggestionMessage(apiMessage(data?.message, noSuggestionMessage));
      }
    } catch (error) {
      if (requestId !== suggestionRequestIdRef.current) return;
      setSuggestionMessage(
        apiMessage(error?.message, 'Unable to generate suggestions. You can still type your question manually.')
      );
    } finally {
      if (requestId === suggestionRequestIdRef.current) setIsGeneratingSuggestions(false);
    }
  }, [apiBaseUrl]);

  useEffect(() => {
    if (selectedImage && imageMetadata) {
      void handleGenerateSuggestions(selectedImage, imageMetadata);
    }
  }, [handleGenerateSuggestions, imageMetadata, selectedImage]);

  async function handleAnalyze() {
    if (!selectedImage) {
      Alert.alert('Image required', 'Please select a math question image first.');
      return;
    }

    setIsAnalyzing(true);
    try {
      const submittedQuery = String(question || '').trim() || 'Explain how to solve this question step by step.';
      const apiUrl = `${apiBaseUrl}/solve-math/`;
      console.log('[AI Tutor] query submitted:', submittedQuery);
      console.log('[AI Tutor] API URL called:', apiUrl);
      const formData = new FormData();
      await appendImageFile(formData, selectedImage, imageMetadata);
      formData.append('question', submittedQuery);
      formData.append('selected_mode', selectedMode);
      formData.append('query_source', querySource);
      formData.append('force_image_context', String(forceImageContext));

      const response = await expoFetch(apiUrl, {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        let detail = `HTTP ${response.status}`;
        try {
          const errorData = await response.json();
          const backendDetail = apiMessage(errorData?.detail, '').trim();
          if (backendDetail) {
            detail = backendDetail;
          }
        } catch {
          // Keep HTTP status fallback when backend body is not JSON.
        }
        throw new Error(detail);
      }

      const data = await response.json();
      console.log('[AI Tutor] full backend response:', JSON.stringify(data, null, 2));
      const pipeline = data?.pipeline || data;
      setPipelineResponse(pipeline);
      if (pipeline?.status === 'success') {
        setResponseHint(String(pipeline?.answer || ''));
      } else if (pipeline?.status === 'blocked') {
        setResponseHint('Please ask a secondary mathematics question.');
      } else if (pipeline?.status === 'clarification_required') {
        setResponseHint(String(pipeline?.clarification || 'Please provide more information about the mathematics question.'));
      } else {
        const errors = Array.isArray(pipeline?.errors) ? pipeline.errors.join(' ') : '';
        setResponseHint(errors || 'The AI tutor could not complete this request.');
      }
    } catch (error) {
      const message = String(error?.message || '').trim();
      setResponseHint(
        message
          ? `VQA request failed: ${message}`
          : 'VQA request failed. Please retry in a moment.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  }

  function openImageViewer() {
    if (!selectedImage) return;
    setImageViewerVisible(true);
  }

  function closeImageViewer() {
    setImageViewerVisible(false);
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <View style={styles.heroCard}>
          <View style={styles.heroTitleRow}>
            <Sparkles size={18} color={color.text} />
            <Text style={styles.heroTitle}>VQA Workspace</Text>
          </View>
          <Text style={styles.heroBody}>Upload a math question image and generate a guided hint response for your learning workflow.</Text>
        </View>

        {selectedImage ? (
          <>
            <View style={styles.imageSectionHeader}>
              <Text style={styles.imageSectionTitle}>Question image</Text>
              <TouchableOpacity
                style={styles.changeImageButton}
                onPress={handlePickImage}
                accessibilityRole="button"
                accessibilityLabel="Change question image"
              >
                <ImagePlus size={15} color={color.text} />
                <Text style={styles.changeImageButtonText}>Change image</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.imageCard}>
              <TouchableOpacity activeOpacity={0.92} onPress={openImageViewer}>
                <Image source={{ uri: selectedImage }} style={styles.previewImage} />
              </TouchableOpacity>
            </View>
          </>
        ) : (
          <TouchableOpacity
            style={styles.uploadPlaceholder}
            onPress={handlePickImage}
            activeOpacity={0.86}
            accessibilityRole="button"
            accessibilityLabel="Upload a math question image"
          >
            <View style={styles.uploadIconWrap}>
              <Upload size={24} color={color.textSecondary} />
            </View>
            <Text style={styles.uploadPlaceholderTitle}>Upload a question image</Text>
            <Text style={styles.uploadPlaceholderSubtitle}>Tap to choose from your gallery</Text>
          </TouchableOpacity>
        )}

        {selectedImage ? (
          <View style={styles.suggestionsCard}>
            <View style={styles.suggestionsHeader}>
              <View style={styles.suggestionsTitleRow}>
                <Sparkles size={17} color={color.text} />
                <Text style={styles.suggestionsTitle}>Suggested questions</Text>
              </View>
              <Text style={styles.suggestionsBody}>Choose a prompt about this image or edit it before asking.</Text>
            </View>

            {isGeneratingSuggestions ? (
              <View style={styles.suggestionLoadingRow}>
                <ActivityIndicator color={color.textSecondary} size="small" />
                <Text style={styles.suggestionLoadingText}>Generating suggestions...</Text>
              </View>
            ) : null}

            {suggestions.length > 0 ? (
              <View style={styles.suggestionChips}>
                {suggestions.map((suggestion, index) => (
                  <TouchableOpacity
                    key={suggestion + index}
                    style={styles.suggestionChip}
                    onPress={() => handleSuggestionPress(suggestion)}
                    accessibilityRole="button"
                    accessibilityLabel={`Use suggested question: ${suggestion}`}
                  >
                    <Text style={styles.suggestionChipText}>{suggestion}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : suggestionsAttempted && !isGeneratingSuggestions ? (
              <Text style={styles.suggestionEmpty}>{suggestionMessage || noSuggestionMessage}</Text>
            ) : null}
          </View>
        ) : null}

        <Text style={styles.vqaNote}>VQA tip: Keep question images clear and well-lit for better hint quality.</Text>

        <Text style={styles.label}>Prompt to AI Tutor</Text>
        <TextInput
          style={styles.input}
          value={question}
          onChangeText={handleQuestionChange}
          placeholder="Ask your question"
          multiline
        />

        <TouchableOpacity style={styles.analyzeButton} onPress={handleAnalyze} disabled={isAnalyzing}>
          {isAnalyzing ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.analyzeButtonText}>Ask Tutor</Text>}
        </TouchableOpacity>

        <View style={styles.responseCard}>
          <Text style={styles.responseTitle}>Hint Response</Text>
          <AIAnswerRenderer
            value={responseHint || 'Response will appear here after analysis.'}
            style={styles.responseBody}
          />
        </View>

        {pipelineResponse ? (
          <View style={styles.debugCard}>
            <Text style={styles.debugTitle}>Development Debug</Text>
            <Text style={styles.debugText}>Status: {pipelineResponse.status || 'n/a'}</Text>
            <Text style={styles.debugText}>Mode: {pipelineResponse.mode || 'n/a'}</Text>
            <Text style={styles.debugText}>Query source: {pipelineResponse.query_source || 'n/a'}</Text>
            <Text style={styles.debugText}>
              Query references image: {String(pipelineResponse.query_references_image ?? false)}
            </Text>
            <Text style={styles.debugText}>
              Image used: {String(pipelineResponse?.image_usage?.used ?? false)}
            </Text>
            <Text style={styles.debugText}>
              Image reason: {pipelineResponse?.image_usage?.reason || 'n/a'}
            </Text>
            <Text style={styles.debugText}>
              Rewritten query: {pipelineResponse?.stages?.query_rewrite?.rewritten_query || 'n/a'}
            </Text>
            <Text style={styles.debugText}>
              Topic: {pipelineResponse.detected_topic || pipelineResponse?.stages?.math_intent?.detected_topic || 'n/a'}
            </Text>
            <Text style={styles.debugText}>
              Difficulty: {pipelineResponse.difficulty || pipelineResponse?.stages?.query_rewrite?.difficulty || 'n/a'}
            </Text>
          </View>
        ) : null}

      </ScrollView>

      <ImageViewerModal
        visible={imageViewerVisible}
        imageUrl={selectedImage || ''}
        onClose={closeImageViewer}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: color.bg },
  container: { flex: 1, backgroundColor: color.bg },
  content: { padding: 16, paddingBottom: 30 },
  heroCard: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.panel,
    padding: 14,
    marginBottom: 12,
    ...shadowWhisper,
  },
  heroTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroTitle: { color: color.headline, fontSize: 24, fontWeight: '700', letterSpacing: -0.4 },
  heroBody: { marginTop: 8, color: color.textSecondary, lineHeight: 20 },
  uploadPlaceholder: {
    minHeight: 184,
    marginTop: 12,
    backgroundColor: color.surface,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#C8D0DC',
    borderRadius: radius.panel,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  uploadIconWrap: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    backgroundColor: '#F0F3F7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 11,
  },
  uploadPlaceholderTitle: { color: color.text, fontSize: 16, fontWeight: '800' },
  uploadPlaceholderSubtitle: { color: color.textSecondary, fontSize: 13, marginTop: 6 },
  imageSectionHeader: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  imageSectionTitle: { color: color.text, fontSize: 14, fontWeight: '800' },
  changeImageButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.inputBorder,
    backgroundColor: color.surface,
  },
  changeImageButtonText: { color: color.text, fontSize: 12, fontWeight: '700' },
  imageCard: {
    marginTop: 8,
    borderRadius: radius.media,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: color.border,
  },
  previewImage: { width: '100%', height: 220, backgroundColor: color.border },
  suggestionsCard: {
    marginTop: 12,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.panel,
    padding: 13,
    ...shadowWhisper,
  },
  suggestionsHeader: { marginBottom: 10 },
  suggestionsTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  suggestionsTitle: { color: color.headline, fontSize: 16, fontWeight: '800' },
  suggestionsBody: { color: color.textSecondary, lineHeight: 19, marginTop: 5 },
  suggestionLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  suggestionLoadingText: { color: color.textSecondary, fontSize: 13, fontWeight: '600' },
  suggestionChips: { flexDirection: 'column', gap: 8, marginTop: 11, width: '100%' },
  suggestionChip: {
    width: '100%',
    maxWidth: '100%',
    backgroundColor: '#F1F4F8',
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: radius.card,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  suggestionChipText: { color: color.text, fontSize: 13, lineHeight: 18, fontWeight: '600', flexShrink: 1 },
  suggestionEmpty: {
    color: color.textSecondary,
    lineHeight: 20,
    marginTop: 11,
    backgroundColor: '#FFF8E7',
    borderWidth: 1,
    borderColor: '#E8C979',
    borderRadius: radius.card,
    padding: 10,
  },
  vqaNote: {
    marginTop: 17,
    paddingHorizontal: 4,
    color: color.textMuted,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },
  label: { marginTop: 14, marginBottom: 6, color: color.text, fontWeight: '600' },
  input: {
    backgroundColor: color.surface,
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: color.inputBorder,
    minHeight: 92,
    textAlignVertical: 'top',
    paddingHorizontal: 12,
    paddingVertical: 10,
    ...shadowWhisper,
  },
  analyzeButton: {
    marginTop: 12,
    backgroundColor: color.black,
    borderRadius: radius.pill,
    paddingVertical: 12,
    alignItems: 'center',
  },
  analyzeButtonText: { color: color.white, fontWeight: '700' },
  responseCard: {
    marginTop: 14,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.panel,
    padding: 12,
    ...shadowWhisper,
  },
  responseTitle: { color: color.headline, fontWeight: '700', marginBottom: 6 },
  responseBody: { color: color.textSecondary, lineHeight: 20 },
  debugCard: {
    marginTop: 12,
    backgroundColor: '#FFF8E7',
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: '#E8C979',
    padding: 12,
  },
  debugTitle: { color: color.text, fontWeight: '700', marginBottom: 6 },
  debugText: { color: color.textSecondary, lineHeight: 19, marginTop: 2 },
});
