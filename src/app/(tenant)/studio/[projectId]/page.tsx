import { StudioEditorPageClient } from '@/components/studio/StudioEditorPageClient'

export default function StudioProjectPage({ params }: { params: { projectId: string } }) {
  return <StudioEditorPageClient projectId={params.projectId} />
}
