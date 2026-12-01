import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import {
  createWorkspaceApi,
  type InvitationOnboarding,
} from '../../../api/workspace-api'
import { useAppToast } from '../../../app/useAppToast'
import { ApiError, useApiRuntime } from '../../../lib/api'
import {
  Alert,
  Button,
  FormField,
  Input,
  PasswordInput,
  Skeleton,
} from '../../../ui'
import {
  fieldError,
  pageError,
  validateConfirmation,
  validatePassword,
} from '../../auth/forms/form-errors'
import { useAuth } from '../../auth/state/AuthContext'
import { workspaceRequestError } from '../workspace-errors'
import './WorkspacePages.scss'

const invitePath = '/accept-invitation'
const signInPath = '/login?returnTo=%2Faccept-invitation'
const unavailable = 'This invitation is invalid or no longer active.'

type Lookup =
  | { key: string; invitation: InvitationOnboarding }
  | { key: string; error: string; retry: boolean }

export function AcceptInvitationPage() {
  const notify = useAppToast()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { client } = useApiRuntime()
  const { api: auth, status, retrySession, logoutLocal } = useAuth()
  const api = useMemo(() => createWorkspaceApi(client), [client])
  const token = searchParams.get('token')
  const [attempt, setAttempt] = useState(0)
  const [lookup, setLookup] = useState<Lookup>()
  const [busy, setBusy] = useState(false)
  const key = JSON.stringify([token, status, attempt])
  const current = lookup?.key === key ? lookup : undefined
  const invitation =
    current && 'invitation' in current ? current.invitation : undefined
  const refresh = () => setAttempt((value) => value + 1)

  useEffect(() => {
    if (status === 'initializing' || status === 'unavailable') return

    const controller = new AbortController()
    const request =
      token === null
        ? api.resumeInvitation(controller.signal)
        : api.startInvitation(token, controller.signal)
    void request.then(
      (value) => {
        if (controller.signal.aborted) return
        if (token !== null) {
          void navigate(invitePath, { replace: true })
        } else {
          setLookup({ key, invitation: value })
        }
      },
      (error: unknown) => {
        if (controller.signal.aborted) return
        const inactive = error instanceof ApiError && error.status === 404
        setLookup({
          key,
          error: inactive
            ? unavailable
            : workspaceRequestError(error, 'Unable to load the invitation.'),
          retry: !inactive,
        })
      },
    )
    return () => controller.abort()
  }, [api, key, navigate, status, token])

  async function run(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    try {
      await action()
    } catch (error) {
      notify(
        workspaceRequestError(
          error,
          'Unable to complete the invitation. Please try again.',
        ),
        'error',
      )
      if (
        error instanceof ApiError &&
        (error.status === 400 || error.status === 404 || error.status === 409)
      )
        refresh()
    } finally {
      setBusy(false)
    }
  }

  const title =
    invitation?.step === 'verify' ? 'Verify your email' : 'Join this workspace'
  return (
    <main className="td-invitation-page" id="main">
      <section
        className="td-workspace-page td-invitation-page__card"
        aria-labelledby="invitation-heading"
      >
        <p className="td-workspace-page__eyebrow">Workspace invitation</p>
        <h1 id="invitation-heading">{title}</h1>
        {status === 'unavailable' ? (
          <div className="td-invitation-page__actions">
            <Alert variant="error" role="alert">
              Unable to check your sign-in session.
            </Alert>
            <Button onClick={() => void retrySession()}>Try again</Button>
          </div>
        ) : !current ? (
          <Skeleton label="Loading invitation" layout="line" />
        ) : 'error' in current ? (
          <div className="td-invitation-page__actions">
            <Alert variant="error" role="alert">
              {current.error}
            </Alert>
            {current.retry && <Button onClick={refresh}>Try again</Button>}
          </div>
        ) : (
          <>
            <p className="td-workspace-page__intro">
              You were invited to{' '}
              <strong>{current.invitation.workspaceName}</strong>.
            </p>
            {current.invitation.step === 'register' ? (
              <InvitationRegistration
                key={current.invitation.contextId}
                email={current.invitation.email}
                onRegister={async (password) => {
                  await api.registerFromInvitation(
                    password,
                    current.invitation.contextId,
                  )
                  refresh()
                }}
                onUnavailable={refresh}
              />
            ) : (
              <div className="td-invitation-page__actions">
                {current.invitation.step === 'verify' && (
                  <>
                    <p>
                      Check <strong>{current.invitation.email}</strong> for a
                      verification link, then sign in to continue.
                    </p>
                    <Link to={signInPath}>Sign in</Link>
                    <Button
                      variant="secondary"
                      loading={busy}
                      onClick={() =>
                        void run(async () => {
                          const result = await auth.resendVerification(
                            current.invitation.email,
                          )
                          notify(result.message, 'success')
                        })
                      }
                    >
                      Resend verification
                    </Button>
                  </>
                )}
                {current.invitation.step === 'signIn' && (
                  <p>
                    Sign in as <strong>{current.invitation.email}</strong> to
                    continue. <Link to={signInPath}>Sign in</Link>
                  </p>
                )}
                {current.invitation.step === 'switchAccount' && (
                  <>
                    <Alert variant="warning">
                      This invitation is for{' '}
                      <strong>{current.invitation.email}</strong>. Switch
                      accounts to continue.
                    </Alert>
                    <Button
                      loading={busy}
                      onClick={() =>
                        void run(async () => {
                          await client.post('/api/auth/logout')
                          logoutLocal()
                        })
                      }
                    >
                      Switch accounts
                    </Button>
                  </>
                )}
                {current.invitation.step === 'accept' && (
                  <Button
                    loading={busy}
                    onClick={() =>
                      void run(async () => {
                        await api.acceptInvitation(
                          undefined,
                          current.invitation.contextId,
                        )
                        notify('Invitation accepted.', 'success')
                        void navigate('/app', { replace: true })
                      })
                    }
                  >
                    Accept invitation
                  </Button>
                )}
              </div>
            )}
          </>
        )}
      </section>
    </main>
  )
}

