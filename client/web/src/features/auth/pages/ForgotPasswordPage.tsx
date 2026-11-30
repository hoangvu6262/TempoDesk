import { useAppToast } from '../../../app/useAppToast'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { AuthLayout, Button, FormField, Input } from '../../../ui'
import { fieldError, pageError, validateEmail } from '../forms/form-errors'
import { useAuth } from '../state/AuthContext'
import './AuthPages.scss'

export function ForgotPasswordPage() {
  const notify = useAppToast()
  const { api } = useAuth()
  const [email, setEmail] = useState('')
  const [emailError, setEmailError] = useState<string>()
  const [submitting, setSubmitting] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    const nextError = validateEmail(email)
    setEmailError(nextError)
    if (nextError) return

    setSubmitting(true)
    try {
      notify((await api.forgotPassword(email)).message, 'success')
    } catch (error) {
      setEmailError(fieldError(error, 'email'))
      notify(pageError(error, ['email']), 'error')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title="Forgot your password?"
      description="Enter your email and we will send a reset link if the account exists."
      footer={<Link to="/login">Back to sign in</Link>}
    >
      <form
        className="td-auth-form"
        aria-label="Forgot password"
        onSubmit={submit}
      >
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
          Send reset link
        </Button>
      </form>
    </AuthLayout>
  )
}
