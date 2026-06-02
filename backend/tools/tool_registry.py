"""工具注册表 - 定义所有工具及其允许调用的智能体

参考文档 6.1 节工具详细设计

工具名称                 允许调用的智能体
read_con_memory         主智能体、所有领域智能体
append_all_memory       仅主智能体
append_con_memory       仅主智能体
search_inspiration      主智能体、所有领域智能体
web_search              主智能体、领域智能体（视频/音乐/文案/科研）
random_inspire          仅主智能体
save_session            仅领域智能体（用于结束意图）
append_correction_log   仅 self-review 智能体
get_trending_topics     （mvp 不实现）
export_memory           （mvp 不实现）
"""

from tools.memory_tools import (
    read_con_memory,
    read_all_memory,
    append_all_memory,
    append_con_memory,
    search_inspiration,
    get_history_list,
    append_correction_log,
    append_usage_log,
)
from tools.inspire_tools import random_inspire, save_session, SaveSessionSignal, classify_domain, DomainRouteSignal
from tools.web_tools import web_search

ALL_AGENTS = {'master', 'copywriting', 'science', 'video', 'music', 'self-review', 'summarizer', 'tag-linker'}
DOMAIN_AGENTS = {'copywriting', 'science', 'video', 'music'}

TOOL_REGISTRY = {
    'read_con_memory': {
        'callable_by': ALL_AGENTS,
        'fn': read_con_memory,
    },
    'read_all_memory': {
        'callable_by': ALL_AGENTS,
        'fn': read_all_memory,
    },
    'append_all_memory': {
        'callable_by': {'master'},
        'fn': append_all_memory,
    },
    'append_con_memory': {
        'callable_by': {'master'},
        'fn': append_con_memory,
    },
    'search_inspiration': {
        'callable_by': ALL_AGENTS,
        'fn': search_inspiration,
    },
    'web_search': {
        'callable_by': {'master'} | DOMAIN_AGENTS,
        'fn': web_search,
    },
    'random_inspire': {
        'callable_by': {'master'},
        'fn': random_inspire,
    },
    'save_session': {
        'callable_by': DOMAIN_AGENTS,
        'fn': save_session,
    },
    'append_correction_log': {
        'callable_by': {'self-review'},
        'fn': append_correction_log,
    },
    'classify_domain': {
        'callable_by': {'master'},
        'fn': classify_domain,
    },
    'get_history_list': {
        'callable_by': ALL_AGENTS,
        'fn': get_history_list,
    },
    'append_usage_log': {
        'callable_by': {'master'},
        'fn': append_usage_log,
    },
}


def get_available_tools(agent_name: str) -> dict:
    """获取指定智能体可用的工具列表"""
    return {
        name: info['fn']
        for name, info in TOOL_REGISTRY.items()
        if agent_name in info['callable_by']
    }


def call_tool(agent_name: str, tool_name: str, *args, **kwargs):
    """安全调用工具：先检查权限，再执行"""
    info = TOOL_REGISTRY.get(tool_name)
    if not info:
        raise ValueError(f'工具 {tool_name} 不存在')
    if agent_name not in info['callable_by']:
        raise PermissionError(f'智能体 {agent_name} 无权调用工具 {tool_name}')
    return info['fn'](*args, **kwargs)
