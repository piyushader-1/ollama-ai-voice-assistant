import os
import sqlite3
from datetime import datetime

DB_FOLDER = os.path.join(os.path.dirname(__file__), "database")
DB_PATH = os.path.join(DB_FOLDER, "assistant.db")


def get_connection():
    """Creates a connection to the local SQLite database."""
    os.makedirs(DB_FOLDER, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row  # Allows accessing columns by name
    return conn


def init_db():
    """Creates the conversations table if it does not already exist."""
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS conversations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_message TEXT NOT NULL,
            ai_response TEXT NOT NULL,
            timestamp TEXT NOT NULL
        )
    """)
    conn.commit()
    conn.close()


def save_conversation(user_message, ai_response):
    """Saves a single user-AI exchange into SQLite and returns its ID and timestamp."""
    conn = get_connection()
    cursor = conn.cursor()
    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    cursor.execute(
        """
        INSERT INTO conversations (user_message, ai_response, timestamp)
        VALUES (?, ?, ?)
        """,
        (user_message, ai_response, timestamp),
    )
    conv_id = cursor.lastrowid
    conn.commit()
    conn.close()
    return conv_id, timestamp


def get_all_conversations():
    """Retrieves all conversations ordered from newest to oldest."""
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT id, user_message, ai_response, timestamp
        FROM conversations
        ORDER BY id DESC
    """)
    rows = cursor.fetchall()
    conn.close()
    return [dict(row) for row in rows]


def delete_conversation(conv_id):
    """Deletes one specific conversation by ID."""
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM conversations WHERE id = ?", (conv_id,))
    deleted = cursor.rowcount > 0
    conn.commit()
    conn.close()
    return deleted


def clear_all_conversations():
    """Deletes all records from the conversations table."""
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM conversations")
    conn.commit()
    conn.close()