"""Talking to the agent from the bot: /agent (or the button) opens a chat, plain text goes to the agent, /stop closes it."""
import html
import time
from typing import Any, List, Optional

from ...errors import DLError
from ...settings import get_settings
from ...workspaces import default_workspace, member_role
from . import runner, service

IDLE_S = 3600
BUTTON = [[{"text": "💬 گفت‌وگو با دستیار", "callback_data": "ai:start"}]]


def _staff(db, tg_id: int):
    user = db.execute("SELECT id FROM users WHERE tg_id=?", (tg_id,)).fetchone()
    ws = default_workspace(db, user["id"]) if user else None
    if ws is None or member_role(db, ws, user["id"]) not in ("owner", "admin"):
        return None
    return user["id"], ws


def buttons(db, tg_id: int) -> Optional[List[List[Any]]]:
    return BUTTON if _staff(db, tg_id) else None


def start(tg, db, chat: int, ws: int, user_id: int) -> None:
    if member_role(db, ws, user_id) not in ("owner", "admin"):
        tg.send(chat, "⛔ گفت‌وگو با دستیار فقط برای مالک و مدیرهای پنل است.")
        return
    if not service.settings(db, ws)["credential_id"]:
        url = get_settings().public_url.rstrip("/") + "/assistant?tab=settings"
        tg.send(chat, "⚙️ اول در پنل، صفحهٔ «دستیار» ← «تنظیمات»، یک کلید Claude یا ChatGPT انتخاب کنید. کلید را در تلگرام نفرستید.\n"
                + html.escape(url))
        return
    conv = runner.new_conversation(db, ws, user_id, "telegram", "گفت‌وگو در تلگرام")
    db.execute("INSERT INTO ai_telegram_chats (tg_id, workspace_id, user_id, conversation_id, until) VALUES (?,?,?,?,?) "
               "ON CONFLICT(tg_id) DO UPDATE SET workspace_id=excluded.workspace_id, user_id=excluded.user_id, "
               "conversation_id=excluded.conversation_id, until=excluded.until", (chat, ws, user_id, conv, int(time.time()) + IDLE_S))  # ws: caller_row - ws is the person's own, checked above
    tg.send(chat, "🤖 <b>دستیار آماده است.</b>\nسؤال یا کارتان را بنویسید، مثلاً «سرورها رو چک کن».\n"
                  "می‌توانید کار هم بسپارید، مثلاً «بین این دو سرور تانل بزن». برای توقف و پایان: /stop")


def stop(tg, db, chat: int) -> None:
    db.execute("UPDATE ai_conversations SET stop=1 WHERE status='running' AND id=(SELECT conversation_id FROM ai_telegram_chats WHERE tg_id=?)", (chat,))  # ws: caller_row - the person's own chat
    db.execute("DELETE FROM ai_telegram_chats WHERE tg_id=?", (chat,))  # ws: caller_row - the person's own chat
    tg.send(chat, "گفت‌وگو با دستیار بسته شد. برای شروع دوباره: /agent")


def forward(tg, db, chat: int, text: str) -> bool:
    """True when this private chat is talking to the agent and the text went to it."""
    row = db.execute("SELECT * FROM ai_telegram_chats WHERE tg_id=? AND until>?", (chat, int(time.time()))).fetchone()  # ws: caller_row - the sender's own chat
    if not row:
        return False
    if member_role(db, row["workspace_id"], row["user_id"]) not in ("owner", "admin"):
        stop(tg, db, chat)
        return True
    db.execute("UPDATE ai_telegram_chats SET until=? WHERE tg_id=?", (int(time.time()) + IDLE_S, chat))  # ws: caller_row - the sender's own chat
    try:
        runner.begin(db, row["workspace_id"], row["conversation_id"], row["user_id"], text[:8000], tg, chat)
    except DLError as exc:
        tg.send(chat, "⏳ هنوز روی پیام قبلی کار می‌کنم؛ کمی صبر کنید." if exc.code == "ai.busy" else "⛔ " + exc.code)
        return True
    tg.send(chat, "🔎 در حال بررسی…")
    return True
