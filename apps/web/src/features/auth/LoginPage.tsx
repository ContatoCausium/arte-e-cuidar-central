import { ArrowRight, Eye, EyeSlash, LockKey } from '@phosphor-icons/react';
import { useId, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import logo from '../../assets/arte-e-cuidar-horizontal.svg';
import { LabBar } from '../../components/LabBar';
import { ROLE_LABEL, type User } from '../../domain/access';
import { useAuth } from '../../state/auth';
import { DEMO_USERS } from '../../state/demoUsers';

const home = (u: User) => (u.role === 'operador' ? '/central' : '/');

export function LoginPage() {
  const { user, signIn, signInAs } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  const [mode, setMode] = useState<'signin' | 'reset' | 'reset-sent'>('signin');

  if (user) return <Navigate to={from ?? home(user)} replace />;

  const enter = (u: User) => navigate(from ?? home(u), { replace: true });

  return (
    <div className="auth">
      <LabBar />
      <main className="auth__main" id="main">
        <div className="auth__col">
          <img className="auth__logo" src={logo} alt="Arte & Cuidar" width={176} height={47} />
          {mode === 'signin' && <SignInForm onSignIn={signIn} onDone={(email) => enter(DEMO_USERS.find((u) => u.email === email.trim().toLowerCase())!)} onForgot={() => setMode('reset')} />}
          {mode !== 'signin' && <ResetForm sent={mode === 'reset-sent'} onSent={() => setMode('reset-sent')} onBack={() => setMode('signin')} />}

          {mode === 'signin' && (
            <section className="auth__demo" aria-labelledby="demo-title">
              <div className="auth__demo-head">
                <h2 id="demo-title" className="section-title">Perfis de laboratório</h2>
                <p className="small">Entram direto, sem senha. Cada perfil vê o que o papel permite.</p>
              </div>
              <ul>
                {DEMO_USERS.map((u) => (
                  <li key={u.id}>
                    <button type="button" className="auth__profile" onClick={() => { signInAs(u.id); enter(u); }}>
                      <span className="auth__initials" aria-hidden="true">{u.name.split(' ').map((p) => p[0]).join('')}</span>
                      <span className="auth__who">
                        <strong>{u.name}</strong>
                        <span>{ROLE_LABEL[u.role]}{u.unitIds ? ' · Unidade Norte' : ''}</span>
                      </span>
                      <ArrowRight size={16} aria-hidden="true" className="auth__go" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </main>
      <footer className="auth__foot">
        <span>Acesso somente por convite do administrador. Não há cadastro público.</span>
        <span>A IA sugere eventos; a validação final é sempre humana.</span>
      </footer>
    </div>
  );
}

function SignInForm({ onSignIn, onDone, onForgot }: {
  onSignIn: ReturnType<typeof useAuth>['signIn'];
  onDone: (email: string) => void;
  onForgot: () => void;
}) {
  const id = useId();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [caps, setCaps] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErr, setFieldErr] = useState<{ email?: string; password?: string }>({});
  const emailRef = useRef<HTMLInputElement>(null);
  const passRef = useRef<HTMLInputElement>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const fe: typeof fieldErr = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) fe.email = 'Informe um e-mail válido.';
    if (!password) fe.password = 'Informe a senha.';
    setFieldErr(fe);
    setError(null);
    if (fe.email) return emailRef.current?.focus();
    if (fe.password) return passRef.current?.focus();
    setBusy(true);
    const res = await onSignIn(email, password);
    setBusy(false);
    if (res.ok) return onDone(email);
    setError(res.error);
    setPassword('');
    passRef.current?.focus();
  }

  const capsCheck = (e: React.KeyboardEvent) => setCaps(e.getModifierState?.('CapsLock') ?? false);

  return (
    <form className="auth__form" onSubmit={submit} noValidate aria-labelledby={`${id}-t`}>
      <div>
        <h1 id={`${id}-t`} className="auth__title">Entrar na Central</h1>
        <p className="auth__sub">Use o e-mail do seu convite.</p>
      </div>
      {error && <p className="form-error" role="alert"><LockKey size={16} weight="fill" aria-hidden="true" />{error}</p>}
      <div className="field">
        <label htmlFor={`${id}-e`}>E-mail</label>
        <input
          ref={emailRef} id={`${id}-e`} className="input input--lg" type="email" autoComplete="username" inputMode="email"
          value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!fieldErr.email}
          aria-describedby={fieldErr.email ? `${id}-ee` : undefined}
        />
        {fieldErr.email && <p className="field__error" id={`${id}-ee`}>{fieldErr.email}</p>}
      </div>
      <div className="field">
        <div className="field__row">
          <label htmlFor={`${id}-p`}>Senha</label>
          <button type="button" className="link" onClick={onForgot}>Esqueci a senha</button>
        </div>
        <div className="input-wrap">
          <input
            ref={passRef} id={`${id}-p`} className="input input--lg" type={show ? 'text' : 'password'} autoComplete="current-password"
            value={password} onChange={(e) => setPassword(e.target.value)} onKeyUp={capsCheck} onKeyDown={capsCheck}
            aria-invalid={!!fieldErr.password} aria-describedby={[fieldErr.password && `${id}-pe`, caps && `${id}-caps`].filter(Boolean).join(' ') || undefined}
          />
          <button type="button" className="input-wrap__btn" onClick={() => setShow((s) => !s)} aria-label={show ? 'Ocultar senha' : 'Mostrar senha'} aria-pressed={show}>
            {show ? <EyeSlash size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        </div>
        {fieldErr.password && <p className="field__error" id={`${id}-pe`}>{fieldErr.password}</p>}
        {caps && <p className="field__hint" id={`${id}-caps`}>Caps Lock está ativado.</p>}
      </div>
      <button className="btn btn--primary btn--lg btn--block" type="submit" disabled={busy} aria-busy={busy}>
        {busy ? 'Entrando…' : 'Entrar'}
      </button>
    </form>
  );
}

function ResetForm({ sent, onSent, onBack }: { sent: boolean; onSent: () => void; onBack: () => void }) {
  const id = useId();
  const [email, setEmail] = useState('');
  const [err, setErr] = useState<string | null>(null);

  if (sent) {
    return (
      <div className="auth__form" role="status">
        <h1 className="auth__title">Verifique seu e-mail</h1>
        <p className="auth__sub">Se houver uma conta com esse endereço, enviaremos as instruções em alguns minutos. O link vale por 1 hora.</p>
        <p className="small">Neste laboratório nenhum e-mail é enviado.</p>
        <button type="button" className="btn btn--secondary btn--lg btn--block" onClick={onBack}>Voltar para entrar</button>
      </div>
    );
  }
  return (
    <form
      className="auth__form" noValidate aria-labelledby={`${id}-t`}
      onSubmit={(e) => {
        e.preventDefault();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setErr('Informe um e-mail válido.');
        onSent();
      }}
    >
      <div>
        <h1 id={`${id}-t`} className="auth__title">Redefinir senha</h1>
        <p className="auth__sub">Enviaremos um link para o e-mail cadastrado.</p>
      </div>
      <div className="field">
        <label htmlFor={`${id}-e`}>E-mail</label>
        <input id={`${id}-e`} className="input input--lg" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!err} aria-describedby={err ? `${id}-ee` : undefined} />
        {err && <p className="field__error" id={`${id}-ee`}>{err}</p>}
      </div>
      <button className="btn btn--primary btn--lg btn--block" type="submit">Enviar link</button>
      <button type="button" className="link auth__back" onClick={onBack}>Voltar para entrar</button>
    </form>
  );
}
