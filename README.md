# MWS GPT Hub

Веб-приложение в формате AI workspace на базе MWS GPT: единый чат, память, работа с файлами, генерация изображений, document flow и голосовые сценарии.

## Что есть в проекте

- `web_app.py` — Flask API и сервер веб-приложения
- `llm_core/` — оркестрация, роутинг, память, MWS client, storage и backend services
- `frontend/` — React/Vite интерфейс чата
- `web/` — собранная статика и Flask templates
- `app.py` — консольный режим для локальной отладки

## Основные возможности

- текстовый чат
- автоматический выбор модели под задачу
- ручной выбор модели из доступного списка
- долгосрочная память по чатам и пользователям
- загрузка файлов и ответы по содержимому
- web search и разбор ссылок
- генерация изображений в чате
- анализ изображений через vision model
- генерация документов с экспортом в `docx`, `pdf`, `md`
- coding flow на отдельной модели
- голосовая транскрибация в поле ввода
- отдельный voice chat MVP с озвучкой ответа

## Используемые модели

- `mws-gpt-alpha` — основной текстовый чат
- `qwen2.5-72b-instruct` — сильный текстовый чат и документы
- `qwen3-coder-480b-a35b` — coding
- `qwen2.5-vl` / `qwen2.5-vl-72b` — vision
- `qwen-image` — генерация изображений
- `whisper-turbo-local` — ASR для аудио и голоса

## Важные оговорки

- `Whisper Turbo` убран из ручного выбора моделей и используется только в голосовых сценариях.
- Генерация изображений зависит от внешнего upstream MWS. Если `qwen-image` отвечает слишком долго, интерфейс может ждать до таймаута.
- Voice chat сейчас реализован как MVP: реплика записывается, распознается через Whisper, автоматически отправляется в чат, а ответ озвучивается через браузерный TTS.
- Качество и набор голосов для озвучки зависят от системы и браузера.

## Быстрый старт

1. Создай свой локальный файл `.env`.

Важно:

- используй свой собственный `MWS_API_KEY`
- не коммить `.env` в репозиторий
- не используй чужой рабочий ключ из другой машины или другого окружения

Пример содержимого `.env`:

```env
MWS_API_KEY=your_api_key
MWS_BASE_URL=https://api.gpt.mws.ru
MWS_TIMEOUT_SECONDS=60
MWS_IMAGE_TIMEOUT_SECONDS=300
MWS_VERIFY_SSL=false
```

2. Установи зависимости.

Backend:

```bash
pip install -r requirements.txt
```

Frontend:

```bash
npm install
```

3. При необходимости собери фронтенд:

```bash
npm run build
```

4. Запусти проект локально:

```bash
python3 web_app.py
```

5. Открой:

```text
http://127.0.0.1:5000
```

## Docker Compose

1. Создай `.env` со своим ключом:

```env
MWS_API_KEY=your_api_key
MWS_BASE_URL=https://api.gpt.mws.ru
MWS_TIMEOUT_SECONDS=60
MWS_IMAGE_TIMEOUT_SECONDS=300
MWS_VERIFY_SSL=false
```

2. Запусти контейнер:

```bash
docker compose up --build
```

3. Открой:

```text
http://127.0.0.1:5050
```

4. Остановить сервис:

```bash
docker compose down
```

5. Остановить сервис и удалить локальную память и загруженные файлы:

```bash
docker compose down -v
```

## Что хранится локально

В Docker volume `/app/.mts_memory` сохраняются:

- `sqlite` база памяти
- сообщения и чаты
- проиндексированные файлы
- загруженные вложения

## Frontend

Сборка фронтенда:

```bash
npm install
npm run build
```

Используемый стек:

- React 18
- Vite
- Tailwind CSS

## Консольный режим

Интерактивный чат:

```bash
python3 app.py
```

One-shot запрос:

```bash
python3 app.py --message "Привет! Коротко опиши, что ты умеешь."
```

## Полезные команды

Проверить контейнер:

```bash
docker compose ps
```

Посмотреть логи:

```bash
docker compose logs --tail=200
docker compose logs -f mts-mvp-web
```

## Структура сценариев

- `text_chat` — обычный диалог
- `file_qa` — ответ по загруженному файлу
- `url_summary` — разбор ссылки
- `web_search` — поиск в интернете
- `image_generation` — генерация изображения
- `image_understanding` — анализ картинки
- `document_generation` — документный режим
- `coding` — задачи по коду
- `audio_transcription` — ASR
