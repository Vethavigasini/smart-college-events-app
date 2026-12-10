import { Stack, Redirect, type Href } from 'expo-router';
import { View, ActivityIndicator } from 'react-native';
import { useAuth, getDashboardRoute } from '../../context/AuthContext';
import { Colors } from '../../constants/Colors';

export default function FacultyLayout() {
  const { isAuthenticated, isLoading, user } = useAuth();

  if (isLoading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.background }}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (!isAuthenticated) {
    return <Redirect href="/(auth)/login" />;
  }

  if (user?.role !== 'faculty') {
    return <Redirect href={getDashboardRoute(user?.role) as Href} />;
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}
