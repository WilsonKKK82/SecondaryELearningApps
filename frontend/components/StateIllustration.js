import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  Award,
  Bot,
  CheckCircle,
  ClipboardList,
  FileText,
  MessageCircle,
  Users,
} from 'lucide-react-native';
import { expoDesign } from '../constants/expoDesign';

const { color, radius } = expoDesign;

const ICONS = {
  classroom: Users,
  community: MessageCircle,
  correct: CheckCircle,
  quiz: ClipboardList,
  resource: FileText,
  success: Award,
  vqa: Bot,
  default: FileText,
};

export default function StateIllustration({
  iconKey = 'default',
  title,
  description,
  compact = false,
  style,
  titleStyle,
  descriptionStyle,
}) {
  const Icon = ICONS[iconKey] || ICONS.default;

  return (
    <View style={[styles.container, compact && styles.containerCompact, style]}>
      <View style={[styles.iconWrap, iconKey === 'success' && styles.iconWrapSuccess]}>
        <Icon
          size={18}
          color={iconKey === 'success' ? '#92400E' : color.textSecondary}
          strokeWidth={2}
        />
      </View>

      <View style={styles.textWrap}>
        <Text style={[styles.title, titleStyle]}>{title}</Text>
        {description ? <Text style={[styles.description, descriptionStyle]}>{description}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.card,
    backgroundColor: color.surface,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  containerCompact: {
    marginTop: 0,
  },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: color.inputBorder,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.surface,
  },
  iconWrapSuccess: {
    borderColor: '#FDE68A',
    backgroundColor: '#FEF3C7',
  },
  textWrap: {
    flex: 1,
  },
  title: {
    color: color.text,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
  },
  description: {
    marginTop: 2,
    color: color.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
});
