import { useAppToast } from '../../../app/useAppToast'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import {
  Alert,
  AuthLayout,
  Button,
  FormField,
  Input,
  Skeleton,
} from '../../../ui'
import { fieldError, pageError, validateEmail } from '../forms/form-errors'
import { useAuth } from '../state/AuthContext'
import { createWorkspaceApi } from '../../../api/workspace-api'
import { useApiRuntime } from '../../../lib/api'
import './AuthPages.scss'

type VerificationState = 'pending' | 'success' | 'error'

export function VerifyEmailPage() {
  const notify = useAppToast()
  const { api } = useAuth()
  const { client } = useApiRuntime()
  const workspaceApi = useMemo(() => createWorkspaceApi(client), [client])
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token')
  const validToken = Boolean(token && token.length <= 512)
  const started = useRef(false)
  const [state, setState] = useState<VerificationState>('pending')
  const [signInPath, setSignInPath] = useState('/login')
  const [requestError, setRequestError] = useState<string>()
  const [email, setEmail] = useState('')
  const [emailError, setEmailError] = useState<string>()
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!validToken || started.current || !token) return
    started.current = true
    void api
      .verifyEmail(token)
      .then(async () => {
        const pending = await workspaceApi.resumeInvitation().catch(() => null)
        if (pending) setSignInPath('/login?returnTo=%2Faccept-invitation')
        notify('Your email address is ready to use.', 'success')
        setState('success')
      })
      .catch((error: unknown) => {
        setRequestError(fieldError(error, 'token') ?? pageError(error, []))
        setState('error')
      })
  }, [api, notify, token, validToken, workspaceApi])

  async function resend(event: FormEvent) {
    event.preventDefault()
    const nextError = validateEmail(email)
    setEmailError(nextError)
    if (nextError) return
    setSubmitting(true)
    try {
      notify((await api.resendVerification(email)).message, 'success')
      setRequestError(undefined)
    } catch (error) {
      setEmailError(fieldError(error, 'email'))
      notify(pageError(error, ['email']), 'error')
    } finally {
      setSubmitting(false)
    }
  }

  if (state === 'pending' && validToken) {
    return (
      <AuthLayout title="Verify your email">
        <Skeleton label="Verifying your email" layout="line" />
      </AuthLayout>
    )
  }

  if (state === 'success') {
    return (
      <AuthLayout title="Email verified">
        <p>
          <Link to={signInPath}>Sign in</Link>
        </p>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title="We could not verify your email"
      description="Request a new link below."
      footer={<Link to="/login">Back to sign in</Link>}
    >
      <form
        className="td-auth-form"
        aria-label="Resend verification"
        onSubmit={resend}
      >
        {(requestError || !validToken) && (
          <Alert role="alert" variant="error">
            {requestError ?? 'The verification link is invalid or expired.'}
          </Alert>
        )}
        <FormField label="Email" error={emailError} required>
          {(props) => (
            <Input
              {...props}
              autoComplete="email"
              disabled={submitting}
              maxLength={256}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          )}
        </FormField>
        <Button type="submit" fullWidth loading={submitting}>
          Resend verification
        </Button>
      </form>
    </AuthLayout>
  )
}
