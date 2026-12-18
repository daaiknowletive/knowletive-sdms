"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

interface EmailConfigData {
  id: string | null;
  provider: string;
  has_api_key: boolean;
  api_key_masked: string | null;
  sender_name: string;
  sender_email: string | null;
  test_email: string | null;
  is_enabled: boolean;
  low_attendance_threshold: number;
  low_attendance_cooldown_days: number;
  daily_send_limit: number;
  has_webhook_secret: boolean;
  webhook_secret_masked: string | null;
  last_tested_at: string | null;
  last_test_status: string | null;
  last_test_error: string | null;
  updated_at: string | null;
}

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    cache: "no-store",
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data?.detail || data?.message;
    throw new Error(
      typeof detail === "string" ? detail : "Request failed."
    );
  }
  return data as T;
}

function formatTimestamp(value: string | null): string {
  if (!value) return "Never";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "Never";
  return d.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function BrevoEmailSettingsClient() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);

  const [config, setConfig] = useState<EmailConfigData | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [showApiKey, setShowApiKey] = useState(false);
  const [senderName, setSenderName] = useState("Student Management System");
  const [senderEmail, setSenderEmail] = useState("");
  const [testEmail, setTestEmail] = useState("");
  const [isEnabled, setIsEnabled] = useState(false);
  const [lowThreshold, setLowThreshold] = useState("75");
  const [cooldownDays, setCooldownDays] = useState("7");
  const [dailyLimit, setDailyLimit] = useState("300");
  const [webhookSecretInput, setWebhookSecretInput] = useState("");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadConfig = useCallback(async () => {
    try {
      const data = await requestJson<EmailConfigData>("/api/email/config");
      setConfig(data);
      setSenderName(data.sender_name || "Student Management System");
      setSenderEmail(data.sender_email || "");
      setTestEmail(data.test_email || "");
      setIsEnabled(Boolean(data.is_enabled));
      setLowThreshold(String(data.low_attendance_threshold ?? 75));
      setCooldownDays(String(data.low_attendance_cooldown_days ?? 7));
      setDailyLimit(String(data.daily_send_limit ?? 300));
      setApiKeyInput("");
      setWebhookSecretInput("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load email configuration."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await requestJson<EmailConfigData>("/api/email/config");
        if (!active) return;
        setConfig(data);
        setSenderName(data.sender_name || "Student Management System");
        setSenderEmail(data.sender_email || "");
        setTestEmail(data.test_email || "");
        setIsEnabled(Boolean(data.is_enabled));
        setLowThreshold(String(data.low_attendance_threshold ?? 75));
        setCooldownDays(String(data.low_attendance_cooldown_days ?? 7));
        setDailyLimit(String(data.daily_send_limit ?? 300));
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load email configuration."
        );
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const payload: Record<string, unknown> = {
        provider: "BREVO",
        sender_name: senderName.trim() || "Student Management System",
        sender_email: senderEmail.trim(),
        test_email: testEmail.trim() || null,
        is_enabled: isEnabled,
        low_attendance_threshold: Number(lowThreshold) || 75,
        low_attendance_cooldown_days: Number(cooldownDays) || 0,
        daily_send_limit: Number(dailyLimit) || 300,
      };

      if (apiKeyInput.trim()) {
        payload.api_key = apiKeyInput.trim();
      }
      if (webhookSecretInput.trim()) {
        payload.webhook_secret = webhookSecretInput.trim();
      }

      const updated = await requestJson<EmailConfigData>("/api/email/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      setConfig(updated);
      setApiKeyInput("");
      setWebhookSecretInput("");
      setIsEnabled(Boolean(updated.is_enabled));
      setSuccess(
        updated.is_enabled
          ? "Brevo email configuration saved and notifications enabled."
          : "Brevo email configuration saved securely."
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save configuration."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleTestConnection() {
    if (testingConn) return;
    setTestingConn(true);
    setError("");
    setSuccess("");

    try {
      const res = await requestJson<{
        ok: boolean;
        message: string;
        account_email?: string | null;
      }>("/api/email/config/test-connection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          api_key: apiKeyInput.trim() || null,
        }),
      });

      if (res.ok) {
        setSuccess(
          `${res.message}${res.account_email ? ` (${res.account_email})` : ""}`
        );
      } else {
        setError(res.message || "Brevo connection test failed.");
      }
      await loadConfig();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Brevo connection test failed."
      );
    } finally {
      setTestingConn(false);
    }
  }

  async function handleSendTestEmail() {
    if (sendingTest) return;
    setSendingTest(true);
    setError("");
    setSuccess("");

    try {
      const res = await requestJson<{
        ok: boolean;
        message: string;
        provider_message_id?: string | null;
      }>("/api/email/config/send-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          test_email: testEmail.trim() || null,
          api_key: apiKeyInput.trim() || null,
          sender_name: senderName.trim() || null,
          sender_email: senderEmail.trim() || null,
        }),
      });

      if (res.ok) {
        setSuccess(
          `${res.message}${res.provider_message_id ? ` [ID: ${res.provider_message_id}]` : ""}`
        );
      } else {
        setError(res.message || "Test email delivery failed.");
      }
      await loadConfig();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to send test email."
      );
    } finally {
      setSendingTest(false);
    }
  }

  const inputClass =
    "mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100";

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200/80 bg-white p-10 text-center text-sm text-slate-500 shadow-sm">
        Loading email configuration...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
          {success}
        </div>
      )}

      {/* Status Overview Banner */}
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Automation Status
          </p>
          <div className="mt-2 flex items-center gap-2.5">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                config?.is_enabled ? "bg-emerald-500" : "bg-amber-400"
              }`}
            />
            <span className="text-lg font-bold text-slate-900">
              {config?.is_enabled ? "Enabled & Active" : "Disabled"}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Absence alerts, notices &amp; low-attendance warnings
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Brevo API Key
          </p>
          <div className="mt-2 flex items-center gap-2">
            <span className="truncate font-mono text-sm font-bold text-slate-900">
              {config?.has_api_key
                ? config.api_key_masked || "Configured (Encrypted)"
                : "Not configured"}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Encrypted at rest in backend database
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Last Connection Check
          </p>
          <div className="mt-2 flex items-center gap-2">
            <span
              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${
                config?.last_test_status === "SUCCESS"
                  ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                  : config?.last_test_status === "FAILED"
                    ? "bg-red-50 text-red-700 ring-1 ring-red-200"
                    : "bg-slate-100 text-slate-600"
              }`}
            >
              {config?.last_test_status || "UNTESTED"}
            </span>
            <span className="text-xs text-slate-500">
              {formatTimestamp(config?.last_tested_at || null)}
            </span>
          </div>
          {config?.last_test_error && (
            <p className="mt-1 truncate text-xs text-red-600">
              {config.last_test_error}
            </p>
          )}
        </div>
      </section>

      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Brevo Transactional Email Configuration
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              API keys are authenticated-encrypted server-side and never returned in API responses or browser storage.
            </p>
          </div>
          <Link
            href="/super-admin/communication/email-notifications"
            className="rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-2 text-xs font-bold text-blue-700 transition hover:bg-blue-100"
          >
            View Email History &amp; Logs
          </Link>
        </div>

        <div className="mt-6 grid gap-5 md:grid-cols-2">
          <label className="text-sm font-semibold text-slate-700">
            Email Provider
            <select
              value="BREVO"
              disabled
              className={inputClass + " cursor-not-allowed bg-slate-100 text-slate-700"}
            >
              <option value="BREVO">Brevo (Sendinblue Transactional API v3)</option>
            </select>
          </label>

          <div className="text-sm font-semibold text-slate-700">
            <div className="flex items-center justify-between">
              <span>Brevo API Key *</span>
              {config?.has_api_key && (
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                  Saved: {config.api_key_masked}
                </span>
              )}
            </div>
            <div className="relative mt-1.5">
              <input
                type={showApiKey ? "text" : "password"}
                autoComplete="new-password"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder={
                  config?.has_api_key
                    ? "Leave blank to keep existing encrypted key, or paste a new key"
                    : "xkeysib-xxxxxxxxxxxxxxxxxxxx"
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-3.5 pr-16 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100"
              />
              <button
                type="button"
                onClick={() => setShowApiKey((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-200/60 hover:text-slate-700"
              >
                {showApiKey ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          <label className="text-sm font-semibold text-slate-700">
            Sender Name *
            <input
              type="text"
              required
              maxLength={150}
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              placeholder="Student Management System"
              className={inputClass}
            />
          </label>

          <label className="text-sm font-semibold text-slate-700">
            Verified Brevo Sender Email *
            <input
              type="email"
              required
              value={senderEmail}
              onChange={(e) => setSenderEmail(e.target.value)}
              placeholder="noreply@knowletive.in"
              className={inputClass}
            />
          </label>

          <label className="text-sm font-semibold text-slate-700">
            Test Email Address
            <input
              type="email"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              placeholder="admin@knowletive.in"
              className={inputClass}
            />
          </label>

          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3">
            <div>
              <p className="text-sm font-bold text-slate-800">
                Enable Automated Email Notifications
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Validates Brevo API connection before activating live delivery
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isEnabled}
              onClick={() => setIsEnabled((prev) => !prev)}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                isEnabled ? "bg-blue-600" : "bg-slate-300"
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  isEnabled ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>
        </div>

        {/* Policy, Thresholds & Quota */}
        <div className="mt-7 border-t border-slate-100 pt-6">
          <h3 className="text-sm font-bold text-slate-900">
            Alert Thresholds, Anti-Spam Cooldown &amp; Daily Quota
          </h3>
          <div className="mt-4 grid gap-5 sm:grid-cols-3">
            <label className="text-sm font-semibold text-slate-700">
              Low Attendance Threshold (%)
              <input
                type="number"
                min={1}
                max={99}
                step="0.5"
                value={lowThreshold}
                onChange={(e) => setLowThreshold(e.target.value)}
                className={inputClass}
              />
              <span className="mt-1 block text-xs font-normal text-slate-500">
                Alert triggered when student drops below this %
              </span>
            </label>

            <label className="text-sm font-semibold text-slate-700">
              Low Attendance Cooldown (Days)
              <input
                type="number"
                min={0}
                max={90}
                value={cooldownDays}
                onChange={(e) => setCooldownDays(e.target.value)}
                className={inputClass}
              />
              <span className="mt-1 block text-xs font-normal text-slate-500">
                Prevents duplicate warnings within N days
              </span>
            </label>

            <label className="text-sm font-semibold text-slate-700">
              Daily Send Quota Limit
              <input
                type="number"
                min={1}
                max={100000}
                value={dailyLimit}
                onChange={(e) => setDailyLimit(e.target.value)}
                className={inputClass}
              />
              <span className="mt-1 block text-xs font-normal text-slate-500">
                Brevo Free plan default: 300/day. Excess stays safely queued.
              </span>
            </label>
          </div>
        </div>

        {/* Optional Webhook Secret */}
        <div className="mt-6 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-slate-800">
                Brevo Transactional Webhook Verification (Optional)
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Configure Brevo webhooks to post delivery, open, click, and bounce events to{" "}
                <code className="rounded bg-white px-1.5 py-0.5 text-[11px] font-semibold text-blue-700 ring-1 ring-slate-200">
                  /api/v1/email/webhooks/brevo
                </code>
              </p>
            </div>
            {config?.has_webhook_secret && (
              <span className="rounded-full bg-blue-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-blue-700 ring-1 ring-blue-200">
                Token: {config.webhook_secret_masked}
              </span>
            )}
          </div>
          <input
            type="password"
            autoComplete="new-password"
            value={webhookSecretInput}
            onChange={(e) => setWebhookSecretInput(e.target.value)}
            placeholder={
              config?.has_webhook_secret
                ? "Leave blank to keep existing webhook verification token"
                : "Optional shared secret verified via X-Brevo-Webhook-Token or ?token=..."
            }
            className={inputClass + " bg-white"}
          />
        </div>

        {/* Action Buttons */}
        <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void handleTestConnection()}
              disabled={testingConn || saving}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50/40 hover:text-blue-700 disabled:opacity-50"
            >
              {testingConn ? "Testing Connection..." : "Test Connection"}
            </button>

            <button
              type="button"
              onClick={() => void handleSendTestEmail()}
              disabled={sendingTest || saving}
              className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
            >
              {sendingTest ? "Sending Test..." : "Send Test Email"}
            </button>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-gradient-to-r from-blue-600 to-blue-500 px-6 py-2.5 text-sm font-bold text-white shadow-md shadow-blue-600/25 transition hover:-translate-y-0.5 hover:shadow-lg disabled:opacity-50"
          >
            {saving ? "Saving Configuration..." : "Save Configuration"}
          </button>
        </div>
      </form>
    </div>
  );
}
