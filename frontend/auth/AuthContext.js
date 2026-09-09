import React, { createContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import Constants from 'expo-constants';

export const AuthContext = createContext();

function inferExpoLanBackendUrl() {
  const hostUri =
    Constants?.expoConfig?.hostUri ||
    Constants?.manifest2?.extra?.expoClient?.hostUri ||
    Constants?.manifest?.debuggerHost ||
    Constants?.expoGoConfig?.debuggerHost;

  if (!hostUri || typeof hostUri !== 'string') return null;
  const host = hostUri.split(':')[0];
  if (!host) return null;

  return `http://${host}:8000`;
}

function normalizeBaseUrl(url) {
  return String(url || '').replace(/\/+$/, '');
}

function parseUrl(value) {
  if (!value || typeof URL !== 'function') return null;
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

function isLoopbackHost(hostname) {
  const normalized = String(hostname || '').toLowerCase();
  return normalized === 'localhost' || normalized === '127.0.0.1' || normalized === '::1';
}

function withDefaultBackendPort(url) {
  const parsed = parseUrl(url);
  if (!parsed) return normalizeBaseUrl(url);

  if (!parsed.port) {
    parsed.port = '8000';
  }

  return normalizeBaseUrl(parsed.toString());
}

function inferWebBackendUrl() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;

  const host = window.location?.hostname;
  if (!host) return null;

  return `http://${host}:8000`;
}

function resolveApiBaseUrl() {
  const envBaseUrl = normalizeBaseUrl(process.env.EXPO_PUBLIC_API_BASE_URL);
  const inferredNetworkBaseUrl = inferWebBackendUrl() || inferExpoLanBackendUrl();
  const fallbackBaseUrl = Platform.OS === 'android' ? 'http://10.0.2.2:8000' : 'http://127.0.0.1:8000';

  if (!envBaseUrl) {
    return withDefaultBackendPort(inferredNetworkBaseUrl || fallbackBaseUrl);
  }

  const parsedEnv = parseUrl(envBaseUrl);
  const parsedInferred = parseUrl(inferredNetworkBaseUrl);

  if (
    parsedEnv &&
    parsedInferred &&
    isLoopbackHost(parsedEnv.hostname) &&
    !isLoopbackHost(parsedInferred.hostname)
  ) {
    return withDefaultBackendPort(inferredNetworkBaseUrl);
  }

  return withDefaultBackendPort(envBaseUrl);
}

const BASE_URL = resolveApiBaseUrl();

function parseErrorDetail(data, fallback) {
  if (!data) return fallback;
  if (typeof data === 'string') return data;
  if (typeof data.detail === 'string') return data.detail;
  return fallback;
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [isAuthReady, setIsAuthReady] = useState(false);

  async function request(path, options = {}) {
    try {
      const res = await fetch(`${BASE_URL}${path}`, options);
      const text = await res.text();
      let data = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = { detail: text || `HTTP ${res.status}` };
      }
      return { ok: res.ok, status: res.status, data };
    } catch (error) {
      return {
        ok: false,
        status: 0,
        data: {
          detail: 'Cannot reach backend. Check API URL, backend server, and network/firewall.',
        },
        error,
      };
    }
  }

  useEffect(() => {
    (async () => {
      try {
        const t = await AsyncStorage.getItem('token');
        if (t) {
          setToken(t);
          await fetchMe(t);
        }
      } catch (err) {
        console.warn('AuthProvider init error', err);
      } finally {
        setIsAuthReady(true);
      }
    })();
  }, []);

  async function saveToken(t) {
    setToken(t);
    await AsyncStorage.setItem('token', t);
    return fetchMe(t);
  }

  async function fetchMe(t = token) {
    if (!t) {
      setUser(null);
      return { ok: false, status: 0, data: null };
    }

    const response = await request('/auth/me', {
      headers: { Authorization: `Bearer ${t}` },
    });

    if (response.ok) {
      setUser(response.data);
      return response;
    }

    // Clear local auth only for invalid credentials; keep token for transient network issues.
    if (response.status === 401) {
      setUser(null);
      setToken(null);
      await AsyncStorage.removeItem('token');
    }

    return response;
  }

  async function login(email, password, expectedRole) {
    const res = await request('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    if (!res.ok) return { ok: false, data: res.data, status: res.status };

    const tokenValue = res.data?.access_token || res.data?.token;
    if (!tokenValue) {
      return {
        ok: false,
        status: res.status,
        data: { detail: 'Login succeeded but access token was missing in response.' },
      };
    }

    const meResult = await saveToken(tokenValue);
    if (!meResult.ok) {
      return {
        ok: false,
        status: meResult.status,
        data: {
          detail: parseErrorDetail(meResult.data, 'Login succeeded, but failed to fetch user profile.'),
        },
      };
    }

    if (expectedRole && String(meResult.data?.role || '').toLowerCase() !== String(expectedRole).toLowerCase()) {
      await logout();
      return {
        ok: false,
        status: 403,
        data: { detail: `This account is ${meResult.data?.role || 'unknown'}, not ${expectedRole}.` },
      };
    }

    return { ok: true, data: { access_token: tokenValue, user: meResult.data }, status: res.status };
  }

  async function registerAccount(path, payload, fallbackMessage) {
    const res = await request(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) return { ok: false, data: res.data, status: res.status };

    const tokenValue = res.data?.access_token || res.data?.token;
    if (!tokenValue) {
      return {
        ok: false,
        status: res.status,
        data: { detail: fallbackMessage },
      };
    }

    const meResult = await saveToken(tokenValue);
    if (!meResult.ok) {
      return {
        ok: false,
        status: meResult.status,
        data: {
          detail: parseErrorDetail(meResult.data, 'Registered, but failed to fetch user profile.'),
        },
      };
    }

    return { ok: true, data: { access_token: tokenValue, user: meResult.data }, status: res.status };
  }

  async function registerStudent(fullName, email, password, referralCode = null) {
    return registerAccount(
      '/auth/register/student',
      {
        full_name: fullName,
        email,
        password,
        referral_code: referralCode,
      },
      'Registration succeeded but access token was missing in response.'
    );
  }

  async function registerTeacher(fullName, email, password) {
    return registerAccount(
      '/auth/register/teacher',
      {
        full_name: fullName,
        email,
        password,
      },
      'Teacher registration succeeded but access token was missing in response.'
    );
  }

  async function completeProfile(full_name) {
    const res = await request('/auth/complete-profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ full_name }),
    });

    if (res.ok) {
      setUser(res.data);
      return { ok: true, data: res.data, status: res.status };
    }

    return { ok: false, data: res.data, status: res.status };
  }

  async function updateProfile(name) {
    const res = await request('/students/me/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name }),
    });

    if (!res.ok) return { ok: false, data: res.data, status: res.status };

    // Re-read the authenticated user so every screen receives the canonical profile.
    const refreshed = await fetchMe();
    if (!refreshed.ok) {
      const updatedName = res.data?.name || res.data?.full_name || name;
      setUser((currentUser) =>
        currentUser ? { ...currentUser, full_name: updatedName } : currentUser
      );
      return { ok: true, data: { ...(res.data || {}), full_name: updatedName }, status: res.status };
    }

    return { ok: true, data: refreshed.data, status: res.status };
  }

  async function updatePassword(currentPassword, newPassword) {
    const res = await request('/students/me/password', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
    });

    return { ok: res.ok, data: res.data, status: res.status };
  }

  async function pingBackend() {
    const res = await request('/auth/me', { method: 'GET' });
    return {
      ok: res.status !== 0,
      status: res.status,
      data: res.data,
    };
  }

  async function logout() {
    setToken(null);
    setUser(null);
    await AsyncStorage.removeItem('token');
  }

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        isAuthReady,
        apiBaseUrl: BASE_URL,
        login,
        registerStudent,
        registerTeacher,
        completeProfile,
        updateProfile,
        updatePassword,
        logout,
        fetchMe,
        pingBackend,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
