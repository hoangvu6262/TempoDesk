import { useAppToast } from '../../../app/useAppToast'
import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { createWorkspaceApi } from '../../../api/workspace-api'
import { ApiError, useApiRuntime } from '../../../lib/api'
import { Alert, Button } from '../../../ui'
import { workspaceRequestError } from '../workspace-errors'
import './WorkspacePages.scss'

const INVALID_INVITATION_MESSAGE =
  'This invitation is invalid or no longer active.'

export function AcceptInvitationPage() {
  const notify = useAppToast()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { client } = useApiRuntime()
  const api = useMemo(() => createWorkspaceApi(client), [client])
  const token = searchParams.get('token')
  const [submitting, setSubmitting] = useState(false)

  async function acceptInvitation() {
    if (!token) return
    setSubmitting(true)
    try {
      await api.acceptInvitation(token)
      notify('Invitation accepted.', 'success')
      navigate('/app', { replace: true })
    } catch (requestError) {
      if (requestError instanceof ApiError) {
        if (requestError.status === 400) {
          notify(INVALID_INVITATION_MESSAGE, 'error')
        } else if (requestError.status === 403) {
          notify(
            'You do not have permission to accept this invitation.',
            'error',
          )
        } else if (requestError.status === 409) {
          notify(
            'The invitation conflicts with the current workspace state.',
            'error',
          )
        } else {
          notify(
            workspaceRequestError(
              requestError,
              'Unable to accept the invitation. Please try again.',
            ),
            'error',
          )
        }
      } else {
        notify('Unable to accept the invitation. Please try again.', 'error')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="td-invitation-page" id="main">
      <section
        className="td-workspace-page td-invitation-page__card"
        aria-labelledby="invitation-heading"
      >
        <p className="td-workspace-page__eyebrow">Workspace invitation</p>
        <h1 id="invitation-heading">Join this workspace</h1>
        <p className="td-workspace-page__intro">
          Accept the invitation to add this Team Workspace to your account.
        </p>
        {!token ? (
          <Alert variant="error" role="alert">
            {INVALID_INVITATION_MESSAGE}
          </Alert>
        ) : (
          <div className="td-invitation-page__actions">
            <Button
              loading={submitting}
              onClick={() => void acceptInvitation()}
            >
              Accept invitation
            </Button>
          </div>
        )}
      </section>
    </main>
  )
}
