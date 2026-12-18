from dataclasses import dataclass
from typing import Any

import httpx


BREVO_API_BASE_URL = "https://api.brevo.com/v3"


@dataclass(slots=True)
class BrevoConnectionResult:
    ok: bool
    message: str
    account_email: str | None = None
    error_kind: str | None = None


@dataclass(slots=True)
class BrevoSendResult:
    ok: bool
    message_id: str | None = None
    error_message: str | None = None
    error_kind: str | None = None  # AUTH | RATE_LIMIT | INVALID_REQUEST | TRANSIENT
    retryable: bool = False
    status_code: int | None = None


def _extract_brevo_error(response: httpx.Response) -> str:
    try:
        payload = response.json()
        if isinstance(payload, dict):
            msg = payload.get("message") or payload.get("detail") or payload.get("code")
            if msg:
                return f"Brevo API ({response.status_code}): {msg}"
    except Exception:
        pass
    text = (response.text or "").strip()
    if text:
        return f"Brevo API ({response.status_code}): {text[:250]}"
    return f"Brevo API returned HTTP {response.status_code}."


class BrevoClient:
    """HTTP client wrapper for Brevo Transactional Email API v3."""

    def __init__(
        self,
        *,
        base_url: str = BREVO_API_BASE_URL,
        timeout_seconds: float = 15.0,
    ):
        self.base_url = base_url.rstrip("/")
        self.timeout_seconds = timeout_seconds

    def verify_account(self, api_key: str) -> BrevoConnectionResult:
        cleaned_key = (api_key or "").strip()
        if not cleaned_key:
            return BrevoConnectionResult(
                ok=False,
                message="Brevo API key is required.",
                error_kind="AUTH",
            )

        headers = {
            "api-key": cleaned_key,
            "accept": "application/json",
        }
        try:
            with httpx.Client(timeout=self.timeout_seconds) as client:
                response = client.get(f"{self.base_url}/account", headers=headers)
                if response.status_code == 200:
                    data = response.json()
                    return BrevoConnectionResult(
                        ok=True,
                        message="Connected to Brevo API successfully.",
                        account_email=data.get("email"),
                    )

                if response.status_code == 403:
                    detail = _extract_brevo_error(response)
                    stats_res = client.get(
                        f"{self.base_url}/smtp/statistics/aggregatedReport",
                        headers=headers,
                    )
                    if stats_res.status_code == 200:
                        return BrevoConnectionResult(
                            ok=True,
                            message="Connected to Brevo Transactional API successfully (scoped API key verified).",
                        )
                    if stats_res.status_code == 403 and "not authorized for resource" in detail.lower():
                        return BrevoConnectionResult(
                            ok=True,
                            message="Brevo API key authenticated (scoped permissions without account/stats read access). Click Send Test Email to confirm sending.",
                        )
                    if stats_res.status_code == 401:
                        return BrevoConnectionResult(
                            ok=False,
                            message=f"Invalid Brevo API key ({_extract_brevo_error(stats_res)}).",
                            error_kind="AUTH",
                        )
                    return BrevoConnectionResult(
                        ok=False,
                        message=f"Invalid Brevo API key or unauthorized account permissions ({detail}).",
                        error_kind="AUTH",
                    )

                if response.status_code == 401:
                    detail = _extract_brevo_error(response)
                    return BrevoConnectionResult(
                        ok=False,
                        message=f"Invalid Brevo API key or unauthorized account permissions ({detail}).",
                        error_kind="AUTH",
                    )

                return BrevoConnectionResult(
                    ok=False,
                    message=_extract_brevo_error(response),
                    error_kind="TRANSIENT" if response.status_code >= 500 else "INVALID_REQUEST",
                )
        except httpx.TimeoutException:
            return BrevoConnectionResult(
                ok=False,
                message="Timed out while connecting to Brevo API.",
                error_kind="TRANSIENT",
            )
        except httpx.RequestError as exc:
            return BrevoConnectionResult(
                ok=False,
                message=f"Network error connecting to Brevo API: {exc}",
                error_kind="TRANSIENT",
            )

    def send_transactional_email(
        self,
        *,
        api_key: str,
        sender_name: str,
        sender_email: str,
        recipient_email: str,
        recipient_name: str,
        subject: str,
        html_body: str,
        text_body: str | None = None,
        tags: list[str] | None = None,
        notification_id: str | None = None,
    ) -> BrevoSendResult:
        """Send an email strictly to a single recipient (no CC/BCC or batch list)."""
        cleaned_key = (api_key or "").strip()
        if not cleaned_key:
            return BrevoSendResult(
                ok=False,
                error_message="Brevo API key is missing.",
                error_kind="AUTH",
                retryable=False,
            )

        payload: dict[str, Any] = {
            "sender": {
                "name": sender_name.strip() or "Student Management System",
                "email": sender_email.strip(),
            },
            "to": [
                {
                    "email": recipient_email.strip(),
                    "name": recipient_name.strip() or recipient_email.strip(),
                }
            ],
            "subject": subject,
            "htmlContent": html_body,
        }
        if text_body:
            payload["textContent"] = text_body
        if tags:
            payload["tags"] = tags
        if notification_id:
            payload["headers"] = {"X-Knowletive-Notification-Id": notification_id}

        headers = {
            "api-key": cleaned_key,
            "accept": "application/json",
            "content-type": "application/json",
        }

        try:
            with httpx.Client(timeout=self.timeout_seconds) as client:
                response = client.post(
                    f"{self.base_url}/smtp/email",
                    headers=headers,
                    json=payload,
                )
        except httpx.TimeoutException:
            return BrevoSendResult(
                ok=False,
                error_message="Request to Brevo SMTP API timed out.",
                error_kind="TRANSIENT",
                retryable=True,
            )
        except httpx.RequestError as exc:
            return BrevoSendResult(
                ok=False,
                error_message=f"Network error calling Brevo SMTP API: {exc}",
                error_kind="TRANSIENT",
                retryable=True,
            )

        if response.status_code in {200, 201, 202}:
            data = response.json() if response.content else {}
            message_id = data.get("messageId") if isinstance(data, dict) else None
            return BrevoSendResult(
                ok=True,
                message_id=message_id,
                status_code=response.status_code,
            )

        error_msg = _extract_brevo_error(response)
        if response.status_code in {401, 403}:
            return BrevoSendResult(
                ok=False,
                error_message=error_msg,
                error_kind="AUTH",
                retryable=False,
                status_code=response.status_code,
            )
        if response.status_code == 429:
            return BrevoSendResult(
                ok=False,
                error_message=error_msg,
                error_kind="RATE_LIMIT",
                retryable=True,
                status_code=response.status_code,
            )
        if response.status_code >= 500 or response.status_code == 408:
            return BrevoSendResult(
                ok=False,
                error_message=error_msg,
                error_kind="TRANSIENT",
                retryable=True,
                status_code=response.status_code,
            )

        return BrevoSendResult(
            ok=False,
            error_message=error_msg,
            error_kind="INVALID_REQUEST",
            retryable=False,
            status_code=response.status_code,
        )
