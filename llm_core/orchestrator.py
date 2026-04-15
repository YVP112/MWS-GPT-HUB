import re
from dataclasses import asdict
from datetime import UTC, datetime

from llm_core.classifier import TaskClassifier
from llm_core.image_flow import compose_followup_image_prompt, infer_image_request_mode
from llm_core.memory_policy import MemoryPolicy
from llm_core.model_registry import VISION_FALLBACK_MODELS
from llm_core.mws_client import MWSClient
from llm_core.prompts import build_context_prompt, build_system_prompt, build_user_prompt
from llm_core.router import Router
from llm_core.schemas import ChatRequest, ChatResponse
from llm_core.tools import ToolExecutor


class Orchestrator:
    def __init__(self) -> None:
        self.classifier = TaskClassifier()
        self.router = Router()
        self.memory_policy = MemoryPolicy()
        self.tools = ToolExecutor()
        self.client = MWSClient()

    def handle(self, request: ChatRequest) -> ChatResponse:
        task_type = self.classifier.classify(request)
        request.task_type = task_type
        decision = self.router.route(request, task_type)
        recent_history = (
            self.memory_policy.fetch_recent_history(request)
            if decision.use_memory and hasattr(self.memory_policy, "fetch_recent_history")
            else []
        )

        memory = self.memory_policy.fetch(request) if decision.use_memory else self.memory_policy.fetch(
            ChatRequest(
                user_id=request.user_id,
                chat_id=request.chat_id,
                message="",
                attachments=[],
                mode=request.mode,
                selected_model=request.selected_model,
                task_type=task_type,
            )
        )

        tool_results = [self.tools.run(tool_name, request) for tool_name in decision.tool_calls]
        sources = self._collect_sources(tool_results)
        tool_payloads = [
            {
                "name": result.name,
                "content": result.content,
                "metadata": result.metadata,
            }
            for result in tool_results
        ]

        execution_metadata: dict[str, object] = {}
        if task_type in {"audio_transcription", "image_generation", "image_understanding"}:
            answer, execution_metadata = self._execute_non_chat(
                request,
                decision,
                memory=memory,
                recent_history=recent_history,
            )
        else:
            system_prompt = build_system_prompt(task_type)
            if hasattr(self.client, "chat_completion_with_history"):
                context_prompt = build_context_prompt(request, memory, tool_results)
                answer = self.client.chat_completion_with_history(
                    model=decision.model,
                    system_prompt=system_prompt,
                    conversation_history=recent_history,
                    user_message=request.message,
                    context_prompt=context_prompt,
                )
            else:
                user_prompt = build_user_prompt(request, memory, tool_results, recent_history=recent_history)
                answer = self.client.chat_completion(
                    model=decision.model,
                    system_prompt=system_prompt,
                    user_prompt=user_prompt,
                )
        answer = self._postprocess_answer(task_type, answer, request)

        effective_model = str(execution_metadata.pop("model_used_override", decision.model))
        response_metadata = {
            "reason": decision.reason,
            "model_used": effective_model,
            "endpoint_kind": decision.endpoint_kind,
            "tools_used": decision.tool_calls,
            "sources": sources,
            "tool_outputs": tool_payloads,
            "memory_packet": asdict(memory),
            "recent_history_len": len(recent_history),
            "context_used": bool(
                recent_history
                or memory.chat_summary
                or memory.user_facts
                or memory.preferences
                or memory.relevant_docs
                or memory.ongoing_tasks
            ),
        }
        response_metadata.update(execution_metadata)
        if task_type == "document_generation":
            response_metadata["export_formats"] = ["docx", "pdf", "md"]

        if self.memory_policy.should_store(request, answer):
            if hasattr(self.memory_policy, "write"):
                _writeback_payload = self.memory_policy.write(
                    request,
                    answer,
                    answer_metadata=response_metadata,
                )
            else:
                _writeback_payload = self.memory_policy.build_writeback(request, answer)

        if task_type == "image_generation":
            self._persist_image_session(
                request=request,
                answer=answer,
                response_metadata=response_metadata,
            )

        return ChatResponse(
            answer=answer,
            task_type=decision.task_type,
            model_used=effective_model,
            tools_used=decision.tool_calls,
            memory_used=decision.use_memory,
            sources=sources,
            metadata=response_metadata,
        )

    def _execute_non_chat(
        self,
        request: ChatRequest,
        decision,
        memory: object | None = None,
        recent_history: list[dict[str, str]] | None = None,
    ) -> tuple[str, dict[str, object]]:
        if decision.endpoint_kind == "image_generation":
            prompt, prompt_metadata = self._build_image_generation_prompt(
                request,
                memory=memory,
                recent_history=recent_history or [],
            )
            return (
                self.client.generate_image(
                    model=decision.model,
                    prompt=prompt,
                ),
                {
                    "image_prompt_used": prompt,
                    **prompt_metadata,
                },
            )

        if decision.endpoint_kind == "audio_transcription":
            attachment = next((item for item in request.attachments if item.type in {"audio", "voice_note"}), None)
            if attachment is None:
                return "Не найдено аудио-вложение для расшифровки.", {}
            file_path = str(attachment.metadata.get("file_path", "")).strip()
            if not file_path:
                return "Для расшифровки аудио нужен file_path в metadata вложения.", {}
            return (
                self.client.transcribe_audio(
                    model=decision.model,
                    file_path=file_path,
                    prompt=request.message,
                ),
                {},
            )

        if decision.task_type == "image_understanding":
            attachment = next((item for item in request.attachments if item.type == "image"), None)
            if attachment is None:
                return "Не найдено изображение для визуального анализа.", {}
            image_url = str(
                attachment.url
                or attachment.metadata.get("public_url", "")
                or attachment.metadata.get("preview_url", "")
            ).strip()
            vision_answer, used_model = self.client.vision_completion(
                    model=decision.model,
                    system_prompt=build_system_prompt("image_understanding"),
                    user_message=request.message,
                    image_url=image_url,
                    fallback_models=VISION_FALLBACK_MODELS,
                )
            return (
                vision_answer,
                {
                    "vision_image_url_used": image_url,
                    "model_used_override": used_model,
                },
            )

        return (
            f"Для task_type='{decision.task_type}' выбран endpoint_kind='{decision.endpoint_kind}', "
            "но обработчик не реализован.",
            {},
        )

    def _build_image_generation_prompt(
        self,
        request: ChatRequest,
        memory: object | None = None,
        recent_history: list[dict[str, str]] | None = None,
    ) -> tuple[str, dict[str, object]]:
        current_prompt = str(request.message or "").strip()
        if not current_prompt:
            return current_prompt, {"image_request_mode": "new_image", "image_session_used": False}

        last_image_context = self._get_last_image_context(request.chat_id)
        session_active = bool(last_image_context.get("last_turn_is_image"))
        request_mode = infer_image_request_mode(current_prompt, session_active=session_active) or "new_image"
        session = self._get_image_session(request.chat_id)
        session_root = (
            str((session or {}).get("root_prompt") or last_image_context.get("root_prompt") or current_prompt).strip()
        )
        session_edits = [
            str(item).strip()
            for item in ((session or {}).get("edits") or [])
            if str(item).strip()
        ]

        if request_mode == "followup_edit" and session_root:
            compiled_edits = [*session_edits, current_prompt][-6:]
            prompt = compose_followup_image_prompt(session_root, compiled_edits)
        else:
            request_mode = "new_image"
            session_root = current_prompt
            compiled_edits = []
            prompt = current_prompt

        return prompt, {
            "image_request_mode": request_mode,
            "image_session_used": request_mode == "followup_edit",
            "image_session_root_prompt": session_root,
            "image_session_edits": compiled_edits,
            "image_previous_prompt": str(last_image_context.get("prompt_used") or ""),
            "image_recent_history_len": len(recent_history or []),
            "image_memory_summary_used": bool(getattr(memory, "chat_summary", "")),
        }

    def _get_storage(self):
        backend = getattr(self.memory_policy, "backend", None)
        return getattr(backend, "storage", None)

    def _get_chat_metadata(self, chat_id: str) -> dict[str, object]:
        storage = self._get_storage()
        if storage is None or not hasattr(storage, "get_chat"):
            return {}
        chat = storage.get_chat(chat_id)
        metadata = (chat or {}).get("metadata", {})
        return metadata if isinstance(metadata, dict) else {}

    def _get_image_session(self, chat_id: str) -> dict[str, object]:
        metadata = self._get_chat_metadata(chat_id)
        session = metadata.get("image_session", {})
        return session if isinstance(session, dict) else {}

    def _get_last_image_context(self, chat_id: str, limit: int = 24) -> dict[str, object]:
        storage = self._get_storage()
        if storage is None:
            return {}
        messages = storage.list_recent_messages(chat_id, limit=limit)
        last_assistant = next((item for item in reversed(messages) if item.get("role") == "assistant"), None)
        if (last_assistant or {}).get("task_type") != "image_generation":
            return {"last_turn_is_image": False}

        last_assistant_index = next(
            (index for index in range(len(messages) - 1, -1, -1) if messages[index] is last_assistant),
            None,
        )
        if last_assistant_index is None:
            return {"last_turn_is_image": True}

        user_message = next(
            (
                messages[index]
                for index in range(last_assistant_index - 1, -1, -1)
                if messages[index].get("role") == "user"
            ),
            None,
        )
        assistant_metadata = (last_assistant or {}).get("metadata", {})
        if not isinstance(assistant_metadata, dict):
            assistant_metadata = {}

        return {
            "last_turn_is_image": True,
            "prompt_used": str(assistant_metadata.get("image_prompt_used") or "").strip(),
            "root_prompt": str(
                assistant_metadata.get("image_session_root_prompt")
                or assistant_metadata.get("image_prompt_used")
                or (user_message or {}).get("content", "")
            ).strip(),
            "user_prompt": str((user_message or {}).get("content", "")).strip(),
            "assistant_answer": str((last_assistant or {}).get("content", "")).strip(),
        }

    def _persist_image_session(
        self,
        request: ChatRequest,
        answer: str,
        response_metadata: dict[str, object],
    ) -> None:
        storage = self._get_storage()
        if storage is None or not hasattr(storage, "update_chat_metadata"):
            return

        root_prompt = str(response_metadata.get("image_session_root_prompt") or request.message or "").strip()
        edits = [
            str(item).strip()
            for item in (response_metadata.get("image_session_edits") or [])
            if str(item).strip()
        ]
        if not root_prompt:
            return

        result_kind = "text"
        result_ref = ""
        normalized_answer = str(answer or "").strip()
        if normalized_answer.startswith("http://") or normalized_answer.startswith("https://"):
            result_kind = "url"
            result_ref = normalized_answer
        elif normalized_answer.startswith("data:image/"):
            result_kind = "data_url"
        elif len(normalized_answer) > 128 and all(char.isalnum() or char in "+/=\n\r\t " for char in normalized_answer):
            result_kind = "base64"

        chat_metadata = self._get_chat_metadata(request.chat_id)
        next_metadata = {
            **chat_metadata,
            "image_session": {
                "root_prompt": root_prompt,
                "edits": edits,
                "last_user_request": str(request.message or "").strip(),
                "last_prompt_used": str(response_metadata.get("image_prompt_used") or request.message or "").strip(),
                "last_request_mode": str(response_metadata.get("image_request_mode") or "new_image"),
                "last_result_kind": result_kind,
                "updated_at": datetime.now(UTC).isoformat(timespec="seconds"),
            },
        }
        if result_ref:
            next_metadata["image_session"]["last_result_ref"] = result_ref

        storage.update_chat_metadata(
            user_id=request.user_id,
            chat_id=request.chat_id,
            metadata=next_metadata,
            replace=True,
        )

    def _collect_sources(self, tool_results: list) -> list[str]:
        ordered_sources: list[str] = []
        seen: set[str] = set()
        for result in tool_results:
            for source in result.metadata.get("sources", []):
                if not source or source in seen:
                    continue
                seen.add(source)
                ordered_sources.append(source)
        return ordered_sources

    def _postprocess_answer(self, task_type: str, answer: str, request: ChatRequest | None = None) -> str:
        if task_type != "document_generation":
            return answer
        plain_text_payload = self._extract_plain_text_document_payload(request.message if request else "")
        if plain_text_payload:
            return plain_text_payload
        return self._clean_document_answer(answer)

    def _extract_plain_text_document_payload(self, message: str) -> str:
        normalized = str(message or "").strip()
        if not normalized:
            return ""

        patterns = [
            r"(?:сделай|создай|сформируй|подготовь)\s+.*?(?:word|docx|pdf|ворд|пдф).*?\s+с\s+текстом[:\s]+(.+)$",
            r"(?:word|docx|pdf|ворд|пдф).{0,40}?\s+с\s+текстом[:\s]+(.+)$",
            r"(?:with\s+text|text[:\s]+)(.+)$",
        ]
        for pattern in patterns:
            match = re.search(pattern, normalized, flags=re.IGNORECASE | re.DOTALL)
            if match:
                payload = re.sub(r"\s+", " ", match.group(1)).strip(" \n\r\t\"'`")
                return payload
        return ""

    def _clean_document_answer(self, answer: str) -> str:
        text = str(answer or "").replace("\r\n", "\n").strip()
        if not text:
            return text

        fenced_blocks = re.findall(r"```(?:[\w-]+)?\n(.*?)```", text, flags=re.DOTALL)
        if fenced_blocks:
            text = max((block.strip() for block in fenced_blocks), key=len, default=text)

        lines = [line.rstrip() for line in text.split("\n")]
        meta_patterns = [
            r"к сожалению",
            r"моя текущая функциональность",
            r"не включает создание",
            r"не могу создать",
            r"однако,? я могу",
            r"я могу предоставить",
            r"можете скопировать",
            r"можно скопировать",
            r"вставить этот текст",
            r"вставить в (?:ваш |редактор )?word",
            r"в ваш документ microsoft word",
            r"в программу для создания документов",
            r"которую вы используете",
            r"самостоятельно",
            r"вот текст",
        ]

        def is_meta_line(value: str) -> bool:
            normalized = value.strip().lower()
            if not normalized:
                return True
            if normalized in {"```", "'''", '"""'}:
                return True
            return any(re.search(pattern, normalized) for pattern in meta_patterns)

        while lines and is_meta_line(lines[0]):
            lines.pop(0)
        while lines and is_meta_line(lines[-1]):
            lines.pop()

        cleaned = "\n".join(lines).strip()
        cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
        return cleaned or text
