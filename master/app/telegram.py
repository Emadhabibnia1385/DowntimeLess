import logging
from typing import Any, Dict, List, Optional, Union

import httpx

log = logging.getLogger("dl.telegram")


class Telegram:
    def __init__(self, token: str):
        self.token = token
        self.client = httpx.Client(timeout=httpx.Timeout(35, connect=10))

    def call(self, method: str, **params: Any) -> Any:
        r = self.client.post("https://api.telegram.org/bot%s/%s" % (self.token, method), json=params)
        data = r.json()
        if not data.get("ok"):
            raise RuntimeError("telegram %s failed: %s" % (method, data.get("description")))
        return data["result"]

    def me(self) -> Dict[str, Any]:
        return self.call("getMe")

    def bot_id(self) -> int:
        if not getattr(self, "_bot_id", None):
            self._bot_id = int(self.me()["id"])
        return self._bot_id

    def chat_admins(self, chat_id: Union[int, str]) -> Optional[List[Dict[str, Any]]]:
        """The administrators of a group or channel (ChatMember objects); None when Telegram refuses (a private chat,
        a chat the bot is not in, an unknown chat)."""
        try:
            return self.call("getChatAdministrators", chat_id=chat_id)
        except Exception as exc:
            log.warning("getChatAdministrators %s failed: %s", chat_id, exc)
            return None

    def updates(self, offset: int) -> List[Dict[str, Any]]:
        return self.call("getUpdates", offset=offset, timeout=25, allowed_updates=["message", "callback_query"])

    def send(self, chat_id: Union[int, str], text: str, buttons: Optional[List[List[Dict[str, str]]]] = None, thread: Optional[int] = None) -> bool:
        """Send a message; False when Telegram refused it. A blocked bot must never break the caller."""
        extra: Dict[str, Any] = {"reply_markup": {"inline_keyboard": buttons}} if buttons else {}
        if thread is not None:
            extra["message_thread_id"] = thread
        try:
            self.call("sendMessage", chat_id=chat_id, text=text, parse_mode="HTML", disable_web_page_preview=True, **extra)
            return True
        except Exception as exc:
            log.warning("send to %s failed: %s", chat_id, exc)
            return False

    def send_rich(self, chat_id: Union[int, str], rich: Dict[str, Any]) -> Optional[int]:
        """sendRichMessage (an InputRichMessage), silently; the new message id, or None when Telegram refused it."""
        try:
            return int(self.call("sendRichMessage", chat_id=chat_id, rich_message=rich, disable_notification=True)["message_id"])
        except Exception as exc:
            log.warning("rich send to %s failed: %s", chat_id, exc)
            return None

    def send_html(self, chat_id: Union[int, str], text: str) -> Optional[int]:
        """sendMessage with HTML, silently; the new message id, or None when Telegram refused it."""
        try:
            return int(self.call("sendMessage", chat_id=chat_id, text=text, parse_mode="HTML", disable_web_page_preview=True,
                                 disable_notification=True)["message_id"])
        except Exception as exc:
            log.warning("send to %s failed: %s", chat_id, exc)
            return None

    def edit_rich(self, chat_id: Union[int, str], message_id: int, rich: Dict[str, Any]) -> bool:
        return self._edit(chat_id=chat_id, message_id=message_id, rich_message=rich)

    def edit_html(self, chat_id: Union[int, str], message_id: int, text: str) -> bool:
        return self._edit(chat_id=chat_id, message_id=message_id, text=text, parse_mode="HTML", disable_web_page_preview=True)

    def _edit(self, **params: Any) -> bool:
        """editMessageText; an unchanged message counts as edited."""
        try:
            self.call("editMessageText", **params)
            return True
        except Exception as exc:
            if "not modified" in str(exc):
                return True
            log.warning("edit of %s failed: %s", params.get("message_id"), exc)
            return False

    def edit(self, chat_id: int, message_id: int, text: str) -> None:
        try:
            self.call("editMessageText", chat_id=chat_id, message_id=message_id, text=text, parse_mode="HTML")
        except Exception as exc:
            log.warning("edit failed: %s", exc)

    def answer(self, callback_id: str, text: str = "") -> None:
        try:
            self.call("answerCallbackQuery", callback_query_id=callback_id, text=text)
        except Exception as exc:
            log.warning("answer failed: %s", exc)
