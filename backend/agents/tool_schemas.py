"""将 Python 工具函数转为 DeepSeek/OpenAI function calling JSON schema"""

from inspect import signature, _empty
from tools.tool_registry import get_available_tools

# 工具中文描述（给 LLM 理解用途）
TOOL_DESCRIPTIONS = {
    'read_con_memory': '读取指定创意类别的灵感摘要文件 con-memory.md。category 取值为 copywriting/science/video/music。',
    'read_all_memory': '读取指定类别的完整对话记录 all-memory.md。',
    'append_all_memory': '将完整对话记录追加到指定类别的 all-memory.md。仅追加，绝不修改已有内容。',
    'append_con_memory': '将结构化摘要追加到指定类别的 con-memory.md。',
    'search_inspiration': '在灵感摘要中搜索关键词，支持跨类别或限定类别。返回匹配的灵感条目列表，最多5条。',
    'web_search': '联网搜索获取最新信息。返回最多5条结果的标题、摘要、链接。',
    'random_inspire': '随机返回一条历史灵感摘要，用于反向触发。无历史时返回提示信息。',
    'save_session': '由领域智能体在检测到用户结束意图时调用，将控制权交还给主智能体并触发保存流程。',
    'append_correction_log': '写入一条修正记录到 memory/correction_log.jsonl。由 self-review 调用。',
    'get_history_list': '获取所有类别的历史灵感列表，按日期倒序排列。',
    'append_usage_log': '记录用户使用日志到 master_usage_log.md。由主智能体调用。',
    'classify_domain': '由主智能体调用，将用户意图分类并路由到对应领域智能体。domain 取值为 copywriting/science/video/music。调用时不要输出任何文本，直接返回领域名称即可。',
}


def _infer_type(param) -> dict:
    """从类型注解推断 JSON Schema type"""
    type_map = {
        str: {'type': 'string'},
        int: {'type': 'integer'},
        float: {'type': 'number'},
        bool: {'type': 'boolean'},
    }
    ann = param.annotation
    if ann is _empty or ann is None:
        return {'type': 'string'}
    origin = getattr(ann, '__origin__', None)
    if origin is not None:
        args = getattr(ann, '__args__', [])
        if origin is type(None) | type(''):  # Optional[str]
            return {'type': 'string'}
        if origin is list:
            return {'type': 'array', 'items': _infer_type.__wrapped__(type('_', (), {'annotation': args[0]}))}
        return {'type': 'string'}
    return type_map.get(ann, {'type': 'string'})


def _infer_type_direct(param) -> dict:
    """非递归版本，避免 __wrapped__ 问题"""
    type_map = {
        str: {'type': 'string'},
        int: {'type': 'integer'},
        float: {'type': 'number'},
        bool: {'type': 'boolean'},
    }
    ann = param.annotation
    if ann is _empty or ann is None:
        return {'type': 'string'}
    return type_map.get(ann, {'type': 'string'})


def gen_tool_schemas(agent_name: str) -> list:
    """为指定智能体生成 tool calling 可用的 JSON schema 列表"""
    tools = get_available_tools(agent_name)
    schemas = []

    for name, fn in tools.items():
        if name == 'save_session':
            schemas.append({
                'type': 'function',
                'function': {
                    'name': name,
                    'description': TOOL_DESCRIPTIONS.get(name, ''),
                },
            })
            continue

        sig = signature(fn)
        properties = {}
        required = []

        for p_name, p_param in sig.parameters.items():
            if p_name == 'self':
                continue
            schema = _infer_type_direct(p_param)
            properties[p_name] = schema
            if p_param.default is _empty:
                required.append(p_name)

        schemas.append({
            'type': 'function',
            'function': {
                'name': name,
                'description': TOOL_DESCRIPTIONS.get(name, ''),
                'parameters': {
                    'type': 'object',
                    'properties': properties,
                },
                'required': required if required else None,
            },
        })

    return schemas
