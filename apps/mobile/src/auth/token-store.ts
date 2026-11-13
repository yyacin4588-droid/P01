import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const TOKEN_KEY = 'p01.mobile.session.token';
const FALLBACK_KEY = 'p01.mobile.session.token.fallback';

let secureStoreAvailable: boolean | null = null;

async function useSecureStore(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return false;
  }
  if (secureStoreAvailable === null) {
    try {
      secureStoreAvailable = await SecureStore.isAvailableAsync();
    } catch {
      secureStoreAvailable = false;
    }
  }
  return secureStoreAvailable;
}

export async function loadSessionToken(): Promise<string | null> {
  if (await useSecureStore()) {
    try {
      return await SecureStore.getItemAsync(TOKEN_KEY);
    } catch {
      return null;
    }
  }
  return AsyncStorage.getItem(FALLBACK_KEY);
}

export async function saveSessionToken(token: string): Promise<void> {
  if (await useSecureStore()) {
    await SecureStore.setItemAsync(TOKEN_KEY, token, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
    return;
  }
  await AsyncStorage.setItem(FALLBACK_KEY, token);
}

export async function clearSessionToken(): Promise<void> {
  if (await useSecureStore()) {
    try {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
    } catch {
      // The token may not exist yet.
    }
    return;
  }
  await AsyncStorage.removeItem(FALLBACK_KEY);
}
