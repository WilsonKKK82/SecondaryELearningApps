import { Platform } from 'react-native';
import { File } from 'expo-file-system';

function safeJsonParse(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function buildApiUrl(apiBaseUrl, path) {
  const base = String(apiBaseUrl || '').trim().replace(/\/$/, '');
  const suffix = String(path || '').trim();
  if (!suffix) return base;
  if (suffix.startsWith('/')) {
    return `${base}${suffix}`;
  }
  return `${base}/${suffix}`;
}

export async function uploadImageAsset({ asset, apiBaseUrl, token }) {
  if (!asset?.uri) {
    return null;
  }

  const formData = new FormData();
  const fallbackName = `image-${Date.now()}.jpg`;
  const fileName = asset.fileName || fallbackName;
  const mimeType = asset.mimeType || 'image/jpeg';

  if (Platform.OS === 'web') {
    const response = await fetch(asset.uri);
    const blob = await response.blob();
    formData.append('file', blob, fileName);
  } else {
    formData.append('file', new File(asset.uri));
  }

  const headers = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(buildApiUrl(apiBaseUrl, '/uploads/images'), {
    method: 'POST',
    headers,
    body: formData,
  });

  const text = await response.text();
  const parsed = safeJsonParse(text);
  if (!response.ok) {
    const detail = parsed?.detail || text || `HTTP ${response.status}`;
    throw new Error(String(detail));
  }

  const path = parsed?.path || parsed?.url || null;
  if (!path) {
    throw new Error('Upload endpoint did not return an image path');
  }
  return path;
}

export function resolveBackendImageUrl(imageUrl, apiBaseUrl) {
  if (!imageUrl) return '';
  const value = String(imageUrl).trim();
  if (!value) return '';

  const lowerValue = value.toLowerCase();
  if (
    lowerValue.startsWith('http://') ||
    lowerValue.startsWith('https://') ||
    lowerValue.startsWith('data:') ||
    lowerValue.startsWith('file://')
  ) {
    return value;
  }

  if (value.startsWith('/')) {
    return buildApiUrl(apiBaseUrl, value);
  }

  return value;
}
