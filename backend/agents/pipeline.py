"""保存管道：summarizer → tag-linker → self-review

参考文档 2.2.4 保存触发与执行、2.2.6 自监督审查智能体
"""

import json
import logging
import re
from datetime import datetime

from agents.agent import AgentManager, load_prompt
from tools.memory_tools import (
    append_all_memory,
    append_con_memory,
    append_correction_log,
    append_usage_log,
    read_con_memory,
    read_all_memory,
)

logger = logging.getLogger(__name__)


def _strip_code_fences(text: str) -> str:
    lines = text.split('\n')
    cleaned = [l for l in lines if not l.strip().startswith('```')]
    return '\n'.join(cleaned).strip()


async def run_save_pipeline(
    agent_manager: AgentManager,
    category: str,
    theme: str,
    dialog_content: str,
    messages: list,
    skip_raw_save: bool = False,
):
    """完整的保存流水线：
    1. 追加完整对话到 all-memory.md
    2. summarizer 生成摘要
    3. tag-linker 生成标签
    4. 写入 con-memory.md
    5. self-review 审计
    6. 更新使用日志
    """
    date = datetime.now().strftime('%Y-%m-%d')
    timestamp = datetime.now().strftime('%Y-%m-%d %H:%M:%S')

    # 1. 保存完整对话
    formatted = f'## {date} {theme} 原始记录\n{dialog_content}'
    if not skip_raw_save:
        append_all_memory(category, formatted)

    # 2. 调用 summarizer 生成摘要
    summary = await _call_summarizer(agent_manager, category, theme, messages, date)
    summary = _strip_code_fences(summary)

    # 3. 调用 tag-linker 生成标签
    tagged_summary = await _call_tag_linker(agent_manager, category, summary)
    tagged_summary = _strip_code_fences(tagged_summary)

    # 确保条目末尾有 <状态：有效>
    if '<状态：' not in tagged_summary:
        tagged_summary = tagged_summary.rstrip() + '\n<状态：有效>'

    # 4. 写入 con-memory.md
    append_con_memory(category, tagged_summary)

    # 5. 调用 self-review 审计
    await _call_self_review(agent_manager, category, theme, date)

    # 6. 更新日志
    entry_id = f'{date} - {theme}'
    append_usage_log(f'{timestamp} | {category} | {theme} | {entry_id}')

    return {'success': True, 'message': '保存成功', 'entry_id': entry_id}


async def _call_summarizer(
    agent_manager: AgentManager,
    category: str,
    theme: str,
    messages: list,
    date: str,
) -> str:
    """调用 summarizer 智能体生成结构化摘要"""
    summarizer_prompt = load_prompt('summarizer')

    dialog_text = '\n'.join(
        f"[{'用户' if m.get('role') == 'user' else 'Agent'}] {m.get('content', '')}"
        for m in messages if m.get('role') in ('user', 'assistant')
    )

    result = []
    async for chunk in agent_manager.chat_stream(
        messages=[
            {'role': 'system', 'content': summarizer_prompt},
            {'role': 'user', 'content': f'请为以下对话生成结构化摘要。\n当前日期：{date}\n类别：{category}\n主题：{theme}\n\n对话内容：\n{dialog_text}'},
        ],
        domain='summarizer',
    ):
        result.append(chunk)

    return ''.join(result)


async def _call_tag_linker(agent_manager: AgentManager, category: str, summary: str) -> str:
    """调用 tag-linker 生成标签和关联关系，追加到摘要末尾"""
    tag_prompt = load_prompt('tag-linker')

    # 读取已有历史，供 tag-linker 关联检测
    existing = read_con_memory(category)

    result = []
    async for chunk in agent_manager.chat_stream(
        messages=[
            {'role': 'system', 'content': tag_prompt},
            {'role': 'user', 'content': f'请为以下摘要生成标签和关联关系。\n\n摘要内容：\n{summary}\n\n已有的历史摘要（供关联检测）：\n{existing[:2000]}'},
        ],
        domain='tag-linker',
    ):
        result.append(chunk)

    tags_and_relations = ''.join(result)
    return summary + '\n' + tags_and_relations


# ─── Helper: apply corrections to con-memory.md ───


