"""Password hashing and opaque session token helpers."""
import hashlib
import hmac
import os
import secrets
from datetime import timedelta

from app.database import utc_now

ITERATIONS = 390_000
TOKEN_HOURS = max(1, int(os.getenv("TOKEN_LIFETIME_HOURS", "12")))


def hash_password(password: str) -> str:
    """Turn a password into a salted, one-way hash for storage.

    A random salt makes identical passwords hash differently. The
    original password must never be saved in the users table."""
    # A unique random salt prevents identical passwords having identical hashes.
    salt = secrets.token_bytes(16)
    key = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, ITERATIONS)
    return f"pbkdf2_sha256${ITERATIONS}${salt.hex()}${key.hex()}"


def verify_password(password: str, stored: str) -> bool:
    """Check a login password against its stored hash.

    Recompute PBKDF2 using the saved salt and iteration count, then
    use a timing-safe comparison. Malformed hashes fail safely."""
    try:
        algorithm, rounds, salt_hex, key_hex = stored.split("$")
        if algorithm != "pbkdf2_sha256":
            return False
        actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt_hex), int(rounds))
        # Constant-time comparison limits password checking timing leaks.
        return hmac.compare_digest(actual, bytes.fromhex(key_hex))
    except (ValueError, TypeError):
        return False


def new_token() -> tuple[str, str]:
    """Create a random login token and its SHA-256 digest.

    Only the digest is saved in the database; the raw token is
    returned to the client for the Authorization header."""
    raw_token = secrets.token_urlsafe(32)
    return raw_token, token_digest(raw_token)


def token_digest(token: str) -> str:
    """Hash a bearer token before looking it up in the database.

    Storing token digests rather than raw tokens reduces exposure
    if someone gains read access to the database."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def token_expiration():
    """Calculate the UTC timestamp when a new login session expires.

    The lifetime comes from TOKEN_LIFETIME_HOURS, defaulting to 12 hours."""
    return utc_now() + timedelta(hours=TOKEN_HOURS)
