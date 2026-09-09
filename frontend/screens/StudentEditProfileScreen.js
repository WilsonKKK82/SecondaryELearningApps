import React, { useContext, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuthContext } from '../auth/AuthContext';
import { expoDesign } from '../constants/expoDesign';

const { color, radius, shadowWhisper } = expoDesign;

export default function StudentEditProfileScreen() {
  const { user, updateProfile } = useContext(AuthContext);
  const insets = useSafeAreaInsets();
  const roleLabel = String(user?.role || '').toLowerCase() === 'teacher' ? 'teacher' : 'student';
  const [name, setName] = useState(user?.full_name || '');
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState(null);

  useEffect(() => {
    setName(user?.full_name || '');
  }, [user?.full_name]);

  async function handleSave() {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setStatus({ type: 'error', text: 'Display name cannot be empty.' });
      return;
    }

    setIsSaving(true);
    setStatus(null);
    try {
      const result = await updateProfile(trimmedName);
      if (!result.ok) {
        setStatus({
          type: 'error',
          text: String(result?.data?.detail || 'Unable to update your profile.'),
        });
        return;
      }
      setStatus({ type: 'success', text: 'Display name updated successfully.' });
    } catch {
      setStatus({ type: 'error', text: 'Unable to update your profile.' });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.screen}
          contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.intro}>Keep your {roleLabel} profile information up to date.</Text>

          <View style={styles.card}>
            <Text style={styles.label}>Display name</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={(value) => {
                setName(value);
                if (status) setStatus(null);
              }}
              placeholder="Enter your display name"
              autoCapitalize="words"
              autoCorrect={false}
              maxLength={120}
              editable={!isSaving}
            />

            {status ? (
              <Text style={[styles.status, status.type === 'error' ? styles.errorText : styles.successText]}>
                {status.text}
              </Text>
            ) : null}

            <TouchableOpacity
              style={[styles.button, isSaving && styles.buttonDisabled]}
              onPress={handleSave}
              disabled={isSaving}
              accessibilityRole="button"
              accessibilityLabel="Save display name"
            >
              {isSaving ? <ActivityIndicator color={color.white} /> : <Text style={styles.buttonText}>Save Changes</Text>}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safeArea: { flex: 1, backgroundColor: color.bg },
  screen: { flex: 1, backgroundColor: color.bg },
  content: { padding: 16 },
  intro: { color: color.textSecondary, fontSize: 15, lineHeight: 22, marginBottom: 14 },
  card: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.panel,
    padding: 16,
    ...shadowWhisper,
  },
  label: { color: color.text, fontSize: 15, fontWeight: '700', marginBottom: 8 },
  input: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: radius.input,
    color: color.text,
    fontSize: 16,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  status: { marginTop: 10, fontSize: 14, lineHeight: 20 },
  errorText: { color: '#B42318' },
  successText: { color: color.success },
  button: {
    backgroundColor: color.black,
    borderRadius: radius.button,
    minHeight: 50,
    marginTop: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: color.white, fontSize: 16, fontWeight: '700' },
});
