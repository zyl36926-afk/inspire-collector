import os
import json
from contextlib import asynccontextmanager
from datetime import datetime

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sse_starlette.sse import EventSourceResponse

from agents.agent import AgentManager
from agents.pipeline import run_save_pipeline
from tools.memory_tools import (
    read_con_memory,
    read_all_memory,
    append_all_memory,
    append_con_memory,
    get_history_list,
    search_inspiration,
    append_correction_log,
    append_usage_log,
)
from tools.inspire_tools import random_inspire
from tools.tool_registry import call_tool, TOOL_REGISTRY
from skills.skills import get_skill_prompt

load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), '..', '.env.local'))

agent_manager: AgentManager = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global agent_manager
    api_key = os.getenv('DEEPSEEK_API_KEY', '')
    base_url = os.getenv('DEEPSEEK_BASE_URL', 'https://api.deepseek.com')
    agent_manager = AgentManager(api_key=api_key, base_url=base_url)
    yield


app = FastAPI(title='灵感收集器 API', lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=['*'],
    allow_credentials=True,
    allow_methods=['*'],
    allow_headers=['*'],
)


class ChatRequest(BaseModel):
    messages: list
    domain: str = 'master'


class SaveRequest(BaseModel):
    category: str
    content: str
    summary: str = ''
    theme: str = '未命名'
    messages: list = []  # 完整消息列表，用于 pipeline 的 summarizer


class ToolCallRequest(BaseModel):
    agent_name: str
    tool_name: str
    args: list = []
    kwargs: dict = {}


# ─── Chat SSE ─────────────────────────────────────────


@app.post('/api/chat')
async def chat(req: ChatRequest):
    async def event_generator():
        async for content in agent_manager.chat_stream(
            messages=req.messages,
            domain=req.domain if req.domain != 'master' else None,
        ):
            # 检测路由事件，直接透传不走 SSE 包装
            try:
                parsed = json.loads(content)
                if isinstance(parsed, dict) and parsed.get('type') == 'route':
                    yield {'event': 'data', 'data': content}
                    yield {'event': 'data', 'data': '[DONE]'}
                    return
            except (json.JSONDecodeError, TypeError):
                pass
            data = json.dumps({'choices': [{'delta': {'content': content}}]}, ensure_ascii=False)
            yield {'event': 'data', 'data': data}
        yield {'event': 'data', 'data': '[DONE]'}

    return EventSourceResponse(event_generator())


# ─── Memory endpoints ─────────────────────────────────


@app.get('/api/memory')
async def get_memory(category: str = None, action: str = None):
    if action == 'list':
        return {'list': get_history_list()}
    if category:
        return {'content': read_con_memory(category)}
    raise HTTPException(status_code=400, detail='缺少 category 参数')


@app.get('/api/memory/all')
async def get_all_memory(category: str):
    return {'content': read_all_memory(category)}


@app.get('/api/memory/search')
async def search_memory(query: str, category: str = None):
    return {'results': search_inspiration(query, category)}


# ─── Tool endpoints ────────────────────────────────────


@app.get('/api/tools')
async def list_tools(agent_name: str = Query(default=None)):
    """列出所有工具，或指定智能体可用的工具"""
    if agent_name:
        from tools.tool_registry import get_available_tools
        tools = get_available_tools(agent_name)
        return {'agent': agent_name, 'tools': list(tools.keys())}
    return {'tools': list(TOOL_REGISTRY.keys())}


@app.post('/api/tools/call')
async def call_tool_endpoint(req: ToolCallRequest):
    """供智能体调用的工具执行端点（带权限检查）"""
    try:
        result = call_tool(req.agent_name, req.tool_name, *req.args, **req.kwargs)
        return {'success': True, 'result': result}
    except (ValueError, PermissionError) as e:
        raise HTTPException(status_code=403, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get('/api/tools/random-inspire')
async def random_inspire_endpoint(category: str = None):
    """随机获取一条历史灵感"""
    return {'result': random_inspire(category)}


# ─── Skills endpoints ──────────────────────────────────


@app.get('/api/skills')
async def list_skills():
    """列出所有可用技能"""
    skill_names = [
        '灵感裂变', '情绪-创意风格匹配', '反向灵感触发',
        '进度跟踪与提醒', '多媒体素材建议', '主题灵感整合',
    ]
    return {'skills': skill_names}


@app.get('/api/skills/{skill_name}')
async def get_skill(skill_name: str, agent_name: str = None):
    """获取指定技能的提示词"""
    prompt = get_skill_prompt(skill_name, agent_name)
    if not prompt:
        raise HTTPException(status_code=404, detail='技能不存在')
    return {'skill': skill_name, 'prompt': prompt}


# ─── Save endpoint ────────────────────────────────────


@app.post('/api/save')
async def save(req: SaveRequest):
    try:
        date = datetime.now().strftime('%Y-%m-%d')
        entry_id = f'{date} - {req.theme}'

        # 原始对话仅追加到 all-memory.md
        formatted = f'## {date} {req.theme} 原始记录\n{req.content}'
        append_all_memory(req.category, formatted)

        # 后台异步运行完整 pipeline（摘要+标签+审计，包含 usage_log 写入）
        if req.messages:
            import asyncio
            asyncio.create_task(run_save_pipeline(
                agent_manager=agent_manager,
                category=req.category,
                theme=req.theme or '未命名',
                dialog_content=req.content,
                messages=req.messages,
                skip_raw_save=True,
            ))

        return {'success': True, 'message': '保存成功', 'entry_id': entry_id}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f'保存失败: {str(e)}')


if __name__ == '__main__':
    import uvicorn
    uvicorn.run('main:app', host='0.0.0.0', port=8000, reload=True)
