import { Platform } from 'react-native';

function safeJsonParse(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function buildApiUrl(apiBaseUrl, path) {
  const base = String(apiBaseUrl || '').trim().replace(/\/+$/, '');
  const suffix = String(path || '').trim();
  if (!suffix) return base;
  if (suffix.startsWith('/')) {
    return `${base}${suffix}`;
  }
  return `${base}/${suffix}`;
}

export function resolveBackendResourceUrl(path, apiBaseUrl) {
  const value = String(path || '').trim();
  if (!value) return '';

  const lower = value.toLowerCase();
  if (lower.startsWith('http://') || lower.startsWith('https://')) {
    return value;
  }

  if (value.startsWith('/')) {
    return buildApiUrl(apiBaseUrl, value);
  }

  return value;
}

export async function uploadResourceFile({ asset, apiBaseUrl, token }) {
  if (!asset?.uri) {
    throw new Error('No file selected for upload');
  }

  const formData = new FormData();
  const fileName = String(asset.name || `resource-${Date.now()}.pdf`);
  const mimeType = String(asset.mimeType || 'application/pdf');

  if (Platform.OS === 'web') {
    if (typeof File !== 'undefined' && asset.file instanceof File) {
      formData.append('file', asset.file, fileName);
    } else {
      const response = await fetch(asset.uri);
      const blob = await response.blob();
      formData.append('file', blob, fileName);
    }
  } else {
    formData.append('file', {
      uri: asset.uri,
      name: fileName,
      type: mimeType,
    });
  }

  const headers = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(buildApiUrl(apiBaseUrl, '/teachers/resources/upload'), {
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

  const payload = parsed || {};
  const filePath = payload.file_path || null;
  if (!filePath) {
    throw new Error('Upload endpoint did not return file metadata');
  }

  return {
    file_path: String(filePath),
    original_filename: String(payload.original_filename || fileName),
    mime_type: String(payload.mime_type || mimeType),
    file_size: Number(payload.file_size || 0),
  };
}
