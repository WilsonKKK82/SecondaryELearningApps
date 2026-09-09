import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Info } from 'lucide-react-native';
import { expoDesign } from '../constants/expoDesign';

const { color, radius, shadowWhisper } = expoDesign;

export default function StudentHelpAboutScreen() {
  const insets = useSafeAreaInsets();

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right', 'bottom']}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]}
      >
        <View style={styles.card}>
          <View style={styles.headingRow}>
            <View style={styles.iconWrap}>
              <Info size={20} color={color.white} />
            </View>
            <Text style={styles.title}>MathLearn</Text>
          </View>
          <Text style={styles.description}>
            This app helps SPM Additional Mathematics students learn topics, practise MCQs, join classes, and ask the AI tutor.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: color.bg },
  screen: { flex: 1, backgroundColor: color.bg },
  content: { padding: 16 },
  card: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.panel,
    padding: 18,
    ...shadowWhisper,
  },
  headingRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: radius.card,
    backgroundColor: color.black,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: color.headline, fontSize: 22, fontWeight: '800' },
  description: { color: color.textSecondary, fontSize: 16, lineHeight: 24, marginTop: 16 },
});
