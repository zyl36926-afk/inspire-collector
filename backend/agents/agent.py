import json
from pathlib import Path
from openai import AsyncOpenAI
from typing import Optional, AsyncGenerator

from agents.tool_schemas import gen_tool_schemas
from tools.tool_registry import get_available_tools, call_tool
from tools.inspire_tools import SaveSessionSignal, DomainRouteSignal
from skills.skills import get_skill_prompt

PROMPTS_DIR = Path(__file__).parent / 'prompts'
PROMPT_FILES = {
    'master': 'master.md',
    'copywriting': 'copywriting.md',
    'science': 'science.md',
    'video': 'video.md',
    'music': 'music.md',
    'self-review': 'self-review.md',
    'summarizer': 'summarizer.md',
    'tag-linker': 'tag-linker.md',
}

MAX_TOOL_ROUNDS = 10


def load_prompt(domain: str) -> str:
    fn = PROMPT_FILES.get(domain, 'master.md')
    p = PROMPTS_DIR / fn
    return p.read_text(encoding='utf-8') if p.exists() else ''


def _inject_skills(domain: str, messages: list) -> str:
    """根据对话上下文注入技能提示词"""
    extra = ''
    user_text = ' '.join(m.get('content', '') for m in messages if m.get('role') == 'user').lower()

    # 情绪-创意风格匹配：用户提及情绪词
    emotion_keywords = ['忧郁', '热血', '治愈', '兴奋', '悲伤', '愤怒', '平静', '反直觉', '好奇']
    if any(k in user_text for k in emotion_keywords):
        extra += '\n' + get_skill_prompt('情绪-创意风格匹配', domain)

    # 灵感裂变：所有领域智能体默认激活
    if domain in ('copywriting', 'science', 'video', 'music'):
        extra += '\n' + get_skill_prompt('灵感裂变', domain)

    # 多媒体素材建议：视频/音乐且涉及细节讨论
    if domain in ('video', 'music') and any(k in user_text for k in ['素材', '参考', '案例', '找']):
        extra += '\n' + get_skill_prompt('多媒体素材建议', domain)

    return extra


class AgentManager:
    def __init__(self, api_key: str, base_url: str = 'https://api.deepseek.com'):
        self.client = AsyncOpenAI(api_key=api_key, base_url=base_url)

    async def chat_stream(
        self,
        messages: list,
        domain: Optional[str] = None,
        model: str = 'deepseek-chat',
        max_tokens: int = 4096,
    ) -> AsyncGenerator[str, None]:
        agent_name = domain or 'master'
        system_prompt = load_prompt(agent_name)

        # 注入技能
        skill_extra = _inject_skills(agent_name, messages)
        if skill_extra:
            system_prompt += '\n\n' + skill_extra

        # 获取工具 schema
        tool_schemas = gen_tool_schemas(agent_name)

        api_messages: list = [{'role': 'system', 'content': system_prompt}]
        for m in messages:
            role = 'user' if m.get('role') == 'system' else m.get('role', 'user')
            api_messages.append({'role': role, 'content': m.get('content', '')})

        # 多轮工具调用循环
        tool_round = 0
        while tool_round < MAX_TOOL_ROUNDS:
            tool_round += 1

            kwargs = dict(
                model=model,
                messages=api_messages,
                stream=True,
                max_tokens=max_tokens,
            )
            if tool_schemas:
                kwargs['tools'] = tool_schemas
                kwargs['tool_choice'] = 'auto'

            response = await self.client.chat.completions.create(**kwargs)

            content_buffer = ''
            tool_calls_buffer = {}

            async for chunk in response:
                delta = chunk.choices[0].delta if chunk.choices else None
                if not delta:
                    continue

                if delta.content:
                    content_buffer += delta.content

                if delta.tool_calls:
                    for tc in delta.tool_calls:
                        idx = tc.index
                        if idx not in tool_calls_buffer:
                            tool_calls_buffer[idx] = {
                                'id': tc.id or '',
                                'function': {'name': '', 'arguments': ''},
                            }
                        if tc.id:
                            tool_calls_buffer[idx]['id'] = tc.id
                        if tc.function:
                            if tc.function.name:
                                tool_calls_buffer[idx]['function']['name'] = tc.function.name
                            if tc.function.arguments:
                                tool_calls_buffer[idx]['function']['arguments'] += tc.function.arguments

            # 如果没有 tool_calls，这是最终文本响应，直接 yield
            if not tool_calls_buffer:
                yield content_buffer
                return

            # 有 tool_calls：先 yield 一个特殊标记告知前端（可选），然后执行工具
            for idx, tc_data in tool_calls_buffer.items():
                fn_name = tc_data['function']['name']
                try:
                    fn_args = json.loads(tc_data['function']['arguments']) if tc_data['function']['arguments'] else {}
                except json.JSONDecodeError:
                    fn_args = {}

                # 检查是否是 save_session
                if fn_name == 'save_session':
                    try:
                        call_tool(agent_name, 'save_session')
                    except SaveSessionSignal:
                        yield '\n\n_检测到结束意图，正在触发保存..._'
                        return

                # 检查是否是 classify_domain（主智能体路由）
                if fn_name == 'classify_domain':
                    try:
                        call_tool(agent_name, fn_name, **fn_args)
                    except DomainRouteSignal as e:
                        target_domain = str(e.args[0]) if e.args else ''
                        yield json.dumps({'type': 'route', 'domain': target_domain}, ensure_ascii=False)
                        return
                    except Exception as e:
                        api_messages.append({
                            'role': 'assistant',
                            'content': None,
                            'tool_calls': [{
                                'id': tc_data['id'],
                                'type': 'function',
                                'function': {'name': fn_name, 'arguments': json.dumps(fn_args, ensure_ascii=False)},
                            }],
                        })
                        api_messages.append({
                            'role': 'tool',
                            'tool_call_id': tc_data['id'],
                            'content': f'路由失败: {str(e)}',
                        })
                    continue

                try:
                    result = call_tool(agent_name, fn_name, **fn_args)
                    result_str = json.dumps(result, ensure_ascii=False) if not isinstance(result, str) else result
                except Exception as e:
                    result_str = f'工具调用失败: {str(e)}'

                api_messages.append({
                    'role': 'assistant',
                    'content': None,
                    'tool_calls': [{
                        'id': tc_data['id'],
                        'type': 'function',
                        'function': {'name': fn_name, 'arguments': json.dumps(fn_args, ensure_ascii=False)},
                    }],
                })
                api_messages.append({
                    'role': 'tool',
                    'tool_call_id': tc_data['id'],
                    'content': result_str,
                })

            # 继续循环，LLM 会基于工具结果生成回复（或再次调用工具）

        # 超过最大轮次，强制返回
        yield '工具调用次数过多，请简化操作。'