def _apply_corrections_to_con_memory(
    category: str,
    entry_id: str,
    corrections: list[dict],
    discard: bool,
) -> None:
    """将 self-review 的修正应用到 con-memory.md 文件"""
    from pathlib import Path
    from tools.memory_tools import MEMORY_ROOT

    path = MEMORY_ROOT / category / 'con-memory.md'
    if not path.exists():
        logger.warning('con-memory.md 不存在，跳过修正')
        return

    content = path.read_text(encoding='utf-8')
    blocks = content.split('---')
    modified = False

    for i in range(len(blocks) - 1, -1, -1):
        block = blocks[i].strip()
        if not block:
            continue
        # 匹配最新条目标题（YYYY-MM-DD category - theme）
        title_match = re.search(
            r'##\s*\[\d{4}-\d{2}-\d{2}\]\s+\w+\s*-\s*.+', block
        )
        if not title_match:
            continue

        # 应用字段修正
        for corr in corrections:
            field = corr.get('field', '')
            new_val = corr.get('new_value', '')
            # 字段名 → markdown 行模式
            field_patterns = {
                '核心创意': r'^-\s*\*\*核心创意\*\*\s*：.*',
                '关键讨论脉络': r'^-\s*\*\*关键讨论脉络\*\*\s*：.*',
                '最终产出核心': r'^-\s*\*\*最终产出核心\*\*\s*：.*',
                '下一步/待办方向': r'^-\s*\*\*下一步/待办方向\*\*\s*：.*',
                '标签': r'^<\s*标签\s*：.*>',
                '关联': r'^<\s*关联\s*：.*>',
                '状态': r'^<\s*状态\s*：.*>',
            }
            pattern = field_patterns.get(field)
            if not pattern:
                continue

            replacement = {
                '核心创意': f'- **核心创意**：{new_val}',
                '关键讨论脉络': f'- **关键讨论脉络**：{new_val}',
                '最终产出核心': f'- **最终产出核心**：{new_val}',
                '下一步/待办方向': f'- **下一步/待办方向**：{new_val}',
                '标签': f'<标签：{new_val}>',
                '关联': f'<关联：{new_val}>',
                '状态': f'<状态：{new_val}>',
            }.get(field, '')

            lines = block.split('\n')
            new_lines = []
            replaced = False
            for line in lines:
                if re.match(pattern, line) and not replaced:
                    new_lines.append(replacement)
                    replaced = True
                else:
                    new_lines.append(line)
            if replaced:
                blocks[i] = '\n'.join(new_lines)
                modified = True

        # 标记丢弃
        if discard:
            status_pattern = r'^<\s*状态\s*：.*>'
            status_line = '<状态：已丢弃>'
            lines = blocks[i].split('\n')
            has_status = any(re.match(status_pattern, l) for l in lines)
            if has_status:
                new_lines = []
                for line in lines:
                    if re.match(status_pattern, line):
                        new_lines.append(status_line)
                    else:
                        new_lines.append(line)
                blocks[i] = '\n'.join(new_lines)
            else:
                blocks[i] = blocks[i] + '\n' + status_line
            modified = True

        if modified:
            break

    if modified:
        new_content = '---'.join(blocks)
        path.write_text(new_content, encoding='utf-8')
        logger.info(f'self-review 已修正 con-memory.md: {entry_id}')
    else:
        logger.info(f'self-review 无需修正: {entry_id}')


async def _call_self_review(
    agent_manager: AgentManager,
    category: str,
    theme: str,
    date: str,
):
    """调用 self-review 执行记忆审计，实际修正文件"""
    review_prompt = load_prompt('self-review')
    entry_id = f'{date} - {theme}'

    all_memory = read_all_memory(category)
    con_memory = read_con_memory(category)

    entries = con_memory.split('---')
    latest_entry = entries[-1].strip() if entries else ''

    result = []
    async for chunk in agent_manager.chat_stream(
        messages=[
            {'role': 'system', 'content': review_prompt},
            {'role': 'user', 'content': (
                f'请审计以下记忆条目。\n\n'
                f'原始对话（最新追加部分）：\n{all_memory[-3000:]}\n\n'
                f'生成的摘要条目：\n{latest_entry}\n\n'
                f'条目 ID：{entry_id}\n类别：{category}'
            )},
        ],
        domain='self-review',
    ):
        result.append(chunk)

    review_text = ''.join(result).strip()

    # 解析 JSON 输出
    cleaned = review_text
    if cleaned.startswith('```'):
        first_nl = cleaned.find('\n')
        if first_nl != -1:
            cleaned = cleaned[first_nl + 1:]
    if cleaned.endswith('```'):
        cleaned = cleaned[:-3].strip()

    try:
        review = json.loads(cleaned)
    except json.JSONDecodeError:
        logger.warning(f'self-review 输出非 JSON，跳过修正: {review_text[:200]}')
        return

    status = review.get('status', 'approved')
    corrections = review.get('corrections', [])

    if status == 'approved' and not corrections:
        logger.info(f'self-review 审计通过: {entry_id}')
        return

    # 应用修正到文件
    _apply_corrections_to_con_memory(
        category=category,
        entry_id=entry_id,
        corrections=corrections,
        discard=(status == 'discarded'),
    )

    # 写入修正日志
    for corr in corrections:
        log_entry = {
            'timestamp': datetime.utcnow().isoformat() + 'Z',
            'type': 'auto',
            'category': category,
            'entry_id': entry_id,
            'field': corr.get('field', ''),
            'old_value': corr.get('old_value', ''),
            'new_value': corr.get('new_value', ''),
            'reason': corr.get('reason', ''),
        }
        append_correction_log(log_entry)

    # 如果标记了丢弃，也记录状态变更
    if status == 'discarded':
        discard_log = {
            'timestamp': datetime.utcnow().isoformat() + 'Z',
            'type': 'auto',
            'category': category,
            'entry_id': entry_id,
            'field': '状态',
            'old_value': '有效',
            'new_value': '已丢弃',
            'reason': 'self-review 判定摘要质量极差，无法通过字段修正挽救',
        }
        append_correction_log(discard_log)

    logger.info(f'self-review 完成: {entry_id} status={status} corrections={len(corrections)}')
