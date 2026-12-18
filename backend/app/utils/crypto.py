import base64
import hashlib
import hmac
import secrets

from app.core.config import settings


_PREFIX = "enc:v1:"


def _derive_keys() -> tuple[bytes, bytes]:
    raw_secret = (settings.EMAIL_ENCRYPTION_KEY or settings.SECRET_KEY or "").encode("utf-8")
    if not raw_secret:
        raise ValueError("Missing application secret key for encryption.")
    enc_key = hmac.new(raw_secret, b"knowletive-sdms:email-enc-v1", hashlib.sha256).digest()
    mac_key = hmac.new(raw_secret, b"knowletive-sdms:email-mac-v1", hashlib.sha256).digest()
    return enc_key, mac_key


def _keystream(enc_key: bytes, nonce: bytes, length: int) -> bytes:
    chunks: list[bytes] = []
    produced = 0
    counter = 0
    while produced < length:
        block = hmac.new(
            enc_key,
            nonce + counter.to_bytes(4, "big"),
            hashlib.sha256,
        ).digest()
        chunks.append(block)
        produced += len(block)
        counter += 1
    return b"".join(chunks)[:length]


def encrypt_secret(plaintext: str) -> str:
    """Encrypt a sensitive string with authenticated HMAC-SHA256 stream encryption."""
    value = plaintext.strip()
    if not value:
        raise ValueError("Cannot encrypt an empty secret.")

    enc_key, mac_key = _derive_keys()
    nonce = secrets.token_bytes(16)
    data = value.encode("utf-8")
    stream = _keystream(enc_key, nonce, len(data))
    ciphertext = bytes(a ^ b for a, b in zip(data, stream))
    mac = hmac.new(mac_key, b"v1|" + nonce + ciphertext, hashlib.sha256).digest()

    return (
        f"{_PREFIX}"
        f"{base64.urlsafe_b64encode(nonce).decode('ascii')}:"
        f"{base64.urlsafe_b64encode(ciphertext).decode('ascii')}:"
        f"{base64.urlsafe_b64encode(mac).decode('ascii')}"
    )


def decrypt_secret(token: str | None) -> str | None:
    """Verify integrity and decrypt a stored secret token."""
    if not token:
        return None
    if not token.startswith(_PREFIX):
        raise ValueError("Unsupported encrypted secret format.")

    payload = token[len(_PREFIX):]
    parts = payload.split(":")
    if len(parts) != 3:
        raise ValueError("Malformed encrypted secret payload.")

    nonce = base64.urlsafe_b64decode(parts[0].encode("ascii"))
    ciphertext = base64.urlsafe_b64decode(parts[1].encode("ascii"))
    mac = base64.urlsafe_b64decode(parts[2].encode("ascii"))

    enc_key, mac_key = _derive_keys()
    expected_mac = hmac.new(
        mac_key, b"v1|" + nonce + ciphertext, hashlib.sha256
    ).digest()
    if not hmac.compare_digest(mac, expected_mac):
        raise ValueError("Encrypted secret integrity verification failed.")

    stream = _keystream(enc_key, nonce, len(ciphertext))
    plaintext = bytes(a ^ b for a, b in zip(ciphertext, stream))
    return plaintext.decode("utf-8")


def mask_secret(secret: str | None) -> str | None:
    """Return a non-reversible masked preview for UI display."""
    if not secret:
        return None
    cleaned = secret.strip()
    if not cleaned:
        return None
    if len(cleaned) <= 8:
        return f"****{cleaned[-2:]}" if len(cleaned) > 2 else "****"
    prefix = cleaned[:8] if "-" in cleaned[:10] else cleaned[:4]
    return f"{prefix}****{cleaned[-4:]}"
