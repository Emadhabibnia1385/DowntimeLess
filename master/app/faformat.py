"""Persian digits, Jalali dates and Tehran time for text the master writes itself (bot and channel messages)."""
import datetime
from typing import Optional, Tuple

TEHRAN_OFFSET_S = 12600  # UTC+3:30, no daylight saving
_DIGITS = str.maketrans("0123456789.", "۰۱۲۳۴۵۶۷۸۹٫")
_G_DAYS = (0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334)


def digits(value: object) -> str:
    """Latin digits (and the decimal point) as Persian ones."""
    return str(value).translate(_DIGITS)


def jalali(gy: int, gm: int, gd: int) -> Tuple[int, int, int]:
    """A Gregorian date as (year, month, day) in the Solar Hijri calendar."""
    gy2 = gy + 1 if gm > 2 else gy
    days = 355666 + 365 * gy + (gy2 + 3) // 4 - (gy2 + 99) // 100 + (gy2 + 399) // 400 + gd + _G_DAYS[gm - 1]
    jy = -1595 + 33 * (days // 12053)
    days %= 12053
    jy += 4 * (days // 1461)
    days %= 1461
    if days > 365:
        jy += (days - 1) // 365
        days = (days - 1) % 365
    if days < 186:
        return jy, 1 + days // 31, 1 + days % 31
    return jy, 7 + (days - 186) // 30, 1 + (days - 186) % 30


def _civil(ts: int) -> Tuple[int, int, int, int, int]:
    t = datetime.datetime.fromtimestamp(ts + TEHRAN_OFFSET_S, datetime.timezone.utc)
    return t.year, t.month, t.day, t.hour, t.minute


def tehran_stamp(ts: int) -> str:
    """«۱۴۰۵/۰۹/۳۰ ساعت ۱۴:۰۵»: the Jalali date and the time in Tehran."""
    y, m, d, hh, mm = _civil(ts)
    jy, jm, jd = jalali(y, m, d)
    return digits("%04d/%02d/%02d" % (jy, jm, jd)) + " ساعت " + digits("%02d:%02d" % (hh, mm))


def ago(seconds: Optional[float]) -> str:
    """«۵ دقیقه پیش»; «-» when there is no time at all."""
    if seconds is None:
        return "-"
    s = max(0, int(seconds))
    for size, word in ((86400, "روز"), (3600, "ساعت"), (60, "دقیقه")):
        if s >= size:
            return "%s %s پیش" % (digits(s // size), word)
    return "همین حالا"


def percent(value: Optional[float]) -> str:
    """«۹۹٫۸٪»; «-» when nothing was measured."""
    if value is None:
        return "-"
    text = ("%.1f" % value).rstrip("0").rstrip(".")
    return digits(text) + "٪"
