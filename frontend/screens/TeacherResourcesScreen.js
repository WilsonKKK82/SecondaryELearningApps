import React, { useContext, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BookMarked, ExternalLink, FileText, FolderOpen, Plus, Trash2, X } from 'lucide-react-native';
import { AuthContext } from '../auth/AuthContext';
import { expoDesign } from '../constants/expoDesign';
import StateIllustration from '../components/StateIllustration';
import { resolveBackendResourceUrl, uploadResourceFile } from '../utils/resourceStorage';

const { color, radius, shadowWhisper } = expoDesign;
const accent = '#4F46E5';
const accentSoft = '#EEF2FF';

// Resource type is stored in the teacher_resources table. Keep only labels that
// make sense for the PDF-only upload flow.
const RESOURCE_TYPES = ['worksheet', 'notes', 'revision', 'other'];

function formatDate(value) {
  if (!value) return 'No date';
  const ts = new Date(value).getTime();
  if (!Number.isFinite(ts)) return 'No date';
  return new Date(ts).toLocaleDateString();
}

function formatFileSize(value) {
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes <= 0) return null;

  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function parseNumber(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

export default function TeacherResourcesScreen({ navigation }) {
  const { token, user, apiBaseUrl } = useContext(AuthContext);
  const role = String(user?.role || '').toLowerCase();

  const [resources, setResources] = useState([]);
  const [topics, setTopics] = useState([]);
  const [classrooms, setClassrooms] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [isCreateModalVisible, setIsCreateModalVisible] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedType, setSelectedType] = useState('notes');
  const [selectedClassroomId, setSelectedClassroomId] = useState('');
  const [selectedTopicId, setSelectedTopicId] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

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

  async function loadResourcesAndTopics({ silent = false } = {}) {
    if (!token) return;
    if (!silent) setIsLoading(true);

    try {
      const [resourcesRes, filteredTopicsRes, classroomsRes] = await Promise.all([
        callApi('/teachers/resources', { method: 'GET', headers }),
        callApi('/topics?subject_name=Additional%20Mathematics&active_only=true', { method: 'GET', headers }),
        callApi('/classrooms/', { method: 'GET', headers }),
      ]);

      let topicsRes = filteredTopicsRes;
      let topicList = filteredTopicsRes.ok && Array.isArray(filteredTopicsRes.data) ? filteredTopicsRes.data : [];

      if (filteredTopicsRes.ok && topicList.length === 0) {
        const fallbackTopicsRes = await callApi('/topics?active_only=true', { method: 'GET', headers });
        if (fallbackTopicsRes.ok && Array.isArray(fallbackTopicsRes.data)) {
          topicsRes = fallbackTopicsRes;
          topicList = fallbackTopicsRes.data;
        }
      }

      if (!resourcesRes.ok && resourcesRes.status !== 0) {
        Alert.alert('Resource library unavailable', String(resourcesRes?.data?.detail || 'Request failed'));
      }
      if (!topicsRes.ok && topicsRes.status !== 0) {
        Alert.alert('Topic list unavailable', String(topicsRes?.data?.detail || 'Request failed'));
      }
      if (!classroomsRes.ok && classroomsRes.status !== 0) {
        Alert.alert('Classroom list unavailable', String(classroomsRes?.data?.detail || 'Request failed'));
      }

      setResources(resourcesRes.ok && Array.isArray(resourcesRes.data) ? resourcesRes.data : []);
      setTopics(topicList);
      const classroomList = classroomsRes.ok && Array.isArray(classroomsRes.data) ? classroomsRes.data : [];
      const ownedClassroomList =
        role === 'teacher'
          ? classroomList.filter((classroom) => Number(classroom.teacher_id) === Number(user?.id))
          : classroomList;
      setClassrooms(ownedClassroomList);
      setSelectedTopicId((prev) => (
        topicList.some((topic) => String(topic.id) === String(prev)) ? prev : ''
      ));
      setSelectedClassroomId((prev) => (
        ownedClassroomList.some((classroom) => String(classroom.id) === String(prev)) ? prev : ''
      ));
    } finally {
      if (!silent) setIsLoading(false);
    }
  }

  useFocusEffect(
    React.useCallback(() => {
      loadResourcesAndTopics();
    }, [token, apiBaseUrl, role, user?.id])
  );

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await loadResourcesAndTopics({ silent: true });
    } finally {
      setIsRefreshing(false);
    }
  }

  function openCreateModal() {
    setTitle('');
    setDescription('');
    setSelectedType('notes');
    setSelectedClassroomId('');
    setSelectedTopicId('');
    setSelectedFile(null);
    setIsCreateModalVisible(true);
  }

  async function handlePickFile() {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        copyToCacheDirectory: true,
      });

      if (result.canceled) return;

      const asset = result.assets?.[0];
      if (!asset?.uri) {
        Alert.alert('File selection failed', 'Unable to read the selected file.');
        return;
      }

      const mimeType = String(asset.mimeType || '').toLowerCase();
      const fileName = String(asset.name || '').toLowerCase();
      const isPdf = mimeType === 'application/pdf' || fileName.endsWith('.pdf');
      if (!isPdf) {
        Alert.alert('Invalid file', 'Only PDF files are supported for now.');
        return;
      }

      setSelectedFile(asset);
    } catch (error) {
      Alert.alert('File picker error', String(error?.message || error || 'Unable to pick file.'));
    }
  }

  async function handleCreateResource() {
    if (!classrooms.length) {
      Alert.alert('No classrooms yet', 'Create a classroom before uploading a resource.');
      return;
    }

    if (!title.trim()) {
      Alert.alert('Missing title', 'Please provide a resource title.');
      return;
    }

    if (!selectedClassroomId) {
      Alert.alert('Missing classroom', 'Select a classroom before sharing this resource.');
      return;
    }

    if (!selectedFile?.uri) {
      Alert.alert('Missing PDF', 'Choose a PDF file before saving this resource.');
      return;
    }

    setIsSubmitting(true);
    try {
      let uploadedFileMeta = null;
      if (selectedFile?.uri) {
        try {
          uploadedFileMeta = await uploadResourceFile({
            asset: selectedFile,
            apiBaseUrl,
            token,
          });
        } catch (error) {
          Alert.alert('Upload failed', String(error?.message || error || 'Unable to upload file.'));
          return;
        }
      }

      const payload = {
        title: title.trim(),
        description: description.trim() || null,
        resource_type: selectedType,
        classroom_id: parseNumber(selectedClassroomId),
        topic_id: parseNumber(selectedTopicId),
        file_path: uploadedFileMeta?.file_path || null,
        original_filename: uploadedFileMeta?.original_filename || null,
        mime_type: uploadedFileMeta?.mime_type || null,
        file_size: uploadedFileMeta?.file_size || null,
      };

      const result = await callApi('/teachers/resources', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });

      if (!result.ok) {
        Alert.alert('Create failed', String(result?.data?.detail || 'Request failed'));
        return;
      }

      setResources((prev) => [result.data, ...prev]);
      setSelectedFile(null);
      setIsCreateModalVisible(false);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDeleteResource(resource) {
    Alert.alert(
      'Delete Resource',
      `Remove \"${resource.title}\" from your library?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const result = await callApi(`/teachers/resources/${resource.id}`, {
              method: 'DELETE',
              headers,
            });
            if (!result.ok) {
              Alert.alert('Delete failed', String(result?.data?.detail || 'Request failed'));
              return;
            }
            setResources((prev) => prev.filter((item) => Number(item.id) !== Number(resource.id)));
          },
        },
      ]
    );
  }

  async function handleOpenUploadedFile(filePath) {
    const resolved = resolveBackendResourceUrl(filePath, apiBaseUrl);
    if (!resolved) {
      Alert.alert('Missing file', 'This resource does not have an uploaded file path.');
      return;
    }

    const canOpen = await Linking.canOpenURL(resolved);
    if (!canOpen) {
      Alert.alert('Cannot open file', 'Your device cannot open this file URL.');
      return;
    }

    await Linking.openURL(resolved);
  }

  const visibleResources = resources;

  if (!token || (role !== 'teacher' && role !== 'admin')) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <View style={styles.centered}>
          <StateIllustration iconKey="classroom" title="Only teacher/admin accounts can access resource management." />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={accent} />}
      >
        <View style={styles.headerCard}>
          <Text style={styles.title}>Resources</Text>
          <Text style={styles.subtitle}>Upload supplemental resources by topic or classroom to support learning beyond core seeded content.</Text>

          <TouchableOpacity
            style={styles.primaryButton}
            onPress={() => (classrooms.length ? openCreateModal() : navigation.navigate('Classrooms'))}
          >
            <Plus size={16} color="#FFFFFF" />
            <Text style={styles.primaryButtonText}>{classrooms.length ? 'Add Resource' : 'Create Classroom'}</Text>
          </TouchableOpacity>
        </View>

        {!isLoading && classrooms.length === 0 ? (
          <View style={styles.noClassroomCard}>
            <FolderOpen size={20} color={accent} />
            <View style={styles.noClassroomTextWrap}>
              <Text style={styles.noClassroomTitle}>No classrooms yet</Text>
              <Text style={styles.noClassroomBody}>
                Create a classroom before uploading a PDF resource. Only your classrooms can be selected here.
              </Text>
              <TouchableOpacity style={styles.secondaryButton} onPress={() => navigation.navigate('Classrooms')}>
                <Text style={styles.secondaryButtonText}>Create Classroom</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        <View style={styles.sectionRowSpace}>
          <Text style={styles.sectionTitle}>Resource Library</Text>
          <Text style={styles.sectionMeta}>{visibleResources.length} items</Text>
        </View>

        {isLoading ? <ActivityIndicator color={accent} style={{ marginTop: 8 }} /> : null}

        {!isLoading && visibleResources.length === 0 ? (
          <View style={styles.emptyCard}>
            <StateIllustration
              iconKey="resource"
              title="No resources found"
              description="Add your first PDF resource and share it with one of your classrooms."
            />
          </View>
        ) : null}

        {visibleResources.map((resource) => (
          <View key={String(resource.id)} style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.cardTitleWrap}>
                <BookMarked size={16} color={accent} />
                <Text style={styles.cardTitle}>{resource.title}</Text>
              </View>

              <TouchableOpacity style={styles.deleteButton} onPress={() => handleDeleteResource(resource)}>
                <Trash2 size={14} color="#991B1B" />
              </TouchableOpacity>
            </View>

            <View style={styles.metaWrap}>
              <Text style={styles.cardMeta}>{resource.classroom_name || 'All classrooms'} </Text>
              <Text style={styles.cardMeta}>• {resource.topic_name || 'General topic'} </Text>
              <Text style={styles.cardMeta}>• {formatDate(resource.created_at)}</Text>
            </View>

            <View style={styles.typeBadge}>
              <Text style={styles.typeBadgeText}>{String(resource.resource_type || 'other').toUpperCase()}</Text>
            </View>

            {resource.description ? <Text style={styles.cardBody}>{resource.description}</Text> : null}

            {resource.file_path ? (
              <View style={styles.uploadMetaCard}>
                <View style={styles.uploadMetaTitleRow}>
                  <FileText size={14} color={accent} />
                  <Text style={styles.uploadMetaTitle}>{resource.original_filename || 'Uploaded PDF'}</Text>
                </View>
                <Text style={styles.uploadMetaText}>
                  {resource.mime_type || 'application/pdf'}
                  {formatFileSize(resource.file_size) ? ` • ${formatFileSize(resource.file_size)}` : ''}
                </Text>
              </View>
            ) : null}

            <View style={styles.actionRow}>
              {resource.file_path ? (
                <TouchableOpacity style={styles.linkButton} onPress={() => handleOpenUploadedFile(resource.file_path)}>
                  <ExternalLink size={14} color={accent} />
                  <Text style={styles.linkButtonText}>Open File</Text>
                </TouchableOpacity>
              ) : null}

            </View>
          </View>
        ))}
      </ScrollView>

      <Modal
        transparent
        animationType="fade"
        visible={isCreateModalVisible}
        onRequestClose={() => setIsCreateModalVisible(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setIsCreateModalVisible(false)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Resource</Text>
              <TouchableOpacity onPress={() => setIsCreateModalVisible(false)}>
                <X size={18} color={color.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.fieldLabel}>Title</Text>
            <TextInput
              style={styles.fieldInput}
              value={title}
              onChangeText={setTitle}
              placeholder="Resource title"
              placeholderTextColor="#94A3B8"
            />

            <Text style={styles.fieldLabel}>Type</Text>
            <View style={styles.typeRow}>
              {RESOURCE_TYPES.map((resourceType) => {
                const selected = selectedType === resourceType;
                return (
                  <TouchableOpacity
                    key={resourceType}
                    style={[styles.typeChip, selected && styles.typeChipActive]}
                    onPress={() => setSelectedType(resourceType)}
                  >
                    <Text style={[styles.typeChipText, selected && styles.typeChipTextActive]}>{resourceType}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.fieldLabel}>Classroom (required)</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.topicPickerRow}>
              {classrooms.map((classroom) => {
                const selected = selectedClassroomId === String(classroom.id);
                return (
                  <TouchableOpacity
                    key={`classroom-pick-${classroom.id}`}
                    style={[styles.topicPickChip, selected && styles.topicPickChipActive]}
                    onPress={() => setSelectedClassroomId(String(classroom.id))}
                  >
                    <Text style={[styles.topicPickChipText, selected && styles.topicPickChipTextActive]}>{classroom.name}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text style={styles.fieldLabel}>Topic (optional)</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.topicPickerRow}>
              <TouchableOpacity
                style={[styles.topicPickChip, selectedTopicId === '' && styles.topicPickChipActive]}
                onPress={() => setSelectedTopicId('')}
              >
                <Text style={[styles.topicPickChipText, selectedTopicId === '' && styles.topicPickChipTextActive]}>General</Text>
              </TouchableOpacity>
              {topics.map((topic) => {
                const selected = selectedTopicId === String(topic.id);
                return (
                  <TouchableOpacity
                    key={String(topic.id)}
                    style={[styles.topicPickChip, selected && styles.topicPickChipActive]}
                    onPress={() => setSelectedTopicId(String(topic.id))}
                  >
                    <Text style={[styles.topicPickChipText, selected && styles.topicPickChipTextActive]}>{topic.name}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text style={styles.fieldLabel}>Upload PDF (required)</Text>
            <TouchableOpacity style={styles.filePickButton} onPress={handlePickFile}>
              <FileText size={16} color={accent} />
              <Text style={styles.filePickButtonText}>{selectedFile?.name ? 'Change PDF File' : 'Choose PDF File'}</Text>
            </TouchableOpacity>

            {selectedFile?.name ? (
              <View style={styles.selectedFileCard}>
                <Text style={styles.selectedFileName} numberOfLines={1}>{selectedFile.name}</Text>
                <Text style={styles.selectedFileMeta}>{formatFileSize(selectedFile.size) || 'PDF file selected'}</Text>
                <TouchableOpacity style={styles.removeFileButton} onPress={() => setSelectedFile(null)}>
                  <Text style={styles.removeFileButtonText}>Remove</Text>
                </TouchableOpacity>
              </View>
            ) : null}

            <Text style={styles.fieldLabel}>Description (optional)</Text>
            <TextInput
              style={[styles.fieldInput, styles.fieldInputMultiline]}
              value={description}
              onChangeText={setDescription}
              placeholder="How this resource should be used"
              placeholderTextColor="#94A3B8"
              multiline
            />

            <TouchableOpacity style={styles.createResourceButton} onPress={handleCreateResource} disabled={isSubmitting}>
              {isSubmitting ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.createResourceButtonText}>Save Resource</Text>}
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: color.bg },
  container: { flex: 1, backgroundColor: color.bg },
  content: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 24 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  notice: { color: color.textSecondary, fontSize: 16, textAlign: 'center' },
  headerCard: {
    borderWidth: 1,
    borderColor: '#D4DAFE',
    borderRadius: radius.panel,
    backgroundColor: color.surface,
    padding: 14,
    ...shadowWhisper,
  },
  title: { color: color.headline, fontSize: 28, fontWeight: '800' },
  subtitle: { marginTop: 6, color: color.textSecondary, lineHeight: 20 },
  primaryButton: {
    marginTop: 12,
    minHeight: 42,
    borderRadius: radius.pill,
    backgroundColor: accent,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  primaryButtonText: { color: '#FFFFFF', fontWeight: '700' },
  sectionRowSpace: {
    marginTop: 16,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: { color: color.headline, fontSize: 18, fontWeight: '800' },
  sectionMeta: { color: color.textSecondary, fontWeight: '700' },
  noClassroomCard: {
    marginTop: 14,
    borderWidth: 1,
    borderColor: '#D4DAFE',
    borderRadius: radius.card,
    backgroundColor: accentSoft,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  noClassroomTextWrap: { flex: 1 },
  noClassroomTitle: { color: color.headline, fontWeight: '800', fontSize: 15 },
  noClassroomBody: { marginTop: 5, color: color.textSecondary, lineHeight: 20 },
  secondaryButton: {
    marginTop: 10,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: accent,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  secondaryButtonText: { color: accent, fontWeight: '800' },
  emptyCard: {
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.card,
    backgroundColor: color.surface,
    padding: 12,
    ...shadowWhisper,
  },
  emptyTitle: { color: color.headline, fontWeight: '800', fontSize: 15 },
  emptyBody: { marginTop: 6, color: color.textSecondary, lineHeight: 20 },
  card: {
    borderWidth: 1,
    borderColor: '#D4DAFE',
    borderRadius: radius.card,
    backgroundColor: color.surface,
    padding: 12,
    marginBottom: 8,
    ...shadowWhisper,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitleWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  deleteButton: {
    borderWidth: 1,
    borderColor: '#FDCACA',
    backgroundColor: '#FEF2F2',
    borderRadius: radius.pill,
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { color: color.headline, fontWeight: '700', fontSize: 15, flex: 1 },
  metaWrap: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  cardMeta: { color: color.textSecondary, fontSize: 12 },
  typeBadge: {
    marginTop: 8,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: '#D4DAFE',
    backgroundColor: accentSoft,
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  typeBadgeText: { color: accent, fontWeight: '800', fontSize: 10, letterSpacing: 0.3 },
  cardBody: { marginTop: 8, color: color.text, lineHeight: 20 },
  linkButton: {
    marginTop: 10,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#D4DAFE',
    borderRadius: radius.pill,
    backgroundColor: accentSoft,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  actionRow: {
    marginTop: 2,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  linkButtonText: { color: accent, fontWeight: '700' },
  uploadMetaCard: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#D4DAFE',
    borderRadius: radius.card,
    backgroundColor: accentSoft,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  uploadMetaTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  uploadMetaTitle: { color: color.headline, fontWeight: '700', flex: 1 },
  uploadMetaText: { marginTop: 3, color: color.textSecondary, fontSize: 12 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  modalCard: {
    backgroundColor: color.surface,
    borderRadius: radius.panel,
    borderWidth: 1,
    borderColor: color.border,
    padding: 14,
    maxHeight: '86%',
  },
  modalHeader: {
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: { color: color.headline, fontSize: 20, fontWeight: '800' },
  fieldLabel: { marginTop: 10, marginBottom: 6, color: color.text, fontWeight: '700' },
  fieldInput: {
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: radius.input,
    backgroundColor: color.surface,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  fieldInputMultiline: {
    minHeight: 92,
    textAlignVertical: 'top',
  },
  filePickButton: {
    minHeight: 42,
    borderWidth: 1,
    borderColor: '#D4DAFE',
    borderRadius: radius.input,
    backgroundColor: accentSoft,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  filePickButtonText: { color: accent, fontWeight: '700' },
  selectedFileCard: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#D4DAFE',
    borderRadius: radius.card,
    backgroundColor: '#F8FAFF',
    padding: 10,
  },
  selectedFileName: { color: color.headline, fontWeight: '700' },
  selectedFileMeta: { marginTop: 3, color: color.textSecondary, fontSize: 12 },
  removeFileButton: {
    marginTop: 8,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: '#F2B8B8',
    backgroundColor: '#FFF2F2',
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  removeFileButtonText: { color: '#991B1B', fontWeight: '700', fontSize: 12 },
  typeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  typeChip: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: '#F8FAFC',
  },
  typeChipActive: {
    borderColor: accent,
    backgroundColor: accentSoft,
  },
  typeChipText: { color: '#334155', fontWeight: '700', textTransform: 'capitalize' },
  typeChipTextActive: { color: accent },
  topicPickerRow: { paddingRight: 10, flexDirection: 'row', alignItems: 'center', gap: 8 },
  topicPickChip: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: '#F8FAFC',
  },
  topicPickChipActive: {
    borderColor: accent,
    backgroundColor: accentSoft,
  },
  topicPickChipText: { color: '#334155', fontWeight: '700' },
  topicPickChipTextActive: { color: accent },
  createResourceButton: {
    marginTop: 16,
    borderRadius: radius.pill,
    minHeight: 44,
    backgroundColor: accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createResourceButtonText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
});
