from llm_core.schemas import ChatRequest


class TaskClassifier:
    def classify(self, request: ChatRequest) -> str:
        if request.task_type:
            return request.task_type
        if request.attachments:
            attachment_types = {attachment.type for attachment in request.attachments}

            if "audio" in attachment_types:
                return "audio_transcription"
            if "image" in attachment_types:
                return "image_understanding"
            if "file" in attachment_types:
                return "file_qa"
            if "url" in attachment_types:
                return "url_summary"

        lowered = request.message.lower()

        if "http://" in lowered or "https://" in lowered:
            return "url_summary"
        if any(
            token in lowered
            for token in (
                "найди",
                "поиск",
                "search",
                "latest",
                "проверь в интернете",
                "в интернете",
                "в сети",
                "свежие данные",
                "актуальн",
                "погода",
                "температура",
                "прогноз",
                "новости",
                "сейчас в москве",
                "курс валют",
            )
        ):
            return "web_search"
        if any(
            pattern in lowered
            for pattern in (
                "кто такой ",
                "кто такая ",
                "кто такие ",
                "что за ",
                "расскажи про ",
                "расскажи что-то про ",
                "что ты знаешь про ",
            )
        ):
            return "web_search"
        if any(
            token in lowered
            for token in (
                "создай документ",
                "сделай документ",
                "сделай файл",
                "создай файл",
                "подготовь документ",
                "word",
                "ворд",
                "word файл",
                "word-файл",
                "ворд файл",
                "ворд-файл",
                ".docx",
                ".pdf",
                "pdf",
                "пдф",
                "docx",
                "коммерческое предложение",
                "кп",
                "договор",
                "отчет",
                "отчёт",
                "техническое задание",
                "тз",
                "презентабельный документ",
                "сформируй документ",
                "экспортируй в word",
                "экспортируй в pdf",
            )
        ):
            return "document_generation"
        if any(
            token in lowered
            for token in (
                "напиши код",
                "сгенерируй код",
                "помоги с кодом",
                "исправь код",
                "рефакторинг",
                "refactor",
                "debug",
                "bug",
                "stack trace",
                "ошибка в коде",
                "python",
                "javascript",
                "typescript",
                "react",
                "flask",
                "sql",
                "api endpoint",
            )
        ):
            return "coding"
        if any(
            token in lowered
            for token in (
                "нарисуй",
                "сгенерируй ",
                "сгенерируй картинку",
                "сгенерируй изображение",
                "сгенерируй фото",
                "сгенерируй арт",
                "сгенерируй иллюстрацию",
                "generate image",
                "create image",
                "создай картинку",
                "создай изображение",
                "создай арт",
                "создай иллюстрацию",
                "image generation",
            )
        ):
            return "image_generation"

        return "text_chat"
