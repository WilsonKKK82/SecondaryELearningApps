import React, { useContext, useState } from 'react';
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

export default function StudentChangePasswordScreen() {
  const { user, updatePassword } = useContext(AuthContext);
  const insets = useSafeAreaInsets();
  const roleLabel = String(user?.role || '').toLowerCase() === 'teacher' ? 'teacher' : 'student';
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState(null);

  async function handleSave() {
    if (!currentPassword) {
      setStatus({ type: 'error', text: 'Current password cannot be empty.' });
      return;
    }
    if (newPassword.length < 8) {
      setStatus({ type: 'error', text: 'New password must be at least 8 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setStatus({ type: 'error', text: 'New password and confirmation must match.' });
      return;
    }

    setIsSaving(true);
    setStatus(null);
    try {
      const result = await updatePassword(currentPassword, newPassword);
      if (!result.ok) {
        setStatus({
          type: 'error',
          text: String(result?.data?.detail || 'Unable to change your password.'),
        });
        return;
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setStatus({ type: 'success', text: 'Password changed successfully.' });
    } catch {
      setStatus({ type: 'error', text: 'Unable to change your password.' });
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
          <Text style={styles.intro}>Choose a new password for your {roleLabel} account. It must be at least 8 characters long.</Text>

          <View style={styles.card}>
            <Text style={styles.label}>Current password</Text>
            <TextInput
              style={styles.input}
              value={currentPassword}
              onChangeText={setCurrentPassword}
              placeholder="Enter current password"
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              editable={!isSaving}
            />

            <Text style={styles.label}>New password</Text>
            <TextInput
              style={styles.input}
              value={newPassword}
              onChangeText={setNewPassword}
              placeholder="Enter new password"
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              editable={!isSaving}
            />

            <Text style={styles.label}>Confirm new password</Text>
            <TextInput
              style={styles.input}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Re-enter new password"
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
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
              accessibilityLabel="Change password"
            >
              {isSaving ? <ActivityIndicator color={color.white} /> : <Text style={styles.buttonText}>Change Password</Text>}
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
  label: { color: color.text, fontSize: 15, fontWeight: '700', marginBottom: 8, marginTop: 14 },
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
  status: { marginTop: 14, fontSize: 14, lineHeight: 20 },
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
