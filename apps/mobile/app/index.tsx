import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '../src/auth/context';
import { useWorkspace } from '../src/workspace/context';

export default function IndexRoute() {
  const { status } = useAuth();
  const { ready, project, tenantId } = useWorkspace();

  if (status === 'loading' || !ready) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (status !== 'signed_in') {
    return <Redirect href="/sign-in" />;
  }

  if (project && tenantId) {
    return <Redirect href="/project" />;
  }

  return <Redirect href="/projects" />;
}
