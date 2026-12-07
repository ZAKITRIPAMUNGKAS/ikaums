import { ServerProtectedRoute } from '@/components/ProtectedRouteGate';
import { getPublicCmsData } from '@/lib/cms-store';

export default function MemberAppPage() {
  return (
    <ServerProtectedRoute
      variant="member"
      requiredRole="member"
      renderAuthorized={async () => {
        const [cmsData, { default: MemberProfileClient }] = await Promise.all([
          getPublicCmsData(),
          import('./MemberProfileClient'),
        ]);
        return <MemberProfileClient initialAgendas={cmsData.agendas || []} />;
      }}
    />
  );
}
