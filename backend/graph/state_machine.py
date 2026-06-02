"""LangGraph 状态机 - 参考文档 9.1 节

节点: welcome, classify, load_history, domain_agent, save, switch_domain
条件边: domain_agent→save, domain_agent→switch_domain, switch_domain→load_history/domain_agent
"""

from typing import Literal, Optional
from datetime import datetime

# 使用 langgraph 构建状态图
from langgraph.graph import StateGraph, END
from typing import TypedDict, Annotated
import operator


# ─── 状态定义 ─────────────────────────────────────────


class AgentState(TypedDict):
    """状态机的全局状态"""
    domain: Optional[str]               # 当前领域
    messages: list                      # 对话消息列表
    session_id: Optional[str]           # 会话 ID
    load_history: bool                  # 用户是否选择加载历史
    history_content: str                # 已加载的历史摘要内容
    save_pending: bool                  # 是否需要保存
    save_confirmed: bool                # 用户确认保存
    target_domain: Optional[str]        # 切换目标领域
    user_intent: str                    # 用户意图：chat / switch_domain / save / back_to_menu
    error: Optional[str]                # 错误信息


# ─── 节点函数 ─────────────────────────────────────────


def welcome_node(state: AgentState) -> AgentState:
    """welcome 节点：展示欢迎界面"""
    return {
        **state,
        'domain': None,
        'messages': [],
        'session_id': None,
    }


def classify_node(state: AgentState) -> AgentState:
    """classify 节点：自动分类路由"""
    return state  # 分类由前端/master agent 处理，状态机记录结果


def load_history_node(state: AgentState) -> AgentState:
    """load_history 节点：加载历史摘要注入"""
    return state


def domain_agent_node(state: AgentState) -> AgentState:
    """domain_agent 节点：领域智能体对话循环"""
    return state


def save_node(state: AgentState) -> AgentState:
    """save 节点：执行保存流程"""
    return {
        **state,
        'save_pending': False,
        'save_confirmed': False,
    }


def switch_domain_node(state: AgentState) -> AgentState:
    """switch_domain 节点：处理领域切换"""
    return {
        **state,
        'domain': state.get('target_domain'),
        'target_domain': None,
    }


# ─── 条件边 ─────────────────────────────────────────


def should_save(state: AgentState) -> Literal['save', 'continue']:
    """domain_agent → save：当 save_session 被调用"""
    if state.get('save_pending'):
        return 'save'
    return 'continue'


def should_switch(state: AgentState) -> Literal['switch_domain', 'continue']:
    """domain_agent → switch_domain：切换领域时"""
    if state.get('target_domain'):
        return 'switch_domain'
    return 'continue'


def switch_decision(state: AgentState) -> Literal['load_history', 'domain_agent']:
    """switch_domain 后的决策：保存后去 load_history，取消回 domain_agent"""
    if state.get('save_confirmed') or state.get('save_pending'):
        return 'load_history'
    return 'domain_agent'


# ─── 构建图 ─────────────────────────────────────────


def build_inspector_graph() -> StateGraph:
    """构建灵感收集器的 LangGraph 状态机"""

    builder = StateGraph(AgentState)

    # 注册节点
    builder.add_node('welcome', welcome_node)
    builder.add_node('classify', classify_node)
    builder.add_node('load_history', load_history_node)
    builder.add_node('domain_agent', domain_agent_node)
    builder.add_node('save', save_node)
    builder.add_node('switch_domain', switch_domain_node)

    # 入口：welcome
    builder.set_entry_point('welcome')

    # welcome → classify
    builder.add_edge('welcome', 'classify')

    # classify → load_history
    builder.add_edge('classify', 'load_history')

    # load_history → domain_agent
    builder.add_edge('load_history', 'domain_agent')

    # domain_agent → save / continue
    builder.add_conditional_edges(
        'domain_agent',
        should_save,
        {
            'save': 'save',
            'continue': END,
        },
    )

    # domain_agent → switch_domain / continue
    builder.add_conditional_edges(
        'domain_agent',
        should_switch,
        {
            'switch_domain': 'switch_domain',
            'continue': END,
        },
    )

    # save → END
    builder.add_edge('save', END)

    # switch_domain → load_history / domain_agent
    builder.add_conditional_edges(
        'switch_domain',
        switch_decision,
        {
            'load_history': 'load_history',
            'domain_agent': 'domain_agent',
        },
    )

    return builder.compile()


# ─── 全局实例 ─────────────────────────────────────────

inspector_graph = build_inspector_graph()
