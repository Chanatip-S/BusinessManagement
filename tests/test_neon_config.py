"""Check Neon URL conversion without accessing a live database."""
from app.database import normalize_database_url


def test_neon_connection_url():
    url = 'postgresql://user:pass@host/db?sslmode=require&channel_binding=require'
    assert normalize_database_url(url) == 'postgresql+psycopg://' + url.split('://', 1)[1]
    assert normalize_database_url('postgres://host/db') == 'postgresql+psycopg://host/db'
    assert normalize_database_url('sqlite:///./inventory.db') == 'sqlite:///./inventory.db'
    assert normalize_database_url('postgresql+psycopg://host/db') == 'postgresql+psycopg://host/db'
