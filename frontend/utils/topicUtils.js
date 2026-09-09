const TOPIC_CATEGORY_LABELS = {
  algebra_functions: 'Algebra & Functions',
  geometry_vectors: 'Geometry & Vectors',
  statistics_probability_decision_math: 'Statistics, Probability & Decision Math',
  calculus_motion: 'Calculus & Motion',
  general: 'General',
};

function normalizeString(value) {
  return String(value || '').trim().toLowerCase();
}

export function normalizeTopicCategory(category) {
  const source = normalizeString(category).replace(/[\s,&-]+/g, '_');
  if (!source) return null;

  if (TOPIC_CATEGORY_LABELS[source]) {
    return source;
  }

  if (
    source === 'algebra' ||
    source === 'function' ||
    source === 'functions' ||
    source === 'trigonometry' ||
    source === 'trigonometric_functions'
  ) {
    return 'algebra_functions';
  }

  if (source === 'geometry' || source === 'vectors') return 'geometry_vectors';
  if (source === 'statistics' || source === 'probability') return 'statistics_probability_decision_math';
  if (source === 'calculus') return 'calculus_motion';

  if (
    source.includes('differentiation') ||
    source.includes('integration') ||
    source.includes('kinematic') ||
    source.includes('motion') ||
    source.includes('calculus')
  ) {
    return 'calculus_motion';
  }

  if (
    source.includes('geometry') ||
    source.includes('vector') ||
    source.includes('coordinate') ||
    source.includes('circular_measure') ||
    source.includes('triangle')
  ) {
    return 'geometry_vectors';
  }

  if (
    source.includes('statistics') ||
    source.includes('probability') ||
    source.includes('permutation') ||
    source.includes('combination') ||
    source.includes('index_number') ||
    source.includes('linear_programming') ||
    source.includes('decision')
  ) {
    return 'statistics_probability_decision_math';
  }

  if (
    source.includes('trigon') ||
    source.includes('sin') ||
    source.includes('cos') ||
    source.includes('tan') ||
    source.includes('algebra') ||
    source.includes('function') ||
    source.includes('equation') ||
    source.includes('quadratic') ||
    source.includes('progression') ||
    source.includes('logarithm') ||
    source.includes('linear_law')
  ) {
    return 'algebra_functions';
  }

  return null;
}

function inferTopicCategoryFromText(text) {
  return normalizeTopicCategory(text);
}

export function getTopicCategoryLabel(category) {
  const normalized = normalizeTopicCategory(category);
  return TOPIC_CATEGORY_LABELS[normalized || 'general'] || TOPIC_CATEGORY_LABELS.general;
}

export function getQuizTopicCategory(quiz) {
  const explicitCategory = normalizeTopicCategory(quiz?.category_key || quiz?.category_label);
  if (explicitCategory) {
    return explicitCategory;
  }

  const topicContext = `${quiz?.topic_name || ''} ${quiz?.topic_code || ''}`;
  const fromTopicField = inferTopicCategoryFromText(topicContext);
  if (fromTopicField) {
    return fromTopicField;
  }

  const textContext = `${quiz?.title || ''} ${quiz?.description || ''}`;
  const fromText = inferTopicCategoryFromText(textContext);
  return fromText || 'general';
}

export function getQuizTopicLabel(quiz) {
  const rawTopicName = String(quiz?.topic_name || '').trim();
  if (rawTopicName) {
    const normalized = inferTopicCategoryFromText(rawTopicName);
    return normalized ? getTopicCategoryLabel(normalized) : rawTopicName;
  }

  return getTopicCategoryLabel(getQuizTopicCategory(quiz));
}