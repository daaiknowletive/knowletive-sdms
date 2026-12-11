"use client";

import {
  useEffect,
  useState,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";

interface AuthUser {
  id: string;
  email: string;
  full_name: string;
  role: string;
  is_active: boolean;
  is_verified: boolean;
  permissions: string[];
}

const DASHBOARD_ROUTES: Record<string, string> = {
  SUPER_ADMIN: "/super-admin/dashboard",
  ADMIN: "/admin/dashboard",
  FACULTY: "/faculty/dashboard",
  COLLEGE_FACULTY: "/college-faculty/dashboard",
  STUDENT: "/student/dashboard",
};

/* Stagger helper for entrance animations. */
function delay(index: number): CSSProperties {
  return { "--i": index } as CSSProperties;
}

/* ---------- Inline SVG icons ---------- */

function Svg({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

/* ---------- Brand mark (logo) ---------- */

function BrandMark() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="kLogoBg" x1="6" y1="4" x2="44" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4f9bff" />
          <stop offset="55%" stopColor="#2563eb" />
          <stop offset="100%" stopColor="#1736b8" />
        </linearGradient>
        <linearGradient id="kLogoGloss" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.38" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="14" fill="url(#kLogoBg)" />
      <rect width="48" height="26" rx="14" fill="url(#kLogoGloss)" />
      <path
        d="M17 12.5v23M32 13L18.5 24.5M23.5 21.5L33 35.5"
        fill="none"
        stroke="#fff"
        strokeWidth="4.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="35" cy="11.5" r="3.2" fill="#7dd3fc" />
    </svg>
  );
}

const ICONS = {
  shield: (
    <Svg>
      <path d="M12 3l8 3v6c0 4.5-3.2 8.3-8 9-4.8-.7-8-4.5-8-9V6l8-3z" />
      <path d="M9 12l2 2 4-4" />
    </Svg>
  ),
  settings: (
    <Svg>
      <path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h12" />
      <circle cx="16" cy="6" r="2" />
      <circle cx="8" cy="12" r="2" />
      <circle cx="18" cy="18" r="2" />
    </Svg>
  ),
  building: (
    <Svg>
      <path d="M4 21V5a1 1 0 011-1h8a1 1 0 011 1v16" />
      <path d="M14 10h5a1 1 0 011 1v10" />
      <path d="M2 21h20" />
      <path d="M8 8h2M8 12h2M8 16h2" />
    </Svg>
  ),
  teacher: (
    <Svg>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </Svg>
  ),
  graduation: (
    <Svg>
      <path d="M2 9l10-5 10 5-10 5L2 9z" />
      <path d="M6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5" />
      <path d="M22 9v6" />
    </Svg>
  ),
  mail: (
    <Svg>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 7l9 6 9-6" />
    </Svg>
  ),
  lock: (
    <Svg>
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 118 0v4" />
    </Svg>
  ),
  users: (
    <Svg>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c0-3.3 2.9-6 6.5-6s6.5 2.7 6.5 6" />
      <path d="M16 4.6a3.5 3.5 0 010 6.8M18 14.3c2 .8 3.5 2.7 3.5 5.2" />
    </Svg>
  ),
  chart: (
    <Svg>
      <path d="M3 3v18h18" />
      <path d="M7 15l4-4 3 3 5-6" />
    </Svg>
  ),
  link: (
    <Svg>
      <path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1" />
      <path d="M14 10a4 4 0 00-5.7 0l-3 3A4 4 0 0011 18.7l1-1" />
    </Svg>
  ),
  arrow: (
    <Svg>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </Svg>
  ),
  alert: (
    <Svg>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v5M12 16.5v.01" />
    </Svg>
  ),
  chevron: (
    <Svg>
      <path d="M6 9l6 6 6-6" />
    </Svg>
  ),
  eye: (
    <Svg>
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </Svg>
  ),
  eyeOff: (
    <Svg>
      <path d="M3 3l18 18" />
      <path d="M10.6 5.1A9.7 9.7 0 0112 5c6.4 0 10 7 10 7a17 17 0 01-3.2 4.1M6.5 6.6C3.7 8.4 2 12 2 12s3.6 7 10 7c1.7 0 3.2-.4 4.5-1" />
      <path d="M9.9 9.9a3 3 0 004.2 4.2" />
    </Svg>
  ),
  check: (
    <Svg>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </Svg>
  ),
  quote: (
    <Svg>
      <path d="M7 7h4v4c0 2.5-1.5 4-4 4" />
      <path d="M15 7h4v4c0 2.5-1.5 4-4 4" />
    </Svg>
  ),
};

const ROLE_OPTIONS = [
  {
    code: "SUPER_ADMIN",
    label: "Super Admin",
    desc: "Full system control",
    icon: ICONS.shield,
  },
  {
    code: "COLLEGE_FACULTY",
    label: "College Faculty",
    desc: "Monitor attendance",
    icon: ICONS.building,
  },
  {
    code: "FACULTY",
    label: "Faculty",
    desc: "Teach and manage batches",
    icon: ICONS.teacher,
  },
  {
    code: "STUDENT",
    label: "Student",
    desc: "Learn and track progress",
    icon: ICONS.graduation,
  },
];

const FEATURES = [
  {
    icon: ICONS.users,
    title: "Smart student management",
    text: "Batches, enrolment and records in one place.",
  },
  {
    icon: ICONS.chart,
    title: "Academic progress tracking",
    text: "Attendance, assignments and results at a glance.",
  },
  {
    icon: ICONS.link,
    title: "Connected faculty experience",
    text: "Materials, projects and feedback that stay in sync.",
  },
];

const MODULES = [
  "Attendance tracking",
  "Assignments",
  "Spoken English",
  "Study materials",
  "Student projects",
  "Progress reports",
  "Batch management",
  "Faculty portal",
];

const QUOTES = [
  "Great institutions are built one learner at a time. Every milestone begins with a single step forward.",
  "Knowledge grows when it is shared. Together, we turn effort into achievement.",
  "Progress is the sum of small, consistent efforts. Keep learning, keep growing.",
  "Behind every successful student is a connected community of teachers, mentors and guides.",
];

const QUOTE_INTERVAL_MS = 6500;

export default function Home() {
  const router = useRouter();

  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [selectedRole, setSelectedRole] = useState("STUDENT");
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [greeting, setGreeting] = useState("Welcome back");
  const [quoteIndex, setQuoteIndex] = useState(0);
  const [capsLockOn, setCapsLockOn] = useState(false);

  // Soft spotlight + tilt on the showcase panel (desktop pointer only).
  function handleShowcaseMove(event: MouseEvent<HTMLElement>) {
    const panel = event.currentTarget;
    const clientX = event.clientX;
    const clientY = event.clientY;

    window.requestAnimationFrame(() => {
      const rect = panel.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = (clientX - rect.left) / rect.width;
      const y = (clientY - rect.top) / rect.height;

      panel.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
      panel.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
      panel.style.setProperty("--ry", `${((x - 0.5) * 7).toFixed(2)}deg`);
      panel.style.setProperty("--rx", `${((0.5 - y) * 5).toFixed(2)}deg`);
    });
  }

  function handleShowcaseLeave(event: MouseEvent<HTMLElement>) {
    const panel = event.currentTarget;

    panel.style.setProperty("--ry", "0deg");
    panel.style.setProperty("--rx", "0deg");
  }

  function handleCapsLock(event: KeyboardEvent<HTMLInputElement>) {
    setCapsLockOn(event.getModifierState("CapsLock"));
  }

  const activeRole =
    ROLE_OPTIONS.find((role) => role.code === selectedRole) ??
    ROLE_OPTIONS[ROLE_OPTIONS.length - 1];

  const selectedRoleLabel = activeRole.label;
  const activeQuote = QUOTES[quoteIndex];

  // Time-based greeting (client only, avoids hydration mismatch).
  useEffect(() => {
    const hour = new Date().getHours();

    if (hour < 12) setGreeting("Good morning");
    else if (hour < 17) setGreeting("Good afternoon");
    else setGreeting("Good evening");
  }, []);

  // Rotate inspirational quotes.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuoteIndex((current) => (current + 1) % QUOTES.length);
    }, QUOTE_INTERVAL_MS);

    return () => clearTimeout(timer);
  }, [quoteIndex]);

  // Check existing login session.
  useEffect(() => {
    const savedEmail = localStorage.getItem("knowletive_email");

    if (savedEmail) {
      setEmail(savedEmail);
    }

    let isMounted = true;

    async function checkExistingSession() {
      try {
        const response = await fetch("/api/auth/me", {
          method: "GET",
          cache: "no-store",
        });

        if (!response.ok) return;

        const user: AuthUser = await response.json();

        if (!isMounted) return;

        const destination = DASHBOARD_ROUTES[user.role];

        if (destination) {
          router.replace(destination);
          router.refresh();
        } else {
          setMessage("Your account role is not configured.");
        }
      } catch {
        // No active session.
      } finally {
        if (isMounted) {
          setIsCheckingSession(false);
        }
      }
    }

    checkExistingSession();

    return () => {
      isMounted = false;
    };
  }, [router]);

  // Role selection handler.
  function handleRoleSelection(role: string) {
    setSelectedRole(role);
    setMessage("");
    setPassword("");
  }

  // Login handler.
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedEmail || !password) {
      setMessage("Please enter your email and password.");
      return;
    }

    setIsLoading(true);

    try {
      // Step 1: Authenticate credentials.
      const loginResponse = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: normalizedEmail,
          password,
        }),
      });

      const loginResult = await loginResponse.json();

      if (!loginResponse.ok) {
        setMessage(loginResult.detail || "Invalid email or password.");
        return;
      }

      // Remember only email, never password or JWT.
      if (rememberMe) {
        localStorage.setItem("knowletive_email", normalizedEmail);
      } else {
        localStorage.removeItem("knowletive_email");
      }

      // Step 2: Use authenticated user returned directly by /api/auth/login (avoid duplicate /api/auth/me roundtrip).
      const sessionUser: AuthUser | undefined = loginResult?.user;
      if (!sessionUser) {
        await fetch("/api/auth/logout", {
          method: "POST",
        });

        setMessage("Unable to verify your login session.");
        return;
      }

      // Step 3: Verify selected role against actual account role.
      if (sessionUser.role !== selectedRole) {
        await fetch("/api/auth/logout", {
          method: "POST",
        });

        const actualRole =
          ROLE_OPTIONS.find((role) => role.code === sessionUser.role)
            ?.label ?? sessionUser.role;

        setMessage(
          `Role mismatch! These credentials belong to ${actualRole}. Please select ${actualRole} and try again.`
        );

        setPassword("");
        return;
      }

      // Step 4: Find the correct dashboard.
      const destination = DASHBOARD_ROUTES[sessionUser.role];

      if (!destination) {
        await fetch("/api/auth/logout", {
          method: "POST",
        });

        setMessage("Your account role is not configured.");
        return;
      }

      // Step 5: Redirect.
      setPassword("");
      router.replace(destination);
      router.refresh();
    } catch {
      setMessage(
        "Unable to connect. Please check that both servers are running."
      );
    } finally {
      setIsLoading(false);
    }
  }

  // Session loading screen.
  if (isCheckingSession) {
    return (
      <main className="session-loader" role="status" aria-live="polite">
        <div className="spinner" />
        <p>Checking your session...</p>
      </main>
    );
  }

  return (
    <main className="kl">
      {/* ================= LEFT: SHOWCASE ================= */}
      <section
        className="kl-hero"
        onMouseMove={handleShowcaseMove}
        onMouseLeave={handleShowcaseLeave}
      >
        <div className="kl-grid" aria-hidden="true" />
        <div className="kl-glow kl-glow-a" aria-hidden="true" />
        <div className="kl-glow kl-glow-b" aria-hidden="true" />

        {/* Orbiting portals */}
        <div className="kl-orbit kl-hide-sm" aria-hidden="true">
          <div className="kl-ring kl-ring-1">
            <div className="kl-spin kl-spin-1">
              <span className="kl-node">{ICONS.shield}</span>
            </div>
          </div>
          <div className="kl-ring kl-ring-2">
            <div className="kl-spin kl-spin-2">
              <span className="kl-node">{ICONS.teacher}</span>
            </div>
            <div className="kl-spin kl-spin-2 kl-flip">
              <span className="kl-node">{ICONS.building}</span>
            </div>
          </div>
          <div className="kl-ring kl-ring-3">
            <div className="kl-spin kl-spin-3">
              <span className="kl-node">{ICONS.graduation}</span>
            </div>
          </div>
          <div className="kl-core">
            <BrandMark />
          </div>
        </div>

        <div className="kl-hero-inner">
          <div className="kl-brand reveal" style={delay(0)}>
            <div className="kl-logo">
              <BrandMark />
            </div>
            <div className="kl-brand-text">
              <div className="kl-brand-name">
                know<span>letive</span>
              </div>
              <div className="kl-brand-caption">STUDENT DEVELOPMENT SYSTEM</div>
            </div>
          </div>

          <div className="kl-hero-main">
            <span className="kl-badge reveal" style={delay(1)}>
              <i />
              Welcome to Knowletive
            </span>

            <h2 className="reveal" style={delay(2)}>
              Empowering education.
              <br />
              <span>Building futures.</span>
            </h2>

            <p className="reveal" style={delay(3)}>
              One connected platform to manage learning, development and
              student success.
            </p>

            <ul className="kl-steps kl-hide-sm">
              {FEATURES.map((feature, index) => (
                <li
                  key={feature.title}
                  className="reveal"
                  style={delay(4 + index)}
                >
                  <span className="kl-step-icon">{feature.icon}</span>
                  <div>
                    <strong>{feature.title}</strong>
                    <small>{feature.text}</small>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="kl-hero-foot kl-hide-sm">
            <div className="kl-marquee reveal" style={delay(7)} aria-hidden="true">
              <div className="kl-track">
                {[...MODULES, ...MODULES].map((item, index) => (
                  <span key={`${item}-${index}`} className="kl-chip">
                    <i />
                    {item}
                  </span>
                ))}
              </div>
            </div>

            {/* Rotating thought of the day */}
            <div className="kl-quote reveal" style={delay(8)}>
              <span className="kl-quote-glyph" aria-hidden="true">
                {ICONS.quote}
              </span>

              <div className="kl-quote-label">Thought of the day</div>

              <div className="kl-quote-content" key={quoteIndex}>
                <p className="kl-quote-text">{activeQuote}</p>
              </div>

              <div className="kl-quote-footer">
                <div className="kl-quote-owner">
                  <span className="kl-quote-avatar">
                    <BrandMark />
                  </span>
                  <div>
                    <div className="kl-owner-name">Knowletive Services</div>
                    <div className="kl-owner-sub">Student Development System</div>
                  </div>
                </div>

                <div className="kl-quote-dots">
                  {QUOTES.map((_, index) => (
                    <button
                      key={index}
                      type="button"
                      className={`kl-dot${index === quoteIndex ? " is-active" : ""}`}
                      onClick={() => setQuoteIndex(index)}
                      aria-label={`Show thought ${index + 1}`}
                    />
                  ))}
                </div>
              </div>

              <div className="kl-quote-progress" key={`bar-${quoteIndex}`} />
            </div>
          </div>
        </div>
      </section>

      {/* ================= RIGHT: SIGN-IN ================= */}
      <section className="kl-form">
        <div className="kl-blob kl-blob-a" aria-hidden="true" />
        <div className="kl-blob kl-blob-b" aria-hidden="true" />

        <div className="kl-form-main">
          <div className="kl-form-inner">
            <div className="kl-heading">
              <span className="kl-greeting reveal" style={delay(1)}>
                <i />
                {greeting}
              </span>

              <h1 className="reveal" style={delay(2)}>
                Sign in to your <span>account</span>
              </h1>

              <p className="reveal" style={delay(3)}>
                Pick your portal, then enter your registered details to
                continue.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="kl-fields" noValidate>
              {/* PORTAL / ROLE */}
              <div className="kl-group reveal" style={delay(4)}>
                <span className="kl-group-label" id="role-label">
                  Select your portal
                </span>

                <div
                  className="kl-roles"
                  role="radiogroup"
                  aria-labelledby="role-label"
                >
                  {ROLE_OPTIONS.map((role) => {
                    const isSelected = selectedRole === role.code;

                    return (
                      <button
                        key={role.code}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        disabled={isLoading}
                        onClick={() => handleRoleSelection(role.code)}
                        className={`kl-role${isSelected ? " is-selected" : ""}`}
                      >
                        {isSelected && (
                          <span className="kl-role-check">{ICONS.check}</span>
                        )}
                        <span className="kl-role-icon">{role.icon}</span>
                        <span className="kl-role-text">
                          <strong>{role.label}</strong>
                          <small>{role.desc}</small>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* EMAIL */}
              <div className="kl-group reveal" style={delay(5)}>
                <label htmlFor="email">Email address</label>

                <div className="kl-field">
                  <span className="kl-field-icon">{ICONS.mail}</span>
                  <input
                    id="email"
                    type="email"
                    placeholder="you@institution.edu"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    autoComplete="username"
                    required
                  />
                </div>
              </div>

              {/* PASSWORD */}
              <div className="kl-group reveal" style={delay(6)}>
                <label htmlFor="password">Password</label>

                <div className="kl-field has-toggle">
                  <span className="kl-field-icon">{ICONS.lock}</span>
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter your password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    onKeyDown={handleCapsLock}
                    onKeyUp={handleCapsLock}
                    onBlur={() => setCapsLockOn(false)}
                    autoComplete="current-password"
                    required
                  />

                  <button
                    type="button"
                    className="kl-toggle"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? ICONS.eyeOff : ICONS.eye}
                  </button>
                </div>

                {capsLockOn && (
                  <p className="kl-caps" role="status">
                    {ICONS.alert}
                    Caps Lock is on
                  </p>
                )}
              </div>

              {/* REMEMBER */}
              <label className="kl-remember reveal" style={delay(7)}>
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(event) => setRememberMe(event.target.checked)}
                />
                <span className="kl-check">{ICONS.check}</span>
                <span>Remember my email</span>
              </label>

              {/* SUBMIT */}
              <div className="reveal" style={delay(8)}>
                <button
                  type="submit"
                  className="kl-submit"
                  disabled={isLoading}
                >
                  {isLoading ? (
                    <>
                      <span className="kl-btn-spinner" aria-hidden="true" />
                      Signing in...
                    </>
                  ) : (
                    <>
                      Sign in as {selectedRoleLabel}
                      <span className="kl-arrow">{ICONS.arrow}</span>
                    </>
                  )}
                </button>
              </div>
            </form>

            {/* ERROR MESSAGE */}
            {message && (
              <div className="kl-message" role="alert">
                {ICONS.alert}
                <span>{message}</span>
              </div>
            )}

            <p className="kl-secure reveal" style={delay(9)}>
              {ICONS.shield}
              Secure access. Use your registered credentials.
            </p>
          </div>
        </div>

        <footer className="kl-footer reveal" style={delay(10)}>
          <span>© 2026 Knowletive. All rights reserved.</span>
          <span>Student Development &amp; Management System</span>
        </footer>
      </section>
    </main>
  );
}