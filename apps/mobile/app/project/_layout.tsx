import { Redirect, Stack } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '../../src/auth/context';
import { SyncProvider } from '../../src/sync/context';
import { useWorkspace } from '../../src/workspace/context';

export default function ProjectLayout() {
  const { status } = useAuth();
  const { ready, tenantId, project } = useWorkspace();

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

  if (!tenantId || !project) {
    return <Redirect href="/projects" />;
  }

  return (
    <SyncProvider tenantId={tenantId} projectId={project.id}>
      <Stack screenOptions={{ headerShown: false }} />
    </SyncProvider>
  );
}
