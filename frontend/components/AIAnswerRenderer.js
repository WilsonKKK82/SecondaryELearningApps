import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatMathText } from '../utils/mathRenderer';

function renderInlineFragments(text) {
  const source = String(text ?? '');
  if (!source) {
    return null;
  }

  const parts = source.split(/(\*\*[^*]+\*\*|\$[^$\n]+\$)/g).filter(Boolean);

  return parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <Text key={`bold-${index}`} style={styles.boldText}>
          {formatMathText(part.slice(2, -2))}
        </Text>
      );
    }

    if (part.startsWith('$') && part.endsWith('$')) {
      return (
        <Text key={`inline-math-${index}`} style={styles.inlineMath}>
          {formatMathText(part.slice(1, -1))}
        </Text>
      );
    }

    return <Text key={`plain-${index}`} style={styles.text}>{formatMathText(part)}</Text>;
  });
}

function splitMarkdownBlocks(rawText) {
  const text = String(rawText ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (!text.trim()) {
    return [];
  }

  const lines = text.split('\n');
  const blocks = [];
  let paragraphLines = [];
  let listItems = [];
  let listType = null;
  let mathLines = [];
  let inDisplayMath = false;

  const flushParagraph = () => {
    if (paragraphLines.length) {
      blocks.push({ type: 'paragraph', text: paragraphLines.join(' ') });
      paragraphLines = [];
    }
  };

  const flushList = () => {
    if (listItems.length && listType) {
      blocks.push({ type: 'list', ordered: listType === 'ordered', items: [...listItems] });
      listItems = [];
      listType = null;
    }
  };

  const flushDisplayMath = () => {
    if (mathLines.length) {
      blocks.push({ type: 'displayMath', text: mathLines.join('\n').trim() });
      mathLines = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (!line) {
      flushParagraph();
      if (inDisplayMath) {
        flushDisplayMath();
        inDisplayMath = false;
      }
      continue;
    }

    if (line.startsWith('$$')) {
      flushParagraph();
      flushList();

      const withoutStart = line.replace(/^\$\$/, '').trim();
      if (inDisplayMath) {
        mathLines.push(withoutStart);
        if (line.endsWith('$$')) {
          flushDisplayMath();
          inDisplayMath = false;
        }
      } else {
        inDisplayMath = true;
        if (withoutStart && withoutStart.endsWith('$$')) {
          mathLines.push(withoutStart.replace(/\$\$$/, ''));
          flushDisplayMath();
          inDisplayMath = false;
        } else {
          const inner = withoutStart.replace(/\$\$$/, '').trim();
          if (inner) {
            mathLines.push(inner);
          }
        }
      }
      continue;
    }

    if (inDisplayMath) {
      if (line.endsWith('$$')) {
        const clean = line.replace(/\$\$$/, '').trim();
        if (clean) {
          mathLines.push(clean);
        }
        flushDisplayMath();
        inDisplayMath = false;
      } else {
        mathLines.push(line);
      }
      continue;
    }

    const headingMatch = line.match(/^(#{1,6})\s+(.*)$/);
    if (headingMatch) {
      flushParagraph();
      flushList();
      const level = headingMatch[1].length;
      const text = headingMatch[2].trim();
      blocks.push({ type: 'heading', level, text });
      continue;
    }

    const numberedMatch = line.match(/^(\d+)\.\s+(.*)$/);
    if (numberedMatch) {
      flushParagraph();
      if (listType && listType !== 'ordered') {
        flushList();
      }
      listType = 'ordered';
      listItems.push(numberedMatch[2].trim());
      continue;
    }

    const bulletMatch = line.match(/^[-*]\s+(.*)$/);
    if (bulletMatch) {
      flushParagraph();
      if (listType && listType !== 'bullet') {
        flushList();
      }
      listType = 'bullet';
      listItems.push(bulletMatch[1].trim());
      continue;
    }

    // Keep an ordered/bulleted list together when the model inserts blank
    // lines between items. The list is flushed here when normal paragraph
    // text begins, so separate prose does not inherit list numbering.
    flushList();
    paragraphLines.push(line);
  }

  flushParagraph();
  flushList();
  if (inDisplayMath) {
    flushDisplayMath();
  }

  return blocks;
}

function renderBlock(block, index) {
  switch (block.type) {
    case 'heading': {
      const style = [styles.heading, block.level === 1 && styles.h1, block.level === 2 && styles.h2, block.level >= 3 && styles.h3];
      return (
        <Text key={`heading-${index}`} style={style}>
          {renderInlineFragments(block.text)}
        </Text>
      );
    }
    case 'paragraph':
      return (
        <Text key={`paragraph-${index}`} style={styles.paragraph}>
          {renderInlineFragments(block.text)}
        </Text>
      );
    case 'list':
      return (
        <View key={`list-${index}`} style={styles.listBlock}>
          {block.items.map((item, itemIndex) => (
            <Text key={`item-${index}-${itemIndex}`} style={styles.listItem}>
              <Text style={styles.listBullet}>{block.ordered ? `${itemIndex + 1}. ` : '• '}</Text>
              {renderInlineFragments(item)}
            </Text>
          ))}
        </View>
      );
    case 'displayMath':
      return (
        <Text key={`math-${index}`} style={styles.displayMath}>
          {formatMathText(block.text)}
        </Text>
      );
    default:
      return null;
  }
}

export default function AIAnswerRenderer({ value, style, contentContainerStyle }) {
  const blocks = React.useMemo(() => splitMarkdownBlocks(value), [value]);

  if (!blocks.length) {
    return (
      <Text style={[styles.fallback, style]}>
        {formatMathText(value || 'Response will appear here after analysis.')}
      </Text>
    );
  }

  return (
    <View style={[styles.container, contentContainerStyle]}>
      {blocks.map(renderBlock)}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  fallback: {
    lineHeight: 24,
    color: '#3D3D3D',
  },
  heading: {
    fontWeight: '700',
    color: '#191919',
    marginTop: 10,
    marginBottom: 6,
    lineHeight: 26,
  },
  h1: {
    fontSize: 22,
  },
  h2: {
    fontSize: 19,
  },
  h3: {
    fontSize: 17,
  },
  paragraph: {
    color: '#3D3D3D',
    lineHeight: 24,
    marginBottom: 10,
  },
  listBlock: {
    marginBottom: 10,
  },
  listItem: {
    color: '#3D3D3D',
    lineHeight: 24,
    marginBottom: 4,
  },
  listBullet: {
    fontWeight: '700',
    color: '#191919',
  },
  boldText: {
    fontWeight: '700',
    color: '#1B1B1B',
  },
  text: {
    color: '#3D3D3D',
  },
  inlineMath: {
    color: '#3D3D3D',
    fontWeight: '500',
  },
  displayMath: {
    color: '#1A4A8A',
    fontWeight: '600',
    lineHeight: 26,
    marginTop: 6,
    marginBottom: 10,
  },
});
