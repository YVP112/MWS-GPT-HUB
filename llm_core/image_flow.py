from __future__ import annotations

import json
import re
from typing import Any


_EXPLICIT_IMAGE_PREFIXES = (
    "нарисуй",
    "сгенерируй",
    "создай",
    "изобрази",
    "illustrate ",
    "draw ",
    "generate ",
    "create ",
)

_NON_IMAGE_SWITCH_MARKERS = (
    "http://",
    "https://",
    "word",
    "docx",
    "pdf",
    "ворд",
    "пдф",
    "документ",
    "файл",
    "код",
    "python",
    "javascript",
    "typescript",
    "react",
    "sql",
    "debug",
    "ошибка",
    "новая тема",
    "теперь текстом",
    "теперь просто текстом",
    "вернемся к тексту",
    "вернёмся к тексту",
    "без картинки",
    "без изображения",
    "ответь текстом",
    "расскажи",
    "объясни",
    "кто это",
    "что это",
    "почему",
    "зачем",
    "спасибо",
    "понятно",
    "ясно",
    "окей",
)

_QUESTION_PREFIXES = (
    "как ",
    "какая ",
    "какой ",
    "какие ",
    "кто ",
    "что ",
    "где ",
    "когда ",
    "почему ",
    "зачем ",
    "можешь рассказать",
    "можно узнать",
)

_EDIT_REFERENCE_MARKERS = (
    "его ",
    "его.",
    "его,",
    "её ",
    "её.",
    "её,",
    "ее ",
    "ее.",
    "ее,",
    "их ",
    "их.",
    "их,",
    "same ",
    "той же",
    "тот же",
    "такой же",
)

_EDIT_ACTION_MARKERS = (
    "добавь",
    "убери",
    "измени",
    "поменяй",
    "замени",
    "оставь",
    "перерисуй",
    "сделай",
    "пусть ",
    "add ",
    "remove ",
    "change ",
    "replace ",
    "keep ",
    "make it",
)

_EDIT_PROPERTY_MARKERS = (
    "фон",
    "стиль",
    "свет",
    "цвет",
    "реалистич",
    "ярче",
    "темнее",
    "контраст",
    "насыщ",
    "старше",
    "моложе",
    "шрам",
    "тату",
    "тень",
    "одежд",
    "лицо",
    "волос",
    "бород",
    "усы",
    "глаза",
    "портрет",
    "крупный план",
    "background",
    "style",
    "lighting",
    "color",
    "realistic",
    "scar",
)

_SOFT_EDIT_MARKERS = (
    "чуть ",
    "слегка",
    "более ",
    "менее ",
    "без ",
    "вместо ",
    "теперь ",
)

_TEXT_RENDER_MARKERS = (
    "надпись",
    "надписи",
    "текст",
    "буквы",
    "caption",
    "letters",
    "text ",
)

_INTERFACE_RENDER_MARKERS = (
    "интерфейс",
    "скриншот",
    "ui",
    "app",
    "website",
    "сайт",
    "веб-интерфейс",
)

_IMAGE_VALUE_KEYS = (
    "url",
    "image_url",
    "src",
    "href",
    "b64_json",
    "base64",
    "image_base64",
    "image",
    "images",
    "output",
    "outputs",
    "result",
    "results",
    "data",
    "artifacts",
    "content",
)

_BASE64_PATTERN = re.compile(r"^[A-Za-z0-9+/=\s]+$")


def normalize_prompt_text(value: str) -> str:
    return " ".join((value or "").strip().split())


def looks_like_base64_image(value: str) -> bool:
    compact = "".join((value or "").split())
    if len(compact) <= 128:
        return False
    return bool(_BASE64_PATTERN.fullmatch(compact))


def coerce_image_payload_to_display_value(value: str) -> str:
    normalized = normalize_prompt_text(value)
    if not normalized:
        return ""
    if normalized.startswith("data:image/"):
        return normalized
    if normalized.startswith("http://") or normalized.startswith("https://"):
        return normalized
    if looks_like_base64_image(normalized):
        return f"data:image/png;base64,{''.join(normalized.split())}"
    return ""


