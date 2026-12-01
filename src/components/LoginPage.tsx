import { useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { CheckCircle2 } from "lucide-react";
import { api } from "../../convex/_generated/api";
import { useAuth } from "../hooks/useAuth";
import {
  AuthIllustration,
  AuthInput,
  AuthLayout,
  ChurchLogo,
  FaithMotto,
  PasswordInput,
  PrimaryButton,
  SecondaryButton,
  SocialLoginButton,
  StatusMessage,
} from "./auth/AuthComponents";
import { emailError, passwordError } from "./auth/validation";
import "./auth/auth.css";

type View = "login" | "register" | "success" | "forgot" | "forgot-sent" | "reset" | "reset-success";

interface LoginPageProps {
  initialResetToken?: string;
  onRecoveryComplete?: () => void;
}

function friendlyAuthError(error: unknown, fallback: string) {
  const raw = error instanceof Error ? error.message : "";
  if (raw.includes("Credenciales inválidas")) return "Correo o contraseña incorrectos.";
  if (raw.includes("pendiente de aprobación")) return "Tu cuenta todavía está pendiente de aprobación por el pastor.";
  if (raw.includes("email ya está registrado")) return "Ya existe una cuenta con este correo electrónico.";
  if (raw.includes("Ya existe un usuario")) return "La congregación ya tiene una cuenta inicial. Crea una solicitud de acceso.";
  return fallback;
}

export default function LoginPage({ initialResetToken, onRecoveryComplete }: LoginPageProps) {
  const { login, register, loading, logout } = useAuth();
  const setupFirstUser = useMutation(api.users.setupFirstUser);
  const requestPasswordReset = useAction(api.passwordReset.requestPasswordReset);
  const completePasswordReset = useMutation(api.passwordReset.completePasswordReset);
  const hasUsers = useQuery(api.users.hasAnyUser);
  const [view, setView] = useState<View>(initialResetToken === undefined ? "login" : "reset");
  const [submitting, setSubmitting] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetToken] = useState(initialResetToken ?? "");
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [message, setMessage] = useState<{ type: "error" | "info"; text: string } | null>(null);

  const isRegister = view === "register";
  const currentEmailError = emailError(email);
  const currentPasswordError = passwordError(password);
  const confirmError = !confirmPassword
    ? "Confirma tu contraseña."
    : confirmPassword !== password
      ? "Las contraseñas no coinciden."
      : "";
  const loginValid = !currentEmailError && Boolean(password);
  const registerValid = loginValid && !currentPasswordError && !confirmError;

  const resetView = (nextView: View) => {
    setView(nextView);
    setEmail("");
    setPassword("");
    setConfirmPassword("");
    setTouched({});
    setMessage(null);
  };

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    setTouched({ email: true, password: true });
    if (!loginValid) return;
    setSubmitting(true);
    setMessage(null);
    try {
      await login(email, password);
    } catch (error) {
      setMessage({
        type: "error",
        text: friendlyAuthError(error, "No pudimos iniciar sesión. Revisa tus datos e inténtalo de nuevo."),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (event: React.FormEvent) => {
    event.preventDefault();
    setTouched({ email: true, password: true, confirmPassword: true });
    if (!registerValid) return;
    setSubmitting(true);
    setMessage(null);
    const generatedName = email.split("@")[0].replace(/[._-]+/g, " ").trim() || "Nuevo miembro";
    try {
      if (hasUsers === false) {
        await setupFirstUser({ email: email.trim(), password, name: generatedName });
      } else {
        await register(email, password, generatedName, "helper");
      }
      setView("success");
    } catch (error) {
      setMessage({
        type: "error",
        text: friendlyAuthError(error, "No pudimos crear tu cuenta. Inténtalo de nuevo."),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestPasswordReset = async (event: React.FormEvent) => {
    event.preventDefault();
    setTouched({ email: true });
    if (currentEmailError) return;
    setSubmitting(true);
    setMessage(null);
    try {
      await requestPasswordReset({ email: email.trim().toLowerCase() });
      setView("forgot-sent");
    } catch (error) {
      const raw = error instanceof Error ? error.message : "";
      setMessage({
        type: "error",
        text: raw.includes("PASSWORD_RESET_EMAIL_NOT_CONFIGURED")
          ? "La recuperación por correo aún no está configurada. Contacta al administrador."
          : "No pudimos procesar la solicitud. Inténtalo más tarde.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompletePasswordReset = async (event: React.FormEvent) => {
    event.preventDefault();
    setTouched({ password: true, confirmPassword: true });
    if (passwordError(password) || confirmError) return;
    if (!resetToken) {
      setMessage({ type: "error", text: "El enlace venció o ya fue usado. Solicita uno nuevo." });
      return;
    }
    setSubmitting(true);
    setMessage(null);
    try {
      await completePasswordReset({ token: resetToken, password });
      setPassword("");
      setConfirmPassword("");
      await logout();
      onRecoveryComplete?.();
      setView("reset-success");
    } catch (error) {
      const raw = error instanceof Error ? error.message : "";
      setMessage({
        type: "error",
        text: raw.includes("El enlace")
          ? "El enlace venció o ya fue usado. Solicita uno nuevo."
          : "La contraseña debe tener entre 8 y 128 caracteres.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <AuthLayout variant="login">
        <div className="auth-loading" role="status" aria-live="polite">
          <span className="auth-spinner auth-spinner--large" aria-hidden="true" />
          <p>Preparando tu espacio…</p>
        </div>
      </AuthLayout>
    );
  }

  if (view === "success") {
    return (
      <AuthLayout variant="register">
        <main className="auth-success" aria-labelledby="success-title">
          <span className="auth-success__icon" aria-hidden="true"><CheckCircle2 /></span>
          <h1 id="success-title">¡Cuenta creada!</h1>
          <p>
            {hasUsers === false
              ? "Tu cuenta de pastor está lista. Ya puedes iniciar sesión."
              : "Recibimos tu solicitud. El pastor debe aprobarla antes de que puedas ingresar."}
          </p>
          <PrimaryButton type="button" onClick={() => resetView("login")}>Ir a iniciar sesión</PrimaryButton>
        </main>
      </AuthLayout>
    );
  }

  if (view === "forgot-sent" || view === "reset-success") {
    const resetCompleted = view === "reset-success";
    return (
      <AuthLayout variant="login">
        <main className="auth-success" aria-labelledby="recovery-success-title">
          <span className="auth-success__icon" aria-hidden="true"><CheckCircle2 /></span>
          <h1 id="recovery-success-title">{resetCompleted ? "Contraseña actualizada" : "Revisa tu correo"}</h1>
          <p>
            {resetCompleted
              ? "Tu contraseña cambió. Ya puedes iniciar sesión con la nueva clave."
              : "Si existe una cuenta con ese correo, enviaremos un enlace para crear una contraseña nueva. Revisa también la carpeta de spam."}
          </p>
          <PrimaryButton type="button" onClick={() => resetView("login")}>Ir a iniciar sesión</PrimaryButton>
        </main>
      </AuthLayout>
    );
  }

  if (view === "forgot" || view === "reset") {
    const isReset = view === "reset";
    const onSubmit = isReset ? handleCompletePasswordReset : handleRequestPasswordReset;
    return (
      <AuthLayout variant="login">
        <header className="auth-brand auth-brand--top">
          <ChurchLogo size="small" />
          <span>Congregación<br /><strong>Cristo Vive</strong></span>
        </header>
        <AuthIllustration />
        <main className="auth-content">
          <div className="auth-heading">
            <h1>{isReset ? "Crea una contraseña nueva" : "Recupera tu cuenta"}</h1>
            <span className="auth-heading__line" aria-hidden="true" />
            <p>{isReset ? "Elige una clave segura para volver a ingresar." : "Te enviaremos un enlace de un solo uso si el correo pertenece a una cuenta."}</p>
          </div>
          <form className="auth-form" onSubmit={onSubmit} noValidate>
            {isReset ? (
              <>
                {!resetToken && <StatusMessage type="error">El enlace venció o ya fue usado. Solicita uno nuevo.</StatusMessage>}
                <p id="reset-password-hint" className="auth-form-hint">Usa entre 8 y 128 caracteres.</p>
                <PasswordInput
                  id="reset-password"
                  label="Nueva contraseña"
                  autoComplete="new-password"
                  aria-describedby="reset-password-hint"
                  value={password}
                  onChange={(event) => { setPassword(event.target.value); setMessage(null); }}
                  onBlur={() => setTouched((state) => ({ ...state, password: true }))}
                  error={touched.password ? currentPasswordError : ""}
                />
                <PasswordInput
                  id="reset-confirm-password"
                  label="Confirmar contraseña nueva"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => { setConfirmPassword(event.target.value); setMessage(null); }}
                  onBlur={() => setTouched((state) => ({ ...state, confirmPassword: true }))}
                  error={touched.confirmPassword ? confirmError : ""}
                />
              </>
            ) : (
              <AuthInput
                id="reset-email"
                label="Correo electrónico"
                type="email"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={email}
                onChange={(event) => { setEmail(event.target.value); setMessage(null); }}
                onBlur={() => setTouched((state) => ({ ...state, email: true }))}
                error={touched.email ? currentEmailError : ""}
              />
            )}
            {message && <StatusMessage type={message.type}>{message.text}</StatusMessage>}
            <PrimaryButton
              type="submit"
              loading={submitting}
              disabled={submitting || (isReset ? !resetToken || !password || !confirmPassword : !email.trim())}
            >
              {isReset ? "Guardar contraseña nueva" : "Enviar enlace"}
            </PrimaryButton>
            <SecondaryButton type="button" onClick={() => resetView("login")}>Volver a iniciar sesión</SecondaryButton>
          </form>
        </main>
        <footer><FaithMotto /></footer>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout variant={isRegister ? "register" : "login"} onBack={isRegister ? () => resetView("login") : undefined}>
      {!isRegister && (
        <>
          <header className="auth-brand auth-brand--top">
            <ChurchLogo size="small" />
            <span>Congregación<br /><strong>Cristo Vive</strong></span>
          </header>
          <AuthIllustration />
        </>
      )}

      <main className={`auth-content ${isRegister ? "auth-content--register" : ""}`}>
        {isRegister && <ChurchLogo size="large" circular />}
        <div className="auth-heading">
          <h1>{isRegister ? "Crea tu cuenta" : "Bienvenido"}</h1>
          <span className="auth-heading__line" aria-hidden="true" />
          <p>{isRegister ? "Únete a nuestra comunidad" : <>Nos alegra tenerte <strong>de vuelta</strong></>}</p>
        </div>

        <form className="auth-form" onSubmit={isRegister ? handleRegister : handleLogin} noValidate>
          <AuthInput
            id={isRegister ? "register-email" : "login-email"}
            label="Correo electrónico"
            type="email"
            autoComplete={isRegister ? "email" : "username"}
            value={email}
            onChange={(event) => { setEmail(event.target.value); setMessage(null); }}
            onBlur={() => setTouched((state) => ({ ...state, email: true }))}
            error={touched.email ? currentEmailError : ""}
          />
          <PasswordInput
            id={isRegister ? "register-password" : "login-password"}
            label="Contraseña"
            autoComplete={isRegister ? "new-password" : "current-password"}
            value={password}
            onChange={(event) => { setPassword(event.target.value); setMessage(null); }}
            onBlur={() => setTouched((state) => ({ ...state, password: true }))}
            error={touched.password ? (isRegister ? currentPasswordError : (!password ? "Ingresa tu contraseña." : "")) : ""}
          />
          {isRegister && (
            <PasswordInput
              id="confirm-password"
              label="Confirmar contraseña"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => { setConfirmPassword(event.target.value); setMessage(null); }}
              onBlur={() => setTouched((state) => ({ ...state, confirmPassword: true }))}
              error={touched.confirmPassword ? confirmError : ""}
            />
          )}

          {!isRegister && (
            <button
              className="auth-text-button"
              type="button"
              onClick={() => { setMessage(null); setView("forgot"); }}
            >
              ¿Olvidaste tu contraseña?
            </button>
          )}

          {message && <StatusMessage type={message.type}>{message.text}</StatusMessage>}

          <PrimaryButton type="submit" loading={submitting} disabled={submitting || (isRegister ? !registerValid : !loginValid)}>
            {isRegister ? "Crear cuenta" : "Iniciar sesión"}
          </PrimaryButton>

          {isRegister ? (
            <>
              <div className="auth-divider"><span>o</span></div>
              <SocialLoginButton
                type="button"
                onClick={() => setMessage({ type: "info", text: "El acceso con Google estará disponible próximamente. Usa tu correo por ahora." })}
              >
                Continuar con Google
              </SocialLoginButton>
            </>
          ) : (
            <SecondaryButton type="button" onClick={() => resetView("register")}>Crear cuenta</SecondaryButton>
          )}
        </form>
      </main>

      {isRegister ? (
        <footer className="auth-brand auth-brand--bottom">
          <ChurchLogo size="small" />
          <span>Congregación<br /><strong>Cristo Vive</strong></span>
        </footer>
      ) : (
        <footer><FaithMotto /></footer>
      )}
    </AuthLayout>
  );
}
