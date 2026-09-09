export function getOptionId(option, index) {
  if (typeof option === 'string') return String.fromCharCode(65 + index);
  return String(option?.id || String.fromCharCode(65 + index));
}

export function getOptionText(option) {
  if (typeof option === 'string') return option;
  return String(option?.text || option?.label || '');
}