function InvitationRegistration({
  email,
  onRegister,
  onUnavailable,
}: {
  email: string
  onRegister: (password: string) => Promise<void>
  onUnavailable: () => void
}) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<{
    password?: string
    confirm?: string
    form?: string
  }>({})
  const [submitting, setSubmitting] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (submitting) return
    const next = {
      password: validatePassword(password),
      confirm: validateConfirmation(password, confirm),
    }
    setErrors(next)
    if (next.password || next.confirm) return
    setSubmitting(true)
    try {
      await onRegister(password)
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.status === 404 || error.status === 403 || error.status === 409)
      ) {
        onUnavailable()
      } else {
        setErrors({
          password: fieldError(error, 'password'),
          form: pageError(error, ['password']),
        })
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form
      className="td-invitation-page__actions"
      aria-label="Create your account"
      noValidate
      onSubmit={(event) => void submit(event)}
    >
      {errors.form && (
        <Alert variant="error" role="alert">
          {errors.form}
        </Alert>
      )}
      <FormField label="Email">
        {(props) => (
          <Input
            {...props}
            type="email"
            value={email}
            readOnly
            autoComplete="email"
          />
        )}
      </FormField>
      <FormField label="Password" error={errors.password} required>
        {(props) => (
          <PasswordInput
            {...props}
            value={password}
            maxLength={1024}
            disabled={submitting}
            autoComplete="new-password"
            onChange={(event) => setPassword(event.target.value)}
          />
        )}
      </FormField>
      <FormField label="Confirm password" error={errors.confirm} required>
        {(props) => (
          <PasswordInput
            {...props}
            value={confirm}
            maxLength={1024}
            disabled={submitting}
            autoComplete="new-password"
            onChange={(event) => setConfirm(event.target.value)}
          />
        )}
      </FormField>
      <Button type="submit" fullWidth loading={submitting}>
        Create account
      </Button>
    </form>
  )
}
