import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useLocation, useNavigate } from 'react-router';
import { ArrowRight, Check, Eye, EyeOff, LockKeyhole, Mail, MailCheck } from 'lucide-react';
import type { SignIn } from '@supportflow/contracts';
import { api, explain } from '../../app/client';
import { Logo } from './Landing';

const copy = {
  login: ['Welcome back', 'Log in to your SupportFlow AI workspace.', 'Log in'],
  signup: [
    'Create your account',
    'Start with your work email. Choose a workspace after verification.',
    'Continue with email',
  ],
  verify: [
    'Set your password',
    'Your email will be verified when you continue.',
    'Verify and continue',
  ],
  'forgot-password': [
    'Forgot your password?',
    'Enter your email to request a reset link.',
    'Send reset link',
  ],
  'reset-password': [
    'Choose a new password',
    'This will sign you out on all devices.',
    'Update password',
  ],
};
import { notify } from '../../app/Feedback';
export type Mode = keyof typeof copy;
export function Auth({
  mode,
  onSignIn,
  onReset,
}: {
  mode: Mode;
  onSignIn: (value: SignIn) => void;
  onReset?: () => void;
}) {
  const [title, description, action] = copy[mode];
  const login = mode === 'login',
    signup = mode === 'signup',
    link = mode === 'verify' || mode === 'reset-password';
  const navigate = useNavigate();
  const route = useLocation();
  const [visible, toggle] = useState(false);
  const [sent, setSent] = useState('');
  const [notice, setNotice] = useState('');
  const token = window.location.hash.slice(1);
  const form = useForm({
    resolver: zodResolver(
      z.object({
        name: signup
          ? z.string().trim().min(2, 'Enter your full name.').max(80)
          : z.string().optional(),
        email: link ? z.string().optional() : z.email('Enter a valid email address.'),
        password:
          login || link
            ? z
                .string()
                .min(login ? 1 : 12, login ? 'Enter your password.' : 'Use at least 12 characters.')
                .max(128)
                .regex(/\S/, 'Use at least one non-space character.')
            : z.string().optional(),
      }),
    ),
  });
  const { errors, isSubmitting } = form.formState;
  const submit = form.handleSubmit(async (values) => {
    setNotice('');
    try {
      if (login || mode === 'verify') {
        const signed = await api<SignIn>(
          '/auth/' + mode,
          login
            ? { email: values.email, password: values.password }
            : { token, password: values.password },
          'POST',
          false,
        );
        notify(login ? 'Signed in' : 'Email verified');
        onSignIn(signed);
        navigate('/workspaces', { replace: true });
      } else if (mode === 'reset-password') {
        await api('/auth/reset-password', { token, password: values.password });
        notify('Password updated');
        onReset?.();
        navigate('/login', { replace: true, state: { reset: true } });
      } else {
        await api(
          '/auth/' + (signup ? 'register' : 'forgot-password'),
          signup ? { email: values.email, name: values.name } : { email: values.email },
        );
        notify('Check your inbox for the next step');
        setSent(values.email ?? '');
      }
    } catch (error) {
      notify(explain(error), true);
      setNotice(explain(error));
    }
  });
  return (
    <div className="sf-auth">
      <main>
        <div className="sf-form">
          <Logo />
          {sent ? (
            <>
              <MailCheck size={34} />
              <h1>Check your inbox</h1>
              <p>
                Open the message for <strong>{sent}</strong> to continue. The link is valid for 30
                minutes.
              </p>
              {import.meta.env.DEV && (
                <a className="sf-btn" href="http://127.0.0.1:8025" target="_blank" rel="noreferrer">
                  Open local inbox <ArrowRight size={16} />
                </a>
              )}
              <button className="sf-link" onClick={() => setSent('')}>
                Resend or change email
              </button>
            </>
          ) : (
            <>
              <h1>{title}</h1>
              <p>{description}</p>
              {login && route.state?.reset && (
                <p role="status">Password updated. Sign in to continue.</p>
              )}
              <form onSubmit={submit} noValidate>
                {signup && (
                  <label>
                    Full name
                    <input
                      {...form.register('name')}
                      autoComplete="name"
                      placeholder="Alex Morgan"
                    />
                    <small>{errors.name?.message}</small>
                  </label>
                )}
                {!link && (
                  <label>
                    <span className="sf-field-label"><Mail size={15} /> Work email</span>
                    <input
                      {...form.register('email')}
                      type="email"
                      autoComplete="email"
                      placeholder="you@company.com"
                    />
                    <small>{errors.email?.message}</small>
                  </label>
                )}
                {(login || link) && (
                  <div>
                    <div className="sf-row">
                      <label htmlFor="password"><span className="sf-field-label"><LockKeyhole size={15} /> {login ? 'Password' : 'New password'}</span></label>
                      {login && <Link to="/forgot-password">Forgot password?</Link>}
                    </div>
                    <div className="sf-password">
                      <input
                        id="password"
                        {...form.register('password')}
                        type={visible ? 'text' : 'password'}
                        placeholder={login ? 'Enter your password' : 'At least 12 characters'}
                        autoComplete={login ? 'current-password' : 'new-password'}
                      />
                      <button
                        type="button"
                        aria-label={visible ? 'Hide password' : 'Show password'}
                        onClick={() => toggle(!visible)}
                      >
                        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                    <small>{errors.password?.message}</small>
                  </div>
                )}
                {notice && <div role="alert">{notice}</div>}
                <button className="sf-btn" disabled={isSubmitting}>
                  {isSubmitting ? (
                    <><span className="sf-submit-loader" aria-hidden="true" /> Please wait…</>
                  ) : (
                    <>{action}<ArrowRight size={17} /></>
                  )}
                </button>
              </form>
            </>
          )}
          <div className="sf-switch">
            {login ? 'New to SupportFlow AI? ' : signup ? 'Already have an account? ' : ''}
            <Link to={login || mode === 'verify' ? '/signup' : '/login'}>
              {login
                ? 'Create an account'
                : mode === 'verify'
                  ? 'Request another link'
                  : 'Back to login'}
            </Link>
          </div>
        </div>
      </main>
      <aside>
        <div>
          <div className="sf-kicker">SupportFlow AI</div>
          <h2>
            One team.
            <br />
            <span>One shared workspace.</span>
          </h2>
          <p>Give each business its own space and every teammate the access they need.</p>
          {[
            'Private workspaces for each business',
            'Roles for admins, managers and agents',
            'Control over every signed-in device',
          ].map((text) => (
            <div className="sf-benefit" key={text}>
              <Check size={17} />
              {text}
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}
