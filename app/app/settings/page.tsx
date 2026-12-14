import { Workspace } from '@/components/workspace'
import { WorkspaceSettings } from '@/components/workspace-settings'

export const dynamic = 'force-dynamic'

export default function SettingsPage() {
  return <Workspace initialTab="settings" />
}
