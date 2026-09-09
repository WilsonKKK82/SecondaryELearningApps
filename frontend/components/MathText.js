import React, { useMemo } from 'react';
import { StyleSheet, Text } from 'react-native';
import { formatMathText } from '../utils/mathRenderer';

function renderMarkdownLine(line, index) {
  const trimmedLine = line.trim();
  const isHeading = /^#{1,3}\s+/.test(trimmedLine);
  const isListItem = /^[-*]\s+/.test(trimmedLine);
  const content = trimmedLine.replace(/^#{1,3}\s+/, '').replace(/^[-*]\s+/, '');
  const parts = content.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);

  return (
    <Text key={`math-line-${index}`} style={[styles.line, isHeading && styles.heading]}>
      {isListItem ? '\u2022 ' : ''}
      {parts.map((part, partIndex) => {
        const bold = part.startsWith('**') && part.endsWith('**');
        return (
          <Text key={`math-part-${index}-${partIndex}`} style={bold ? styles.bold : undefined}>
            {bold ? part.slice(2, -2) : part}
          </Text>
        );
      })}
    </Text>
  );
}

export default function MathText({ value, style, numberOfLines, selectable = false, ...rest }) {
  const rendered = useMemo(() => formatMathText(value), [value]);
  const lines = rendered.split('\n');

  return (
    <Text
      style={[styles.base, style]}
      numberOfLines={numberOfLines}
      selectable={selectable}
      {...rest}
    >
      {lines.map(renderMarkdownLine)}
    </Text>
  );
}

const styles = StyleSheet.create({
  base: {
    flexShrink: 1,
    flexWrap: 'wrap',
  },
  line: {
    lineHeight: 22,
  },
  heading: {
    fontWeight: '700',
    marginTop: 8,
    marginBottom: 2,
  },
  bold: {
    fontWeight: '700',
  },
});