def extract_image_payload_value(payload: Any, depth: int = 0) -> str:
    if depth > 4 or payload is None:
        return ""

    if isinstance(payload, str):
        display_value = coerce_image_payload_to_display_value(payload)
        if display_value:
            return display_value
        stripped = payload.strip()
        if stripped[:1] in {"{", "["}:
            try:
                decoded = json.loads(stripped)
            except json.JSONDecodeError:
                return ""
            return extract_image_payload_value(decoded, depth=depth + 1)
        return ""

    if isinstance(payload, list):
        for item in payload:
            candidate = extract_image_payload_value(item, depth=depth + 1)
            if candidate:
                return candidate
        return ""

    if isinstance(payload, dict):
        for key in _IMAGE_VALUE_KEYS:
            if key not in payload:
                continue
            candidate = extract_image_payload_value(payload.get(key), depth=depth + 1)
            if candidate:
                return candidate
        for item in payload.values():
            candidate = extract_image_payload_value(item, depth=depth + 1)
            if candidate:
                return candidate
        return ""

    return ""


def looks_like_explicit_new_image_request(message: str) -> bool:
    lowered = normalize_prompt_text(message).lower()
    if not lowered:
        return False
    return any(lowered.startswith(prefix) for prefix in _EXPLICIT_IMAGE_PREFIXES)


def looks_like_non_image_switch(message: str) -> bool:
    lowered = normalize_prompt_text(message).lower()
    if not lowered:
        return False
    if any(marker in lowered for marker in _NON_IMAGE_SWITCH_MARKERS):
        return True
    if lowered.startswith(_QUESTION_PREFIXES):
        return True
    if lowered.endswith("?") and not any(marker in lowered for marker in (*_EDIT_ACTION_MARKERS, *_EDIT_PROPERTY_MARKERS)):
        return True
    return False


def looks_like_standalone_visual_prompt(message: str) -> bool:
    lowered = normalize_prompt_text(message).lower()
    if not lowered:
        return False
    if looks_like_explicit_new_image_request(lowered):
        return True
    if looks_like_non_image_switch(lowered):
        return False
    if any(marker in lowered for marker in (*_EDIT_REFERENCE_MARKERS, *_EDIT_ACTION_MARKERS, *_SOFT_EDIT_MARKERS)):
        return False
    words = lowered.split()
    if len(words) < 3:
        return False
    if any(separator in lowered for separator in (",", ";", ":")):
        return True
    return len(words) >= 4


def looks_like_followup_image_edit(message: str) -> bool:
    lowered = normalize_prompt_text(message).lower()
    if not lowered:
        return False
    if looks_like_explicit_new_image_request(lowered) or looks_like_non_image_switch(lowered):
        return False
    if any(marker in lowered for marker in _EDIT_REFERENCE_MARKERS):
        return True
    if any(marker in lowered for marker in _EDIT_ACTION_MARKERS):
        return True
    if any(marker in lowered for marker in _EDIT_PROPERTY_MARKERS):
        return True
    if any(marker in lowered for marker in _SOFT_EDIT_MARKERS) and len(lowered.split()) <= 14:
        return True
    return False


def infer_image_request_mode(message: str, *, session_active: bool) -> str | None:
    normalized = normalize_prompt_text(message)
    if not normalized:
        return None
    if looks_like_non_image_switch(normalized):
        return None
    if looks_like_standalone_visual_prompt(normalized):
        return "new_image"
    if not session_active:
        return None
    if looks_like_followup_image_edit(normalized):
        return "followup_edit"
    if not normalized.endswith("?") and len(normalized.split()) <= 14:
        return "followup_edit"
    return None


def _requests_text_render(message: str) -> bool:
    lowered = normalize_prompt_text(message).lower()
    return any(marker in lowered for marker in _TEXT_RENDER_MARKERS)


def _requests_interface_render(message: str) -> bool:
    lowered = normalize_prompt_text(message).lower()
    return any(marker in lowered for marker in _INTERFACE_RENDER_MARKERS)


def compose_followup_image_prompt(root_prompt: str, edits: list[str]) -> str:
    normalized_root = normalize_prompt_text(root_prompt)
    normalized_edits = [normalize_prompt_text(item) for item in edits if normalize_prompt_text(item)]
    if not normalized_edits:
        return normalized_root

    prompt_parts = [
        normalized_root,
        "Сохранить того же персонажа, ту же сцену, композицию и ракурс, если это не меняется явно.",
        f"Изменить только следующее: {'; '.join(normalized_edits[-4:])}.",
    ]
    combined = " ".join([normalized_root, *normalized_edits])
    if not _requests_text_render(combined):
        prompt_parts.append("Без случайных надписей, букв, логотипов и водяных знаков.")
    if not _requests_interface_render(combined):
        prompt_parts.append("Не интерфейс, не скриншот, не коллаж.")
    return " ".join(part for part in prompt_parts if part)
