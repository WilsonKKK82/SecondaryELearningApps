import { BarChart3, Circle, FunctionSquare, Triangle } from 'lucide-react-native';
import { getQuizTopicCategory, normalizeTopicCategory } from './topicUtils';

const TOPIC_ICON_MAP = {
  algebra_functions: FunctionSquare,
  geometry_vectors: Triangle,
  statistics_probability_decision_math: BarChart3,
  calculus_motion: Circle,
  algebra: FunctionSquare,
  geometry: Triangle,
  trigonometry: Circle,
  statistics: BarChart3,
  general: FunctionSquare,
};

export function getTopicIconComponent(category) {
  return TOPIC_ICON_MAP[String(category || '').toLowerCase()] || FunctionSquare;
}

export function getTopicCategoryFromTopic(topic) {
  const explicitCategory = normalizeTopicCategory(topic?.category_key || topic?.category_label);
  if (explicitCategory) {
    return explicitCategory;
  }

  return getQuizTopicCategory({
    category_key: topic?.category_key,
    category_label: topic?.category_label,
    topic_name: topic?.topic_name || topic?.name || '',
    topic_code: topic?.topic_code || topic?.code || '',
  });
}
