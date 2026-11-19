import type { Workspace } from '../../../api/workspace-api'
import { Alert, Button, SearchSelect, Spinner } from '../../../ui'
import './WorkspaceSwitcher.scss'

export type WorkspaceSwitcherProps = {
  workspaces: Workspace[]
  selectedWorkspaceId: string
  loading: boolean
  error?: string
  disabled?: boolean
  onSelect(workspaceId: string): void
  onRetry(): void
}

export function WorkspaceSwitcher({
  workspaces,
  selectedWorkspaceId,
  loading,
  error,
  disabled = false,
  onSelect,
  onRetry,
}: WorkspaceSwitcherProps) {
  const options = workspaces.map((workspace) => ({
    value: workspace.id,
    label: workspace.name,
    group: workspace.type === 'personal' ? 'Personal' : 'Team workspace',
  }))

  return (
    <div className="td-workspace-switcher">
      <label
        className="td-workspace-switcher__label"
        htmlFor="workspace-switcher"
      >
        Workspace
      </label>
      <div className="td-workspace-switcher__control">
        <SearchSelect
          id="workspace-switcher"
          options={options}
          value={selectedWorkspaceId}
          placeholder="Search workspaces"
          disabled={disabled || loading || workspaces.length === 0}
          onValueChange={onSelect}
        />
        {loading && <Spinner size="small" label="Loading workspaces" />}
      </div>
      {error && (
        <Alert variant="error" role="alert" title="Workspaces unavailable">
          <p>{error}</p>
          <Button size="small" variant="secondary" onClick={onRetry}>
            Try again
          </Button>
        </Alert>
      )}
      {!loading && !error && workspaces.length === 0 && (
        <p className="td-workspace-switcher__empty" role="status">
          No workspaces available.
        </p>
      )}
    </div>
  )
}
