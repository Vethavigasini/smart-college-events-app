import { Platform } from 'react-native';
import Constants from 'expo-constants';

function resolveApiUrl(): string {
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL;
  }

  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') {
      const host = window.location.hostname;
      if (host === 'localhost' || host === '127.0.0.1') {
        return `http://${host}:5005/api`;
      }
    }
    return 'https://smart-events-backend.onrender.com/api';
  }

  // On Expo Go / physical devices, extract the Metro bundler's LAN IP so mobile never uses localhost
  const hostUri =
    Constants.expoConfig?.hostUri ||
    (Constants as any).manifest2?.extra?.expoGo?.debuggerHost ||
    (Constants as any).manifest?.debuggerHost;

  if (typeof hostUri === 'string' && hostUri.length > 0) {
    const lanHost = hostUri.split(':')[0];
    if (lanHost && lanHost !== 'localhost' && lanHost !== '127.0.0.1') {
      return `http://${lanHost}:5005/api`;
    }
  }

  return 'https://smart-events-backend.onrender.com/api';
}

export const API_URL = resolveApiUrl();
